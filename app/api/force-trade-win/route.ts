import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    const { userId, tradeId } = await request.json();
    
    if (!userId || !tradeId) {
      return NextResponse.json({ error: "userId та tradeId обов'язкові" }, { status: 400 });
    }
    
    await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      
      // Отримуємо угоду
      const tradeResult = await client.query(`
        SELECT * FROM ${userTransactionsTable}
        WHERE id = $1
      `, [tradeId]);
      
      if (tradeResult.rows.length === 0) {
        return;
      }
      
      const trade = tradeResult.rows[0];
      
      // Примусово встановлюємо WIN і позитивний прибуток
      const profit = parseFloat(trade.amount) * 0.8;
      
      await client.query(`
        UPDATE ${userTransactionsTable}
        SET 
          preliminary_result = 'win',
          profit_loss = $1
        WHERE id = $2
      `, [profit, tradeId]);
    });
    
    return NextResponse.json({ 
      success: true, 
      message: "Статус угоди примусово встановлено на WIN" 
    });
    
  } catch (error) {
    console.error("Помилка при оновленні статусу угоди:", error);
    return NextResponse.json({ error: "Помилка" }, { status: 500 });
  }
} 