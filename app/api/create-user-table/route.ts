import { NextResponse } from "next/server";
const db = require("../../../lib/db");

export async function POST(request: Request) {
  console.log("POST запит до /api/create-user-table");
  
  try {
    const body = await request.json();
    console.log("Тіло запиту:", body);
    
    const { userId } = body;
    
    if (!userId) {
      return NextResponse.json({ error: "User ID is required" }, { status: 400 });
    }
    
    const userTable = `user_${userId}`;
    
    // Спроба створити таблицю користувача, якщо вона не існує
    console.log(`Створення таблиці ${userTable}, якщо вона не існує`);
    
    await db.query(`
      CREATE TABLE IF NOT EXISTS ${userTable} (
        id SERIAL PRIMARY KEY,
        balance NUMERIC DEFAULT 0,
        premium BOOLEAN DEFAULT FALSE, -- Added premium column
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    // Перевірка, чи є записи в таблиці
    const checkResult = await db.query(`SELECT COUNT(*) FROM ${userTable}`);
    
    // Якщо записів немає, створюємо початковий запис
    if (checkResult.rows[0].count === '0') {
      console.log(`Створення початкового запису для ${userTable}`);
      await db.query(`INSERT INTO ${userTable} (balance, premium) VALUES (0, FALSE)`); // Added premium value
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Помилка бази даних:", error);
    return NextResponse.json({ 
      error: "Database error", 
      details: error.message 
    }, { status: 500 });
  }
}