import { NextResponse } from "next/server";
import db from '../../../lib/db';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const userId = searchParams.get('user_id');

        if (!userId) {
            return NextResponse.json({ error: "Missing user_id parameter" }, { status: 400 });
        }

        const tableName = `deposit_${userId}`;

        // Змінений запит для отримання суми з поля amount
        const query = `
            SELECT COALESCE(SUM(amount), 0) as total_balance 
            FROM ${tableName}
            WHERE currency = 'USDT'
        `;
        
        const result = await db.query(query);
        const balance = parseFloat(result.rows[0]?.total_balance || 0).toFixed(2);

        console.log(`Balance for user ${userId}:`, balance); // Додаємо лог для дебагу

        return NextResponse.json({ balance });
    } catch (error) {
        console.error("Error fetching balance:", error);
        return NextResponse.json(
            { error: "Failed to fetch balance" },
            { status: 500 }
        );
    }
}
