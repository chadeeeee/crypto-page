import { NextResponse } from "next/server";
import db from '../../../../lib/db';

export async function POST(request: Request) {
    try {
        const { user_id, amount, type } = await request.json();

        console.log("========= BALANCE UPDATE router update balance=========");
        console.log("User ID:", user_id);
        console.log("Update amount:", amount);
        console.log("Operation type:", type);

        if (!user_id || amount === undefined) {
            console.log("❌ Error: Missing required fields", { user_id, amount });
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const tableName = `user_${user_id}`;
        console.log("📊 Database table:", tableName);

        // Updated update query to match table schema (no last_updated column)
        const updateQuery = `
            UPDATE ${tableName} 
            SET balance = balance + $1
            RETURNING balance
        `;
        console.log("✏️ Update query:", updateQuery);
        console.log("📝 Update parameters:", [amount]);

        const result = await db.query(updateQuery, [amount]);
        const previousBalance = parseFloat(result.rows[0]?.balance || 0) - amount;
        const newBalance = parseFloat(result.rows[0]?.balance || 0).toFixed(2);
        
        console.log("💰 Balance update result:", {
            previousBalance: previousBalance.toFixed(2),
            changeAmount: amount,
            newBalance: newBalance,
            operation: type,
            table: tableName
        });
        console.log("✅ Balance updated successfully");
        console.log("==============================");
        
        return NextResponse.json({ 
            success: true,
            balance: newBalance,
            previousBalance: previousBalance.toFixed(2),
            change: amount
        });

    } catch (error) {
        console.error("❌ Balance update error:", error);
        return NextResponse.json(
            { error: "Failed to update balance" },
            { status: 500 }
        );
    }
}
