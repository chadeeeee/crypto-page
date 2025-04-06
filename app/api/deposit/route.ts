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
        console.log("[DEPOSIT API] Request received"); // Added log
        const body = await request.json();
        console.log("[DEPOSIT API] Request body:", body); // Log full body

        // Parse URL to extract utm user_id
        const url = new URL(request.url);
        const utmUserId = url.searchParams.get('user_id');
        // Use utm user_id if exists, otherwise use the userId from payload
        const finalUserId = utmUserId || body.userId;
        console.log("[DEPOSIT API] Final user_id:", finalUserId);

        // Extract both original currency and amount, as well as USDT amount
        const { currency, amount_usdt, original_currency, original_amount } = body;
        
        // Use original currency if provided, otherwise use the currency parameter
        const depositCurrency = original_currency || currency;
        // Use original amount if provided, otherwise use the amount_usdt
        const depositAmount = original_amount || amount_usdt;

        // Validate required fields
        if (!finalUserId || !depositCurrency || !depositAmount) {
            console.error("[DEPOSIT API] Missing required fields", { finalUserId, depositCurrency, depositAmount });
            return NextResponse.json({ 
                error: "Missing required fields" 
            }, { status: 400 });
        }

        // Clean and convert amount to a number
        const cleanAmount = parseFloat(depositAmount.toString());
        console.log("[DEPOSIT API] Cleaned amount:", cleanAmount);
        if (isNaN(cleanAmount) || cleanAmount <= 0) {
            console.error("[DEPOSIT API] Invalid amount value:", depositAmount);
            return NextResponse.json({ 
                error: "Invalid amount format" 
            }, { status: 400 });
        }

        const tableName = `deposit_${finalUserId}`;

        // Create table if it doesn't exist
        await db.none(
            `CREATE TABLE IF NOT EXISTS ${tableName} (
                currency TEXT NOT NULL,
                amount NUMERIC NOT NULL
            )`
        );

        // Insert with the original currency and amount
        console.log(`[DEPOSIT API] Inserting ${cleanAmount} ${depositCurrency} into deposit_${finalUserId}`);
        await db.none(
            `INSERT INTO ${tableName} (currency, amount) 
             VALUES ($1, $2)`,
            [depositCurrency, cleanAmount]
        );

        return NextResponse.json({
            success: true,
            message: "Deposit saved successfully"
        });
    } catch (error) {
        console.error("[DEPOSIT API] Error in POST:", error);
        return NextResponse.json({ 
            error: "Failed to process deposit: " + (error instanceof Error ? error.message : "Unknown error") 
        }, { status: 500 });
    }
}