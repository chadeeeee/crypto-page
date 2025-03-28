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
    const { fixes } = await request.json();
    
    if (!fixes || !Array.isArray(fixes) || fixes.length === 0) {
      return NextResponse.json({ 
        error: "Invalid or empty fixes array" 
      }, { status: 400 });
    }
    
    const client = await pool.connect();
    
    try {
      const results = [];
      
      // Начинаем транзакцию
      await client.query('BEGIN');
      
      for (const fix of fixes) {
        const { userId, transactionId, updates } = fix;
        
        if (!userId || !transactionId || !updates) {
          console.warn("Skipping invalid fix request:", fix);
          continue;
        }
        
        const userTransactionsTable = `transactions_${userId}`;
        
        // Проверяем существование таблицы
        const tableExists = await client.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_name = $1
          )
        `, [userTransactionsTable]);
        
        if (!tableExists.rows[0].exists) {
          console.warn(`Table ${userTransactionsTable} doesn't exist, skipping`);
          continue;
        }
        
        // Применяем обновление
        const result = await client.query(`
          UPDATE ${userTransactionsTable}
          SET balance_updated = true
          WHERE id = $1 AND status = 'completed'
          RETURNING id, balance_updated
        `, [transactionId]);
        
        if (result.rowCount > 0) {
          results.push({
            userId,
            transactionId,
            updated: true
          });
        }
      }
      
      // Завершаем транзакцию
      await client.query('COMMIT');
      
      return NextResponse.json({
        success: true,
        resultsCount: results.length,
        results
      });
    } catch (error) {
      // Откатываем транзакцию в случае ошибки
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    console.error("Error processing batch transaction fixes:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
} 