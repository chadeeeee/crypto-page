import { NextResponse } from 'next/server';
import pgPromise from 'pg-promise';

// Ініціалізуємо pg-promise
const pgp = pgPromise();

// Database connection config
const db = pgp({
    user: "btsetrade",
    password: "btsetrade",
    host: "78.27.236.56",
    port: 5433,
    database: "btsetrade",
});

// --- Курси Валют (ЗАГЛУШКИ!) ---
// ВАЖЛИВО: Ці курси статичні. Для реальної роботи їх треба отримувати
// з зовнішнього API (наприклад, CoinGecko для крипти, API Центробанку для фіату).
const PLACEHOLDER_RATES_TO_RUB = {
    // Криптовалюти -> USD -> RUB (приклад: 1 BTC = 65000 USD, 1 USD = 90 RUB)
    BTC: 65000 * 90,
    ETH: 3500 * 90,
    USDT: 1 * 90, // Стейблкоїни до USD, потім до RUB
    TON: 7.5 * 90,
    USDC: 1 * 90,
    BNB: 600 * 90,
    SOL: 170 * 90,
    DOGE: 0.15 * 90,
    ADA: 0.45 * 90,
    TRX: 0.12 * 90,
    DOT: 7 * 90,
    LINK: 18 * 90,
    LTC: 80 * 90,
    UNI: 10 * 90,
    ETC: 25 * 90,
    APT: 9 * 90,
    FIL: 5.5 * 90,
    RENDER: 10 * 90,
    ATOM: 8.5 * 90,
    OP: 2.5 * 90,
    GRT: 0.3 * 90,
    AAVE: 90 * 90,
    NOTCOIN: 0.02 * 90,
    // Фіат -> RUB
    BYN: 28,  // 1 BYN = 28 RUB (приклад)
    KZT: 0.20, // 1 KZT = 0.20 RUB (приклад)
    PIN: 1,    // Заглушка, припустимо 1:1 до RUB
    RUB: 1,    // 1 RUB = 1 RUB
};

// Функція для отримання курсу до RUB (використовує заглушки)
async function getRateToRub(currency: string): Promise<number> {
    const upperCurrency = currency.toUpperCase();
    // !!! В реальному додатку тут має бути логіка запиту до API курсів !!!
    return PLACEHOLDER_RATES_TO_RUB[upperCurrency] || 0;
}
// -----------------------------------

// Список всіх валют (крипто + фіат), які ми обробляємо
const ALL_CURRENCIES = [
  'btc', 'eth', 'usdt', 'ton', 'usdc', 'bnb', 'sol', 'doge',
  'ada', 'trx', 'dot', 'link', 'ltc', 'uni', 'etc', 'apt',
  'fil', 'render', 'atom', 'op', 'grt', 'aave', 'notcoin',
  'byn', 'kzt', 'pin', 'rub'
];

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('user_id');

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    const tableName = `balances_${userId}`;
    console.log(`Fetching balances for user ${userId} from table ${tableName}`);

    try {
      // Отримуємо всі дані з рядка користувача
      const result = await db.query(
        `SELECT * FROM "${tableName}" LIMIT 1`
      );

      console.log(`Raw DB result for ${tableName}:`, JSON.stringify(result, null, 2));

      const balances: Record<string, number> = {};
      let totalRubBalance = 0;

      // Ініціалізуємо всі відомі баланси нулями
      ALL_CURRENCIES.forEach(currency => {
        balances[currency.toUpperCase()] = 0;
      });

      if (result && result.length > 0) {
        const userData = result[0];
        console.log('Available columns in the table:', Object.keys(userData));

        // Обробляємо кожну колонку з БД
        for (const [column, value] of Object.entries(userData)) {
          const upperColumn = column.toUpperCase();
          // Перевіряємо, чи це відома валюта і чи є значення
          if (ALL_CURRENCIES.includes(column.toLowerCase()) && value !== null && value !== undefined) {
            try {
              const balance = parseFloat(value.toString());
              if (!isNaN(balance)) {
                // Зберігаємо індивідуальний баланс
                balances[upperColumn] = balance;
                console.log(`Set balance for ${upperColumn} = ${balance}`);

                // Отримуємо курс до RUB і додаємо до загальної суми
                const rate = await getRateToRub(upperColumn);
                const rubValue = balance * rate;
                totalRubBalance += rubValue;
                console.log(`Rate for ${upperColumn}: ${rate} RUB. Value: ${rubValue} RUB`);
              }
            } catch (e) {
              console.error(`Error parsing value for ${column}:`, e);
            }
          }
        }
      } else {
         console.log(`No results found for table ${tableName}`);
      }

       // Переконуємося, що NOTCOIN (та інші очікувані) є у відповіді, навіть якщо 0
      ALL_CURRENCIES.forEach(currency => {
          const upperCurrency = currency.toUpperCase();
          if (!(upperCurrency in balances)) {
              balances[upperCurrency] = 0;
              console.log(`Ensured ${upperCurrency} exists with balance 0`);
          }
      });


      console.log('Final individual balances:', balances);
      console.log('Total RUB Balance:', totalRubBalance);

      // Повертаємо об'єкт з індивідуальними балансами та загальною сумою в RUB
      return NextResponse.json({
        balances: balances,
        totalRubBalance: totalRubBalance
      });

    } catch (dbError) {
      // Обробка помилок бази даних
      console.error(`Database error for ${tableName}:`, dbError);
      const fallbackBalances: Record<string, number> = {};
      ALL_CURRENCIES.forEach(currency => {
          fallbackBalances[currency.toUpperCase()] = 0;
      });
      // Повертаємо нульові баланси при помилці
      return NextResponse.json({
          balances: fallbackBalances,
          totalRubBalance: 0
      });
    }
  } catch (error) {
    // Загальна обробка помилок
    console.error('Error in crypto-balances API:', error);
    const fallbackBalances: Record<string, number> = {};
     ALL_CURRENCIES.forEach(currency => {
         fallbackBalances[currency.toUpperCase()] = 0;
     });
    return NextResponse.json({
        balances: fallbackBalances,
        totalRubBalance: 0
    });
  }
} 