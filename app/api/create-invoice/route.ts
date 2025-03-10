import { NextResponse } from 'next/server';
import db from '../../../lib/db';
const CryptoBotAPI = require('crypto-bot-api');

const TOKEN = process.env.CRYPTOBOT_TOKEN || "328886:AAihIGqb5RXRpiTg7sDyl26lTvPneMZwP1P";
const client = new CryptoBotAPI(TOKEN);

// Список підтримуваних валют для CryptoBot
const SUPPORTED_CRYPTOBOT_FIAT = ['RUB', 'KZT', 'BYN'];
const SUPPORTED_CRYPTOBOT_CRYPTO = [
  'BTC',
  'ETH',
  'USDT',
  'TON',
  'USDC',
  'BNB',
  'SOL',
  'DOGE',
  'ADA',
  'TRX',
  'DOT',
  'LINK',
  'LTC',
  'UNI',
  'ETC',
  'APT',
  'FIL',
  'RENDER',
  'ATOM',
  'SUI',
  'OP',
  'GRT',
  'AAVE',
  'NOT',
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

    // Перевірка валідності валюти для CryptoBot
    if (depositMethod === 'cryptobot') {
      const isFiat = SUPPORTED_CRYPTOBOT_FIAT.includes(normalizedAsset);
      const isCrypto = SUPPORTED_CRYPTOBOT_CRYPTO.includes(normalizedAsset);

      if (!isFiat && !isCrypto) {
        console.log("Unsupported asset for CryptoBot:", normalizedAsset);
        return NextResponse.json(
          { error: `Unsupported asset for CryptoBot: ${normalizedAsset}` },
          { status: 400 }
        );
      }
    }

    let invoice: any;

    // Обробка залежно від методу депозиту
    if (depositMethod === 'cryptobot') {
      const isFiat = SUPPORTED_CRYPTOBOT_FIAT.includes(normalizedAsset);
      const invoiceParams: any = {
        amount: numericAmount,
      };

      // Для фіатних валют використовуємо параметр currency
      // Для криптовалют використовуємо параметр asset
      if (isFiat) {
        invoiceParams.currency = normalizedAsset;
      } else {
        invoiceParams.asset = normalizedAsset;
      }

      console.log("Calling CryptoBot API with params:", invoiceParams);
      invoice = await client.createInvoice(invoiceParams);
      console.log("CryptoBot API raw response:", JSON.stringify(invoice, null, 2));

      // Перевірка відповіді від CryptoBot - перевіряємо всі можливі URL поля
      if (!invoice || typeof invoice !== 'object') {
        throw new Error("Invalid response from CryptoBot: Empty or invalid response");
      }

      // CryptoBot може повертати URL в різних полях
      const paymentUrl = invoice.payUrl || invoice.botPayUrl || invoice.webAppPayUrl || invoice.miniAppPayUrl;
      
      if (!paymentUrl) {
        console.error("CryptoBot response missing payment URL:", invoice);
        throw new Error("Invalid response from CryptoBot: No payment URL found");
      }

      // Оновлюємо invoice.payUrl для сумісності
      invoice.payUrl = paymentUrl;
    } else {
      invoice = { invoiceId: Date.now(), asset: normalizedAsset };
      console.log("Invoice for external wallet:", invoice);
    }

    // Визначаємо invoice ID (перетворюємо в integer, оскільки id у таблиці integer)
    const invoiceId = invoice.invoiceId || invoice.id || Date.now();
    const invoiceIdInt = parseInt(invoiceId, 10); // Перетворюємо в integer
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
        botPayUrl: invoice.payUrl, // CryptoBot повертає payUrl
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