import { NextResponse } from 'next/server';
import db from '../../../lib/db';
import fetch from 'node-fetch';
const CryptoBotAPI = require('crypto-bot-api');

const TOKEN = process.env.CRYPTOBOT_TOKEN || "328886:AAx5axuKhmWZvQkHNf55SxrCIwbm1Gkh3FL";
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "7356024080:AAFeupbLhsHTNODNe_SQo-j46TbAH6DRcSc";
const client = new CryptoBotAPI(TOKEN);

const SUPPORTED_CRYPTOBOT_FIAT = ['RUB', 'KZT', 'BYN'];
const SUPPORTED_CRYPTOBOT_CRYPTO = [
  'BTC', 'ETH', 'USDT', 'TON', 'USDC', 'BNB', 'SOL', 'DOGE', 'ADA', 'TRX',
  'DOT', 'LINK', 'LTC', 'UNI', 'ETC', 'APT', 'FIL', 'RENDER', 'ATOM', 'SUI',
  'OP', 'GRT', 'AAVE', 'NOT'
];

// Резервний курс для RUB -> USDT (якщо Binance API не працює)
const FALLBACK_RUB_TO_USDT_RATE = 0.010; // 1 RUB = 0.010 USDT (оновіть за поточним курсом)

async function sendTelegramMessage(chatId: string, text: string, inlineKeyboard: any = null): Promise<boolean> {
  if (!BOT_TOKEN) {
    console.error("BOT_TOKEN не налаштовано");
    return false;
  }

  try {
    const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
    const body: any = {
      chat_id: chatId,
      text: text,
      parse_mode: 'HTML'
    };
    
    if (inlineKeyboard) {
      body.reply_markup = { inline_keyboard: inlineKeyboard };
    }
    
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    
    const data = await response.json();
    if (!data.ok) {
      console.error(`Помилка при відправці повідомлення до ${chatId}:`, data);
      return false;
    }
    console.log(`Повідомлення успішно відправлено до ${chatId}`);
    return true;
  } catch (error) {
    console.error(`Виняток при відправці повідомлення до ${chatId}:`, error);
    return false;
  }
}

