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
      
      // Виправляємо статуси угод
      const updateWinResult = await client.query(`
        UPDATE ${userTransactionsTable}
        SET preliminary_result = 'win'
        WHERE profit_loss > 0 AND (preliminary_result != 'win' OR preliminary_result IS NULL)
        RETURNING id
      `);
      
      const updateLossResult = await client.query(`
        UPDATE ${userTransactionsTable}
        SET preliminary_result = 'loss'
        WHERE profit_loss <= 0 AND (preliminary_result != 'loss' OR preliminary_result IS NULL)
        RETURNING id
      `);
      
      return {
        success: true,
        message: `Виправлено ${updateWinResult.rowCount} переможних та ${updateLossResult.rowCount} програшних угод`
      };
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("Error fixing trade statuses:", error);
    return NextResponse.json({ 
      error: "Failed to fix trade statuses", 
      message: error instanceof Error ? error.message : "Unknown error" 
    }, { status: 500 });
  }
} 