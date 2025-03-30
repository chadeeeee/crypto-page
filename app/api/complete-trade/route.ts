import { NextResponse } from "next/server";
import { executeQuery, logPoolStats } from "@/lib/db-pool";

export async function POST(request: Request) {
  logPoolStats('complete-trade - START');
  try {
    const { userId, tradeId, closePrice } = await request.json();
    
    if (!userId || !tradeId) {
      return NextResponse.json({ 
        error: "Потрібні userId та tradeId" 
      }, { status: 400 });
    }
    
    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      const userTable = `user_${userId}`;
      const statsTable = `stat_${userId}`;
      
      // Починаємо транзакцію
      await client.query('BEGIN');
      
      try {
        // Отримуємо деталі угоди
        const tradeResult = await client.query(`
          SELECT * FROM ${userTransactionsTable}
          WHERE id = $1
        `, [tradeId]);
        
        if (tradeResult.rows.length === 0) {
          await client.query('ROLLBACK');
          return {
            success: false,
            message: "Угоду не знайдено"
          };
        }
        
        const trade = tradeResult.rows[0];
        
        // Перевіряємо, чи угода вже завершена
        if (trade.status === 'completed') {
          await client.query('ROLLBACK');
          return {
            success: true,
            message: "Угода вже завершена",
            alreadyCompleted: true,
            trade
          };
        }
        
        // Отримуємо правильну суму прибутку і переконуємося, що вона відповідає результату
        let profitLoss = parseFloat(trade.profit_loss);
        
        // Перевіряємо, чи правильно встановлено прибуток відповідно до preliminary_result
        const correctProfitLoss = trade.preliminary_result === 'win' 
          ? Math.abs(profitLoss)  // Для win - завжди позитивний
          : -Math.abs(profitLoss); // Для loss - завжди негативний
        
        // Оновлюємо статус угоди
        await client.query(`
          UPDATE ${userTransactionsTable}
          SET 
            status = 'completed',
            close_price = $1,
            balance_updated = true,
            profit_loss = $2
          WHERE id = $3
        `, [closePrice || 0, correctProfitLoss, tradeId]);
        
        // Оновлюємо баланс користувача
        if (trade.preliminary_result === 'win') {
          // Для виграшних угод додаємо прибуток до балансу
          await client.query(`
            UPDATE ${userTable}
            SET balance = balance + $1
            WHERE id = (SELECT MIN(id) FROM ${userTable})
          `, [Math.abs(correctProfitLoss)]);
          
          // Оновлюємо статистику - зменшуємо white і збільшуємо green
          await client.query(`
            UPDATE ${statsTable}
            SET 
              white = GREATEST(white - 1, 0),
              green = green + 1,
              updated_at = NOW()
            WHERE id = (SELECT MIN(id) FROM ${statsTable})
          `);
        } else {
          // Для програшних угод баланс вже зменшено при створенні угоди
          // Оновлюємо статистику - зменшуємо white і збільшуємо red
          await client.query(`
            UPDATE ${statsTable}
            SET 
              white = GREATEST(white - 1, 0),
              red = red + 1,
              updated_at = NOW()
            WHERE id = (SELECT MIN(id) FROM ${statsTable})
          `);
        }
        
        await client.query('COMMIT');
        
        console.log(`Угоду успішно завершено: ID=${tradeId}, користувач=${userId}, результат=${trade.preliminary_result}, прибуток=${correctProfitLoss}`);
        
        return {
          success: true,
          message: "Угоду успішно завершено",
          trade: {
            ...trade,
            status: 'completed',
            close_price: closePrice || 0,
            profit_loss: correctProfitLoss
          }
        };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    });
    
    logPoolStats('complete-trade - END');
    return NextResponse.json(result);
    
  } catch (error) {
    logPoolStats('complete-trade - ERROR');
    console.error("Помилка завершення угоди:", error);
    return NextResponse.json({ 
      error: "Не вдалося завершити угоду", 
      message: error instanceof Error ? error.message : "Невідома помилка" 
    }, { status: 500 });
  }
} 