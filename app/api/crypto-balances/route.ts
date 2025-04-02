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
    
    // Додаткові резервні курси для фіатних валют
    const FALLBACK_FIAT_RATES = {
        KZT: 0.0022, // приблизно 450 KZT за 1 USD
        BYN: 0.31,   // приблизно 3.2 BYN за 1 USD
        RUB: 0.011,  // приблизно 90 RUB за 1 USD
        PIN: 1.0     // припускаю, що це 1:1
    };
    
    // Спочатку перевіряємо основні курси
    if (PLACEHOLDER_RATES_TO_USDT[upperCurrency] !== undefined) {
        return PLACEHOLDER_RATES_TO_USDT[upperCurrency];
    }
    
    // Якщо не знайдено, перевіряємо резервні курси для фіатних валют
    if (FALLBACK_FIAT_RATES[upperCurrency] !== undefined) {
        console.log(`Using fallback rate for ${upperCurrency}: ${FALLBACK_FIAT_RATES[upperCurrency]}`);
        return FALLBACK_FIAT_RATES[upperCurrency];
    }
    
    // Якщо все одно не знайдено, повертаємо 1:1 і логуємо
    console.warn(`⚠️ No rate found for ${upperCurrency}, using 1:1 fallback`);
    return 1.0;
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
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('user_id');

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    const balancesTableName = `balances_${userId}`;
    const userTableName = `user_${userId}`;
    console.log(`Fetching balances for user ${userId} from tables ${balancesTableName} and ${userTableName}`);

    try {
      // 1. Отримуємо баланси з таблиці balances_{userId}
      let balancesResult: any[] = [];
      try {
        balancesResult = await db.query(`SELECT * FROM "${balancesTableName}" LIMIT 1`);
        console.log(`Raw DB result from ${balancesTableName}:`, JSON.stringify(balancesResult, null, 2));
      } catch (err: any) {
        if (err.code === '42P01') {
          console.log(`Table ${balancesTableName} not found, assuming zero balances.`);
          balancesResult = [];
        } else {
          throw err;
        }
      }

      // 2. Отримуємо баланс USDT з таблиці user_{userId}
      let userUsdtBalance = 0;
      try {
        const userResult = await db.query(`SELECT balance FROM "${userTableName}" LIMIT 1`);
        if (userResult && userResult.length > 0) {
          userUsdtBalance = parseFloat(userResult[0].balance || '0');
          console.log(`User USDT balance from ${userTableName}:`, userUsdtBalance);
        }
      } catch (err: any) {
        console.log(`Couldn't fetch balance from user table: ${err.message}`);
      }

      const individualBalances: Record<string, number> = {};
      let totalUsdtFromBalances = 0; // Сума з балансів крипти

      // Ініціалізуємо всі відомі валюти нулями
      ALL_CURRENCIES.forEach(currency => {
        individualBalances[currency.toUpperCase()] = 0;
      });

      // Розрахунок індивідуальних балансів та загальної суми в USDT
      if (balancesResult && balancesResult.length > 0) {
        const userData = balancesResult[0];
        for (const [column, value] of Object.entries(userData)) {
          const upperColumn = column.toUpperCase();
          // Перевіряємо, чи колонка є в списку відомих валют
          if (ALL_CURRENCIES.includes(column.toLowerCase()) && value !== null && value !== undefined) {
            try {
              const balance = parseFloat(value.toString());
              if (!isNaN(balance)) {
                individualBalances[upperColumn] = balance; // Зберігаємо індивідуальний баланс
                const rate = await getRateToUsdt(upperColumn); // Отримуємо курс до USDT
                totalUsdtFromBalances += balance * rate; // Додаємо USDT еквівалент до загальної суми
              }
            } catch (e) { console.error(`Parse error for ${column}:`, e); }
          }
        }
      }

      // Загальний баланс USDT - сума з balances + баланс з user table
      const totalUsdtBalance = totalUsdtFromBalances + userUsdtBalance;

      console.log('Final individual balances:', individualBalances);
      console.log('USDT from balances table:', totalUsdtFromBalances);
      console.log('USDT from user table:', userUsdtBalance);
      console.log('Final Total USDT Balance (Sent to Frontend):', totalUsdtBalance);

      // Додаємо баланс USDT з user table до індивідуальних балансів
      if (userUsdtBalance > 0) {
        individualBalances["USDT"] = (individualBalances["USDT"] || 0) + userUsdtBalance;
      }

      // Повертаємо індивідуальні баланси та розраховану загальну суму
      return NextResponse.json({
        balances: [
          { asset: "BTC", balance: individualBalances["BTC"].toString() },
          { asset: "ETH", balance: individualBalances["ETH"].toString() },
          { asset: "USDT", balance: individualBalances["USDT"].toString() },
          { asset: "TON", balance: individualBalances["TON"].toString() },
          { asset: "USDC", balance: individualBalances["USDC"].toString() },
          { asset: "BNB", balance: individualBalances["BNB"].toString() },
          { asset: "SOL", balance: individualBalances["SOL"].toString() },
          { asset: "DOGE", balance: individualBalances["DOGE"].toString() },
          { asset: "ADA", balance: individualBalances["ADA"].toString() },
          { asset: "TRX", balance: individualBalances["TRX"].toString() },
          { asset: "DOT", balance: individualBalances["DOT"].toString() },
          { asset: "LINK", balance: individualBalances["LINK"].toString() },
          { asset: "LTC", balance: individualBalances["LTC"].toString() },
          { asset: "UNI", balance: individualBalances["UNI"].toString() },
          { asset: "ETC", balance: individualBalances["ETC"].toString() },
          { asset: "APT", balance: individualBalances["APT"].toString() },
          { asset: "FIL", balance: individualBalances["FIL"].toString() },
          { asset: "RENDER", balance: individualBalances["RENDER"].toString() },
          { asset: "ATOM", balance: individualBalances["ATOM"].toString() },
          { asset: "OP", balance: individualBalances["OP"].toString() },
          { asset: "GRT", balance: individualBalances["GRT"].toString() },
          { asset: "AAVE", balance: individualBalances["AAVE"].toString() },
          { asset: "NOTCOIN", balance: individualBalances["NOTCOIN"].toString() },
          { asset: "BYN", balance: individualBalances["BYN"].toString() },
          { asset: "KZT", balance: individualBalances["KZT"].toString() },
          { asset: "PIN", balance: individualBalances["PIN"].toString() },
          { asset: "RUB", balance: individualBalances["RUB"].toString() }
        ],
        totalUsdtBalance: totalUsdtBalance.toString(),
        usdt_from_user_table: userUsdtBalance.toString()
      });
    } catch (dbError) {
      console.error(`Database error for user ${userId}:`, dbError);
      return createFallbackResponse();
    }
  } catch (error) {
    console.error('Unexpected error in crypto-balances API:', error);
    return createFallbackResponse();
  }
} 