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

// Розширений список всіх доступних криптовалют та фіатних валют (SUI видалено)
const AVAILABLE_CRYPTOS = [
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
      // Виконуємо запит з використанням pg-promise
      const result = await db.query(
        `SELECT * FROM "${tableName}" LIMIT 1`
      );
      
      // Виводимо в консоль всі дані з таблиці
      console.log(`Raw DB result for ${tableName}:`, JSON.stringify(result, null, 2));
      
      if (result && result.length > 0) {
        console.log('Available columns in the table:', Object.keys(result[0]));
        // Виводимо всі значення
        Object.entries(result[0]).forEach(([key, value]) => {
          console.log(`Column: ${key}, Value: ${value}, Type: ${typeof value}`);
        });
      } else {
        console.log(`No results found for table ${tableName}`);
      }
      
      // Об'єкт для зберігання балансів
      const balances: Record<string, number> = {};
      
      // Спочатку заповнюємо всі балансі нулями
      AVAILABLE_CRYPTOS.forEach(crypto => {
        balances[crypto.toUpperCase()] = 0;
      });
      
      // Якщо знайдено дані, оновлюємо баланси
      if (result && result.length > 0) {
        const userData = result[0];
        
        // Проходимо по всіх полях об'єкта і додаємо їх до балансів
        for (const [column, value] of Object.entries(userData)) {
          // Пропускаємо SUI
          if (column.toLowerCase() === 'sui') continue;
          
          if (value !== null && value !== undefined) {
            try {
              const balance = parseFloat(value.toString());
              if (!isNaN(balance)) {
                balances[column.toUpperCase()] = balance;
                console.log(`Set balance for ${column.toUpperCase()} = ${balance}`);
              }
            } catch (e) {
              console.error(`Error parsing value for ${column}:`, e);
            }
          }
        }
      }
      
      // Спеціальний лог для NOTCOIN
      console.log(`NOTCOIN check - exists in result: ${result && result.length > 0 && 'notcoin' in result[0]}`);
      console.log(`NOTCOIN value before explicit set: ${balances['NOTCOIN']}`);
      
      // Переконуємося, що NOTCOIN включений явно
      if (!result || !result.length || result[0].notcoin === undefined) {
        console.log("Adding default NOTCOIN balance");
        balances['NOTCOIN'] = 0;
      }
      
      console.log('Final balances object:', balances);
      return NextResponse.json(balances);
    } catch (dbError) {
      console.error(`Database error for ${tableName}:`, dbError);
      
      // Спробуємо більш гнучкий підхід - виконати запит до таблиці щоб дізнатися які колонки доступні
      try {
        const tableInfo = await db.query(
          `SELECT column_name FROM information_schema.columns 
           WHERE table_name = '${tableName.replace(/[^a-zA-Z0-9_]/g, '')}'`
        );
        
        console.log(`Table schema for ${tableName}:`, tableInfo);
        
        const availableColumns = tableInfo.map((col: {column_name: string}) => col.column_name);
        // Фільтруємо SUI
        const filteredColumns = availableColumns.filter(col => col.toLowerCase() !== 'sui');
        console.log('Available columns from schema (without SUI):', filteredColumns);
        
        const safeColumns = filteredColumns.length > 0 ? filteredColumns.join(', ') : '*';
        
        const safeResult = await db.query(
          `SELECT ${safeColumns} FROM "${tableName}" LIMIT 1`
        );
        
        console.log(`Safe query result:`, safeResult);
        
        const fallbackBalances: Record<string, number> = {};
        
        // Заповнюємо всі можливі валюти нулями
        AVAILABLE_CRYPTOS.forEach(crypto => {
          fallbackBalances[crypto.toUpperCase()] = 0;
        });
        
        // Додаємо наявні баланси
        if (safeResult && safeResult.length > 0) {
          const userData = safeResult[0];
          
          filteredColumns.forEach((column: string) => {
            if (userData[column] !== undefined && userData[column] !== null) {
              try {
                const balance = parseFloat(userData[column].toString());
                if (!isNaN(balance)) {
                  fallbackBalances[column.toUpperCase()] = balance;
                  console.log(`Safe query: set balance for ${column.toUpperCase()} = ${balance}`);
                }
              } catch (e) {
                console.error(`Error parsing value for ${column}:`, e);
              }
            }
          });
        }
        
        // Переконуємося, що NOTCOIN включений явно
        console.log(`NOTCOIN fallback value before explicit set: ${fallbackBalances['NOTCOIN']}`);
        fallbackBalances['NOTCOIN'] = fallbackBalances['NOTCOIN'] || 0;
        
        console.log('Final fallback balances:', fallbackBalances);
        return NextResponse.json(fallbackBalances);
      } catch (schemaError) {
        console.error('Error getting table schema:', schemaError);
      }
    }
    
    // Якщо все пішло не так, повертаємо пусті баланси
    const emptyBalances: Record<string, number> = {};
    AVAILABLE_CRYPTOS.forEach(crypto => {
      emptyBalances[crypto.toUpperCase()] = 0;
    });
    
    // Переконуємося, що NOTCOIN включений явно
    emptyBalances['NOTCOIN'] = 0;
    
    console.log('Returning empty balances as last resort:', emptyBalances);
    return NextResponse.json(emptyBalances);
  } catch (error) {
    console.error('Error in crypto-balances API:', error);
    
    // Повертаємо запасну відповідь з усіма нульовими балансами
    const fallbackBalances: Record<string, number> = {};
    AVAILABLE_CRYPTOS.forEach(crypto => {
      fallbackBalances[crypto.toUpperCase()] = 0;
    });
    
    // Переконуємося, що NOTCOIN включений явно
    fallbackBalances['NOTCOIN'] = 0;
    
    return NextResponse.json(fallbackBalances);
  }
} 