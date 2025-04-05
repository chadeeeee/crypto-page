import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

export const dynamic = 'force-dynamic'; // Вказуємо Next.js, що маршрут динамічний

// Конфігурація підключення до БД
const pool = new Pool({
  user: process.env.DB_USER || "btsetrade",
  password: process.env.DB_PASSWORD || "btsetrade",
  host: process.env.DB_HOST || "78.27.236.56",
  port: parseInt(process.env.DB_PORT || "5433"),
  database: process.env.DB_NAME || "btsetrade",
  max: 20, // Максимальна кількість клієнтів у пулі
  idleTimeoutMillis: 30000, // Час простою перед закриттям клієнта
  connectionTimeoutMillis: 2000, // Збільшимо час очікування підключення для Vercel
});

pool.on('error', (err, client) => {
  console.error('Неочікувана помилка на неактивному клієнті пулу', err);
  // Можна додати логіку для обробки помилки, наприклад, перезапуск процесу
});

// Курси валют до USDT (для конвертації)
const currencyRates: Record<string, number> = {
  rub: 0.011,     // 1 RUB = 0.011 USDT
  eur: 1.08,      // 1 EUR = 1.08 USDT
  usdt: 1.0,      // 1 USDT = 1 USDT
  btc: 66000,     // 1 BTC = 66000 USDT
  eth: 3070,      // 1 ETH = 3070 USDT
  ton: 6.5,       // 1 TON = 6.5 USDT
  usdc: 1.0,      // 1 USDC = 1 USDT
  usd: 1.0,       // 1 USD = 1 USDT
  // Додайте інші валюти, які вам потрібні
};

// Функція для отримання курсу валюти до USDT
function getRateToUsdt(currency: string): number {
  const lowerCaseCurrency = currency.toLowerCase();
  return currencyRates[lowerCaseCurrency] || 1.0; // За замовчуванням 1:1, якщо курс не знайдено
}

