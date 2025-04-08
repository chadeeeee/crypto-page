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
  connectionTimeoutMillis: 5000, // Збільшимо час очікування підключення для Vercel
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

// Fallback rates (used if Binance API fails)
const FALLBACK_RATES = {
  RUB: 0.011,
  KZT: 0.0022,
  BYN: 0.31,
  BTC: 62000,
  ETH: 3000,
  SOL: 150,
  NOT: 0.2,
  USDT: 1,
  USDC: 1,
  TON: 5.5,
  // Add other fallbacks as needed
};

// --- Helper Function to Get Live Rate (USDT) --- 
async function getUsdtRate(currency: string): Promise<number> {
  const upperCurrency = currency.toUpperCase();
  console.log(`[getUsdtRate] Getting rate for: ${upperCurrency}`); // Log requested currency

  if (upperCurrency === 'USDT') {
      console.log(`[getUsdtRate] Rate for USDT is 1`);
      return 1;
  }

  // Determine symbol based on type (Fiat vs Crypto)
  // Assuming fiat might be RUB, KZT, BYN - adjust if needed
  const isFiat = ['RUB', 'KZT', 'BYN'].includes(upperCurrency);
  const symbol = isFiat ? `${upperCurrency}USDT` : `${upperCurrency}USDT`;
  console.log(`[getUsdtRate] Using Binance symbol: ${symbol}`); // Log symbol used

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 seconds timeout

    const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`, {
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const fallbackRate = FALLBACK_RATES[upperCurrency] || 0;
      console.warn(`[getUsdtRate] ⚠️ Binance API failed for ${symbol}: ${response.status}. Using fallback: ${fallbackRate}`);
      return fallbackRate;
    }

    const data = await response.json();
    const price = parseFloat(data.price);

    if (!isNaN(price) && price > 0) {
      // For Fiat (RUBUSDT), the price is directly the rate (USDT per 1 RUB)
      // For Crypto (BTCUSDT), the price is directly the rate (USDT per 1 BTC)
       console.log(`[getUsdtRate] 💰 Rate fetched for ${symbol}: ${price}`);
      return price;
    } else {
      const fallbackRate = FALLBACK_RATES[upperCurrency] || 0;
      console.warn(`[getUsdtRate] ⚠️ Binance API returned invalid price for ${symbol}: ${data.price}. Using fallback: ${fallbackRate}`);
      return fallbackRate;
    }
  } catch (error: any) {
    const fallbackRate = FALLBACK_RATES[upperCurrency] || 0;
    if (error.name === 'AbortError') {
      console.error(`[getUsdtRate] ❌ Timeout fetching rate for ${symbol}. Using fallback: ${fallbackRate}`);
    } else {
      console.error(`[getUsdtRate] ❌ Error fetching rate for ${symbol}. Using fallback: ${fallbackRate}. Error:`, error);
    }
    return fallbackRate;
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
  const balancesTableName = `balances_${sanitizedUserId}`; 

  let client;
  try {
    client = await pool.connect();

    let rawData: Record<string, string> = {};
    let calculatedTotalUsdtBalance = 0;
    
    // --- 1. Get ONLY the main balance from user_{userId} table --- 
    // THIS IS THE ONLY SOURCE FOR totalUsdtBalance
    try {
        const userTableExistsResult = await client.query(
            `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = $1);`,
            [userTableName]
        );
        if (userTableExistsResult.rows[0]?.exists) {
            const userResult = await client.query(`SELECT balance FROM "${userTableName}" LIMIT 1`);
            if (userResult.rows.length > 0 && userResult.rows[0].balance !== null) {
                calculatedTotalUsdtBalance = parseFloat(userResult.rows[0].balance);
                console.log(`[API /crypto-balances] ✅ Using ONLY the balance from ${userTableName}: ${calculatedTotalUsdtBalance}`);
            } else {
                console.log(`[API /crypto-balances] ⚠️ Balance field is null or missing in ${userTableName}. Using 0.`);
            }
        } else {
             console.log(`[API /crypto-balances] ⚠️ User table ${userTableName} does not exist. Using balance 0.`);
        }
    } catch (e) {
        console.error(`[API /crypto-balances] Error checking/reading main balance from ${userTableName}:`, e);
    }

    // --- 2. Fetch detailed balances ONLY from balances_{userId} ---
    // This is used ONLY for rawData, not for totalUsdtBalance
    rawData = {}; // Start with empty rawData
    try {
         const balancesTableExistsResult = await client.query(
            `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = $1);`,
            [balancesTableName]
         );
         if (balancesTableExistsResult.rows[0]?.exists) {
            const balancesResult = await client.query(`SELECT * FROM "${balancesTableName}" LIMIT 1`);
            if (balancesResult.rows.length > 0) {
                 const detailedBalances = balancesResult.rows[0];
                 delete detailedBalances.id; // Remove non-balance columns
                 delete detailedBalances.user_id;
                 console.log(`[API /crypto-balances] Fetched detailed balances from ${balancesTableName}:`, detailedBalances);
                 // Populate rawData *only* from this table
                 for (const key in detailedBalances) {
                     const valStr = detailedBalances[key]?.toString();
                     const valNum = parseFloat(valStr);
                     // Include only if value is positive number
                     if (valStr && !isNaN(valNum) && valNum > 0) { 
                         rawData[key.toLowerCase()] = valStr;
                     }
                 }
                 console.log(`[API /crypto-balances] Using detailed balances from ${balancesTableName} as primary rawData:`, rawData);
            } else {
                 console.log(`[API /crypto-balances] No data row found in ${balancesTableName}. RawData remains empty.`);
            }
         } else {
            console.log(`[API /crypto-balances] Detailed balance table ${balancesTableName} does not exist. RawData remains empty.`);
         }
    } catch (balancesTableError) {
         console.error(`[API /crypto-balances] Error fetching from detailed table ${balancesTableName}:`, balancesTableError);
         rawData = {}; // Ensure rawData is empty on error
    }

    // --- Clean final rawData (should already be clean, but belts and suspenders) ---
    const finalRawData: Record<string, string> = {};
    for (const key in rawData) {
        const val = parseFloat(rawData[key]);
        if (!isNaN(val) && val > 0) {
             finalRawData[key] = rawData[key];
        }
    }
    console.log(`[API /crypto-balances] Final rawData from balances_${userId}:`, JSON.stringify(finalRawData));

    // --- DO NOT CALCULATE TOTAL FROM CURRENCIES ---
    // Skip the calculation previously done here
    // calculatedTotalUsdtBalance is already set from user_{userId}.balance

    // --- RECALCULATE TOTAL FROM SPECIFIC CURRENCIES: USDT, RUB, KZT, BYN ---
    // This now becomes the source of truth for totalUsdtBalance
    let combinedUsdtBalance = 0;
    const currenciesToSum = ['usdt', 'rub', 'kzt', 'byn'];
    
    console.log(`[API /crypto-balances] Calculating total from specific currencies: ${currenciesToSum.join(', ')}`);
    
    for (const currencyKey of currenciesToSum) {
      if (finalRawData[currencyKey]) {
        const balanceValue = parseFloat(finalRawData[currencyKey]) || 0;
        if (balanceValue > 0) {
          const upperCurrency = currencyKey.toUpperCase();
          // Get rate (USDT equivalent for 1 unit of currency)
          const rate = upperCurrency === 'USDT' ? 1 : 
            FALLBACK_RATES[upperCurrency] || await getUsdtRate(upperCurrency);
          
          const usdtValue = balanceValue * rate;
          console.log(`[API /crypto-balances] Currency ${upperCurrency}: ${balanceValue} * ${rate} = ${usdtValue} USDT`);
          combinedUsdtBalance += usdtValue;
        }
      }
    }
    
    // Round to 2 decimal places for display
    const roundedCombinedBalance = Math.round(combinedUsdtBalance * 100) / 100;
    console.log(`[API /crypto-balances] Final combined balance from currencies: ${roundedCombinedBalance} USDT`);
    
    // Override the calculatedTotalUsdtBalance with our combined balance
    calculatedTotalUsdtBalance = roundedCombinedBalance;

    // Повертаємо результат
    // rawData contains individual balances from balances_ table
    // totalUsdtBalance is now calculated from combined currencies (USDT, RUB, KZT, BYN)
    console.log(`[API /crypto-balances] Returning response with totalUsdtBalance ${calculatedTotalUsdtBalance} (calculated from USDT + RUB + KZT + BYN)`); 
    return NextResponse.json({
      success: true,
      rawData: finalRawData, 
      totalUsdtBalance: calculatedTotalUsdtBalance
    });

  } catch (error) {
    console.error('[API /crypto-balances] General error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown server error';
    return NextResponse.json({
        success: false,
        error: 'Failed to fetch balances',
        details: errorMessage,
        rawData: {}, 
        totalUsdtBalance: 0
      }, { status: 500 });
  } finally {
    if (client) {
      client.release();
    }
  }
} 