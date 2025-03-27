import { NextResponse } from 'next/server';
import { pool } from '@/lib/db-server';

export async function POST(request: Request) {
  try {
    const { user_id, trade_id, trade_amount, trade_type } = await request.json();
    
    if (!user_id || !trade_id) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Серверний лог про отримання запиту
    console.log(`
========= TRADE CLOSING REQUEST - SERVER SIDE =========
User ID: ${user_id}
Trade ID: ${trade_id}
Trade Amount: ${trade_amount}
Trade Type: ${trade_type}
Timestamp: ${new Date().toISOString()}
==============================
    `);

    const client = await pool.connect();
    try {
      // Перевіряємо наявність таблиці користувача
      const userTable = `user_${user_id}`;
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = $1
        )
      `, [userTable.toLowerCase()]);
      
      if (!tableExists.rows[0].exists) {
        return NextResponse.json({ 
          error: "User table not found" 
        }, { status: 404 });
      }

      // Отримуємо поточний баланс
      const balanceResult = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
      const currentBalance = parseFloat(balanceResult.rows[0].balance) || 0;
      
      // Розраховуємо прибуток і новий баланс
      const tradeAmount = parseFloat(trade_amount);
      const isWin = Math.random() > 0.5; // Симуляція перемоги/програшу
      const profitPercent = isWin ? 0.95 : -1.0; // 95% прибутку або повна втрата
      const profit = tradeAmount * profitPercent;
      const newBalance = currentBalance + (isWin ? tradeAmount + profit : 0);

      // Более подробное логирование
      console.log(`
========= TRADE CLOSED - SERVER SIDE =========
User ID: ${user_id}
Trade ID: ${trade_id}
Result: ${isWin ? 'WIN 🟢' : 'LOSS 🔴'}
Previous Balance: ${currentBalance} USDT
Profit Amount: ${profit.toFixed(2)} USDT (${profitPercent * 100}%)
Amount to Add to Balance: ${isWin ? tradeAmount + profit : 0} USDT
New Balance: ${newBalance} USDT
==============================
      `);

      // Оновлюємо баланс
      await client.query(`UPDATE ${userTable} SET balance = $1`, [newBalance]);

      // Зберігаємо результат у таблицю логів
      await client.query(`
        CREATE TABLE IF NOT EXISTS trade_logs (
          id SERIAL PRIMARY KEY,
          user_id TEXT NOT NULL,
          trade_id TEXT NOT NULL,
          trade_type TEXT NOT NULL,
          amount NUMERIC NOT NULL,
          profit NUMERIC NOT NULL,
          previous_balance NUMERIC NOT NULL,
          new_balance NUMERIC NOT NULL,
          is_win BOOLEAN NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await client.query(`
        INSERT INTO trade_logs (
          user_id, trade_id, trade_type, amount, profit, 
          previous_balance, new_balance, is_win
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [user_id, trade_id, trade_type, tradeAmount, profit, 
          currentBalance, newBalance, isWin]);

    } finally {
      client.release();
    }

    return NextResponse.json({ message: "Trade closed successfully" }, { status: 200 });
  } catch (error) {
    console.error("Error closing trade:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}