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

// --- Курси Валют до USDT (ЗАГЛУШКИ!) ---
// Додаємо індексну сигнатуру для виправлення помилки лінтера
const PLACEHOLDER_RATES_TO_USDT: { [key: string]: number } = {
    // Криптовалюти -> USDT (~USD)
    BTC: 65000, ETH: 3500, USDT: 1, TON: 7.5, USDC: 1,
    BNB: 600, SOL: 170, DOGE: 0.15, ADA: 0.45, TRX: 0.12,
    DOT: 7, LINK: 18, LTC: 80, UNI: 10, ETC: 25, APT: 9,
    FIL: 5.5, RENDER: 10, ATOM: 8.5, OP: 2.5, GRT: 0.3,
    AAVE: 90, NOTCOIN: 0.02,
    // Фіат -> USDT (~USD)
    RUB: 1 / 90, BYN: 28 / 90, KZT: 0.20 / 90, PIN: 1 / 90,
};

// Функція для отримання курсу до USDT (використовує заглушки)
async function getRateToUsdt(currency: string): Promise<number> {
    const upperCurrency = currency.toUpperCase();
    // !!! В реальному додатку тут має бути логіка запиту до API курсів !!!
    return PLACEHOLDER_RATES_TO_USDT[upperCurrency] || 0;
}
// -----------------------------------

const ALL_CURRENCIES = [
  'btc', 'eth', 'usdt', 'ton', 'usdc', 'bnb', 'sol', 'doge',
  'ada', 'trx', 'dot', 'link', 'ltc', 'uni', 'etc', 'apt',
  'fil', 'render', 'atom', 'op', 'grt', 'aave', 'notcoin',
  'byn', 'kzt', 'pin', 'rub'
];

// Helper function to create a fallback response
const createFallbackResponse = () => {
    const fallbackBalances: Record<string, number> = {};
    ALL_CURRENCIES.forEach(currency => {
        fallbackBalances[currency.toUpperCase()] = 0;
    });
    // Повертаємо totalUsdtBalance
    return NextResponse.json({
        balances: fallbackBalances,
        totalUsdtBalance: 0
    });
};

export async function GET(request: Request) {
  // --- Main Try Block ---
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('user_id');

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    // Назви таблиць
    const balancesTableName = `balances_${userId}`;
    const userTableName = `user_${userId}`; // Назва таблиці користувача

    console.log(`Fetching balances for user ${userId} from tables ${balancesTableName} and ${userTableName}`);

    // --- Inner Try-Catch for DB Operations ---
    try {
      // 1. Отримуємо баланси з таблиці balances_{userId}
      let balancesResult: any[] = []; // Змінено тип для гнучкості
      try {
        balancesResult = await db.query(
          `SELECT * FROM "${balancesTableName}" LIMIT 1`
        );
         console.log(`Raw DB result from ${balancesTableName}:`, JSON.stringify(balancesResult, null, 2));
      } catch (err: any) { // Явна типізація помилки
          if (err.code === '42P01') { // Код помилки PostgreSQL "undefined_table"
              console.log(`Table ${balancesTableName} not found, assuming zero balances.`);
              balancesResult = []; // Вважаємо результат порожнім
          } else {
              throw err; // Перекидаємо інші помилки БД
          }
      }


      const individualBalances: Record<string, number> = {};
      let totalUsdtFromBalances = 0;

      // Ініціалізуємо
      ALL_CURRENCIES.forEach(currency => {
        individualBalances[currency.toUpperCase()] = 0;
      });

      // Розрахунок суми з balances_{userId}
      if (balancesResult && balancesResult.length > 0) {
        const userData = balancesResult[0];
        for (const [column, value] of Object.entries(userData)) {
          const upperColumn = column.toUpperCase();
          if (ALL_CURRENCIES.includes(column.toLowerCase()) && value !== null && value !== undefined) {
            try {
              const balance = parseFloat(value.toString());
              if (!isNaN(balance)) {
                individualBalances[upperColumn] = balance;
                const rate = await getRateToUsdt(upperColumn);
                totalUsdtFromBalances += balance * rate;
              }
            } catch (e) { /* обробка помилки парсингу */ }
          }
        }
      }

      // 2. Отримуємо баланс з таблиці user_{userId}
      let userBalanceResult: any[] = []; // Змінено тип
      let userSpecificBalance = 0;
      try {
          // Припускаємо, що колонка з ID називається 'user_id'
          userBalanceResult = await db.query(
            `SELECT balance FROM "${userTableName}" WHERE user_id = $1 LIMIT 1`, [userId] // Використовуємо параметризований запит
          );
          console.log(`Raw DB result from ${userTableName}:`, JSON.stringify(userBalanceResult, null, 2));

          if (userBalanceResult && userBalanceResult.length > 0 && userBalanceResult[0].balance !== null) {
              userSpecificBalance = parseFloat(userBalanceResult[0].balance.toString());
              if (isNaN(userSpecificBalance)) {
                  userSpecificBalance = 0; // Якщо не число, вважаємо 0
                  console.warn(`Invalid balance value found in ${userTableName} for user ${userId}`);
              }
          } else {
             console.log(`No specific balance found in ${userTableName} for user ${userId}.`);
          }
      } catch (err: any) { // Явна типізація
          if (err.code === '42P01') { // Таблиця не знайдена
              console.log(`Table ${userTableName} not found, assuming zero specific balance.`);
              userSpecificBalance = 0;
          } else if (err.code === '42703') { // Колонка 'balance' або 'user_id' не знайдена
              console.warn(`Column 'balance' or 'user_id' might be missing in ${userTableName}. Assuming zero specific balance.`);
              userSpecificBalance = 0;
          }
           else {
              console.error(`Error querying ${userTableName}:`, err); // Логуємо інші помилки
              userSpecificBalance = 0; // При інших помилках також вважаємо 0
          }
      }

      // 3. Розраховуємо фінальний загальний баланс
      const finalTotalUsdtBalance = totalUsdtFromBalances + userSpecificBalance;

      console.log('Total USDT from Balances Table:', totalUsdtFromBalances);
      console.log('Specific USDT from User Table:', userSpecificBalance);
      console.log('Final Total USDT Balance:', finalTotalUsdtBalance);

       // Переконуємося, що всі валюти є у відповіді
      ALL_CURRENCIES.forEach(currency => {
          const upperCurrency = currency.toUpperCase();
          if (!(upperCurrency in individualBalances)) {
              individualBalances[upperCurrency] = 0;
          }
      });

      return NextResponse.json({
        balances: individualBalances,
        totalUsdtBalance: finalTotalUsdtBalance // Повертаємо комбіновану суму
      });

    } catch (dbError) {
      // Обробка інших помилок БД, які могли виникнути до/після запитів
      console.error(`Unexpected Database related error for user ${userId}:`, dbError);
      return createFallbackResponse();
    }
    // --- Inner Try-Catch Ends ---

  // --- Main Catch Block ---
  } catch (error) {
    console.error('Unexpected error in crypto-balances API:', error);
    return createFallbackResponse(); // Використовуємо хелпер
  }
  // --- Main Catch Block Ends ---
} // Function GET ends 