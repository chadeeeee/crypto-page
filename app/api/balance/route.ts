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
        
        // Отримуємо суму всіх депозитів
        const query = `
            SELECT COALESCE(SUM(amount), 0) as total_balance 
            FROM ${tableName}
        `;
        
        const result = await db.query(query);
        const balance = result.rows[0]?.total_balance || 0;

        return NextResponse.json({ balance });
    } catch (error) {
        console.error("Error fetching balance:", error);
        return NextResponse.json(
            { error: "Failed to fetch balance" },
            { status: 500 }
        );
    }
}
