import { NextResponse } from "next/server";
const db = require("../../../lib/db");

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { userId, tradeId, operation, oldBalance, newBalance, amount } = body;
        
        if (!userId) {
            return NextResponse.json({ error: "User ID is required" }, { status: 400 });
        }
        
        // Створюємо таблицю логів, якщо її немає
        await db.query(`
            CREATE TABLE IF NOT EXISTS balance_logs (
                id SERIAL PRIMARY KEY,
                user_id TEXT NOT NULL,
                trade_id TEXT,
                operation TEXT,
                old_balance NUMERIC,
                new_balance NUMERIC,
                amount NUMERIC,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        
        // Додаємо запис в логи
        await db.query(`
            INSERT INTO balance_logs 
            (user_id, trade_id, operation, old_balance, new_balance, amount)
            VALUES ($1, $2, $3, $4, $5, $6)
        `, [userId, tradeId, operation, oldBalance, newBalance, amount]);
        
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Помилка логування транзакції:", error);
        return NextResponse.json({ error: "Error logging transaction" }, { status: 500 });
    }
} 