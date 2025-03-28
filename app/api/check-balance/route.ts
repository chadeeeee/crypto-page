import { NextResponse } from "next/server";
import { Pool } from 'pg';

// Ініціалізація пулу з'єднань із базою даних
const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get('user_id');
  
  if (!userId) {
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }
  
  const userTableName = `user_${userId}`;
  let client;
  
  try {
    // Отримання з'єднання з пулу
    client = await pool.connect();
    
    // Перевірка, чи існує таблиця
    const tableCheckResult = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = $1
      )
    `, [userTableName]);
    
    const tableExists = tableCheckResult.rows[0].exists;
    
    let tableCreated = false;
    let initialBalanceSet = false;
    let currentBalance = null;
    let balanceUpdated = false;
    
    // Якщо таблиці не існує, створюємо її
    if (!tableExists) {
      await client.query(`
        CREATE TABLE ${userTableName} (
          id SERIAL PRIMARY KEY,
          balance NUMERIC DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      tableCreated = true;
    }
    
    // Перевіряємо, чи є записи в таблиці
    const countResult = await client.query(`SELECT COUNT(*) FROM ${userTableName}`);
    
    // Якщо записів немає, додаємо початковий запис з балансом 100
    if (parseInt(countResult.rows[0].count) === 0) {
      await client.query(`INSERT INTO ${userTableName} (balance) VALUES (100)`);
      initialBalanceSet = true;
    }
    
    // Отримуємо поточний баланс
    const balanceResult = await client.query(`SELECT balance FROM ${userTableName} LIMIT 1`);
    currentBalance = parseFloat(balanceResult.rows[0].balance) || 0;
    
    // Тестове оновлення балансу (+1)
    await client.query(`
      UPDATE ${userTableName} 
      SET balance = balance + 1, 
      updated_at = CURRENT_TIMESTAMP
    `);
    
    // Перевіряємо, що баланс був оновлений
    const updatedBalanceResult = await client.query(`SELECT balance FROM ${userTableName} LIMIT 1`);
    const updatedBalance = parseFloat(updatedBalanceResult.rows[0].balance) || 0;
    
    balanceUpdated = updatedBalance === currentBalance + 1;
    
    return NextResponse.json({
      success: true,
      userId,
      tableName: userTableName,
      diagnostics: {
        tableExists,
        tableCreated,
        initialBalanceSet,
        currentBalance,
        updatedBalance,
        balanceUpdated,
        dbConnection: "success"
      }
    });
  } catch (error: unknown) {
    console.error("Помилка при перевірці балансу:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error",
      userId,
      tableName: userTableName
    }, { status: 500 });
  } finally {
    if (client) client.release();
  }
} 