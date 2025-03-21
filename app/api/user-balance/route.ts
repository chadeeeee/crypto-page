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
  console.log("POST запит до /api/user-balance");
  
  try {
    const body = await request.json();
    console.log("Тіло запиту:", body);
    
    const { userId, amount, tradeId } = body;
    
    if (!userId || amount === undefined) {
      return NextResponse.json({ error: "User ID and amount are required" }, { status: 400 });
    }
    
    const userTable = `user_${userId}`;
    
    // Get current balance
    console.log("Отримання поточного балансу");
    const result = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
    console.log("Результат запиту балансу:", result);
    
    if (result.rows && result.rows.length > 0) {
      const currentBalance = parseFloat(result.rows[0].balance) || 0;
      const newBalance = currentBalance + parseFloat(amount);
      
      console.log("Поточний баланс:", currentBalance);
      console.log("Новий баланс:", newBalance);
      
      // Update user balance - змінено формат SQL запиту
      console.log("Оновлення балансу користувача");
      await db.query(`UPDATE ${userTable} SET balance = ${newBalance}`);
      
      // Update trade status if tradeId is provided
      if (tradeId) {
        console.log("Оновлення статусу угоди:", tradeId);
        await db.query(`UPDATE trades SET status = 'completed' WHERE id = '${tradeId}'`);
      }
      
      return NextResponse.json({ success: true, newBalance });
    } else {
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