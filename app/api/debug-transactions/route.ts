import { NextResponse } from "next/server";
import { Pool } from 'pg';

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
  
  let client;
  const userTransactionsTable = `transactions_${userId}`;
  
  try {
    client = await pool.connect();
    
    // Перевіряємо всі угоди з таблиці користувача
    const allTransactions = await client.query(`
      SELECT * FROM ${userTransactionsTable} 
      ORDER BY created_at DESC
    `);
    
    // Оновлюємо статус всіх завершених угод, щоб баланс не оновлювався повторно
    const updateAllClosedTrades = await client.query(`
      UPDATE ${userTransactionsTable}
      SET balance_updated = true
      WHERE status = 'completed' AND balance_updated = false
    `);
    
    return NextResponse.json({
      success: true,
      allTransactions: allTransactions.rows,
      updatedClosedTrades: updateAllClosedTrades.rowCount
    });
  } catch (error: unknown) {
    console.error("Error in debug transactions:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  } finally {
    if (client) client.release();
  }
} 