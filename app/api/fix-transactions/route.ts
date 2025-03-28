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
      
      // Получаем все активные сделки, которые должны были закрыться
      const now = Date.now();
      const expiredTradesResult = await client.query(`
        SELECT * FROM ${userTransactionsTable} 
        WHERE status = 'active' AND expiry_time <= $1
      `, [now]);
      
      if (expiredTradesResult.rows.length === 0) {
        return NextResponse.json({
          success: true,
          message: "No expired trades to fix",
          fixedCount: 0
        });
      }
      
      // Обновляем статус всех просроченных сделок
      const updateResult = await client.query(`
        UPDATE ${userTransactionsTable}
        SET status = 'completed',
            preliminary_result = 'win',
            profit_loss = (CAST(amount AS NUMERIC) * 0.8),
            balance_updated = true
        WHERE status = 'active' AND expiry_time <= $1
        RETURNING *
      `, [now]);
      
      return NextResponse.json({
        success: true,
        message: `Fixed ${updateResult.rowCount} expired trades`,
        fixedCount: updateResult.rowCount,
        fixedTrades: updateResult.rows
      });
    } finally {
      if (client) client.release();
    }
  } catch (error: unknown) {
    console.error("Error fixing transactions:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
} 