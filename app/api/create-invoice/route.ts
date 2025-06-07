import { NextResponse } from 'next/server';
import db from '../../../lib/db';
// import fetch from 'node-fetch'; // Removed dependency, use global fetch
const CryptoBotAPI = require('crypto-bot-api');

const TOKEN = process.env.CRYPTOBOT_TOKEN || "328886:AAx5axuKhmWZvQkHNf55SxrCIwbm1Gkh3FL";
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "7755698921:AAES7V3PZNa2Z9u-Z09uvmdDtxqcNDagZMg";
const client = new CryptoBotAPI(TOKEN);

const SUPPORTED_CRYPTOBOT_FIAT = ['RUB', 'KZT', 'BYN', 'USD'];
const SUPPORTED_CRYPTOBOT_CRYPTO = [
  'BTC', 'ETH', 'USDT', 'TON', 'USDC', 'BNB', 'SOL', 'DOGE', 'ADA', 'TRX',
  'DOT', 'LINK', 'LTC', 'UNI', 'ETC', 'APT', 'FIL', 'RENDER', 'ATOM',
  'OP', 'GRT', 'AAVE', 'NOT'
];

// Резервний курс для RUB -> USDT та USD -> USDT
const FALLBACK_RUB_TO_USDT_RATE = 0.010; // 1 RUB = 0.01
const FALLBACK_USD_TO_USDT_RATE = 1; // 1 USD ≈ 1 USDT (оновіть за поточним курсом)

// Додаємо резервні ціни для популярних криптовалют
const FALLBACK_CRYPTO_PRICES: { [key: string]: number } = {
  'BTC': 62000,
  'ETH': 3000,
  'USDT': 1,
  'TON': 5.5,
  'USDC': 1,
  'BNB': 550,
  'SOL': 150,
  'DOGE': 0.14,
  'ADA': 0.45,
  'TRX': 0.12,
  'DOT': 6.6,
  'LINK': 15.8,
  'LTC': 82,
  'UNI': 10,
  'ETC': 24,
  'APT': 8.5,
  'FIL': 5.5,
  'RENDER': 7.75,
  'ATOM': 9.1,
  'OP': 2.8,
  'GRT': 0.25,
  'AAVE': 93,
  'NOT': 1
};

// Додайте резервні курси для фіатних валют
const FALLBACK_FIAT_RATES: { [key: string]: number } = {
  KZT: 0.0022,  // приблизно 450 KZT за 1 USD
  BYN: 0.31,    // приблизно 3.2 BYN за 1 USD
  RUB: 0.011,   // приблизно 90 RUB за 1 USD
};

const mainBalanceCurrencies = ['USDT', 'RUB', 'KZT', 'BYN'];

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
    
    try {
      const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}USDT`);
      const data = await response.json();
      
      if (data && data.price && !isNaN(parseFloat(data.price))) {
        console.log(`Отримано ціну ${symbol} з Binance API: ${data.price}`);
        return parseFloat(data.price);
      }
      
      console.warn(`Binance API повернув неправильні дані для ${symbol}: `, data);
      // Переходимо до резервної ціни
    } catch (apiError) {
      console.error(`Помилка при запиті до Binance API для ${symbol}:`, apiError);
      // Переходимо до резервної ціни
    }
    
    // Використовуємо резервну ціну, якщо API виклик не вдався
    if (FALLBACK_CRYPTO_PRICES[symbol]) {
      console.warn(`Використовую резервну ціну для ${symbol}: ${FALLBACK_CRYPTO_PRICES[symbol]}`);
      return FALLBACK_CRYPTO_PRICES[symbol];
    }
    
    throw new Error(`Не вдалося отримати ціну для ${symbol} і немає резервної ціни`);
  } catch (error) {
    console.error(`Помилка отримання ціни для ${symbol}:`, error);
    throw new Error(`Failed to get price for ${symbol}`);
  }
}

async function getFiatRate(currency: string): Promise<number> {
  try {
    // For fiat currencies, we should get the rate directly from Binance using the currency pair
    if (SUPPORTED_CRYPTOBOT_FIAT.includes(currency)) {
      try {
        // Use the correct symbol format: RUBUSDT, KZTUSDT, etc.
        const symbol = `${currency}USDT`;
        const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`);
        const data = await response.json() as { price?: string };
        
        if (data && data.price && !isNaN(parseFloat(data.price))) {
          console.log(`Rate for ${currency} from Binance: ${data.price} USDT per 1 ${currency}`);
          return parseFloat(data.price);
        }
        // If we couldn't get a valid rate, fall back to the fallback rates
      } catch (apiError) {
        console.error(`Error fetching rate for ${currency} from Binance:`, apiError);
        // Fall back to fallback rates
      }
    }
    
    // Use fallback rates if API fails or currency is not supported
    if (FALLBACK_FIAT_RATES[currency]) {
      console.log(`Using fallback rate for ${currency}: ${FALLBACK_FIAT_RATES[currency]}`);
      return FALLBACK_FIAT_RATES[currency];
    }
    
    // If no rate is found, throw an error
    throw new Error(`Rate for ${currency} not found`);
    
  } catch (error) {
    // If any error occurs but we have a fallback, use it
    if (FALLBACK_FIAT_RATES[currency]) {
      console.log(`Error getting rate from API, using fallback for ${currency}: ${FALLBACK_FIAT_RATES[currency]}`);
      return FALLBACK_FIAT_RATES[currency];
    }
    
    // Otherwise propagate the error
    throw error;
  }
}

