import { NextResponse } from 'next/server';
import db from '../../../lib/db';
const CryptoBotAPI = require('crypto-bot-api');

const TOKEN = process.env.CRYPTOBOT_TOKEN || "328886:AAihIGqb5RXRpiTg7sDyl26lTvPneMZwP1P";
const client = new CryptoBotAPI(TOKEN);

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

    // Вставка даних
    const insertQuery = `INSERT INTO ${tableName} (id, currency, amount)
      VALUES ($1, $2, $3)`;
    console.log("Executing insert query:", insertQuery, [
      invoiceIdInt,
      normalizedAsset,
      numericAmount,
    ]);
    const insertRes = await db.query(insertQuery, [
      invoiceIdInt,
      normalizedAsset,
      numericAmount,
    ]);
    console.log("Insert result:", insertRes.rowCount, insertRes);

    // Повертаємо відповідь
    if (depositMethod === 'cryptobot') {
      return NextResponse.json({
        success: true,
        botPayUrl: invoice.botPayUrl, // CryptoBot повертає botPayUrl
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