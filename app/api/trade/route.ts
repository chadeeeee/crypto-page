import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

// Ініціалізація pgPromise з вимкненням кешування SQL-запитів
const pgp = pgPromise({ capSQL: true });

// Ініціалізація бази даних із конфігурацією
const db = pgp({
    user: "postgres",
    password: "postgres",
    host: "78.27.236.56",
    port: 5432,
    database: "postgres",
});

export async function POST(request: Request) {
    try {
        const { userId, crypto, amount_usdt, direction } = await request.json();

        if (!userId || !crypto || !amount_usdt || !direction) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        console.log("Received trade request:", { userId, crypto, amount_usdt, direction });

        const tableName = pgp.as.name(`data_${userId}`);
        console.log(`Using table: data_${userId}`);

        // Створення таблиці sdelki_{userId} із оригінальною структурою
        await db.none(
            `CREATE TABLE IF NOT EXISTS ${tableName} (
                sdelki TEXT,
                deposit TEXT,
                vyvod TEXT,
                obmen TEXT,
                text TEXT
            )`
        );

        const timestamp = new Date().toISOString();
        await db.none(
            `INSERT INTO ${tableName} (sdelki, deposit, vyvod, obmen, text) VALUES ($1, $2, $3, $4, $5)`,
            [
                JSON.stringify({
                    crypto,
                    amount_usdt,
                    direction,
                    timestamp,
                }),
                "",
                "",
                "",
                "",
            ]
        );

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Detailed error:", error);
        return NextResponse.json({ error: "Failed to save trade: " + (error as Error).message }, { status: 500 });
    }
}