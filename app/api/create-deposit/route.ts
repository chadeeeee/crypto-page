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
    const body = await request.json();
    const { user_id, amount, type, status, trade_log, original_currency, original_amount } = body;
    
    // Виводимо лог, якщо він є
    if (trade_log) {
      console.warn("Received trade log:", trade_log);
    }
    
    if (!user_id || !amount) {
      return NextResponse.json({ error: "user_id and amount are required" }, { status: 400 });
    }

    let client;
    try {
      client = await pool.connect();
      
      // Створюємо таблицю deposits якщо вона не існує
      await client.query(`
        CREATE TABLE IF NOT EXISTS deposits (
          id SERIAL PRIMARY KEY,
          user_id TEXT NOT NULL,
          amount NUMERIC NOT NULL,
          type TEXT NOT NULL,
          status TEXT NOT NULL,
          currency TEXT NOT NULL DEFAULT 'USDT',
          original_currency TEXT,
          original_amount NUMERIC,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Додаємо колонки, якщо вони не існують
      await client.query(`
        DO $$ 
        BEGIN 
          IF NOT EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = 'deposits' AND column_name = 'currency'
          ) THEN 
            ALTER TABLE deposits ADD COLUMN currency TEXT DEFAULT 'USDT' NOT NULL;
          END IF;
          
          IF NOT EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = 'deposits' AND column_name = 'original_currency'
          ) THEN 
            ALTER TABLE deposits ADD COLUMN original_currency TEXT;
          END IF;
          
          IF NOT EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = 'deposits' AND column_name = 'original_amount'
          ) THEN 
            ALTER TABLE deposits ADD COLUMN original_amount NUMERIC;
          END IF;
        END $$;
      `);

      // Додаємо запис
      let result;
      if (original_currency && original_amount) {
        result = await client.query(`
          INSERT INTO deposits (user_id, amount, type, status, currency, original_currency, original_amount)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING *
        `, [user_id, amount, type, status, original_currency, original_currency, original_amount]);
      } else {
        result = await client.query(`
          INSERT INTO deposits (user_id, amount, type, status, currency)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING *
        `, [user_id, amount, type, status, 'USDT']);
      }

      return NextResponse.json({
        success: true,
        deposit: result.rows[0]
      });

    } finally {
      if (client) client.release();
    }
  } catch (error: any) {
    console.error("Error creating deposit:", error);
    return NextResponse.json({
      error: "Database error",
      message: error.message
    }, { status: 500 });
  }
} 