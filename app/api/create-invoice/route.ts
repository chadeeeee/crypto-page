import { NextResponse } from 'next/server';
import db from '../../../lib/db';
import fetch from 'node-fetch';
import { Pool } from 'pg';
const CryptoBotAPI = require('crypto-bot-api');

const TOKEN = process.env.CRYPTOBOT_TOKEN || "328886:AAx5axuKhmWZvQkHNf55SxrCIwbm1Gkh3FL";
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "7512717759:AAHEU47Q_mlQqA7Z4phVHaOGIyz16Z4Bfc4";
const client = new CryptoBotAPI(TOKEN);

const SUPPORTED_CRYPTOBOT_FIAT = ['RUB', 'KZT', 'BYN', 'USD'];
const SUPPORTED_CRYPTOBOT_CRYPTO = [
  'BTC', 'ETH', 'USDT', 'TON', 'USDC', 'BNB', 'SOL', 'DOGE', 'ADA', 'TRX',
  'DOT', 'LINK', 'LTC', 'UNI', 'ETC', 'APT', 'FIL', 'RENDER', 'ATOM', 'SUI',
  'OP', 'GRT', 'AAVE', 'NOT'
];

// Резервний курс для RUB -> USDT та USD -> USDT
const FALLBACK_RUB_TO_USDT_RATE = 0.010; // 1 RUB = 0.01
const FALLBACK_USD_TO_USDT_RATE = 1; // 1 USD ≈ 1 USDT (оновіть за поточним курсом)

// Додаємо резервні ціни для популярних криптовалют
const FALLBACK_CRYPTO_PRICES = {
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
  'SUI': 1.43,
  'OP': 2.8,
  'GRT': 0.25,
  'AAVE': 93,
  'NOT': 1
};

// Підключення до БД
const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

// Функція для отримання актуальних цін криптовалют
async function getCryptoPrices() {
  try {
    // Використовуємо Binance API для отримання актуальних цін
    const response = await fetch('https://api.binance.com/api/v3/ticker/price', {
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      }
    });
    
    if (!response.ok) {
      throw new Error(`Binance API responded with status: ${response.status}`);
    }
    
    const data = await response.json();
    
    // Обробляємо отримані дані
    const prices: Record<string, number> = { ...FALLBACK_CRYPTO_PRICES };
    
    // Оновлюємо ціни з API
    data.forEach((item: { symbol: string; price: string }) => {
      // Витягуємо тикер криптовалюти з символу (наприклад, з BTCUSDT отримуємо BTC)
      const match = item.symbol.match(/^([A-Z]+)USDT$/);
      if (match && match[1] && prices[match[1]] !== undefined) {
        prices[match[1]] = parseFloat(item.price);
      }
    });
    
    // Для стейблкоінів завжди використовуємо 1
    prices['USDT'] = 1;
    prices['USDC'] = 1;
    
    console.log('Отримано актуальні ціни криптовалют:', prices);
    return prices;
  } catch (error) {
    console.error('Помилка отримання цін криптовалют з API:', error);
    // Повертаємо запасні ціни у разі помилки
    return FALLBACK_CRYPTO_PRICES;
  }
}

// Створення кешу для зберігання цін з часом життя
const priceCache = {
  prices: null as Record<string, number> | null,
  lastUpdated: 0,
  TTL: 60 * 1000 // 60 секунд (1 хвилина)
};

// Функція для отримання цін з кешем
async function getPricesWithCache() {
  const now = Date.now();
  
  // Якщо кеш порожній або застарів, оновлюємо його
  if (!priceCache.prices || now - priceCache.lastUpdated > priceCache.TTL) {
    console.log('Оновлення кешу цін криптовалют...');
    priceCache.prices = await getCryptoPrices();
    priceCache.lastUpdated = now;
  } else {
    console.log('Використання кешованих цін криптовалют');
  }
  
  return priceCache.prices;
}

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

