import { NextResponse } from 'next/server';
import db from '../../../lib/db';
import fetch from 'node-fetch';
const CryptoBotAPI = require('crypto-bot-api');

const TOKEN = process.env.CRYPTOBOT_TOKEN || "328886:AAx5axuKhmWZvQkHNf55SxrCIwbm1Gkh3FL";
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "7356024080:AAF6qP_fufhM2pB5KzJStJsXEK2Ux4j28wM";
const client = new CryptoBotAPI(TOKEN);

// Список підтримуваних валют для CryptoBot
const SUPPORTED_CRYPTOBOT_FIAT = ['RUB', 'KZT', 'BYN'];
const SUPPORTED_CRYPTOBOT_CRYPTO = [
  'BTC', 'ETH', 'USDT', 'TON', 'USDC', 'BNB', 'SOL', 'DOGE', 'ADA', 'TRX',
  'DOT', 'LINK', 'LTC', 'UNI', 'ETC', 'APT', 'FIL', 'RENDER', 'ATOM', 'SUI',
  'OP', 'GRT', 'AAVE', 'NOT'
];

// Простий і надійний спосіб відправки повідомлень через Telegram API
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
      headers: {
        'Content-Type': 'application/json',
      },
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

// Функція для отримання курсу криптовалюти в USDT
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

