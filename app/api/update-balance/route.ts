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
      
      // Перевіряємо наявність таблиці балансів і створюємо, якщо необхідно
      const balancesTable = `balances_${user_id}`;
      
      // Створюємо таблицю, якщо її не існує
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${balancesTable} (
          user_id TEXT PRIMARY KEY,
          usdt NUMERIC DEFAULT 0
        )
      `);
      
      // Перевіряємо наявність рядків
      const existsResult = await client.query(`SELECT COUNT(*) FROM ${balancesTable}`);
      if (parseInt(existsResult.rows[0].count) === 0) {
        // Додаємо початковий запис, якщо таблиця порожня
        await client.query(`INSERT INTO ${balancesTable} (user_id, usdt) VALUES ($1, 0)`, [user_id]);
      }
      
      // Отримуємо поточний баланс
      const balanceResult = await client.query(`SELECT usdt FROM ${balancesTable} LIMIT 1`);
      const currentBalance = parseFloat(balanceResult.rows[0]?.usdt || '0');
      const newBalance = currentBalance + parseFloat(amount);
      
      console.log(`
========= BALANCE UPDATE =========
User ID: ${user_id}
Table: ${balancesTable}
Column: usdt
Current Balance: ${currentBalance}
Amount to Add: ${amount}
New Balance: ${newBalance}
Operation: ${operation}
==============================
      `);
      
      // Оновлюємо баланс
      await client.query(`
        UPDATE ${balancesTable} 
        SET usdt = $1
        WHERE user_id = $2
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