async function convertToUsdt(amount: number, currency: string): Promise<{ usdtAmount: number, rate: number }> {
  console.log(`Converting ${amount} ${currency} to USDT`);
  
  if (currency === 'USDT') return { usdtAmount: amount, rate: 1 };

  let rate: number;
  if (SUPPORTED_CRYPTOBOT_FIAT.includes(currency)) {
    rate = await getFiatRate(currency);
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
      // Получение минимальной суммы депозита из настроек
      const settings = await db.query(`SELECT minimal_deposit FROM bot_trade_settings LIMIT 1`);
      const minimalDepositUsdt = settings.rows.length > 0 ? Number(settings.rows[0].minimal_deposit) : 1;
      
      // Конвертация минимальной суммы из USDT в RUB
      const rubRate = await getFiatRate('RUB');
      const minimalDepositRub = minimalDepositUsdt;
      console.log(`[DEPOSIT CHECK] Minimal deposit converted to RUB: ${minimalDepositRub} RUB`);
      
      // Проверяем сумму в рублях, если валюта RUB
      if (normalizedAsset === 'RUB') {
        console.log(`[DEPOSIT CHECK] Checking RUB amount: ${validAmount} RUB vs minimum ${minimalDepositRub} RUB`);
        
        if (validAmount < minimalDepositRub) {
          console.log(`[DEPOSIT CHECK] Amount ${validAmount} RUB is BELOW minimum ${minimalDepositRub} RUB`);
          return NextResponse.json(
            { error: `Минимальная сумма депозита: ${minimalDepositRub.toFixed(2)} RUB` },
            { status: 400 }
          );
        } else {
          console.log(`[DEPOSIT CHECK] Amount ${validAmount} RUB is OK (>= minimum ${minimalDepositRub} RUB)`);
        }
      } else {
        // Для других валют проверяем USDT как раньше
        console.log(`[DEPOSIT CHECK] Minimal deposit from DB: ${minimalDepositUsdt} USDT`);
        console.log(`[DEPOSIT CHECK] Amount to check (converted): ${usdtAmount} USDT`);
        
        if (usdtAmount < minimalDepositUsdt) {
          console.log(`[DEPOSIT CHECK] Amount ${usdtAmount} USDT is BELOW minimum ${minimalDepositUsdt} USDT`);
          return NextResponse.json(
            { error: `Минимальная сумма депозита: ${minimalDepositRub.toFixed(2)} RUB` },
            { status: 400 }
          );
        } else {
          console.log(`[DEPOSIT CHECK] Amount ${usdtAmount} USDT is OK (>= minimum ${minimalDepositUsdt} USDT)`);
        }
      }

      const formattedAmount = usdtAmount.toFixed(2);
      console.log("[DEPOSIT CHECK] Invoice params type check:", {
        amount: formattedAmount,
        amountType: typeof formattedAmount,
        rawUsdtAmount: usdtAmount
      });

      const invoiceParams = {
        amount: formattedAmount,
        asset: 'USDT',
        accepts: ['USDT']
      };

      console.log("Creating CryptoBot invoice with params:", invoiceParams);
      try {
        invoice = await client.createInvoice(invoiceParams);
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
      const tableName = `deposit_${sanitizedUserId}`;
      console.log("Using table name:", tableName);

      const createTableQuery = `CREATE TABLE IF NOT EXISTS ${tableName} (
        id INTEGER PRIMARY KEY,
        currency TEXT NOT NULL,
        amount NUMERIC NOT NULL
      )`;
      await db.query(createTableQuery);

      const insertQuery = `INSERT INTO ${tableName} (id, currency, amount)
        VALUES ($1, $2, $3)`;
      await db.query(insertQuery, [invoiceId, normalizedAsset, validAmount]);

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

      await db.query(`
        INSERT INTO deposits (user_id, amount, type, status, currency, original_currency, original_amount) 
        VALUES ('${sanitizedUserId}', ${usdtAmount}, 'deposit', 'pending', '${normalizedAsset}', '${normalizedAsset}', ${validAmount})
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
        // Форматуємо початкову суму
        const formattedOriginal = new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(numericAmount);
        
        // Отримуємо суму з CryptoBot
        const actualAmount = invoice.amount || usdtAmount;
        
        // Форматуємо фактичну суму
        const formattedActual = new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(actualAmount);
        
        // Формуємо повідомлення
        let userMessage;
        if (normalizedAsset !== 'USDT') {
          userMessage = `Вы пополняете <code>${formattedOriginal} ${normalizedAsset}</code> с помощью Crypto Bot. Нажмите кнопку ниже для продолжения`;
        } else {
          userMessage = `Вы пополняете <code>${formattedActual} USDT</code> с помощью Crypto Bot. Нажмите кнопку ниже для продолжения`;
        }
        
        // Відправка повідомлення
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
        const messageText = `🕸 <b>оформил депозит: /dep_${invoiceId}</b>`;
        const success = await sendTelegramMessage(chatId, messageText);
        workerNotificationResults.push({ chatId, success });
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    } catch (workersError) {
      console.error("Помилка при отриманні працівників або відправці повідомлень:", workersError);
    }

    if (depositMethod === 'cryptobot') {
      try {
        const depositPayload = {
          user_id: user_id,
          amount: usdtAmount,
          type: depositMethod || 'cryptobot',
          status: 'pending',
          trade_log: `Invoice ${invoiceId} created with ${normalizedAsset}`,
          original_currency: normalizedAsset,
          original_amount: validAmount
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
        }
      } catch (depositError) {
        console.error("Error creating deposit record:", depositError);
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