async function getCryptoPrice(symbol: string): Promise<number> {
  try {
    if (symbol === 'USDT') return 1;
    const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}USDT`);
    const data = await response.json();
    if (!data.price) throw new Error('Invalid price data');
    return parseFloat(data.price);
  } catch (error) {
    console.error(`Error fetching price for ${symbol}:`, error);
    throw new Error(`Failed to get price for ${symbol}`);
  }
}

async function getFiatToUsdtRate(fiat: string): Promise<number> {
  try {
    // Спочатку пробуємо пару USDT/RUB
    let response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=USDT${fiat}`);
    let data = await response.json();
    console.log(`Binance API response for USDT${fiat}:`, data);

    if (!data.price) {
      // Якщо USDT/RUB недоступна, пробуємо RUB/USDT (зворотна пара)
      response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${fiat}USDT`);
      data = await response.json();
      console.log(`Binance API response for ${fiat}USDT:`, data);

      if (!data.price) {
        throw new Error('Invalid FIAT price data');
      }
      // Для RUB/USDT курс потрібно інвертувати
      const rate = parseFloat(data.price);
      return rate;
    }

    // Для USDT/RUB інвертуємо курс
    const rate = 1 / parseFloat(data.price);
    console.log(`FIAT to USDT rate for ${fiat}: ${rate}`);
    return rate;
  } catch (error) {
    console.error(`Error fetching FIAT rate for ${fiat}:`, error);
    console.warn(`Using fallback rate for ${fiat}: ${FALLBACK_RUB_TO_USDT_RATE}`);
    return FALLBACK_RUB_TO_USDT_RATE; // Використовуємо резервний курс
  }
}

async function convertToUsdt(amount: number, currency: string): Promise<{ usdtAmount: number, rate: number }> {
  console.log(`Converting ${amount} ${currency} to USDT`);
  
  if (currency === 'USDT') return { usdtAmount: amount, rate: 1 };

  let rate: number;
  if (SUPPORTED_CRYPTOBOT_FIAT.includes(currency)) {
    rate = await getFiatToUsdtRate(currency);
    const usdtAmount = amount * rate;
    console.log(`Fiat conversion: ${amount} ${currency} * ${rate} = ${usdtAmount} USDT (exact)`);
    return { usdtAmount, rate };
  } else if (SUPPORTED_CRYPTOBOT_CRYPTO.includes(currency)) {
    rate = await getCryptoPrice(currency);
    const usdtAmount = amount * rate;
    console.log(`Crypto conversion: ${amount} ${currency} * ${rate} = ${usdtAmount} USDT (exact)`);
    return { usdtAmount, rate };
  } else {
    throw new Error(`Unsupported currency: ${currency}`);
  }
}

export async function POST(req: Request) {
  try {
    console.log("POST /api/create-invoice called");
    const { user_id, amount, asset, depositMethod } = await req.json();
    console.log("Request body:", { user_id, amount, asset, depositMethod });

    // Log the received user_id to debug
    console.log("Received user_id:", user_id);

    if (!user_id) {
      console.error("user_id is missing or null");
      return NextResponse.json({
        error: "user_id is required and cannot be null"
      }, { status: 400 });
    }

    // Check for required fields
    if (!user_id || !amount || !asset || !depositMethod) {
      return NextResponse.json({
        error: "Missing required fields: user_id, amount, asset, or depositMethod"
      }, { status: 400 });
    }

    // Additional logging to verify user_id
    console.log("Received user_id:", user_id);

    // Convert amount to a number and validate
    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return NextResponse.json({
        error: "Invalid amount"
      }, { status: 400 });
    }

    const validAmount = numericAmount;
    console.log("Valid Amount:", validAmount);

    const normalizedAsset = asset.toUpperCase();
    console.log("Normalized asset:", normalizedAsset);

    const { usdtAmount, rate } = await convertToUsdt(validAmount, normalizedAsset);
    console.log(`Converted amount: ${usdtAmount} USDT (rate: ${rate})`);

    let invoice;
    if (depositMethod === 'cryptobot') {
      const minAmount = 1; // Залишаємо 150 USDT як припущення
      if (usdtAmount < minAmount) {
        console.log(`Amount ${usdtAmount} USDT is below minimum ${minAmount} USDT`);
        return NextResponse.json(
          { error: `Minimum amount is ${minAmount} USDT. Your amount (${usdtAmount} USDT) is too low.` },
          { status: 400 }
        );
      }

      const formattedAmount = usdtAmount.toString();
      console.log("Invoice params type check:", {
        amount: formattedAmount,
        amountType: typeof formattedAmount,
        rawUsdtAmount: usdtAmount
      });

      const invoiceParams = {
        amount: usdtAmount,
        asset: 'USDT',
        accepts: ['USDT']
      };

      console.log("Creating CryptoBot invoice with params:", invoiceParams);
      try {
        invoice = await client.createInvoice(invoiceParams);
        console.log("CryptoBot повна відповідь:", JSON.stringify(invoice, null, 2));
        console.log("Запитана сума:", usdtAmount, "Сума в інвойсі:", invoice.amount);
        if (!invoice || !invoice.botPayUrl) {
          throw new Error('Invalid invoice response from CryptoBot');
        }
        console.log("CryptoBot API response:", invoice);
      } catch (apiError: any) {
        console.error("CryptoBot API error details:", apiError.response?.data || apiError);
        return NextResponse.json(
          { 
            error: `Failed to create invoice via CryptoBot: ${apiError.message}`,
            details: apiError.response?.data || 'No additional details'
          },
          { status: 400 }
        );
      }
    } else {
      invoice = { invoiceId: Date.now(), asset: normalizedAsset };
      console.log("Invoice for external wallet:", invoice);
    }

    const invoiceId = parseInt(invoice.invoiceId || invoice.id || Date.now(), 10);
    console.log("Determined invoice ID:", invoiceId);

    const url = new URL(req.url);
    const utmUserId = url.searchParams.get('user_id');
    const finalUserId = utmUserId || user_id || 'unknown';
    const sanitizedUserId = finalUserId.replace(/[^\w]/g, '');
    console.log("Sanitized user_id:", sanitizedUserId);

    if (!sanitizedUserId) {
      console.log("Invalid user_id: sanitized user_id is empty");
      return NextResponse.json(
        { error: "Invalid user_id: user_id cannot be empty after sanitization" },
        { status: 400 }
      );
    }

    // Почати транзакцію для забезпечення цілісності даних
    try {
      // Створити і наповнити таблицю deposit_userId
      const tableName = `deposit_${sanitizedUserId}`;
      console.log("Using table name:", tableName);

      const createTableQuery = `CREATE TABLE IF NOT EXISTS ${tableName} (
        id INTEGER PRIMARY KEY,
        currency TEXT NOT NULL,
        amount NUMERIC NOT NULL
      )`;
      console.log("Executing query to create table:", createTableQuery);
      await db.query(createTableQuery);

      const insertQuery = `INSERT INTO ${tableName} (id, currency, amount)
        VALUES ($1, $2, $3)`;
      console.log("Executing insert query:", insertQuery, [invoiceId, 'USDT', usdtAmount]);
      await db.query(insertQuery, [invoiceId, 'USDT', usdtAmount]);

      // Створити/оновити та наповнити загальну таблицю deposits
      const createDepositsTableQuery = `
        CREATE TABLE IF NOT EXISTS deposits (
          id SERIAL PRIMARY KEY,
          user_id TEXT NOT NULL,
          amount NUMERIC NOT NULL,
          currency TEXT NOT NULL DEFAULT 'USDT',
          type TEXT NOT NULL DEFAULT 'deposit',
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `;
      await db.query(createDepositsTableQuery);

      // Перевірка і додавання колонок, якщо вони відсутні
      await db.query(`
        DO $$ 
        BEGIN 
          IF NOT EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = 'deposits' AND column_name = 'currency'
          ) THEN 
            ALTER TABLE deposits ADD COLUMN currency TEXT DEFAULT 'USDT' NOT NULL;
          END IF;
          
          IF NOT EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = 'deposits' AND column_name = 'type'
          ) THEN 
            ALTER TABLE deposits ADD COLUMN type TEXT DEFAULT 'deposit' NOT NULL;
          END IF;
          
          IF NOT EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = 'deposits' AND column_name = 'created_at'
          ) THEN 
            ALTER TABLE deposits ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
          END IF;
        END $$;
      `);

      // Змінити тип колонки status з boolean на text, якщо потрібно
      await db.query(`
        DO $$ 
        BEGIN 
          IF EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = 'deposits' AND column_name = 'status' AND data_type = 'boolean'
          ) THEN 
            ALTER TABLE deposits ALTER COLUMN status TYPE TEXT USING 
              CASE WHEN status = true THEN 'completed'::TEXT 
                   WHEN status = false THEN 'pending'::TEXT
                   ELSE 'pending'::TEXT
              END;
          END IF;
        END $$;
      `);

      // Додати запис у таблицю deposits
      console.log("Inserting deposit record with exact amount:", usdtAmount);
      await db.query(`
        INSERT INTO deposits (user_id, amount, type, status, currency) 
        VALUES ('${sanitizedUserId}', ${usdtAmount}, 'deposit', 'pending', 'USDT')
      `);
      
      console.log("Successfully inserted record into deposits table");

    } catch (dbError) {
      console.error("Error in database operations:", dbError);
      return NextResponse.json(
        { error: "Failed to save deposit data: " + (dbError instanceof Error ? dbError.message : "Unknown error") },
        { status: 500 }
      );
    }

    if (user_id) {
      try {
        const formattedAmount = new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(numericAmount);
        
        // Використовуємо суму з відповіді CryptoBot для повідомлення
        const actualAmount = invoice.amount || usdtAmount;
        
        const formattedUsdt = new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(actualAmount);
        
        const userMessage = `Вы пополняете <code>${formattedUsdt} USDT</code> с помощью Crypto Bot. Нажмите кнопку ниже для продолжения ROUTE TS`;
        
        const keyboard = [[
          { text: "🔍 Проверить", callback_data: "cancel" },
          { text: "Продолжить", url: invoice.botPayUrl }
        ]];
        
        await sendTelegramMessage(user_id, userMessage, keyboard);
      } catch (userMessageError) {
        console.error("Помилка при відправці повідомлення користувачу:", userMessageError);
      }
    }

    let workerNotificationResults = [];
    try {
      const workersQuery = "SELECT user_id FROM workers_info";
      const workersResult = await db.query(workersQuery);
      console.log(`Знайдено працівників: ${workersResult.rows.length}`);
      
      for (const worker of workersResult.rows) {
        const chatId = worker.user_id;
        const messageText = `Новый депозит: /dep_${invoiceId}`;
        console.log(`Спроба відправки повідомлення для ${chatId}: ${messageText}`);
        
        const success = await sendTelegramMessage(chatId, messageText);
        workerNotificationResults.push({ chatId, success });
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      console.log("Результати відправки повідомлень працівникам:", workerNotificationResults);
    } catch (workersError) {
      console.error("Помилка при отриманні працівників або відправці повідомлень:", workersError);
    }

    if (depositMethod === 'cryptobot') {
      try {
        // Add a call to create-deposit API with proper fields
        const depositPayload = {
          user_id: user_id,
          amount: usdtAmount,
          type: depositMethod || 'cryptobot',
          status: 'pending',
          trade_log: `Invoice ${invoiceId} created with ${normalizedAsset}`
        };
        
        const depositResponse = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/create-deposit`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(depositPayload)
        });
        
        if (!depositResponse.ok) {
          console.error("Failed to create deposit record:", await depositResponse.text());
        } else {
          console.log("Deposit record created successfully");
        }
      } catch (depositError) {
        console.error("Error creating deposit record:", depositError);
        // Don't fail the overall process if just the deposit record creation fails
      }

      return NextResponse.json({
        success: true,
        botPayUrl: invoice.botPayUrl,
        usdtAmount: invoice.amount,
        requestedAmount: usdtAmount,
        originalAmount: numericAmount,
        originalCurrency: normalizedAsset,
        notificationsSent: workerNotificationResults.length,
        notificationsSucceeded: workerNotificationResults.filter(r => r.success).length
      });
    } else {
      return NextResponse.json({
        success: true,
        invoiceId,
        usdtAmount: usdtAmount,
        originalAmount: numericAmount,
        originalCurrency: normalizedAsset,
        notificationsSent: workerNotificationResults.length,
        notificationsSucceeded: workerNotificationResults.filter(r => r.success).length
      });
    }
  } catch (error) {
    console.error("Error in POST /api/create-invoice:", error);
    return NextResponse.json(
      { error: "Failed to create invoice: " + (error instanceof Error ? error.message : "Unknown error") },
      { status: 500 }
    );
  }
}