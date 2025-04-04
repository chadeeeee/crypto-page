import { NextResponse } from 'next/server';
import { Pool } from 'pg';

// Конфігурація підключення до БД
const dbConfig = {
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
  max: 20, // Максимальна кількість клієнтів у пулі
  idleTimeoutMillis: 30000, // Час простою перед закриттям клієнта
  connectionTimeoutMillis: 2000, // Час очікування підключення
};

// Ініціалізація пулу з'єднань
const pool = new Pool(dbConfig);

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
  try {
    const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}USDT`);
    if (!response.ok) {
      console.warn(`⚠️ Failed to fetch price for ${symbol}USDT: ${response.status}`);
      if (symbol === 'USDC' || symbol === 'DAI') {
        const reverseResponse = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=USDT${symbol}`);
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
    // Закоментуємо логування ціни, щоб зменшити шум, розкоментуйте при потребі
    // console.log(`💰 Price fetched for ${symbol}USDT: ${price}`);
    return price;
  } catch (error) {
    console.error(`❌ Error fetching price for ${symbol}USDT:`, error);
    return 0;
  }
}

export async function GET(request: Request) {
  const client = await pool.connect(); // Отримуємо клієнта з пулу
  try {
    const userId = request.nextUrl.searchParams.get('user_id');
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    console.log(`🚀 [API /crypto-balances] Processing request for userId: ${userId}`);

    const userTable = `user_${userId}`;
    const balanceTable = `balances_${userId}`;
    console.log(`ℹ️ Using tables: Primary Balance (USDT) from "${userTable}", Others from "${balanceTable}"`);

    let userBalance = 0;
    let rawDataFromDb: Record<string, string> = {};

    // 1. Отримати основний баланс (припускаємо, що це USDT) з user_table
    const userQuery = `SELECT balance FROM "${userTable}"`;
    try {
      console.log(`🔍 Querying for primary USDT balance: ${userQuery}`);
      const userResult = await client.query<{ balance: string }>(userQuery);
      if (userResult.rows.length > 0) {
        userBalance = parseFloat(userResult.rows[0].balance) || 0;
        rawDataFromDb['usdt'] = userResult.rows[0].balance; // Зберігаємо як 'usdt' для rawData
        console.log(`✅ Primary Balance from "${userTable}" column "balance": ${userBalance} (Assumed USDT)`);
      } else {
        console.warn(`⚠️ No primary balance row found in "${userTable}". Defaulting to 0.`);
      }
    } catch (error: any) {
      if (error.code === '42P01') { // Table not found
         console.warn(`⚠️ Table "${userTable}" not found. Assuming primary USDT balance is 0 or will be found in "${balanceTable}".`);
         userBalance = 0;
      } else {
         console.error(`❌ Error fetching primary balance from "${userTable}" using query "${userQuery}":`, error);
         userBalance = 0; // Встановлюємо 0 при іншій помилці
      }
    }

    // 2. Отримати інші баланси з balance_table
    let totalUsdtBalance = userBalance; // Починаємо з балансу user_table
    const processedBalances: Array<{ currency: string, balance: string, usdtEquivalent: string }> = [];

    const columnsQuery = `SELECT column_name FROM information_schema.columns WHERE table_name = $1 AND column_name NOT IN ('user_id', 'id')`;
    try {
      console.log(`🔍 Querying for balance columns in "${balanceTable}": ${columnsQuery.replace('$1', `'${balanceTable}'`)}`);
      const columnsResult = await client.query<{ column_name: string }>(columnsQuery, [balanceTable]);
      const columns = columnsResult.rows.map(r => r.column_name);

      if (columns.length > 0) {
        console.log(`✅ Found columns in "${balanceTable}": [${columns.join(', ')}]`);
        const selectBalancesQuery = `SELECT ${columns.map(c => `"${c}"`).join(', ')} FROM "${balanceTable}"`;
        console.log(`🔍 Querying for balances in "${balanceTable}": ${selectBalancesQuery}`);

        const balanceResult = await client.query(selectBalancesQuery);

        if (balanceResult.rows.length > 0) {
           const rowData = balanceResult.rows[0];
           console.log(`✅ Balances data row found in "${balanceTable}":`, rowData);
           rawDataFromDb = { ...rawDataFromDb, ...rowData }; // Додаємо всі дані для rawData

           for (const currencyColumn of columns) {
              const balanceStr = rowData[currencyColumn];
              const balance = parseFloat(balanceStr) || 0;
              console.log(`\n--- Processing Column "${currencyColumn}" from "${balanceTable}" ---`);
              console.log(`   Raw Value: "${balanceStr}", Parsed Balance: ${balance}`);

              if (balance > 0) {
                 let usdtEquivalent = 0;
                 const upperCaseCurrency = currencyColumn.toUpperCase();

                 if (upperCaseCurrency === 'USDT') {
                    usdtEquivalent = balance;
                    if (userBalance === 0 && !rawDataFromDb['usdt']) { // USDT не було знайдено в user_table
                       totalUsdtBalance = balance; // Встановлюємо цей USDT як основний
                       console.log(`   USDT found here. Setting as primary total: ${balance}. Current Total: ${totalUsdtBalance}`);
                       rawDataFromDb['usdt'] = balanceStr; // Оновлюємо rawData
                    } else {
                       // USDT вже було взято з user_table, ігноруємо значення з balances_table
                       console.log(`   Ignoring USDT from "${balanceTable}" (${balance}) as it was already counted from "${userTable}" (${userBalance}).`);
                       usdtEquivalent = userBalance; // Для відображення беремо значення з user_table
                    }
                 } else {
                    // Обробка інших валют
                    const price = await getPrice(upperCaseCurrency);
                    usdtEquivalent = balance * price;
                    totalUsdtBalance += usdtEquivalent;
                    console.log(`   Fetched Price for ${upperCaseCurrency}: ${price}`);
                    console.log(`   Calculated USDT Equivalent: ${usdtEquivalent.toFixed(2)}`);
                    console.log(`   Adding to total. Current Total USDT Balance: ${totalUsdtBalance.toFixed(2)}`);
                 }

                 // Додаємо до результату для відправки клієнту
                 // Переконуємося, що не дублюємо USDT, якщо він був взятий з user_table
                 const alreadyAddedUsdtFromUserTable = rawDataFromDb['usdt'] && userBalance > 0;
                 if (upperCaseCurrency !== 'USDT' || (upperCaseCurrency === 'USDT' && !alreadyAddedUsdtFromUserTable)) {
                    processedBalances.push({
                      currency: upperCaseCurrency,
                      balance: balance.toString(),
                      usdtEquivalent: usdtEquivalent.toFixed(2)
                    });
                    console.log(`   Added ${upperCaseCurrency} to processedBalances.`);
                 } else if (upperCaseCurrency === 'USDT' && alreadyAddedUsdtFromUserTable) {
                     // Якщо USDT було в user_table, додаємо саме це значення в processedBalances один раз
                     if (!processedBalances.some(b => b.currency === 'USDT')) {
                         processedBalances.push({
                            currency: 'USDT',
                            balance: userBalance.toString(), // З user_table
                            usdtEquivalent: userBalance.toFixed(2) // З user_table
                         });
                         console.log(`   Added USDT from "${userTable}" to processedBalances.`);
                     }
                 }
              } else {
                 // Додаємо валюту з нульовим балансом для повноти
                 processedBalances.push({
                   currency: currencyColumn.toUpperCase(),
                   balance: '0',
                   usdtEquivalent: '0.00'
                 });
                 console.log(`   Column "${currencyColumn}" has zero or invalid balance. Added as 0.`);
              }
              console.log(`--- Finished Column "${currencyColumn}" ---`);
           }
        } else {
            console.warn(`⚠️ No balance data rows found in "${balanceTable}".`);
        }
      } else {
         console.warn(`⚠️ No relevant balance columns found in "${balanceTable}".`);
         // Якщо колонок немає, але є userBalance (з USDT), додамо його до результату
         if (userBalance > 0) {
              processedBalances.push({
                currency: 'USDT',
                balance: userBalance.toString(),
                usdtEquivalent: userBalance.toFixed(2)
              });
              console.log(`ℹ️ Added primary USDT balance from "${userTable}" to processedBalances as "${balanceTable}" has no columns.`);
         }
      }
    } catch (error: any) {
       if (error.code === '42P01') { // Table not found
          console.warn(`⚠️ Table "${balanceTable}" not found.`);
          // Якщо таблиці немає, але є userBalance (з USDT), додамо його до результату
           if (userBalance > 0) {
              processedBalances.push({
                currency: 'USDT',
                balance: userBalance.toString(),
                usdtEquivalent: userBalance.toFixed(2)
              });
              console.log(`ℹ️ Added primary USDT balance from "${userTable}" to processedBalances as "${balanceTable}" not found.`);
           }
       } else {
          console.error(`❌ Error fetching or processing balances from "${balanceTable}":`, error);
       }
    }

    // Остаточна перевірка: чи є USDT в processedBalances, якщо він був у user_table
    const hasUsdtInProcessed = processedBalances.some(b => b.currency === 'USDT');
    if (userBalance > 0 && !hasUsdtInProcessed) {
        processedBalances.push({
          currency: 'USDT',
          balance: userBalance.toString(),
          usdtEquivalent: userBalance.toFixed(2)
        });
        console.log(`ℹ️ Final check: Added primary USDT balance from "${userTable}" to processedBalances.`);
    }


    console.log(`\n✅✅✅ Final Calculated Total USDT Balance for userId ${userId}: ${totalUsdtBalance.toFixed(2)}`);
    // console.log(`📊 Final Processed Balances for response:`, processedBalances); // Розкоментуйте при потребі
    // console.log(`📦 Final Raw Data from DB for response:`, rawDataFromDb); // Розкоментуйте при потребі


    return NextResponse.json({
      totalUsdtBalance: totalUsdtBalance.toFixed(2),
      balances: processedBalances,
      rawData: rawDataFromDb,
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
       console.log(`🔌 DB client released for userId: ${request.nextUrl.searchParams.get('user_id')}`);
    }
  }
} 