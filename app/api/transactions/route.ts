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
    const formattedTransactions = transactions.rows.map(row => ({
      ...row,
      created_at: parseInt(row.created_at),
      expiry_time: parseInt(row.expiry_time),
      // Преобразуем остальные поля при необходимости
      profit_loss: row.profit_loss !== null ? parseFloat(row.profit_loss) : null,
      // Переконуємося, що поле balance_updated явно конвертовано в булеве значення
      balance_updated: row.balance_updated === true
    }));
    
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
      
      // Получаем количество сделок пользователя
      const countResult = await client.query(`
        SELECT COUNT(*) FROM ${userTransactionsTable}
      `);
      
      const transactionCount = parseInt(countResult.rows[0].count);
      
      // Если у пользователя уже 10 сделок, удаляем самую старую
      if (transactionCount >= 10) {
        await client.query(`
          DELETE FROM ${userTransactionsTable} 
          WHERE id = (
            SELECT id FROM ${userTransactionsTable} 
            ORDER BY created_at ASC 
            LIMIT 1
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
    
    if (!userId || !transactionId || !updates) {
      return NextResponse.json({ 
        error: "userId, transactionId and updates are required" 
      }, { status: 400 });
    }
    
    const client = await pool.connect();
    const userTransactionsTable = `transactions_${userId}`;
    
    try {
      // Проверяем существование таблицы
      const tableCheckResult = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTransactionsTable]);
      
      if (!tableCheckResult.rows[0].exists) {
        return NextResponse.json({
          error: "User transactions table does not exist"
        }, { status: 404 });
      }
      
      // Формируем SET часть запроса на основе переданных обновлений
      const setClause = Object.entries(updates)
        .map(([key, _], index) => {
          // Преобразуем camelCase в snake_case для базы данных
          const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
          return `${dbKey} = $${index + 2}`;
        })
        .join(', ');
      
      const values = [
        transactionId,
        ...Object.values(updates)
      ];
      
      const result = await client.query(`
        UPDATE ${userTransactionsTable} 
        SET ${setClause} 
        WHERE id = $1
        RETURNING *
      `, values);
      
      if (result.rowCount === 0) {
        return NextResponse.json({ 
          error: "Transaction not found" 
        }, { status: 404 });
      }
      
      return NextResponse.json({
        success: true,
        transaction: result.rows[0]
      });
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    console.error("Ошибка при обновлении сделки:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error" 
    }, { status: 500 });
  }
}