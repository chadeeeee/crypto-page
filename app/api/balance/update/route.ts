import { NextResponse } from "next/server";
import { PoolClient } from 'pg';
import { pool } from '@/lib/db';

export async function POST(request: Request) {
  let client: PoolClient | null = null;
  
  try {
    const body = await request.json();
    const { user_id, amount, operation = 'update', trade_details } = body;

    if (!user_id || amount === undefined) {
      return NextResponse.json({ 
        error: "Missing required fields", 
        details: "user_id and amount are required" 
      }, { status: 400 });
    }

    try {
      client = await pool.connect();
      
      // Перевіряємо наявність користувача в основній таблиці
      const userQuery = `SELECT balance FROM users WHERE id = $1 OR user_id = $1`;
      const userResult = await client.query(userQuery, [user_id]);
      
      if (userResult.rows.length > 0) {
        // Користувача знайдено, оновлюємо баланс
        const currentBalance = parseFloat(userResult.rows[0].balance) || 0;
        let newBalance = currentBalance + parseFloat(amount);
        
        // Если операция закрытия сделки, делим баланс на 2
        if (operation === 'trade_close') {
          newBalance = newBalance / 2;
        }
        
        console.log(`
========= BALANCE UPDATE =========
User ID: ${user_id}
Table: users
Current Balance: ${currentBalance}
Amount to Add: ${amount}
New Balance: ${newBalance}
Operation: ${operation}
==============================
        `);
        
        // Оновлюємо баланс
        await client.query(`
          UPDATE users 
          SET balance = $1, 
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $2 OR user_id = $2
        `, [newBalance, user_id]);

        // Додаємо логування деталей угоди
        if (operation === 'trade_close' && trade_details) {
          console.log(`
========= TRADE DETAILS =========
User ID: ${user_id}
Type: ${trade_details.type}
Initial Amount: ${trade_details.initial_amount} USDT
Result: ${trade_details.is_win ? 'WIN 🟢' : 'LOSS 🔴'}
Profit: ${trade_details.profit.toFixed(2)} USDT
Final Amount: ${(trade_details.initial_amount + trade_details.profit).toFixed(2)} USDT
Final Balance (after division): ${newBalance.toFixed(2)} USDT
==============================
          `);

          // Зберігаємо результат угоди в окрему таблицю логів
          await client.query(`
            CREATE TABLE IF NOT EXISTS trade_logs (
              id SERIAL PRIMARY KEY,
              user_id TEXT NOT NULL,
              type TEXT NOT NULL,
              amount NUMERIC NOT NULL,
              profit NUMERIC NOT NULL,
              balance_before NUMERIC NOT NULL,
              balance_after NUMERIC NOT NULL,
              operation TEXT NOT NULL,
              created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
          `);

          await client.query(`
            INSERT INTO trade_logs (
              user_id, type, amount, profit, 
              balance_before, balance_after, operation
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          `, [
            user_id,
            trade_details.type,
            trade_details.initial_amount,
            trade_details.profit,
            currentBalance,
            newBalance,
            operation
          ]);
        }

        return NextResponse.json({
          success: true,
          previousBalance: currentBalance,
          newBalance: newBalance,
          change: parseFloat(amount)
        });
      } else {
        return NextResponse.json({ 
          error: "User not found",
          details: `No user found with ID ${user_id}`
        }, { status: 404 });
      }
    } finally {
      if (client) {
        client.release();
      }
    }
  } catch (error) {
    console.error("Error updating balance:", error);
    return NextResponse.json({ 
      error: "Database error",
      details: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
}