async function getFiatToUsdtRate(fiat: string): Promise<number> {
  try {
    const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=USDT${fiat}`);
    const data = await response.json();
    if (!data.price) throw new Error('Invalid FIAT price data');
    return 1 / parseFloat(data.price); // Перевертаємо курс, бо нам потрібен FIAT -> USDT
  } catch (error) {
    console.error(`Error fetching FIAT rate for ${fiat}:`, error);
    // Використовуємо резервний курс
    if (fiat === 'RUB') return FALLBACK_RUB_TO_USDT_RATE; // 1 RUB = 0.010 USDT
    if (fiat === 'USD') return FALLBACK_USD_TO_USDT_RATE; // 1 USD = 1 USDT
    throw new Error(`Failed to get FIAT rate for ${fiat}`);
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

    // Отримання актуальних цін криптовалют
    const cryptoPrices = await getPricesWithCache();
    
    // Отримання ціни обраної криптовалюти
    const cryptoPrice = cryptoPrices[normalizedAsset] || FALLBACK_CRYPTO_PRICES[normalizedAsset] || 1;
    console.log(`Ціна ${normalizedAsset}: ${cryptoPrice} USD`);
    
    // Розрахунок кількості криптовалюти
    const amount_crypto = parseFloat(amount) / cryptoPrice;
    const rounded_amount = Math.round(amount_crypto * 1000000) / 1000000; // Округлення до 6 знаків після коми
    
    let invoice;
    if (depositMethod === 'cryptobot') {
      const minAmount = 1; // Залишаємо 1 USDT як мінімальну суму
      if (rounded_amount < minAmount) {
        console.log(`Amount ${rounded_amount} USDT is below minimum ${minAmount} USDT`);
        return NextResponse.json(
          { error: `Minimum amount is ${minAmount} USDT. Your amount (${rounded_amount} USDT) is too low.` },
          { status: 400 }
        );
      }

      const formattedAmount = rounded_amount.toString();
      console.log("Invoice params type check:", {
        amount: formattedAmount,
        amountType: typeof formattedAmount,
        rawUsdtAmount: rounded_amount
      });

      const invoiceParams = {
        amount: rounded_amount, // Передаємо як число для CryptoBot
        asset: 'USDT',
        accepts: ['USDT']
      };

      console.log("Creating CryptoBot invoice with params:", invoiceParams);
      try {
        invoice = await client.createInvoice(invoiceParams);
        console.log("CryptoBot full response:", JSON.stringify(invoice, null, 2));
        console.log("Requested amount:", rounded_amount, "Invoice amount:", invoice.amount);
        if (!invoice || !invoice.botPayUrl) {
          throw new Error('Invalid invoice response from CryptoBot');
        }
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
      await db.query(insertQuery, [invoiceId, 'USDT', rounded_amount]);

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
        INSERT INTO deposits (user_id, amount, type, status, currency) 
        VALUES ('${sanitizedUserId}', ${rounded_amount}, 'deposit', 'pending', 'USDT')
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
        const actualAmount = invoice.amount || rounded_amount;
        
        // Форматуємо фактичну суму
        const formattedActual = new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(actualAmount);
        
        // Формуємо повідомлення
        let userMessage;
        if (Math.abs(numericAmount - actualAmount) >= 1) {
          userMessage = `Вы пополняете <code>${formattedActual} USDT</code> с помощью Crypto Bot. Нажмите кнопку ниже для продолжения`;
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
          amount: rounded_amount,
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
        }
      } catch (depositError) {
        console.error("Error creating deposit record:", depositError);
      }

      return NextResponse.json({
        success: true,
        botPayUrl: invoice.botPayUrl,
        usdtAmount: invoice.amount,
        requestedAmount: rounded_amount,
        originalAmount: numericAmount,
        originalCurrency: normalizedAsset,
        notificationsSent: workerNotificationResults.length,
        notificationsSucceeded: workerNotificationResults.filter(r => r.success).length
      });
    } else {
      return NextResponse.json({
        success: true,
        invoiceId,
        usdtAmount: rounded_amount,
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