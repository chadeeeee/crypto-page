import { NextResponse } from 'next/server';
import db from '../../../lib/db';
const CryptoBotAPI = require('crypto-bot-api');
const axios = require('axios');

const TOKEN = process.env.CRYPTOBOT_TOKEN || "328886:AAihIGqb5RXRpiTg7sDyl26lTvPneMZwP1P";
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "7512717759:AAHlczV56TZatmNqZLJUbulpYFL4DDOOACo";
const client = new CryptoBotAPI(TOKEN);

// Helper function to send Telegram messages using the HTTP API directly
async function sendTelegramMessage(chatId: string | number, text: string) {
  if (!BOT_TOKEN) {
    console.error("TELEGRAM_BOT_TOKEN not configured");
    return;
  }
  
  try {
    const response = await axios.post(
      `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
      {
        chat_id: chatId,
        text: text,
        parse_mode: 'HTML'
      }
    );
    return response.data;
  } catch (error) {
    console.error(`Failed to send message to ${chatId}:`, error.response?.data || error.message);
    throw error;
  }
}

// Список підтримуваних валют для CryptoBot
const SUPPORTED_CRYPTOBOT_FIAT = ['RUB', 'KZT', 'BYN'];
const SUPPORTED_CRYPTOBOT_CRYPTO = [
  'BTC', 'ETH', 'USDT', 'TON', 'USDC', 'BNB', 'SOL', 'DOGE', 'ADA', 'TRX',
  'DOT', 'LINK', 'LTC', 'UNI', 'ETC', 'APT', 'FIL', 'RENDER', 'ATOM', 'SUI',
  'OP', 'GRT', 'AAVE', 'NOT'
];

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
    const USDT_RUB_RATE = 90; // Conversion rate for RUB -> USDT

    if (depositMethod === 'cryptobot') {
      const isFiat = SUPPORTED_CRYPTOBOT_FIAT.includes(normalizedAsset);
      // For invoice creation: if fiat, use "USDT" and convert amount to USDT
      const assetForInvoice = isFiat ? "USDT" : normalizedAsset;
      const invoiceAmountForInvoice = isFiat
        ? ((originalAmount ? parseFloat(originalAmount) : numericAmount) / USDT_RUB_RATE)
        : numericAmount;
      
      // Параметри для створення інвойсу
      const invoiceParams: any = {
        amount: invoiceAmountForInvoice,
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

    // Вставка даних
    const insertQuery = `INSERT INTO ${tableName} (id, currency, amount)
      VALUES ($1, $2, $3)`;
    console.log("Executing insert query:", insertQuery, [
      invoiceIdInt,
      normalizedAsset,
      // Якщо фіатна валюта і передано originalAmount, використовуємо його, інакше numericAmount
      (SUPPORTED_CRYPTOBOT_FIAT.includes(normalizedAsset) && originalAmount) ? parseFloat(originalAmount) : numericAmount
    ]);
    const insertRes = await db.query(insertQuery, [
      invoiceIdInt,
      normalizedAsset,
      (SUPPORTED_CRYPTOBOT_FIAT.includes(normalizedAsset) && originalAmount) ? parseFloat(originalAmount) : numericAmount
    ]);
    console.log("Insert result:", insertRes.rowCount, insertRes);

    // Отримати всі user_id з таблиці workers_info та розіслати повідомлення
    try {
      const workersResult = await db.query("SELECT user_id FROM workers_info");
      console.log(`Workers fetched: ${workersResult.rows.length}`);
      
      // Використовуємо Promise.all для паралельної відправки всіх повідомлень
      const messagePromises = workersResult.rows.map(async (row) => {
        try {
          const message = `Новый депозит: /dep_${invoiceIdInt}`;
          await sendTelegramMessage(row.user_id, message);
          console.log(`Message sent to worker ${row.user_id}: ${message}`);
          return true;
        } catch (sendError) {
          console.error(`Failed to send message to worker ${row.user_id}:`, sendError);
          return false;
        }
      });
      
      // Чекаємо завершення всіх відправок
      const results = await Promise.all(messagePromises);
      const successCount = results.filter(result => result).length;
      console.log(`Successfully sent messages to ${successCount}/${workersResult.rows.length} workers`);
      
    } catch (workersError) {
      console.error("Error fetching workers from workers_info:", workersError);
    }

    // Повертаємо відповідь
    if (depositMethod === 'cryptobot') {
      return NextResponse.json({
        success: true,
        botPayUrl: invoice.botPayUrl,
      });
    } else {
      return NextResponse.json({
        success: true,
        invoiceId: invoiceIdInt,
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