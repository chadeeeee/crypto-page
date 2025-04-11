import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    const { userId, sdelkaMode } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "Відсутній userId" }, { status: 400 });
    }
    
    console.log(`Перевірка всіх угод для користувача ${userId}, режим ${sdelkaMode || 'не вказано'}`);
    
    const result = await executeQuery(async (client) => {
      // Транзакція для атомарності операцій
      await client.query('BEGIN');
      
      const userTransactionsTable = `transactions_${userId}`;
      const userTable = `user_${userId}`;
      const statsTable = `stat_${userId}`;
      
      // --- Додано отримання win_percent з таблиці settings --- 
      let winPercent = 0.8; // Дефолтне значення
      try {
        const settingsResult = await client.query(
          `SELECT win_percent FROM settings WHERE user_id = $1`,
          [userId]
        );
        if (settingsResult.rows.length > 0) {
          const rawWinPercent = settingsResult.rows[0].win_percent;
          const parsedWinPercent = parseFloat(rawWinPercent);
          if (!isNaN(parsedWinPercent) && parsedWinPercent > 0) {
            winPercent = parsedWinPercent;
          }
        } else {
          console.warn(`[API check-all-trades] No settings found for user ${userId}, using default win_percent.`);
        }
      } catch (settingsError) {
        console.error(`[API check-all-trades] Error fetching win_percent for user ${userId}, using default:`, settingsError);
      }
      console.log(`[API check-all-trades] User ${userId}: Using win_percent = ${winPercent}`);
      // --- Кінець отримання win_percent ---
      
      // Якщо sdelkaMode не передано, отримуємо з бази даних
      let currentSdelkaMode = sdelkaMode;
      if (!currentSdelkaMode) {
        const userResult = await client.query(`
          SELECT sdelka_mode FROM ${userTable}
          WHERE id = (SELECT MIN(id) FROM ${userTable})
        `);
        
        if (userResult.rows.length > 0) {
          currentSdelkaMode = userResult.rows[0].sdelka_mode;
        } else {
          currentSdelkaMode = 'off';
        }
      }
      
      console.log(`Використовуємо режим: ${currentSdelkaMode}`);
      
      // Отримуємо всі закриті угоди
      const completedTradesResult = await client.query(`
        SELECT * FROM ${userTransactionsTable}
        WHERE status = 'completed'
      `);
      
      const completedTrades = completedTradesResult.rows;
      console.log(`Знайдено ${completedTrades.length} закритих угод`);
      
      let fixedCount = 0;
      
      // Перевіряємо кожну угоду
      for (const trade of completedTrades) {
        const amount = parseFloat(trade.amount);
        
        // За режимом визначаємо, який має бути результат угоди
        const isWin = currentSdelkaMode === 'win';
        let correctProfit;
        
        // --- Використовуємо отриманий win_percent --- 
        if (isWin) {
          if (winPercent > 1) {
            correctProfit = Math.abs(amount * (winPercent / 100));
          } else {
            correctProfit = Math.abs(amount * winPercent);
          }
        } else {
          correctProfit = -Math.abs(amount);
        }
        // --- Кінець використання win_percent ---
        
        const roundedProfit = Math.round(correctProfit * 100) / 100;
        const currentProfit = parseFloat(trade.profit_loss || '0');
        
        // Перевіряємо, чи потрібно виправляти
        let needsFix = false;
        
        if (isWin && currentProfit <= 0) {
          // Якщо має бути WIN, але зараз LOSS
          needsFix = true;
          console.log(`Угода ${trade.id}: має бути win, але profit=${currentProfit}`);
        } else if (!isWin && currentProfit >= 0) {
          // Якщо має бути LOSS, але зараз WIN
          needsFix = true;
          console.log(`Угода ${trade.id}: має бути loss, але profit=${currentProfit}`);
        }
        
        if (needsFix) {
          // Оновлюємо угоду
          await client.query(`
            UPDATE ${userTransactionsTable}
            SET 
              profit_loss = $1,
              preliminary_result = $2
            WHERE id = $3
          `, [
            roundedProfit,
            isWin ? 'win' : 'loss',
            trade.id
          ]);
          
          // Також коригуємо баланс користувача, якщо попередній результат впливав на баланс
          const balanceDifference = roundedProfit - currentProfit;
          
          if (balanceDifference !== 0) {
            // Оновлюємо баланс 
            console.log(`
===== ПОТЕНЦІЙНЕ ОНОВЛЕННЯ БАЛАНСУ В CHECK-ALL =====
User ID: ${userId}
Trade ID: ${trade.id}
Current Profit: ${currentProfit}
Correct Profit: ${roundedProfit}
Difference to add: ${balanceDifference}
===============================
ОНОВЛЕННЯ БАЛАНСУ ТИМЧАСОВО ВИМКНЕНО ДЛЯ ДІАГНОСТИКИ.
            `);
            
            /* // ТИМЧАСОВО КОМЕНТУЄМО ОНОВЛЕННЯ БАЛАНСУ ДЛЯ ДІАГНОСТИКИ
            await client.query(`
              UPDATE ${userTable}
              SET balance = balance + $1
              WHERE id = (SELECT MIN(id) FROM ${userTable})
            `, [balanceDifference]);
            */
          }
          
          fixedCount++;
        }
      }
      
      await client.query('COMMIT');
      
      return {
        success: true,
        checked: completedTrades.length,
        fixed: fixedCount
      };
      
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("Помилка при перевірці угод:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
} 