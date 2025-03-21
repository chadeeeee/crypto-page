import { NextResponse } from 'next/server';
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
    const { action, user_id, amount, operation, trade_details } = await request.json();
    
    if (!user_id) {
      return NextResponse.json({ error: "user_id is required" }, { status: 400 });
    }

    const client = await pool.connect();
    try {
      const userTable = `user_${user_id}`;
      
      // Перевіряємо чи існує таблиця
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = $1
        )
      `, [userTable.toLowerCase()]);

      if (!tableExists.rows[0].exists) {
        // Створюємо таблицю якщо не існує
        await client.query(`
          CREATE TABLE ${userTable} (
            id SERIAL PRIMARY KEY,
            user_id TEXT,
            join_date TEXT,
            first_name TEXT,
            username TEXT,
            banned BOOLEAN,
            trading_enabled BOOLEAN,
            verification_hidden BOOLEAN,
            withdraw_allowed BOOLEAN,
            auto_deposit BOOLEAN,
            verified BOOLEAN,
            balance NUMERIC DEFAULT 0,
            sdelka_mode TEXT
          )
        `);
        await client.query(`INSERT INTO ${userTable} (balance) VALUES (0)`);
      }

      // Отримуємо поточний баланс
      const balanceResult = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
      const currentBalance = parseFloat(balanceResult.rows[0].balance) || 0;
      
      if (action === 'update_balance') {
        const newBalance = currentBalance + parseFloat(amount);
        
        // Оновлюємо баланс
        await client.query(`UPDATE ${userTable} SET balance = $1`, [newBalance]);

        console.warn(`
========= BALANCE UPDATE =========
User ID: ${user_id}
Update amount: ${amount}
Operation type: ${operation}
📊 Database table: ${userTable}
✏️ Update query:
            UPDATE ${userTable}
            SET balance = balance + $1
            RETURNING balance

📝 Update parameters: [ ${amount} ]
💰 Balance update result: {
  previousBalance: '${currentBalance.toFixed(2)}',
  changeAmount: ${amount},
  newBalance: '${newBalance.toFixed(2)}',
  operation: '${operation}',
  table: '${userTable}'
}
✅ Balance updated successfully
==============================`);

        return NextResponse.json({
          success: true,
          previousBalance: currentBalance,
          newBalance: newBalance,
          operation: operation
        });
      }

      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error("Database error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const user_id = searchParams.get('user_id');

  if (!user_id) {
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const userTable = `user_${user_id}`;
    const result = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
    return NextResponse.json({ balance: result.rows[0]?.balance || 0 });
  } catch (error: any) {
    console.error("Database error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
} 