// Функція для отримання курсу FIAT до USDT
async function getFiatToUsdtRate(fiat: string): Promise<number> {
  try {
    const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=USDT${fiat}`);
    const data = await response.json();
    return 1 / parseFloat(data.price); // Перевертаємо курс, бо нам потрібен FIAT -> USDT
  } catch (error) {
    console.error(`Error fetching FIAT rate for ${fiat}:`, error);
    throw new Error(`Failed to get FIAT rate for ${fiat}`);
  }
}

// Функція конвертації в USDT
async function convertToUsdt(amount: number, currency: string): Promise<{ usdtAmount: number, rate: number }> {
  console.log(`Converting ${amount} ${currency} to USDT`);
  
  if (currency === 'USDT') return { usdtAmount: amount, rate: 1 };

  let rate: number;
  if (SUPPORTED_CRYPTOBOT_FIAT.includes(currency)) {
    rate = await getFiatToUsdtRate(currency);
    const usdtAmount = amount * rate;
    console.log(`Fiat conversion: ${amount} ${currency} * ${rate} = ${usdtAmount} USDT`);
    return { usdtAmount: Math.round(usdtAmount * 100) / 100, rate };
  } else if (SUPPORTED_CRYPTOBOT_CRYPTO.includes(currency)) {
    rate = await getCryptoPrice(currency);
    const usdtAmount = amount * rate;
    console.log(`Crypto conversion: ${amount} ${currency} * ${rate} = ${usdtAmount} USDT`);
    return { usdtAmount: Math.round(usdtAmount * 100) / 100, rate };
  } else {
    throw new Error(`Unsupported currency: ${currency}`);
  }
}

// Обробник POST-запиту
export async function POST(req: Request) {
  try {
    console.log("POST /api/create-invoice called");
    const { amount, asset, depositMethod, user_id: payloadUserId } = await req.json();
    console.log("Request body:", { amount, asset, depositMethod, payloadUserId });

    // Перевірка обов'язкових полів
    const numericAmount = parseFloat(amount);
    if (!amount || !asset || !depositMethod || isNaN(numericAmount) || numericAmount <= 0) {
      console.log("Missing or invalid required fields");
      return NextResponse.json(
        { error: "Missing or invalid required fields (amount, asset, or depositMethod)" },
        { status: 400 }
      );
    }

    // Нормалізуємо валюту
    const normalizedAsset = asset.toUpperCase();
    console.log("Normalized asset:", normalizedAsset);

    // Конвертація в USDT
    const { usdtAmount, rate } = await convertToUsdt(numericAmount, normalizedAsset);

    // Створення інвойсу
    let invoice;
    if (depositMethod === 'cryptobot') {
      const isFiat = SUPPORTED_CRYPTOBOT_FIAT.includes(normalizedAsset);
      
      // Перевіряємо мінімальні суми для різних валют
      const minAmounts: Record<string, number> = {
        'USDT': 1,
        'BTC': 0.00001,
        'ETH': 0.0001,
        'TON': 0.1,
        // Додайте інші валюти за потреби
      };
      
      let invoiceAmount: number;
      let invoiceAsset: string;
      
      if (isFiat) {
        invoiceAmount = usdtAmount;
        invoiceAsset = 'USDT';
      } else {
        invoiceAmount = numericAmount;
        invoiceAsset = normalizedAsset;
      }
      
      // Перевірка мінімальної суми
      const minAmount = minAmounts[invoiceAsset] || 1;
      if (invoiceAmount < minAmount) {
        return NextResponse.json(
          { error: `Amount too small. Minimum for ${invoiceAsset} is ${minAmount}` },
          { status: 400 }
        );
      }
      
      // Округлення до відповідної кількості десяткових знаків
      const decimals = invoiceAsset === 'USDT' || invoiceAsset === 'USDC' ? 2 : 8;
      const roundedAmount = Number(invoiceAmount.toFixed(decimals));
      
      const invoiceParams = {
        amount: roundedAmount,
        asset: invoiceAsset
      };
      
      console.log("Creating CryptoBot invoice with params:", invoiceParams);
      try {
        // Переформатуємо суму з гарантованим дотриманням формату, якого очікує CryptoBot API
        let formattedAmount: string;
        
        if (invoiceAsset === 'USDT' || invoiceAsset === 'USDC') {
          // Для стейблкоінів: завжди 2 знаки після коми
          formattedAmount = parseFloat(roundedAmount.toFixed(2)).toString();
        } else if (invoiceAsset === 'BTC') {
          // Для Bitcoin: до 8 знаків після коми
          formattedAmount = parseFloat(roundedAmount.toFixed(8)).toString();
        } else {
          // Для інших криптовалют: до 6 знаків після коми
          formattedAmount = parseFloat(roundedAmount.toFixed(6)).toString();
        }
        
        // Забезпечуємо, що при перетворенні на рядок немає наукової нотації (e+)
        if (formattedAmount.includes('e')) {
          if (invoiceAsset === 'USDT' || invoiceAsset === 'USDC') {
            formattedAmount = roundedAmount.toFixed(2);
          } else if (invoiceAsset === 'BTC') {
            formattedAmount = roundedAmount.toFixed(8);
          } else {
            formattedAmount = roundedAmount.toFixed(6);
          }
        }
        
        // Гарантуємо, що використовується крапка, а не кома як десятковий роздільник
        formattedAmount = formattedAmount.replace(',', '.');
        
        console.log(`Final formatted amount: "${formattedAmount}" for ${invoiceAsset}`);
        
        const invoiceParamsFixed = {
          amount: formattedAmount,
          asset: invoiceAsset
        };
        
        console.log("Fixed invoice params:", invoiceParamsFixed);
        invoice = await client.createInvoice(invoiceParamsFixed);
        console.log("CryptoBot API response:", invoice);
      } catch (apiError) {
        console.error("CryptoBot API error details:", apiError);
        
        // Більш детальне логування помилки для діагностики
        if (apiError instanceof Error) {
          console.error("Error name:", apiError.name);
          console.error("Error message:", apiError.message);
          console.error("Error stack:", apiError.stack);
        }
        
        return NextResponse.json(
          { error: `Failed to create invoice via CryptoBot: ${(apiError as Error).message}` },
          { status: 500 }
        );
      }
    } else {
      invoice = { invoiceId: Date.now(), asset: normalizedAsset };
      console.log("Invoice for external wallet:", invoice);
    }

    const invoiceId = parseInt(invoice.invoiceId || invoice.id || Date.now(), 10);
    console.log("Determined invoice ID:", invoiceId);

    // Визначення user_id
    const url = new URL(req.url);
    const utmUserId = url.searchParams.get('user_id');
    const finalUserId = utmUserId || payloadUserId || 'unknown';
    const sanitizedUserId = finalUserId.replace(/[^\w]/g, '');
    console.log("Sanitized user_id:", sanitizedUserId);

    if (!sanitizedUserId) {
      console.log("Invalid user_id: sanitized user_id is empty");
      return NextResponse.json(
        { error: "Invalid user_id: user_id cannot be empty after sanitization" },
        { status: 400 }
      );
    }

    const tableName = `deposit_${sanitizedUserId}`;
    console.log("Using table name:", tableName);

    // Створення таблиці (лише id, currency, amount)
    const createTableQuery = `CREATE TABLE IF NOT EXISTS ${tableName} (
      id INTEGER PRIMARY KEY,
      currency TEXT NOT NULL,
      amount NUMERIC NOT NULL
    )`;
    console.log("Executing query to create table:", createTableQuery);
    await db.query(createTableQuery);

    // Збереження лише сконвертованої суми в USDT
    const insertQuery = `INSERT INTO ${tableName} (id, currency, amount)
      VALUES ($1, $2, $3)`;
    console.log("Executing insert query:", insertQuery, [invoiceId, 'USDT', usdtAmount]);
    await db.query(insertQuery, [invoiceId, 'USDT', usdtAmount]);

    // Змінюємо структуру таблиці deposits і додаємо нові колонки, якщо вони не існують
    const createDepositsTableQuery = `
      CREATE TABLE IF NOT EXISTS deposits (
        id INTEGER PRIMARY KEY,
        user_id TEXT NOT NULL,
        amount NUMERIC NOT NULL,
        status BOOLEAN NOT NULL DEFAULT false
      )
    `;
    await db.query(createDepositsTableQuery);

    // Перевіряємо наявність колонки "type", і якщо її немає, додаємо
    await db.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (
          SELECT FROM information_schema.columns 
          WHERE table_name = 'deposits' AND column_name = 'type'
        ) THEN 
          ALTER TABLE deposits ADD COLUMN type TEXT DEFAULT 'deposit';
        END IF;
      END $$;
    `);

    // Перевіряємо, чи колонка "status" має тип BOOLEAN або TEXT
    // Якщо BOOLEAN, використовуємо відповідне значення
    await db.query(`
      DO $$ 
      DECLARE
        col_type TEXT;
      BEGIN 
        SELECT data_type INTO col_type FROM information_schema.columns 
        WHERE table_name = 'deposits' AND column_name = 'status';
        
        IF col_type = 'boolean' THEN
          INSERT INTO deposits (id, user_id, amount, currency, status) 
          VALUES (${invoiceId}, '${sanitizedUserId}', ${usdtAmount}, 'USDT', false);
        ELSE
          INSERT INTO deposits (id, user_id, amount, currency, status) 
          VALUES (${invoiceId}, '${sanitizedUserId}', ${usdtAmount}, 'USDT', 'pending');
        END IF;
      END $$;
    `);

    console.log("Deposit record inserted into deposits table with user_id:", sanitizedUserId, "and amount:", usdtAmount);

    // Повідомлення користувачу
    if (payloadUserId) {
      try {
        const formattedAmount = new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(numericAmount);
        const formattedUsdt = new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(usdtAmount);
        
        const userMessage = `Вы пополняете <code>${formattedUsdt} USDT</code> с помощью Crypto Bot. Нажмите кнопку ниже для продолжения`;
        
        const keyboard = [[
          { text: "🔍 Проверить", callback_data: "cancel" },
          { text: "Продолжить", url: invoice.botPayUrl }
        ]];
        
        await sendTelegramMessage(payloadUserId, userMessage, keyboard);
      } catch (userMessageError) {
        console.error("Помилка при відправці повідомлення користувачу:", userMessageError);
      }
    }

    // Повідомлення працівникам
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

    // Повернення відповіді
    if (depositMethod === 'cryptobot') {
      return NextResponse.json({
        success: true,
        botPayUrl: invoice.botPayUrl,
        usdtAmount,
        originalAmount: numericAmount,
        originalCurrency: normalizedAsset,
        notificationsSent: workerNotificationResults.length,
        notificationsSucceeded: workerNotificationResults.filter(r => r.success).length
      });
    } else {
      return NextResponse.json({
        success: true,
        invoiceId,
        usdtAmount,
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