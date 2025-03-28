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

export async function POST(request: Request) {
  try {
    const { userId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }
    
    let client;
    const userTransactionsTable = `transactions_${userId}`;
    
    try {
      client = await pool.connect();
      
      // Проверяем существование таблицы транзакций
      const tableCheckResult = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTransactionsTable]);
      
      const tableExists = tableCheckResult.rows[0].exists;
      
      // Если таблица существует, удаляем ее
      if (tableExists) {
        await client.query(`DROP TABLE ${userTransactionsTable}`);
      }
      
      // Создаем таблицу заново с правильной структурой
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
      
      return NextResponse.json({
        success: true,
        message: `Таблица ${userTransactionsTable} успешно пересоздана`
      });
    } finally {
      if (client) client.release();
    }
  } catch (error: unknown) {
    console.error("Ошибка при пересоздании таблицы:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
} 