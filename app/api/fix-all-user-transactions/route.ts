import { NextResponse } from "next/server";
import { Pool } from 'pg';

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
    
    const client = await pool.connect();
    const userTransactionsTable = `transactions_${userId}`;
    
    try {
      // Проверяем существование таблицы
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTransactionsTable]);
      
      if (!tableExists.rows[0].exists) {
        return NextResponse.json({
          success: true,
          fixedCount: 0,
          message: "No transactions table found"
        });
      }
      
      // Исправляем все completed transactions с balance_updated = false
      const result = await client.query(`
        UPDATE ${userTransactionsTable}
        SET balance_updated = true
        WHERE status = 'completed' AND balance_updated = false
        RETURNING id
      `);
      
      // Исправляем все просроченные активные транзакции
      const now = Date.now();
      const expiredResult = await client.query(`
        UPDATE ${userTransactionsTable}
        SET 
          status = 'completed',
          balance_updated = true,
          preliminary_result = 'loss',
          profit_loss = -(CAST(amount AS NUMERIC))
        WHERE 
          status = 'active' AND 
          expiry_time <= $1
        RETURNING id
      `, [now]);
      
      return NextResponse.json({
        success: true,
        fixedCount: result.rowCount + expiredResult.rowCount,
        completedFixed: result.rowCount,
        expiredFixed: expiredResult.rowCount
      });
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    console.error("Error fixing user transactions:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
} 