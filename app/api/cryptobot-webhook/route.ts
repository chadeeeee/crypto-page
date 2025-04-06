import { NextResponse } from 'next/server';
import { Pool } from 'pg';
import { updateBalanceDirectly } from '@/lib/balance-updater';

const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

// CryptoBot sends POST requests to this endpoint when a payment is completed
export async function POST(request: Request) {
  console.log('[CRYPTOBOT WEBHOOK] Request received');
  
  try {
    const body = await request.json();
    console.log('[CRYPTOBOT WEBHOOK] Request body:', body);
    
    // Verify the webhook payload
    const { invoice_id, status, amount, asset, pay_amount, pay_asset } = body;
    
    if (!invoice_id || !status) {
      console.error('[CRYPTOBOT WEBHOOK] Missing required fields', { invoice_id, status });
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    
    // Only process successful payments
    if (status !== 'paid') {
      console.log(`[CRYPTOBOT WEBHOOK] Ignoring status: ${status}`);
      return NextResponse.json({ success: true, message: 'Webhook received but not processed (not paid)' });
    }
    
    // Find the deposit record to get user_id and original currency/amount
    let client;
    try {
      client = await pool.connect();
      
      // Find the deposit record in the deposits table
      const depositResult = await client.query(`
        SELECT * FROM deposits 
        WHERE trade_log LIKE $1 AND status = 'pending'
        ORDER BY created_at DESC 
        LIMIT 1
      `, [`%Invoice ${invoice_id}%`]);
      
      if (depositResult.rows.length === 0) {
        console.error(`[CRYPTOBOT WEBHOOK] No pending deposit found for invoice_id: ${invoice_id}`);
        return NextResponse.json({ 
          error: 'No pending deposit found for this invoice' 
        }, { status: 404 });
      }
      
      const deposit = depositResult.rows[0];
      const user_id = deposit.user_id;
      // Ensure we use original values if present, fallback to webhook body if needed
      const original_currency = deposit.original_currency || pay_asset || asset;
      const original_amount_str = deposit.original_amount || pay_amount || amount;
      const usdt_amount_str = deposit.amount; // This was the originally calculated USDT equivalent

      console.log('[CRYPTOBOT WEBHOOK] Processing deposit:', { 
        user_id, 
        invoice_id, 
        original_currency,
        original_amount_str,
        usdt_amount_str
      });

      if (!user_id || !original_currency || original_amount_str === null || original_amount_str === undefined) {
        console.error('[CRYPTOBOT WEBHOOK] Missing critical data from deposit record or webhook body', { user_id, original_currency, original_amount_str });
        // Optionally update deposit status to 'failed' here
        await client.query("UPDATE deposits SET status = 'failed', trade_log = trade_log || $1 WHERE id = $2", [`\nWebhook Error: Missing critical data.`, deposit.id]);
        return NextResponse.json({ error: 'Missing critical data to process deposit balance' }, { status: 400 });
      }
      
      const original_amount = parseFloat(original_amount_str);
      if (isNaN(original_amount) || original_amount <= 0) {
         console.error('[CRYPTOBOT WEBHOOK] Invalid original_amount after parsing', { original_amount_str, parsed: original_amount });
         await client.query("UPDATE deposits SET status = 'failed', trade_log = trade_log || $1 WHERE id = $2", [`\nWebhook Error: Invalid amount ${original_amount_str}.`, deposit.id]);
         return NextResponse.json({ error: 'Invalid deposit amount' }, { status: 400 });
      }

      // --- Start Database Transaction --- 
      await client.query('BEGIN');

      try {
        // Define tables and main currencies
        const userTable = `user_${user_id}`;
        const balancesTable = `balances_${user_id}`;
        const mainBalanceCurrencies = ['USDT', 'RUB', 'KZT', 'BYN'];
        const currencyColumn = original_currency.toLowerCase();

        // --- 1. Update balances_{userId} table --- 
        // Ensure table exists (basic structure, adapt columns as needed)
        // NOTE: This assumes balances_{userId} has a user_id PRIMARY KEY or UNIQUE column
        await client.query(`CREATE TABLE IF NOT EXISTS ${balancesTable} (user_id TEXT PRIMARY KEY)`); 
        await client.query(`INSERT INTO ${balancesTable} (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [user_id]);
        // Ensure currency column exists
        await client.query(`ALTER TABLE ${balancesTable} ADD COLUMN IF NOT EXISTS ${currencyColumn} NUMERIC DEFAULT 0`);
        // Update the specific currency balance
        const updateBalancesQuery = `
          UPDATE ${balancesTable} 
          SET ${currencyColumn} = COALESCE(${currencyColumn}, 0) + $1 
          WHERE user_id = $2;
        `;
        console.log(`[CRYPTOBOT WEBHOOK] Updating ${balancesTable}.${currencyColumn} for user ${user_id} by ${original_amount}`);
        await client.query(updateBalancesQuery, [original_amount, user_id]);

        // --- 2. Conditionally update user_{userId} table --- 
        if (mainBalanceCurrencies.includes(original_currency.toUpperCase())) {
          // Ensure user table exists (basic structure)
          // NOTE: This assumes user_{userId} has a user_id PRIMARY KEY or UNIQUE column
          await client.query(`CREATE TABLE IF NOT EXISTS ${userTable} (user_id TEXT PRIMARY KEY, balance NUMERIC DEFAULT 0)`); 
          await client.query(`INSERT INTO ${userTable} (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [user_id]);
          // Ensure balance column exists
          await client.query(`ALTER TABLE ${userTable} ADD COLUMN IF NOT EXISTS balance NUMERIC DEFAULT 0`);
          // Update the main balance
          const updateUserQuery = `
            UPDATE ${userTable} 
            SET balance = COALESCE(balance, 0) + $1 
            WHERE user_id = $2;
          `;
          console.log(`[CRYPTOBOT WEBHOOK] Updating ${userTable}.balance for user ${user_id} by ${original_amount} (Currency: ${original_currency})`);
          await client.query(updateUserQuery, [original_amount, user_id]);
        } else {
          console.log(`[CRYPTOBOT WEBHOOK] Skipping ${userTable}.balance update for user ${user_id} (Currency: ${original_currency})`);
        }

        // --- 3. Update deposit status to completed --- 
        await client.query(`
          UPDATE deposits 
          SET status = 'completed'
          WHERE id = $1
        `, [deposit.id]);
        
        // --- 4. Add to user-specific deposit log table --- 
        const userDepositLogTable = `deposit_${user_id}`;
        await client.query(`CREATE TABLE IF NOT EXISTS ${userDepositLogTable} (id INTEGER, currency TEXT NOT NULL, amount NUMERIC NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
        await client.query(`INSERT INTO ${userDepositLogTable} (id, currency, amount) VALUES ($1, $2, $3)`, [deposit.id, original_currency, original_amount]);

        // --- Commit Transaction --- 
        await client.query('COMMIT');
        console.log(`[CRYPTOBOT WEBHOOK] Transaction committed successfully for user ${user_id}, invoice ${invoice_id}`);

        // --- Send Success Message --- 
        const formattedAmount = new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 8 // Show more digits for crypto
        }).format(original_amount);
        const successMessage = `✅ Ваш баланс пополнен на <code>${formattedAmount} ${original_currency}</code>`;
        
        if (user_id) {
          await sendTelegramMessage(user_id, successMessage);
        }
        
        return NextResponse.json({
          success: true,
          message: 'Payment processed successfully',
          deposit_id: deposit.id
        });

      } catch (transactionError) {
        // --- Rollback Transaction on Error --- 
        console.error(`[CRYPTOBOT WEBHOOK] Transaction Error for user ${user_id}, invoice ${invoice_id}:`, transactionError);
        await client.query('ROLLBACK');
        console.log(`[CRYPTOBOT WEBHOOK] Transaction rolled back for user ${user_id}, invoice ${invoice_id}`);
        // Update deposit status to 'failed'
        try {
          await client.query("UPDATE deposits SET status = 'failed', trade_log = trade_log || $1 WHERE id = $2", [`\nWebhook Transaction Error: ${transactionError instanceof Error ? transactionError.message : 'Unknown transaction error'}.`, deposit.id]);
        } catch (updateError) {
            console.error(`[CRYPTOBOT WEBHOOK] Failed to mark deposit as failed after transaction error for user ${user_id}, invoice ${invoice_id}:`, updateError);
        }
        throw transactionError; // Re-throw error to be caught by outer handler
      }
      
    } finally {
      if (client) client.release();
    }
    
  } catch (error) {
    console.error('[CRYPTOBOT WEBHOOK] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to process webhook', 
      message: error instanceof Error ? error.message : 'Unknown error' 
    }, { status: 500 });
  }
}

// Helper function to add balance in specific currency
async function addCurrencyBalance(user_id: string, currency: string, amount: number): Promise<void> {
  const currencyLower = currency.toLowerCase();
  let client;
  
  try {
    client = await pool.connect();
    
    // Create user balance table if it doesn't exist
    const userTable = `user_${user_id}`;
    
    // Check if the table exists
    const tableExists = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = $1
      )
    `, [userTable.toLowerCase()]);
    
    if (!tableExists.rows[0].exists) {
      // Create the user table if it doesn't exist
      await client.query(`
        CREATE TABLE ${userTable} (
          id SERIAL PRIMARY KEY,
          user_id TEXT,
          balance NUMERIC DEFAULT 0,
          rub NUMERIC DEFAULT 0,
          usdt NUMERIC DEFAULT 0,
          btc NUMERIC DEFAULT 0,
          eth NUMERIC DEFAULT 0,
          sol NUMERIC DEFAULT 0,
          not NUMERIC DEFAULT 0,
          kzt NUMERIC DEFAULT 0,
          byn NUMERIC DEFAULT 0,
          sdelka_mode TEXT
        )
      `);
      
      // Insert initial record
      await client.query(`
        INSERT INTO ${userTable} (user_id) VALUES ($1)
      `, [user_id]);
    }
    
    // Check if the column exists for this currency
    const columnExists = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = $1
        AND column_name = $2
      )
    `, [userTable.toLowerCase(), currencyLower]);
    
    // Add the column if it doesn't exist
    if (!columnExists.rows[0].exists) {
      await client.query(`
        ALTER TABLE ${userTable} ADD COLUMN ${currencyLower} NUMERIC DEFAULT 0
      `);
    }
    
    // Get current balance
    const balanceResult = await client.query(`
      SELECT ${currencyLower} FROM ${userTable} LIMIT 1
    `);
    
    const currentBalance = parseFloat(balanceResult.rows[0]?.[currencyLower] || '0');
    const newBalance = currentBalance + amount;
    
    console.log(`
    ========= BALANCE UPDATE (${currency}) =========
    User ID: ${user_id}
    Table: ${userTable}
    Current Balance: ${currentBalance} ${currency}
    Amount to Add: ${amount} ${currency}
    New Balance: ${newBalance} ${currency}
    ========================================
    `);
    
    // Update the balance
    await client.query(`
      UPDATE ${userTable} SET ${currencyLower} = $1
    `, [newBalance]);
    
    // Also update the USDT equivalent in the main balance field for compatibility
    if (currency !== 'USDT') {
      // Get conversion rate
      const conversionRate = getConversionRate(currency);
      const usdtEquivalent = amount * conversionRate;
      
      // Get current USDT balance
      const usdtResult = await client.query(`
        SELECT balance FROM ${userTable} LIMIT 1
      `);
      
      const currentUsdtBalance = parseFloat(usdtResult.rows[0]?.balance || '0');
      const newUsdtBalance = currentUsdtBalance + usdtEquivalent;
      
      // Update USDT balance
      await client.query(`
        UPDATE ${userTable} SET balance = $1
      `, [newUsdtBalance]);
    }
    
  } catch (error) {
    console.error(`Error updating ${currency} balance for user ${user_id}:`, error);
    throw error;
  } finally {
    if (client) client.release();
  }
}

// Helper function to get conversion rates for different currencies
function getConversionRate(currency: string): number {
  const rates: Record<string, number> = {
    'USDT': 1,
    'RUB': 0.011,  // 1 RUB = 0.011 USDT
    'KZT': 0.0022, // 1 KZT = 0.0022 USDT
    'BYN': 0.31,   // 1 BYN = 0.31 USDT
    'BTC': 66000,  // 1 BTC = 66000 USDT
    'ETH': 3070,   // 1 ETH = 3070 USDT
    'SOL': 143,    // 1 SOL = 143 USDT
    'NOT': 0.2,    // 1 NOT = 0.2 USDT (example)
  };
  
  const currencyUpper = currency.toUpperCase();
  return rates[currencyUpper] || 1;
}

// Helper function to send Telegram messages
async function sendTelegramMessage(chatId: string, text: string): Promise<boolean> {
  const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "7356024080:AAG0wWxu-pAAxJV-KkCuo3wZvSjBsFUN1WI";
  
  if (!BOT_TOKEN) {
    console.error("BOT_TOKEN not configured");
    return false;
  }
  
  try {
    const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        parse_mode: 'HTML'
      })
    });
    
    const data = await response.json();
    if (!data.ok) {
      console.error(`Error sending message to ${chatId}:`, data);
      return false;
    }
    
    console.log(`Message successfully sent to ${chatId}`);
    return true;
  } catch (error) {
    console.error(`Exception when sending message to ${chatId}:`, error);
    return false;
  }
} 