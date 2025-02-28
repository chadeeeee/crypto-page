import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

// Initialize pgPromise with SQL query caching disabled
const pgp = pgPromise({ capSQL: true });

// Initialize database with configuration
const db = pgp({
    user: "btsetrade",
    password: "btsetrade",
    host: "78.27.236.56",
    port: 5433,
    database: "btsetrade",
});

export async function POST(request: Request) {
    try {
        const { userId, currency, amount_usdt, direction } = await request.json();

        // Validate required fields
        if (!userId || !currency || !amount_usdt) {
            return NextResponse.json({ 
                error: "Missing required fields. Need userId, currency, and amount_usdt" 
            }, { status: 400 });
        }

        console.log("Received deposit request:", { userId, currency, amount_usdt, direction });

        // Create table name using user ID
        const tableName = pgp.as.name(`sdelki_${userId}`);
        console.log(`Using table: sdelki_${userId}`);

        // Test database connection
        try {
            await db.connect();
            console.log("Database connection successful");
        } catch (connError) {
            console.error("Database connection failed:", connError);
            return NextResponse.json({ 
                error: "Failed to connect to database: " + (connError as Error).message 
            }, { status: 500 });
        }

        try {
            // Create table if it doesn't exist
            await db.none(
                `CREATE TABLE IF NOT EXISTS ${tableName} (
                    currency TEXT NOT NULL,
                    amount NUMERIC NOT NULL
                )`
            );
            console.log(`Table ${tableName} created or already exists`);

            // Clean and convert amount_usdt to a number
            const cleanedAmount = Number(amount_usdt);
            if (isNaN(cleanedAmount)) {
                return NextResponse.json({ 
                    error: "Invalid amount format" 
                }, { status: 400 });
            }

            // Insert deposit data into the table
            await db.none(
                `INSERT INTO ${tableName} (currency, amount) 
                 VALUES ($1, $2)`,
                [currency, cleanedAmount]
            );
            console.log("Deposit data inserted successfully");

            // Log the inserted data for verification
            const result = await db.any(
                `SELECT * FROM ${tableName} 
                 WHERE currency = $1 AND amount = $2 
                 ORDER BY ctid DESC LIMIT 1`,
                [currency, cleanedAmount]
            );
            console.log("Verification of inserted deposit data:", result);

            return NextResponse.json({
                success: true,
                message: "Deposit saved successfully to database"
            });
        } catch (dbError) {
            console.error("Database operation failed:", dbError);
            return NextResponse.json({ 
                error: "Database operation failed: " + (dbError as Error).message 
            }, { status: 500 });
        }
    } catch (error) {
        console.error("Unexpected error in deposit API:", error);
        return NextResponse.json({ 
            error: "Failed to process deposit: " + (error as Error).message 
        }, { status: 500 });
    } finally {
        // Close the database connection pool when done
        try {
            await db.$pool.end();
            console.log("Database connection closed");
        } catch (closeError) {
            console.error("Error closing database connection:", closeError);
        }
    }
}