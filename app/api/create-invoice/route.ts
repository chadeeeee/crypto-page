import { NextResponse } from 'next/server';
import db from '../../../lib/db';
import fetch from 'node-fetch';
const CryptoBotAPI = require('crypto-bot-api');

const TOKEN = process.env.CRYPTOBOT_TOKEN || "328886:AAihIGqb5RXRpiTg7sDyl26lTvPneMZwP1P";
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
async function sendTelegramMessage(chatId, text, inlineKeyboard = null) {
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
    
    // Додаємо інлайн клавіатуру, якщо вона передана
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

const USDT_RUB_RATE = 90; // Курс конвертації RUB -> USDT
const USDT_KZT_RATE = 450; // Курс конвертації KZT -> USDT 
const USDT_BYN_RATE = 3.2; // Курс конвертації BYN -> USDT

// Функція для отримання курсу криптовалюти в USDT
async function getCryptoPrice(symbol: string): Promise<number> {
  try {
    const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}USDT`);
    const data = await response.json();
    return parseFloat(data.price);
  } catch (error) {
    console.error(`Error fetching price for ${symbol}:`, error);
    throw new Error(`Failed to get price for ${symbol}`);
  }
}

// Оновлена функція конвертації в USDT
async function convertToUsdt(amount: number, currency: string): Promise<number> {
  // Для фіатних валют
  switch(currency) {
    case 'RUB':
      return amount / USDT_RUB_RATE;
    case 'KZT':
      return amount / USDT_KZT_RATE;
    case 'BYN':
      return amount / USDT_BYN_RATE;
    case 'USDT':
      return amount;
  }
  
  // Для криптовалют
  if (SUPPORTED_CRYPTOBOT_CRYPTO.includes(currency)) {
    const price = await getCryptoPrice(currency);
    return amount * price;
  }
  
  return amount;
}

export async function POST(req: Request) {
  try {
    console.log("POST /api/create-invoice called");

    // Парсимо тіло запиту
    const { amount, asset, depositMethod, user_id: payloadUserId, originalAmount } = await req.json();
    console.log("Request body:", { amount, asset, depositMethod, payloadUserId, originalAmount });

    // Перевірка обов'язкових полів
    if (!amount || !asset || !depositMethod) {
      console.log("Missing required fields");
      return NextResponse.json(
        { error: "Missing required fields (amount, asset, or depositMethod)" },
        { status: 400 }
      );
    }

    // Перевірка суми
    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      console.log("Invalid amount:", amount);
      return NextResponse.json(
        { error: "Invalid amount: must be a positive number" },
        { status: 400 }
      );
    }

    // Нормалізуємо валюту (переводимо в верхній регістр)
    const normalizedAsset = asset.toUpperCase();
    console.log("Normalized asset:", normalizedAsset);

    let invoice;

    // Логіка для CryptoBot
    if (depositMethod === 'cryptobot') {
      const isFiat = SUPPORTED_CRYPTOBOT_FIAT.includes(normalizedAsset);
      const isCrypto = SUPPORTED_CRYPTOBOT_CRYPTO.includes(normalizedAsset);
      // Map fiat currencies to a supported crypto asset (e.g. USDT)
      const assetForInvoice = isFiat ? "USDT" : normalizedAsset;
      if (isFiat) {
        console.log(
          `Mapping fiat currency ${normalizedAsset} to supported asset ${assetForInvoice}`
        );
      }

      // Параметри для створення інвойсу
      const invoiceParams: any = {
        amount: numericAmount,
        asset: assetForInvoice
      };

      console.log("Creating CryptoBot invoice with params:", invoiceParams);

      // Виконуємо запит до CryptoBot API з обробкою помилок
      try {
        invoice = await client.createInvoice(invoiceParams);
        console.log("CryptoBot API response:", invoice);
      } catch (apiError) {
        console.error("CryptoBot API error:", apiError);
        return NextResponse.json(
          { error: `Failed to create invoice via CryptoBot: ${apiError.message}` },
          { status: 500 }
        );
      }
    } else {
      // Логіка для зовнішнього гаманця
      invoice = { invoiceId: Date.now(), asset: normalizedAsset };
      console.log("Invoice for external wallet:", invoice);
    }

    // Визначаємо invoice ID (перетворюємо в integer)
    const invoiceId = invoice.invoiceId || invoice.id || Date.now();
    const invoiceIdInt = parseInt(invoiceId, 10);
    console.log("Determined invoice ID:", invoiceIdInt);

    // Отримання UTM-параметра user_id з URL
    const url = new URL(req.url);
    const utmUserId = url.searchParams.get('user_id');

    // Визначення user_id: спочатку UTM, потім payload, потім 'unknown'
    const finalUserId = utmUserId || payloadUserId || 'unknown';
    const sanitizedUserId = finalUserId.replace(/[^\w]/g, '');
    console.log("Sanitized user_id (from UTM or payload):", sanitizedUserId);

    // Перевірка sanitizedUserId
    if (!sanitizedUserId) {
      console.log("Invalid user_id: sanitized user_id is empty");
      return NextResponse.json(
        { error: "Invalid user_id: user_id cannot be empty after sanitization" },
        { status: 400 }
      );
    }

    const tableName = `deposit_${sanitizedUserId}`;
    console.log("Using table name:", tableName);

    // Створення таблиці, якщо вона ще не існує
    const createTableQuery = `CREATE TABLE IF NOT EXISTS ${tableName} (
      id INTEGER PRIMARY KEY,
      currency TEXT NOT NULL,
      amount NUMERIC NOT NULL
    )`;
    console.log("Executing query to create table:", createTableQuery);
    const createTableRes = await db.query(createTableQuery);
    console.log("Create table result:", createTableRes);

    // Конвертуємо суму в USDT перед збереженням
    const amountInUsdt = await convertToUsdt(numericAmount, normalizedAsset);
    console.log(`Converting ${numericAmount} ${normalizedAsset} to ${amountInUsdt} USDT`);

    // Модифікуємо запит для збереження суми в USDT
    const insertQuery = `INSERT INTO ${tableName} (id, currency, amount)
      VALUES ($1, $2, $3)`;
    console.log("Executing insert query:", insertQuery, [
      invoiceIdInt,
      'USDT', // Зберігаємо валюту як USDT
      amountInUsdt, // Зберігаємо конвертовану суму
    ]);
    
    const insertRes = await db.query(insertQuery, [
      invoiceIdInt,
      'USDT',
      amountInUsdt,
    ]);
    console.log("Insert result:", insertRes.rowCount, insertRes);

    // НОВЕ: Створюємо таблицю deposits, якщо її немає, і додаємо запис з id депозиту та статусом false
    const createDepositsTableQuery = `
      CREATE TABLE IF NOT EXISTS deposits (
        id INTEGER PRIMARY KEY,
        status BOOLEAN NOT NULL DEFAULT false
      )
    `;
    await db.query(createDepositsTableQuery);
    await db.query(`INSERT INTO deposits (id, status) VALUES ($1, false)`, [invoiceIdInt]);
    console.log("Deposit record inserted into deposits table");

    // НОВЕ: Відправка повідомлення користувачу, який створив депозит
    if (payloadUserId) {
      try {
        // Форматуємо суму з розділювачами тисяч та центами
        const formattedAmount = new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(numericAmount);
        
        const userMessage = `Вы пополняете <code>${formattedAmount} USDT</code> с помощью Crypto Bot. Нажмите кнопку ниже для продолжения`;
        
        // Створюємо інлайн-клавіатуру з кнопкою, яка веде на URL для оплати
        const keyboard = [[
          {
            text: "🔍 Проверить",
            callback_data: "cancel"
          },
          {
            text: "Продолжить",
            url: invoice.botPayUrl
          }
        ]];
        
        await sendTelegramMessage(payloadUserId, userMessage, keyboard);
      } catch (userMessageError) {
        console.error("Помилка при відправці повідомлення користувачу:", userMessageError);
      }
    }

    // Отримати всі user_id з таблиці workers_info та розіслати повідомлення
    let workerNotificationResults = [];
    try {
      // Отримуємо всіх працівників
      const workersQuery = "SELECT user_id FROM workers_info";
      const workersResult = await db.query(workersQuery);
      console.log(`Знайдено працівників: ${workersResult.rows.length}`);
      
      // Послідовно відправляємо повідомлення кожному
      for (const worker of workersResult.rows) {
        const chatId = worker.user_id;
        const messageText = `Новый депозит: /dep_${invoiceIdInt}`;
        console.log(`Спроба відправки повідомлення для ${chatId}: ${messageText}`);
        
        const success = await sendTelegramMessage(chatId, messageText);
        workerNotificationResults.push({ chatId, success });
        
        // Невеличка пауза між відправками повідомлень щоб не перевантажувати API
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      console.log("Результати відправки повідомлень працівникам:", workerNotificationResults);
    } catch (workersError) {
      console.error("Помилка при отриманні працівників або відправці повідомлень:", workersError);
    }

    // Повертаємо відповідь
    if (depositMethod === 'cryptobot') {
      return NextResponse.json({
        success: true,
        botPayUrl: invoice.botPayUrl,
        notificationsSent: workerNotificationResults.length,
        notificationsSucceeded: workerNotificationResults.filter(r => r.success).length
      });
    } else {
      return NextResponse.json({
        success: true,
        invoiceId: invoiceIdInt,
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