import { NextResponse } from "next/server";
import db from '../../../lib/db';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const userId = searchParams.get('user_id');

        console.log("========= BALANCE CHECK =========");
        console.log("User ID:", userId);

        if (!userId) {
            console.log("❌ Error: Missing user_id parameter");
            return NextResponse.json({ error: "Missing user_id parameter" }, { status: 400 });
        }

        const tableName = `user_${userId}`;
        console.log("📊 Database table:", tableName);
        console.log("📋 Table schema: id (SERIAL), balance (NUMERIC), last_updated (TIMESTAMP)");

        // Updated table schema to match existing columns
        const createTableQuery = `
            CREATE TABLE IF NOT EXISTS ${tableName} (
                id SERIAL PRIMARY KEY,
                user_id TEXT UNIQUE,
                join_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                first_name TEXT,
                username TEXT,
                banned BOOLEAN DEFAULT false,
                trading_enabled BOOLEAN DEFAULT true,
                verification_hidden BOOLEAN DEFAULT false,
                withdrawal_allowed BOOLEAN DEFAULT false,
                auto_deposit BOOLEAN DEFAULT false,
                verified BOOLEAN DEFAULT false,
                balance NUMERIC DEFAULT 0,
                sdelka_mode TEXT DEFAULT 'off'
            )
        `;
        console.log("🔧 Creating table if not exists:", createTableQuery);
        await db.query(createTableQuery);

        // Initializing balance if needed will now only insert the balance column (others remain default)
        const initBalanceQuery = `
            INSERT INTO ${tableName} (user_id, balance)
            SELECT '${userId}'
            , 0
            WHERE NOT EXISTS (SELECT 1 FROM ${tableName} WHERE user_id = '${userId}')
        `;
        console.log("➕ Initializing balance if needed:", initBalanceQuery);
        await db.query(initBalanceQuery);

        // Select balance logging
        const selectQuery = `SELECT balance FROM ${tableName} LIMIT 1`;
        console.log("🔍 Fetching balance:", selectQuery);
        const result = await db.query(selectQuery);
        
        // Fix precision to 2 decimal places and convert to number
        const rawBalance = result.rows[0]?.balance || 0;
        const balance = Number(parseFloat(rawBalance).toFixed(2));
        
        console.log("💰 Retrieved balance data:", {
            rawValue: rawBalance,
            parsedBalance: balance,
            fromTable: tableName,
            column: 'balance'
        });
        console.log("==============================");
        
        return NextResponse.json({ balance });
    } catch (error) {
        console.error("❌ Balance fetch error:", error);
        return NextResponse.json(
            { error: "Failed to fetch balance" },
            { status: 500 }
        );
    }
}
