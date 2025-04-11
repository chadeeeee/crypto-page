import { NextResponse } from "next/server";
import { Pool } from 'pg';
import db from '@/lib/db'; // Импортируем db для запроса к 'settings'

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
      
      // Переконуємося, що profit_loss - это число или 0
      let profit_loss = row.profit_loss !== null && row.profit_loss !== undefined 
                          ? parseFloat(row.profit_loss) 
                          : 0; // Повертаємо 0 замість null
      // Якщо після parseFloat все ще NaN, встановлюємо 0
      if (isNaN(profit_loss)) {
        profit_loss = 0; // Повертаємо 0 замість null
      }

      return {
        ...row,
        // Перейменовано для ясності та відповідності компоненту
        timestamp: timestamp, 
        expiryTime: expiry_time, 
        profit_loss: profit_loss, // Тепер завжди number
        // Перетворюємо інші необхідні поля, якщо вони є BigInt або Numeric
        amount: row.amount !== null ? parseFloat(row.amount) : null,
        openPrice: row.open_price !== null ? parseFloat(row.open_price) : 0,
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
  let client;
  try {
    const { userId, transactionId, updates } = await request.json();
    
    if (!userId || !transactionId || !updates) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    
    client = await pool.connect();
    const userTransactionsTable = `transactions_${userId}`;
    
    // --- Начало транзакции --- 
    await client.query('BEGIN');

    try {
      // Отримуємо поточну угоду
      const currentTradeResult = await client.query(`
        SELECT * FROM ${userTransactionsTable}
        WHERE id = $1 FOR UPDATE
      `, [transactionId]);
      
      if (currentTradeResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: "Trade not found" }, { status: 404 });
      }
      
      const currentTrade = currentTradeResult.rows[0];
      const now = Date.now();
      
      // Перевіряємо, чи настав час експірації
      const isExpired = now >= parseInt(currentTrade.expiry_time);
      
      // --- Додано отримання win_percent з таблиці settings --- 
      let winPercent = 0.8; // Дефолтне значення
      try {
        const settingsResult = await db.query(
          `SELECT win_percent FROM settings WHERE user_id = $1`,
          [userId]
        );
        if (settingsResult.rows.length > 0) {
          const rawWinPercent = settingsResult.rows[0].win_percent;
          const parsedWinPercent = parseFloat(rawWinPercent);
          if (!isNaN(parsedWinPercent) && parsedWinPercent > 0) {
            winPercent = parsedWinPercent;
          }
        }
      } catch (settingsError) {
        console.error(`[API Transactions PATCH] Error fetching win_percent for user ${userId}, using default:`, settingsError);
        // Використовуємо дефолтне значення при помилці
      }
      console.log(`[API Transactions PATCH] User ${userId}, Trade ${transactionId}: Using win_percent = ${winPercent}`);
      // --- Кінець отримання win_percent ---

      // Оновлюємо угоду тільки якщо:
      // 1. Передано статус 'completed'
      // 2. Настав час експірації
      // 3. Статус ще не 'completed' (щоб уникнути повторного оновлення)
      if (updates.status === 'completed' && isExpired && currentTrade.status !== 'completed') {
        const amount = parseFloat(currentTrade.amount);
        const isWin = currentTrade.preliminary_result === 'win';
        
        // Розраховуємо правильний прибуток з використанням отриманого win_percent
        let correctProfit;
        if (isWin) {
          if (winPercent > 1) {
            correctProfit = amount * (winPercent / 100);
          } else {
            correctProfit = amount * winPercent;
          }
        } else {
          correctProfit = -Math.abs(amount);
        }
        
        const roundedProfit = Math.round(correctProfit * 100) / 100;
        
        // Оновлюємо дані для запиту
        updates.profitLoss = roundedProfit;
        updates.preliminaryResult = isWin ? 'win' : 'loss'; // Встановлюємо остаточний результат
        updates.status = 'completed'; // Встановлюємо статус
        updates.balanceUpdated = false; // Баланс не оновлюємо тут, це може бути окремий крок
        
        console.log(`
========= TRADE COMPLETION VIA PATCH =========
User ID: ${userId}
Trade ID: ${transactionId}
Amount: ${amount}
Calculated Profit: ${roundedProfit} (using win_percent: ${winPercent})
Is Win: ${isWin}
Expired: ${isExpired}
Timestamp: ${new Date(now).toISOString()}
===========================================
        `);
      } else if (updates.status === 'completed' && !isExpired) {
        // Якщо намагаються закрити угоду до експірації через цей PATCH (нештатна ситуація)
        console.warn(`[API Transactions PATCH] Attempted to complete trade ${transactionId} before expiry.`);
        // Не дозволяємо оновлення статусу до completed, якщо не час
        delete updates.status;
        delete updates.profitLoss;
        delete updates.preliminaryResult;
        delete updates.balanceUpdated;
      }

      // --- Побудова SQL-запиту для оновлення --- 
      const setClauses = [];
      const values = [];
      let valueIndex = 1;
      
      // --- Явно перевіряємо та додаємо тільки дозволені поля --- 
      const allowedKeys = {
        status: 'status',
        preliminaryResult: 'preliminary_result',
        profitLoss: 'profit_loss',
        balanceUpdated: 'balance_updated'
        // Додайте інші дозволені поля, якщо потрібно
      };

      for (const key in updates) {
        if (key in allowedKeys) { // Перевіряємо, чи ключ є в списку дозволених
          const dbKey = allowedKeys[key as keyof typeof allowedKeys]; // Отримуємо ім'я колонки БД
          setClauses.push(`${dbKey} = $${valueIndex++}`);
          values.push(updates[key]);
        }
      }
      // --- Кінець перевірки дозволених полів ---

      if (setClauses.length > 0) {
        const updateQuery = `
          UPDATE ${userTransactionsTable}
          SET ${setClauses.join(', ')}
          WHERE id = $${valueIndex}
          RETURNING *
        `;
        values.push(transactionId);

        const result = await client.query(updateQuery, values);
        
        await client.query('COMMIT'); // --- Завершення транзакції --- 

        return NextResponse.json({
          success: true,
          transaction: result.rows[0]
        });
      } else {
        // Якщо немає полів для оновлення (наприклад, спроба закрити до експірації)
        await client.query('ROLLBACK'); // --- Відкат транзакції --- 
        return NextResponse.json({
          success: false, 
          message: "No valid updates provided or trade not ready to complete",
          transaction: currentTrade // Повертаємо поточний стан
        }, { status: 400 });
      }
    } catch (error) {
      await client.query('ROLLBACK'); // --- Відкат транзакції при помилці --- 
      throw error; // Перекидаємо помилку далі
    }
  } catch (error: unknown) {
    console.error("Ошибка при обновлении сделки:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  } finally {
    if (client) client.release();
  }
}