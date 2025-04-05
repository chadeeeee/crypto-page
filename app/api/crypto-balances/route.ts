import { NextResponse } from 'next/server';
import { Pool } from 'pg';

export const dynamic = 'force-dynamic'; // Вказуємо Next.js, що маршрут динамічний

// Конфігурація підключення до БД
const dbConfig = {
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
  max: 20, // Максимальна кількість клієнтів у пулі
  idleTimeoutMillis: 30000, // Час простою перед закриттям клієнта
  connectionTimeoutMillis: 5000, // Збільшимо час очікування підключення для Vercel
};

// Ініціалізація пулу з'єднань
const pool = new Pool(dbConfig);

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

export async function GET(request: Request) {
  let client;
  let url: URL | null = null; // Оголошуємо url тут
  try {
    url = new URL(request.url); // Присвоюємо значення всередині try
    const userId = url.searchParams.get('user_id');
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    console.log(`🚀 [API /crypto-balances] Processing request for userId: ${userId}`);

    // Отримуємо клієнта з пулу
    client = await pool.connect();
    console.log(`ℹ️ DB Client acquired for userId: ${userId}`);


    const userTable = `user_${userId}`;
    const balanceTable = `balances_${userId}`;
    console.log(`ℹ️ Using tables: Primary Balance (USDT) from "${userTable}", Others from "${balanceTable}"`);

    let userBalance = 0; // Основний баланс (припускаємо USDT)
    let rawDataFromDb: Record<string, string> = {}; // Сирі дані з БД

    // 1. Отримати основний баланс (USDT) з user_table
    const userQuery = `SELECT balance FROM "${userTable}"`;
    try {
      console.log(`🔍 Querying for primary USDT balance: ${userQuery}`);
      const userResult = await client.query<{ balance: string }>(userQuery);
      if (userResult.rows.length > 0 && userResult.rows[0].balance !== null) {
        userBalance = parseFloat(userResult.rows[0].balance) || 0;
        // Зберігаємо як 'usdt', навіть якщо колонка називається 'balance'
        rawDataFromDb['usdt'] = userResult.rows[0].balance;
        console.log(`✅ Primary Balance from "${userTable}" column "balance": ${userBalance} (Assumed USDT)`);
      } else {
        console.warn(`⚠️ No primary balance row/value found in "${userTable}". Defaulting to 0.`);
      }
    } catch (error: any) {
      if (error.code === '42P01') { // Table not found
         console.warn(`⚠️ Table "${userTable}" not found. Assuming primary USDT balance is 0 or will be found in "${balanceTable}".`);
      } else {
         console.error(`❌ Error fetching primary balance from "${userTable}" using query "${userQuery}":`, error.message);
      }
      userBalance = 0; // Встановлюємо 0 при будь-якій помилці тут
    }

    // 2. Отримати інші баланси з balance_table
    let totalUsdtBalance = userBalance; // Починаємо з балансу user_table
    const processedBalances: Array<{ currency: string, balance: string, usdtEquivalent: string }> = [];
    let balancesData: Record<string, string> = {}; // Дані з balances_table
    let columns: string[] = []; // Колонки з balances_table

    // Отримати назви колонок
    const columnsQuery = `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name NOT IN ('user_id', 'id')`;
    try {
      console.log(`🔍 Querying for balance columns in "${balanceTable}": ${columnsQuery.replace('$1', `'${balanceTable}'`)}`);
      const columnsResult = await client.query<{ column_name: string }>(columnsQuery, [balanceTable]);
      columns = columnsResult.rows.map(r => r.column_name);
      if (columns.length > 0) {
         console.log(`✅ Found columns in "${balanceTable}": [${columns.join(', ')}]`);
      } else {
         console.log(`ℹ️ No relevant columns found in "${balanceTable}".`);
      }
    } catch (error: any) {
       if (error.code === '42P01') { // Table not found
          console.warn(`⚠️ Table "${balanceTable}" not found.`);
       } else {
          console.error(`❌ Error fetching columns from "${balanceTable}":`, error.message);
       }
       columns = []; // Продовжуємо без колонок, якщо є помилка або таблиці немає
    }

    // Отримати дані балансів, якщо колонки існують
    if (columns.length > 0) {
      const selectBalancesQuery = `SELECT ${columns.map(c => `"${c}"`).join(', ')} FROM "${balanceTable}" LIMIT 1`;
      try {
        console.log(`🔍 Querying for balances in "${balanceTable}": ${selectBalancesQuery}`);
        const balanceResult = await client.query(selectBalancesQuery);
        if (balanceResult.rows.length > 0) {
          balancesData = balanceResult.rows[0];
          console.log(`✅ Balances data row found in "${balanceTable}":`, balancesData);
          // Додаємо/перезаписуємо в rawData (значення з balances_ пріоритетніші, крім USDT якщо він був в user_)
          for (const col of columns) {
              if (col.toLowerCase() !== 'usdt' || !rawDataFromDb['usdt']) {
                 rawDataFromDb[col] = balancesData[col];
              }
          }
        } else {
          console.warn(`⚠️ No balance data rows found in "${balanceTable}".`);
        }
      } catch (error: any) {
         // Не кидаємо помилку, просто логуємо
         console.error(`❌ Error fetching balances from "${balanceTable}":`, error.message);
         balancesData = {}; // Переконуємось, що об'єкт порожній
      }
    }

    // Визначаємо, для яких валют треба отримати ціни (ті, що мають баланс > 0 і не USDT)
    const currenciesToFetchPrice = columns.filter(
      (col) => col.toUpperCase() !== 'USDT' && parseFloat(balancesData[col]) > 0
    );
    console.log(`📊 Currencies needing price fetch: [${currenciesToFetchPrice.join(', ')}]`);

    // Отримуємо ціни паралельно
    const pricePromises = currenciesToFetchPrice.map(col => getPrice(col.toUpperCase()));
    const prices = await Promise.all(pricePromises);

    // Створюємо мапу цін: { CURRENCY_UPPERCASE: price }
    const priceMap = currenciesToFetchPrice.reduce((map, col, index) => {
      map[col.toUpperCase()] = prices[index];
      return map;
    }, {} as Record<string, number>);
    console.log('💰 Fetched Prices Map:', priceMap);


    // Обробляємо всі колонки, знайдені в balances_table
    for (const currencyColumn of columns) {
      const balanceStr = balancesData[currencyColumn];
      // Перевіряємо, чи значення не null перед парсингом
      const balance = balanceStr !== null ? (parseFloat(balanceStr) || 0) : 0;
      const upperCaseCurrency = currencyColumn.toUpperCase();
      let usdtEquivalent = 0;

      console.log(`\n--- Processing Column "${currencyColumn}" from "${balanceTable}" ---`);
      console.log(`   Raw Value: "${balanceStr}", Parsed Balance: ${balance}`);

      if (balance > 0) {
        if (upperCaseCurrency === 'USDT') {
          usdtEquivalent = balance;
          // Якщо USDT НЕ БУЛО знайдено раніше в user_table, використовуємо це значення
          if (userBalance === 0 && !rawDataFromDb['usdt']) {
             totalUsdtBalance = balance; // Встановлюємо як основний
             rawDataFromDb['usdt'] = balanceStr; // Додаємо в rawData
             console.log(`   USDT found here. Setting as primary total: ${balance}. Current Total: ${totalUsdtBalance}`);
          } else {
             // USDT вже було взято з user_table, це значення ігнорується для total, але показується окремо якщо треба
             console.log(`   Ignoring USDT from "${balanceTable}" (${balance}) for total, as primary was found in "${userTable}" (${userBalance}).`);
             usdtEquivalent = userBalance; // Для відображення використовуємо значення з user_table
          }
        } else {
          // Інші валюти
          const price = priceMap[upperCaseCurrency] ?? 0; // Беремо ціну з мапи
          usdtEquivalent = balance * price;
          totalUsdtBalance += usdtEquivalent; // Додаємо до загального балансу
          console.log(`   Using Price for ${upperCaseCurrency}: ${price}`);
          console.log(`   Calculated USDT Equivalent: ${usdtEquivalent.toFixed(2)}`);
          console.log(`   Adding to total. Current Total USDT Balance: ${totalUsdtBalance.toFixed(2)}`);
        }

        // Додаємо до масиву результатів для клієнта
        // Перевіряємо, чи USDT з user_table вже додано
        const usdtFromUserTableAlreadyAdded = rawDataFromDb['usdt'] && userBalance > 0 && processedBalances.some(b => b.currency === 'USDT');

        // Додаємо НЕ-USDT валюти, або USDT ЯКЩО він НЕ був взятий з user_table
        if (upperCaseCurrency !== 'USDT' || (upperCaseCurrency === 'USDT' && !(rawDataFromDb['usdt'] && userBalance > 0))) {
          processedBalances.push({
            currency: upperCaseCurrency,
            balance: balance.toString(),
            usdtEquivalent: usdtEquivalent.toFixed(2)
          });
          console.log(`   Added ${upperCaseCurrency} (from ${balanceTable}) to processedBalances.`);
        }
        // Якщо USDT був у user_table, додаємо його один раз
        else if (upperCaseCurrency === 'USDT' && !usdtFromUserTableAlreadyAdded && rawDataFromDb['usdt'] && userBalance > 0) {
           processedBalances.push({
              currency: 'USDT',
              balance: userBalance.toString(), // Значення з user_table
              usdtEquivalent: userBalance.toFixed(2) // Значення з user_table
           });
           console.log(`   Added USDT (from ${userTable}) to processedBalances.`);
        }

      } else {
         // Додаємо валюту з нульовим балансом
         processedBalances.push({
           currency: upperCaseCurrency,
           balance: '0',
           usdtEquivalent: '0.00'
         });
         console.log(`   Column "${currencyColumn}" has zero or invalid balance. Added as 0.`);
      }
      console.log(`--- Finished Column "${currencyColumn}" ---`);
    }

    // Фінальна перевірка: якщо user_balance був > 0, але USDT не потрапив у processedBalances
    // (наприклад, якщо balance_table не існувала або була порожня)
    if (userBalance > 0 && !processedBalances.some(b => b.currency === 'USDT')) {
      processedBalances.push({
        currency: 'USDT',
        balance: userBalance.toString(),
        usdtEquivalent: userBalance.toFixed(2)
      });
      console.log(`ℹ️ Final check: Added primary USDT balance from "${userTable}" to processedBalances as it was missing.`);
    }

    // Додаємо фіатні валюти з rawData, якщо вони там є (RUB, KZT, BYN)
    const fiatCurrencies = ['rub', 'kzt', 'byn'];
    for (const fiat of fiatCurrencies) {
        if (rawDataFromDb[fiat] !== undefined && !processedBalances.some(b => b.currency === fiat.toUpperCase())) {
            const fiatBalance = parseFloat(rawDataFromDb[fiat]) || 0;
            processedBalances.push({
               currency: fiat.toUpperCase(),
               balance: fiatBalance.toString(),
               usdtEquivalent: '0.00' // Фіат не конвертуємо в USDT еквівалент тут
            });
            console.log(`ℹ️ Added FIAT ${fiat.toUpperCase()} from rawData to processedBalances.`);
        }
    }


    console.log(`\n✅✅✅ Final Calculated Total USDT Balance for userId ${userId}: ${totalUsdtBalance.toFixed(2)}`);
    // console.log(`📊 Final Processed Balances for response:`, processedBalances); // Розкоментуйте при потребі
    // console.log(`📦 Final Raw Data from DB for response:`, rawDataFromDb); // Розкоментуйте при потребі


    return NextResponse.json({
      success: true,
      rawData: rawDataFromDb,
      totalUsdtBalance: totalUsdtBalance.toFixed(2),
      balances: processedBalances,
    });

  } catch (error: any) {
    console.error('❌❌❌ Unexpected top-level error in /api/crypto-balances:', error);
    return NextResponse.json({
       totalUsdtBalance: '0.00',
       balances: [],
       rawData: {},
       error: 'Failed to fetch balances',
       details: error.message
     }, { status: 500 });
  } finally {
    if (client) {
       client.release(); // Важливо звільнити з'єднання
       console.log(`🔌 DB client released for userId: ${url?.searchParams.get('user_id') ?? 'unknown'}`);
    } else {
       console.log(`⚠️ DB client was not acquired or already released for userId: ${url?.searchParams.get('user_id') ?? 'unknown'}`);
    }
  }
} 