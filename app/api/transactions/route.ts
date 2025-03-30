import { NextResponse } from "next/server";
import { Pool } from 'pg';

// Инициализация пула подключений к базе данных
const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

// Получение сделок пользователя (GET)
export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get('user_id');
  
  if (!userId) {
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }
  
  let client;
  const userTransactionsTable = `transactions_${userId}`;
  
  try {
    client = await pool.connect();
    
    // Проверяем существование таблицы сделок пользователя
    const tableCheckResult = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = $1
      )
    `, [userTransactionsTable]);
    
    const tableExists = tableCheckResult.rows[0].exists;
    
    // Создаем таблицу пользователя, если она не существует
    if (!tableExists) {
      await client.query(`
        CREATE TABLE ${userTransactionsTable} (
          id SERIAL PRIMARY KEY,
          type TEXT NOT NULL,
          amount TEXT NOT NULL,
          created_at BIGINT NOT NULL,
          expiry_time BIGINT NOT NULL,
          status TEXT NOT NULL,
          preliminary_result TEXT,
          profit_loss NUMERIC,
          balance_updated BOOLEAN DEFAULT false,
          pair TEXT
        )
      `);
    }
    
    // Получаем 10 последних сделок пользователя
    const transactions = await client.query(`
      SELECT * FROM ${userTransactionsTable} 
      ORDER BY created_at DESC 
      LIMIT 10
    `);
    
    // Преобразуем числовые строки в числа перед отправкой
    const formattedTransactions = transactions.rows.map(row => {
      // Переконуємося, що timestamp та expiry_time - это числа
      const timestamp = row.timestamp ? parseInt(row.timestamp, 10) : null;
      const expiry_time = row.expiry_time ? parseInt(row.expiry_time, 10) : null;
      
      // Переконуємося, що profit_loss - это число или null
      let profit_loss = row.profit_loss !== null && row.profit_loss !== undefined 
                          ? parseFloat(row.profit_loss) 
                          : null;
      // Якщо після parseFloat все ще NaN, встановлюємо null
      if (isNaN(profit_loss)) {
        profit_loss = null; 
      }

      return {
        ...row,
        // Перейменовано для ясності та відповідності компоненту
        timestamp: timestamp, 
        expiryTime: expiry_time, 
        profit_loss: profit_loss,
        // Перетворюємо інші необхідні поля, якщо вони є BigInt або Numeric
        amount: row.amount !== null ? parseFloat(row.amount) : null,
        openPrice: row.open_price !== null ? parseFloat(row.open_price) : null,
        closePrice: row.close_price !== null ? parseFloat(row.close_price) : null,
      };
    });
    
    // Перевіряємо, чи всі закриті угоди мають правильний результат (profit_loss) відповідно до sdelka_mode
    try {
      // Отримуємо актуальне значення sdelka_mode
      const userResult = await client.query(`
        SELECT sdelka_mode FROM user_${userId}
        LIMIT 1
      `);
      
      if (userResult.rows.length > 0) {
        const sdelkaMode = userResult.rows[0].sdelka_mode;
        const isWin = sdelkaMode === 'true' || sdelkaMode === 'win';
        
        // Перевіряємо всі закриті угоди
        let needsFixCount = 0;
        for (const transaction of formattedTransactions) {
          if (transaction.status === 'completed' && transaction.profit_loss !== null) {
            if ((isWin && transaction.profit_loss <= 0) || (!isWin && transaction.profit_loss > 0)) {
              needsFixCount++;
            }
          }
        }
        
        // Якщо є угоди для виправлення, додаємо цю інформацію в результат
        if (needsFixCount > 0) {
          console.warn(`⚠️ У користувача ${userId} виявлено ${needsFixCount} угод з неправильним результатом`);
          // Додаємо поле для відображення попередження клієнту
          return NextResponse.json({
            success: true,
            transactions: formattedTransactions,
            warning: `Виявлено ${needsFixCount} угод з невідповідним результатом. Натисніть "Виправити всі угоди".`
          });
        }
      }
    } catch (verifyError) {
      console.error('Помилка при перевірці угод:', verifyError);
    }

    // Повертаємо дані як зазвичай, якщо немає помилок
    return NextResponse.json({
      success: true,
      transactions: formattedTransactions
    });
  } catch (error: unknown) {
    console.error("Ошибка при получении сделок:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  } finally {
    if (client) client.release();
  }
}

// Добавление новой сделки (POST)
export async function POST(request: Request) {
  try {
    const { userId, transaction } = await request.json();
    
    if (!userId || !transaction) {
      return NextResponse.json({ error: "userId and transaction are required" }, { status: 400 });
    }
    
    const client = await pool.connect();
    const userTransactionsTable = `transactions_${userId}`;
    
    try {
      // Проверяем существование таблицы сделок пользователя
      const tableCheckResult = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTransactionsTable]);
      
      const tableExists = tableCheckResult.rows[0].exists;
      
      // Создаем таблицу пользователя, если она не существует
      if (!tableExists) {
        await client.query(`
          CREATE TABLE ${userTransactionsTable} (
            id SERIAL PRIMARY KEY,
            type TEXT NOT NULL,
            amount TEXT NOT NULL,
            created_at BIGINT NOT NULL,
            expiry_time BIGINT NOT NULL,
            status TEXT NOT NULL,
            preliminary_result TEXT,
            profit_loss NUMERIC,
            balance_updated BOOLEAN DEFAULT false,
            pair TEXT
          )
        `);
      }
      
      // Добавляем новую сделку
      const result = await client.query(`
        INSERT INTO ${userTransactionsTable} (
          type, amount, created_at, expiry_time, 
          status, preliminary_result, profit_loss, balance_updated, pair
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *
      `, [
        transaction.type,
        transaction.amount,
        transaction.timestamp,
        transaction.expiryTime,
        transaction.status,
        transaction.preliminaryResult || 'pending',
        transaction.profitLoss || null,
        transaction.balanceUpdated || false,
        transaction.pair || ''
      ]);
      
      return NextResponse.json({
        success: true,
        transaction: result.rows[0]
      });
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    console.error("Ошибка при добавлении сделки:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
}

// Обновление статуса сделки (PATCH)
export async function PATCH(request: Request) {
  try {
    const { userId, transactionId, updates } = await request.json();
    
    if (!userId || !transactionId) {
      return NextResponse.json({ error: "userId та transactionId обов'язкові" }, { status: 400 });
    }
    
    console.log(`
========= TRANSACTION UPDATE REQUEST =========
User ID: ${userId}
Transaction ID: ${transactionId}
Updates: ${JSON.stringify(updates)}
Timestamp: ${new Date().toISOString()}
==============================
    `);

    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      const userTable = `user_${userId}`;
      const statTable = `stat_${userId}`;
      
      // Перевіряємо, чи існує таблиця
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTransactionsTable.toLowerCase()]);
      
      if (!tableExists.rows[0].exists) {
        throw new Error(`Таблиця ${userTransactionsTable} не існує`);
      }
      
      // Перевіряємо, чи існує транзакція
      const transactionExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM ${userTransactionsTable}
          WHERE id = $1
        )
      `, [transactionId]);
      
      if (!transactionExists.rows[0].exists) {
        throw new Error(`Транзакція з ID ${transactionId} не знайдена`);
      }
      
      // Отримуємо поточний sdelka_mode і баланс користувача
      const userResult = await client.query(`
        SELECT sdelka_mode, balance FROM ${userTable}
        WHERE id = (SELECT MIN(id) FROM ${userTable})
      `);
      
      let sdelkaMode = 'off';
      let currentBalance = 0;
      
      if (userResult.rows.length > 0) {
        sdelkaMode = userResult.rows[0].sdelka_mode;
        currentBalance = parseFloat(userResult.rows[0].balance) || 0;
      }
      
      // Отримуємо поточний стан угоди перед оновленням
      const currentTradeResult = await client.query(`
        SELECT * FROM ${userTransactionsTable}
        WHERE id = $1
      `, [transactionId]);
      
      const currentTrade = currentTradeResult.rows[0];
      
      // Перевіряємо, чи це закриття угоди і чи потрібно оновити баланс
      let shouldUpdateBalance = false;
      let balanceChangeAmount = 0;
      
      if (updates.status === 'completed') {  // Прибираємо перевірку balance_updated
        // Перевіряємо, чи угода вже закрита і баланс оновлено
        const balanceAlreadyUpdated = currentTrade.status === 'completed' && 
                                      currentTrade.balance_updated === true;
        
        if (!balanceAlreadyUpdated) {
          // Отримуємо суму угоди
          const amount = parseFloat(currentTrade.amount);
          const isWin = sdelkaMode === 'win';
          
          // Розраховуємо правильний прибуток згідно з режимом
          let correctProfit;
          if (isWin) {
            correctProfit = amount * 0.8; // 80% від суми для режиму "win"
          } else {
            correctProfit = -Math.abs(amount); // Повна втрата для режиму "off"
          }
          
          // Округляємо до двох знаків після коми
          const roundedProfit = Math.round(correctProfit * 100) / 100;
          
          // Оновлюємо результат відповідно до режиму
          updates.profitLoss = roundedProfit;
          updates.preliminaryResult = isWin ? 'win' : 'loss';
          updates.balanceUpdated = true; // Позначаємо, що баланс буде оновлено
          
          // Встановлюємо параметри для оновлення балансу
          shouldUpdateBalance = true;
          balanceChangeAmount = roundedProfit;
          
          console.log(`
========= КОРЕКЦІЯ РЕЗУЛЬТАТУ ЗГІДНО З РЕЖИМОМ =========
User ID: ${userId}
Trade ID: ${transactionId}
sdelka_mode: ${sdelkaMode}
isWin: ${isWin}
Сума угоди: ${amount}
Розрахований правильний прибуток: ${roundedProfit}
Поточний баланс: ${currentBalance}
Новий баланс буде: ${currentBalance + roundedProfit}
======================================================
          `);
        } else {
          console.log(`Угода ${transactionId} вже закрита і баланс оновлено. Пропускаємо оновлення балансу.`);
        }
      }
      
      // Формуємо SQL запит для оновлення
      const updateFields = [];
      const updateValues = [transactionId]; // Перший параметр - transactionId
      let paramCounter = 2; // Починаємо з 2, бо перший параметр - transactionId
      
      // Перетворюємо оновлення в SQL запит
      for (const [key, value] of Object.entries(updates)) {
        // Перетворюємо camelCase в snake_case
        const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
        updateFields.push(`${dbKey} = $${paramCounter}`);
        updateValues.push(value);
        paramCounter++;
      }
      
      // Виконуємо оновлення транзакції
      if (updateFields.length > 0) {
        const updateQuery = `
          UPDATE ${userTransactionsTable}
          SET ${updateFields.join(', ')}
          WHERE id = $1
          RETURNING *
        `;
        
        console.log(`SQL запит на оновлення: ${updateQuery}`);
        const updateResult = await client.query(updateQuery, updateValues);
        
        // Якщо потрібно оновити баланс і статистику
        if (shouldUpdateBalance) {
          try {
            // Оновлюємо баланс користувача
            const newBalance = currentBalance + balanceChangeAmount;
            await client.query(`
              UPDATE ${userTable}
              SET balance = $1
              WHERE id = (SELECT MIN(id) FROM ${userTable})
            `, [newBalance]);
            
            // Тільки після цього позначаємо угоду як таку, що вже оновила баланс
            await client.query(`
              UPDATE ${userTransactionsTable}
              SET balance_updated = true
              WHERE id = $1
            `, [transactionId]);
            
            console.log(`
========= BALANCE UPDATED =========
User ID: ${userId}
Previous Balance: ${currentBalance}
Change Amount: ${balanceChangeAmount}
New Balance: ${newBalance}
Balance Update Flag: true
================================
            `);
            
            // Оновлюємо статистику
            const column = balanceChangeAmount > 0 ? 'green' : 'red';
            
            // Перевіряємо існування таблиці статистики
            const statTableExists = await client.query(`
              SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_name = $1
              )
            `, [statTable.toLowerCase()]);
            
            if (statTableExists.rows[0].exists) {
              // Оновлюємо статистику - зменшуємо white і збільшуємо green або red
              await client.query(`
                UPDATE ${statTable}
                SET 
                  white = GREATEST(white - 1, 0),
                  ${column} = ${column} + 1
                WHERE id = (SELECT MIN(id) FROM ${statTable})
              `);
              
              console.log(`Статистику оновлено: ${column} +1, white -1`);
            }
            
            return {
              success: true,
              message: "Угоду успішно оновлено",
              transaction: updateResult.rows[0],
              balanceUpdated: shouldUpdateBalance,
              balanceChange: balanceChangeAmount
            };
          } catch (error) {
            console.error("Помилка при оновленні балансу:", error);
            
            // Важливо! Якщо виникла помилка, баланс не був оновлений,
            // тому balance_updated має залишатися false
            updates.balanceUpdated = false;
          }
        } else {
          return {
            success: false,
            message: "Немає полів для оновлення"
          };
        }
      }
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("ПОМИЛКА В API /api/transactions (PATCH):", error);
    
    return NextResponse.json({
      error: "Помилка при оновленні угоди",
      details: error instanceof Error ? error.message : "Невідома помилка",
      stack: error instanceof Error ? error.stack : null
    }, { status: 500 });
  }
}