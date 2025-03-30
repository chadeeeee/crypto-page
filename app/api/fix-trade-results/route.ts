import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    const { userId, tradeId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }
    
    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      
      // Перевіряємо наявність таблиці
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTransactionsTable]);
      
      if (!tableExists.rows[0].exists) {
        return {
          success: false,
          message: "Таблиця угод не існує"
        };
      }
      
      // Почати транзакцію
      await client.query('BEGIN');
      
      try {
        // Якщо вказано конкретну угоду
        if (tradeId) {
          const trade = await client.query(`
            SELECT * FROM ${userTransactionsTable}
            WHERE id = $1
          `, [tradeId]);
          
          if (trade.rows.length === 0) {
            await client.query('ROLLBACK');
            return {
              success: false,
              message: "Угода не знайдена"
            };
          }
          
          const tradeData = trade.rows[0];
          
          // Якщо угода має статус win, але має негативний результат
          if (tradeData.preliminary_result === 'win' && parseFloat(tradeData.profit_loss) < 0) {
            // Виправляємо на позитивний
            const fixedProfit = Math.abs(parseFloat(tradeData.profit_loss));
            await client.query(`
              UPDATE ${userTransactionsTable}
              SET profit_loss = $1
              WHERE id = $2
            `, [fixedProfit, tradeId]);
            
            await client.query('COMMIT');
            return {
              success: true,
              message: "Угоду виправлено",
              before: tradeData.profit_loss,
              after: fixedProfit
            };
          } else if (tradeData.preliminary_result === 'loss' && parseFloat(tradeData.profit_loss) >= 0) {
            // Якщо угода має статус loss, але має позитивний результат
            const fixedProfit = -Math.abs(parseFloat(tradeData.profit_loss));
            await client.query(`
              UPDATE ${userTransactionsTable}
              SET profit_loss = $1
              WHERE id = $2
            `, [fixedProfit, tradeId]);
            
            await client.query('COMMIT');
            return {
              success: true,
              message: "Угоду виправлено",
              before: tradeData.profit_loss,
              after: fixedProfit
            };
          }
          
          await client.query('COMMIT');
          return {
            success: true,
            message: "Угода не потребує виправлення",
            trade: tradeData
          };
        }
        
        // Виправляємо всі угоди з win але негативним результатом
        const fixWinNegativeResult = await client.query(`
          UPDATE ${userTransactionsTable}
          SET profit_loss = ABS(profit_loss)
          WHERE preliminary_result = 'win' AND profit_loss < 0
          RETURNING id, profit_loss as fixed_profit
        `);
        
        // Виправляємо всі угоди з loss але позитивним результатом
        const fixLossPositiveResult = await client.query(`
          UPDATE ${userTransactionsTable}
          SET profit_loss = -ABS(profit_loss)
          WHERE preliminary_result = 'loss' AND profit_loss >= 0
          RETURNING id, profit_loss as fixed_profit
        `);
        
        await client.query('COMMIT');
        
        return {
          success: true,
          message: `Виправлено ${fixWinNegativeResult.rowCount + fixLossPositiveResult.rowCount} угод`,
          fixedWin: fixWinNegativeResult.rowCount,
          fixedLoss: fixLossPositiveResult.rowCount,
          winTrades: fixWinNegativeResult.rows,
          lossTrades: fixLossPositiveResult.rows
        };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("Помилка виправлення результатів угод:", error);
    return NextResponse.json({ 
      error: "Неможливо виправити результати угод", 
      message: error instanceof Error ? error.message : "Невідома помилка" 
    }, { status: 500 });
  }
} 