// Функція для отримання цін з Binance
async function getPrice(symbol: string): Promise<number> {
  if (symbol === 'USDT') return 1; // USDT дорівнює самому собі
  const fetchSymbol = `${symbol}USDT`;
  try {
    // Збільшуємо таймаут для fetch на Vercel
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 секунд таймаут

    const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${fetchSymbol}`, {
       signal: controller.signal // Додаємо AbortController
    });
    clearTimeout(timeoutId); // Очищаємо таймаут, якщо відповідь прийшла вчасно

    if (!response.ok) {
      console.warn(`⚠️ Failed to fetch price for ${fetchSymbol}: ${response.status} ${response.statusText}`);
      // Спробуємо зворотній символ для деяких пар (переконайтесь, що USDT базовий)
      if (symbol === 'USDC' || symbol === 'DAI') { // Приклад
        const reverseSymbol = `USDT${symbol}`;
         const reverseController = new AbortController();
         const reverseTimeoutId = setTimeout(() => reverseController.abort(), 8000);
        const reverseResponse = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${reverseSymbol}`, { signal: reverseController.signal });
         clearTimeout(reverseTimeoutId);
        if (reverseResponse.ok) {
          const data = await reverseResponse.json();
          if (data.price && parseFloat(data.price) !== 0) {
             return 1 / parseFloat(data.price);
          }
        }
      }
      return 0;
    }
    const data = await response.json();
    const price = parseFloat(data.price);
    // console.log(`💰 Price fetched for ${fetchSymbol}: ${price}`); // Закоментовано для зменшення логів
    return price > 0 ? price : 0; // Повертаємо 0, якщо ціна невалідна
  } catch (error: any) {
     if (error.name === 'AbortError') {
       console.error(`❌ Timeout fetching price for ${fetchSymbol}`);
     } else {
       console.error(`❌ Error fetching price for ${fetchSymbol}:`, error);
     }
    return 0;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('user_id');

  if (!userId) {
    console.log('[API /crypto-balances] No user_id provided');
    return NextResponse.json({ error: 'No user_id provided' }, { status: 400 });
  }

  console.log(`[API /crypto-balances] Fetching balances for user: ${userId}`);
  const sanitizedUserId = userId.replace(/[^a-zA-Z0-9_]/g, '_');
  const userTableName = `user_${sanitizedUserId}`;
  const balancesTableName = `balances_${sanitizedUserId}`; // Таблиця з деталями балансів

  let client;
  try {
    client = await pool.connect();

    let totalUsdtBalance = 0;
    let rawData: Record<string, string> = {};

    // 1. Отримуємо основний баланс з user_{userId}
    try {
      const userTableExistsResult = await client.query(
        `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = $1);`,
        [userTableName]
      );

      if (userTableExistsResult.rows[0]?.exists) {
        const userResult = await client.query(`SELECT balance FROM "${userTableName}" LIMIT 1`);
        if (userResult.rows.length > 0 && userResult.rows[0].balance !== null) {
          totalUsdtBalance = parseFloat(userResult.rows[0].balance) || 0;
          console.log(`[API /crypto-balances] Fetched main balance from ${userTableName}: ${totalUsdtBalance}`);
        } else {
          console.log(`[API /crypto-balances] No balance data found in ${userTableName}`);
        }
      } else {
        console.log(`[API /crypto-balances] Table ${userTableName} does not exist.`);
      }
    } catch (userTableError) {
        console.error(`[API /crypto-balances] Error fetching from ${userTableName}:`, userTableError);
        // Не перериваємо, спробуємо отримати деталі
    }


    // 2. Отримуємо детальні баланси з balances_{userId}
    try {
        const balancesTableExistsResult = await client.query(
          `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = $1);`,
          [balancesTableName]
        );

        if (balancesTableExistsResult.rows[0]?.exists) {
            const balancesResult = await client.query(`SELECT * FROM "${balancesTableName}" LIMIT 1`);
            if (balancesResult.rows.length > 0) {
                rawData = balancesResult.rows[0]; // Беремо весь рядок як rawData
                // Видаляємо системні поля, якщо вони є (наприклад, 'id', 'user_id')
                delete rawData.id;
                delete rawData.user_id;
                console.log(`[API /crypto-balances] Fetched detailed balances from ${balancesTableName}:`, rawData);

                 // --- ОПЦІОНАЛЬНО: Перерахунок totalUsdtBalance на основі деталей, якщо потрібно ---
                 // Якщо totalUsdtBalance з user_ таблиці не є авторитетним,
                 // розкоментуйте і адаптуйте цей блок для розрахунку суми з деталей
                 /*
                 let calculatedTotal = 0;
                 const rates = await Promise.all(
                    Object.keys(rawData).map(currency => getPrice(currency.toUpperCase()))
                 );
                 Object.keys(rawData).forEach((currency, index) => {
                    const balance = parseFloat(rawData[currency]) || 0;
                    calculatedTotal += balance * (rates[index] || 0); // Потрібна функція getPrice
                 });
                 // totalUsdtBalance = calculatedTotal; // Використовуємо розраховану суму
                 console.log(`[API /crypto-balances] Recalculated total balance from details: ${calculatedTotal}`);
                 */
                 // --- ---

            } else {
               console.log(`[API /crypto-balances] No data found in ${balancesTableName}`);
            }
        } else {
           console.log(`[API /crypto-balances] Table ${balancesTableName} does not exist.`);
        }
    } catch(balancesTableError) {
        console.error(`[API /crypto-balances] Error fetching from ${balancesTableName}:`, balancesTableError);
    }

    // Якщо rawData порожній після спроб, ініціалізуємо хоча б USDT з основного балансу
    if (Object.keys(rawData).length === 0) {
       rawData.usdt = totalUsdtBalance.toString();
       console.log('[API /crypto-balances] No detailed balances found, using main balance for rawData USDT.');
    }


    // Повертаємо результат
    return NextResponse.json({
      success: true,
      rawData: rawData, // Детальні баланси з balances_{userId}
      totalUsdtBalance: totalUsdtBalance // Загальний баланс з user_{userId}
    });

  } catch (error) {
    console.error('[API /crypto-balances] General error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown server error';
    return NextResponse.json({
        success: false,
        error: 'Failed to fetch balances',
        details: errorMessage,
        rawData: {}, // Повертаємо порожній об'єкт при помилці
        totalUsdtBalance: 0
      }, { status: 500 });
  } finally {
    if (client) {
      client.release();
    }
  }
} 