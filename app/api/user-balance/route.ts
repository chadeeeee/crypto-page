import { NextResponse } from "next/server";
const db = require("../../../lib/db");

export async function GET(request: Request) {
  console.log("GET запит до /api/user-balance");
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId");
  
  console.log("UserId з запиту:", userId);
  
  if (!userId) {
    return NextResponse.json({ error: "User ID is required" }, { status: 400 });
  }
  
  try {
    const userTable = `user_${userId}`;
    console.log("Виконання SQL запиту:", `SELECT balance FROM ${userTable} LIMIT 1`);
    
    const result = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
    console.log("Результат запиту:", result);
    
    if (result.rows && result.rows.length > 0) {
      console.log("Знайдено баланс:", result.rows[0].balance);
      return NextResponse.json({ balance: result.rows[0].balance });
    } else {
      console.log("Користувача не знайдено");
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
  } catch (error) {
    console.error("Помилка бази даних:", error);
    return NextResponse.json({ 
      error: "Database error", 
      details: error.message 
    }, { status: 500 });
  }
}

export async function POST(request: Request) {
  console.log("========= TRADE BALANCE UPDATE =========");
  
  try {
    const body = await request.json();
    console.log("Request body:", body);
    
    const { userId, amount, operation, trade_details } = body;
    
    if (!userId || amount === undefined) {
      return NextResponse.json({ error: "User ID and amount are required" }, { status: 400 });
    }
    
    const userTable = `user_${userId}`;
    
    // Get current balance
    console.log(`Getting current balance for user_${userId}`);
    const result = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
    
    if (result.rows && result.rows.length > 0) {
      const currentBalance = parseFloat(result.rows[0].balance) || 0;
      const newBalance = currentBalance + parseFloat(amount);
      
      console.log(`
=== TRADE BALANCE UPDATE ===
User ID: ${userId}
Table: ${userTable}
Current balance: ${currentBalance}
Amount to add: ${amount} (${operation})
New balance: ${newBalance}
${trade_details ? `Trade details: ${JSON.stringify(trade_details, null, 2)}` : ''}
===========================
      `);
      
      // Update user balance
      await db.query(`UPDATE ${userTable} SET balance = ${newBalance}`);
      
      // Log the transaction
      if (operation === 'trade_close_win') {
        await db.query(`
          INSERT INTO balance_history (user_id, operation, amount, balance_before, balance_after, details)
          VALUES ($1, $2, $3, $4, $5, $6)
        `, [userId, operation, amount, currentBalance, newBalance, JSON.stringify(trade_details)]);
      }
      
      return NextResponse.json({ success: true, newBalance });
    } else {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
  } catch (error) {
    console.error("Database error:", error);
    return NextResponse.json({ 
      error: "Database error", 
      details: error.message 
    }, { status: 500 });
  }
} 