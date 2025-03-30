import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    const { userId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }
    
    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      
      // Знаходимо угоди з NULL статусом
      const nullStatusTrades = await client.query(`
        SELECT * FROM ${userTransactionsTable}
        WHERE preliminary_result IS NULL
      `);
      
      if (nullStatusTrades.rows.length === 0) {
        return {
          success: true,
          message: "Не знайдено угод з NULL статусом"
        };
      }
      
      // Виправляємо статуси угод на основі profit_loss
      await client.query(`
        UPDATE ${userTransactionsTable}
        SET preliminary_result = 
          CASE 
            WHEN profit_loss >= 0 THEN 'win'
            ELSE 'loss'
          END
        WHERE preliminary_result IS NULL
      `);
      
      return {
        success: true,
        message: `Виправлено ${nullStatusTrades.rows.length} угод з NULL статусом`,
        trades: nullStatusTrades.rows
      };
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("Помилка виправлення статусів угод:", error);
    return NextResponse.json({ 
      error: "Неможливо виправити статуси угод", 
      message: error instanceof Error ? error.message : "Невідома помилка" 
    }, { status: 500 });
  }
} 