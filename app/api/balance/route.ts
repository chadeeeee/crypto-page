import { NextResponse } from "next/server";
const db = require("../../../lib/db");

export async function GET(request: Request) {
    console.log("GET запит до /api/balance");
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("user_id");
    
    if (!userId) {
        return NextResponse.json({ error: "User ID is required" }, { status: 400 });
    }
    
    try {
        const userTable = `user_${userId}`;
        
        try {
            const result = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
            
            if (result.rows && result.rows.length > 0) {
                return NextResponse.json({ balance: result.rows[0].balance });
            } else {
                return NextResponse.json({ balance: 0 });
            }
        } catch (error) {
            console.log("Помилка при отриманні балансу:", error);
            return NextResponse.json({ balance: 0 });
        }
    } catch (error) {
        console.error("Помилка бази даних:", error);
        return NextResponse.json({ error: "Database error" }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const body = await request.json();
        console.log("Отримано POST-запит до /api/balance:", body);
        
        const { user_id, amount, operation = 'unknown' } = body;
        
        if (!user_id) {
            console.error("❌ Помилка: відсутній user_id");
            return NextResponse.json({ error: "User ID is required" }, { status: 400 });
        }
        
        const userTable = `user_${user_id}`;
        
        try {
            // Отримуємо поточний баланс
            const result = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
            const currentBalance = parseFloat(result.rows[0].balance) || 0;
            
            // Update balance in the database by adding the amount
            await db.query(`UPDATE ${userTable} SET balance = balance + $1`, [parseFloat(amount)]);
            
            // Re-read updated balance from DB
            const result2 = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
            const updatedBalance = parseFloat(result2.rows[0].balance) || 0;
            
            console.log(`
💰 BALANCE UPDATE DETAILS 💰
---------------------------
User ID: ${user_id}
Operation: ${operation}
Previous Balance: ${currentBalance.toFixed(2)} USDT
Change Amount: ${parseFloat(amount) > 0 ? '+' : ''}${parseFloat(amount)} USDT
New Balance: ${updatedBalance.toFixed(2)} USDT
Database Table: ${userTable}
Column: balance
---------------------------`);
            
            return NextResponse.json({ 
                success: true, 
                balance: updatedBalance,
                newBalance: updatedBalance,
                previousBalance: currentBalance,
                operation: operation
            });
            
        } catch (error) {
            console.error("❌ Помилка бази даних:", error);
            return NextResponse.json({ 
                error: "Database error", 
                details: error.message
            }, { status: 500 });
        }
    } catch (error) {
        console.error("❌ Глобальна помилка:", error);
        return NextResponse.json({ 
            error: "Error"
        }, { status: 500 });
    }
}
