import { NextResponse } from "next/server";
import { Pool } from 'pg';

// Створюємо пул з'єднань з чіткими налаштуваннями
const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
  // Додаємо таймаути
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  // Додаємо налаштування SSL (якщо потрібно)
  // ssl: { rejectUnauthorized: false }
});

export async function GET() {
  let client;
  
  try {
    // Перевіряємо з'єднання
    client = await pool.connect();
    console.log("З'єднання з базою даних встановлено успішно");
    
    // Перевіряємо наявність таблиці users
    const usersTableResult = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'users'
      )
    `);
    
    const usersTableExists = usersTableResult.rows[0].exists;
    
    // Отримуємо список усіх таблиць
    const tablesResult = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name
    `);
    
    const tables = tablesResult.rows.map(row => row.table_name);
    
    return NextResponse.json({
      success: true,
      message: "З'єднання з базою даних встановлено успішно",
      usersTableExists,
      tables
    });
  } catch (error: any) {
    console.error("Помилка підключення до бази даних:", error);
    return NextResponse.json({
      success: false,
      error: "Помилка підключення до бази даних",
      message: error.message,
      stack: error.stack
    }, { status: 500 });
  } finally {
    if (client) client.release();
  }
} 