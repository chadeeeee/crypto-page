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

// Масив відомих валют для пошуку в колонках
const ALL_CURRENCIES = [
  'btc', 'eth', 'usdt', 'ton', 'usdc', 'bnb', 'sol', 'doge', 'ada', 'trx', 
  'dot', 'link', 'ltc', 'uni', 'etc', 'apt', 'fil', 'render', 'atom', 
  'op', 'grt', 'aave', 'not', 'usd', 'kzt', 'byn', 'rub'
];

// Курси валют до USDT
const CURRENCY_RATES_TO_USDT: Record<string, number> = {
  'BTC': 62000,
  'ETH': 3000,
  'USDT': 1,
  'TON': 5.5,
  'USDC': 1,
  'BNB': 550,
  'SOL': 150,
  'DOGE': 0.14,
  'ADA': 0.45,
  'TRX': 0.12,
  'DOT': 6.6,
  'LINK': 15.8,
  'LTC': 82,
  'UNI': 10,
  'ETC': 24,
  'APT': 8.5,
  'FIL': 5.5,
  'RENDER': 7.75,
  'ATOM': 9.1,
  'OP': 2.8,
  'GRT': 0.25,
  'AAVE': 93,
  'NOT': 1,
  'USD': 1,
  'KZT': 0.0022,
  'BYN': 0.31,
  'RUB': 0.011
};

// Функція для отримання курсу валюти до USDT
function getRateToUsdt(currency: string): number {
  const upperCurrency = currency.toUpperCase();
  return CURRENCY_RATES_TO_USDT[upperCurrency] || 1;
}

// Створення запасної відповіді з порожніми балансами
function createFallbackResponse() {
  return NextResponse.json({
    balances: [],
    totalUsdtBalance: '0'
  });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('user_id');

    console.log("Отримано user_id:", userId);

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    const balancesTableName = `balances_${userId}`;
    console.log(`Отримую баланси з таблиці ${balancesTableName}`);

    try {
      // Отримуємо всі дані з таблиці балансів
      const query = `SELECT * FROM "${balancesTableName}" LIMIT 1`;
      console.log("SQL запит:", query);
      
      const balancesResult = await db.query(query);
      console.log("Результат запиту:", JSON.stringify(balancesResult, null, 2));

      if (!balancesResult || balancesResult.length === 0) {
        console.log(`Дані не знайдено в таблиці ${balancesTableName}`);
        return NextResponse.json({
          balances: [],
          totalUsdtBalance: '0',
          rawData: {}
        });
      }

      // Отримуємо дані з першого рядка (зазвичай один рядок з балансами криптовалют)
      const userData = balancesResult[0];
      console.log("Отримані дані:", JSON.stringify(userData, null, 2));
      
      // Масив для зберігання оброблених балансів
      const balancesArray = [];
      let totalUsdtBalance = 0;

      // Обробляємо кожну колонку як потенційну валюту
      for (const [column, value] of Object.entries(userData)) {
        const columnLower = column.toLowerCase();
        
        // Перевіряємо, чи колонка є в списку валют і має значення
        if (ALL_CURRENCIES.includes(columnLower) && value !== null) {
          try {
            // Перетворюємо значення в число
            const balance = parseFloat(value.toString());
            
            if (!isNaN(balance)) {
              const rate = getRateToUsdt(column);
              const usdtValue = balance * rate;
              
              console.log(`${column.toUpperCase()}: ${balance} * ${rate} = ${usdtValue} USDT`);
              
              balancesArray.push({
                asset: column.toUpperCase(),
                balance: balance.toString(),
                usdtEquivalent: usdtValue.toString(),
                rate: rate
              });
              
              // Додаємо до загального балансу
              totalUsdtBalance += usdtValue;
            }
          } catch (error) {
            console.error(`Помилка обробки ${column}:`, error);
          }
        }
      }

      console.log("Загальний баланс USDT:", totalUsdtBalance);
      console.log("Баланси для відповіді:", JSON.stringify(balancesArray, null, 2));
      
      // Повертаємо результат з усіма даними
      return NextResponse.json({
        balances: balancesArray,
        totalUsdtBalance: totalUsdtBalance.toString(),
        rawData: userData
      });
      
    } catch (error: any) {
      console.error(`Помилка бази даних для ${userId}:`, error);
      
      // Перевіряємо, чи помилка пов'язана з відсутністю таблиці
      if (error.code === '42P01') {
        console.log(`Таблиця ${balancesTableName} не існує`);
        return NextResponse.json({
          balances: [],
          totalUsdtBalance: '0',
          error: 'Table does not exist'
        });
      }
      
      throw error;
    }
  } catch (error: any) {
    console.error('Непередбачена помилка:', error);
    return NextResponse.json({
      error: 'Internal server error',
      message: error.message
    }, { status: 500 });
  }
} 