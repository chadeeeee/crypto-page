import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

// Безпечна функція для перетворення будь-якого значення на число
function safeParseFloat(value: any): number {
  if (value === null || value === undefined) return 0;
  // Спробуємо видалити можливі символи валюти або пробіли перед парсингом
  const cleanValue = String(value).replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleanValue);
  return isNaN(parsed) ? 0 : parsed;
}

export async function POST(request: Request) {
  try {
    const { userId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "userId обов'язковий" }, { status: 400 });
    }
    
    console.log(`=== ЗАПУСК FORCE-fix-all для користувача ${userId} ===`);
    
    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      const userTable = `user_${userId}`;
      const statTable = `stat_${userId}`;
      
      // Початок транзакції
      await client.query('BEGIN');

      try {
        // Отримуємо sdelka_mode та ПОТОЧНИЙ баланс перед виправленням
        const userResult = await client.query(`
          SELECT sdelka_mode, balance FROM ${userTable}
          WHERE id = (SELECT MIN(id) FROM ${userTable})
          FOR UPDATE  -- Блокуємо рядок користувача
        `);
        
        if (userResult.rows.length === 0) {
          throw new Error("Користувача не знайдено");
        }
        
        const sdelkaMode = userResult.rows[0].sdelka_mode;
        const isWin = sdelkaMode === 'win';
        // Зберігаємо баланс, який був ДО початку виправлення
        let balanceBeforeFix = safeParseFloat(userResult.rows[0].balance); 
        
        console.log(`[FORCE-fix-all] Режим: ${sdelkaMode}, isWin: ${isWin}, Баланс ДО: ${balanceBeforeFix}`);

        // 1. Отримуємо всі завершені угоди ДО виправлення
        const oldTradesResult = await client.query(`
          SELECT id, amount, profit_loss FROM ${userTransactionsTable}
          WHERE status = 'completed'
        `);
        
        let totalBalanceAdjustment = 0; // Загальна сума коригування
        let fixedTradesCount = 0;
        let oldTotalProfitLossSum = 0; // Сума P/L до виправлення

        console.log(`[FORCE-fix-all] Знайдено ${oldTradesResult.rowCount} завершених угод для перевірки.`);

        // 2. Ітеруємо, виправляємо угоди, розраховуємо зміну балансу
        for (const oldTrade of oldTradesResult.rows) {
            const tradeId = oldTrade.id;
            const amount = safeParseFloat(oldTrade.amount);
            const currentProfit = safeParseFloat(oldTrade.profit_loss); 
            oldTotalProfitLossSum += currentProfit; // Накопичуємо стару суму P/L

            let correctProfit;
            if (isWin) {
                correctProfit = amount * 0.8; 
            } else {
                correctProfit = -amount; 
            }
            const roundedCorrectProfit = Math.round(correctProfit * 100) / 100;
            const needsFix = Math.abs(roundedCorrectProfit - currentProfit) > 0.01; 

            if (needsFix) {
                await client.query(`
                    UPDATE ${userTransactionsTable}
                    SET 
                      profit_loss = $1,
                      preliminary_result = $2,
                      balance_updated = false -- Скидаємо прапорець
                    WHERE id = $3
                `, [ roundedCorrectProfit, isWin ? 'win' : 'loss', tradeId ]);
                fixedTradesCount++;

                const profitDifference = roundedCorrectProfit - currentProfit;
                totalBalanceAdjustment += profitDifference; 

                console.log(`[FORCE-fix-all] Угода ${tradeId}: Виправлено P/L з ${currentProfit} на ${roundedCorrectProfit} (Різниця: ${profitDifference})`);
            } else {
                 console.log(`[FORCE-fix-all] Угода ${tradeId}: P/L ${currentProfit} вже коректний.`);
            }
        } // Кінець циклу for

        console.log(`[FORCE-fix-all] Перевірено угод: ${oldTradesResult.rowCount}, Виправлено: ${fixedTradesCount}. Загальне коригування балансу: ${totalBalanceAdjustment}`);

        // 3. Оновлюємо баланс користувача: Баланс_До_Виправлення + Загальне_Коригування
        const finalCorrectBalance = balanceBeforeFix + totalBalanceAdjustment;
        const roundedFinalBalance = Math.round(finalCorrectBalance * 100) / 100; 

        // Перевірка перед оновленням
        if (isNaN(roundedFinalBalance)) {
            throw new Error(`Помилка розрахунку кінцевого балансу: ${finalCorrectBalance} (NaN)`);
        }

        await client.query(`
          UPDATE ${userTable}
          SET balance = $1
          WHERE id = (SELECT MIN(id) FROM ${userTable})
        `, [roundedFinalBalance]); 

        console.log(`
        ========= [FORCE-fix-all] BALANCE CORRECTED =========
        User ID: ${userId}
        Balance Before Fix: ${balanceBeforeFix}
        Total Adjustment Applied: ${totalBalanceAdjustment}
        New Calculated Balance: ${roundedFinalBalance} 
        ===================================================
        `);

        // 4. Оновлюємо статистику
        const finalCompletedTradesResult = await client.query(`
            SELECT COUNT(*) FROM ${userTransactionsTable} WHERE status = 'completed'
        `);
        const completedTradesCount = parseInt(finalCompletedTradesResult.rows[0].count || '0');
        const greenCount = isWin ? completedTradesCount : 0;
        const redCount = isWin ? 0 : completedTradesCount;
        const whiteCountResult = await client.query(`
            SELECT COUNT(*) FROM ${userTransactionsTable} WHERE status = 'active'
        `);
        const whiteCount = parseInt(whiteCountResult.rows[0].count || '0');
        
        const statTableExists = await client.query(`
            SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = $1)
        `, [statTable.toLowerCase()]);

        if (statTableExists.rows[0].exists) {
            await client.query(`
              UPDATE ${statTable}
              SET green = $1, red = $2, white = $3
              WHERE id = (SELECT MIN(id) FROM ${statTable})
            `, [greenCount, redCount, whiteCount]);
            console.log(`[FORCE-fix-all] Оновлено статистику: Green=${greenCount}, Red=${redCount}, White=${whiteCount}`);
        } else {
            console.warn(`[FORCE-fix-all] Таблиця статистики ${statTable} не знайдена.`);
        }

        // 5. Позначаємо всі закриті угоди як такі, що оновили баланс
        await client.query(`
            UPDATE ${userTransactionsTable}
            SET balance_updated = true
            WHERE status = 'completed'
        `);
        console.log(`[FORCE-fix-all] Встановлено balance_updated=true для ${completedTradesCount} угод.`);

        // Фіксуємо всі зміни
        await client.query('COMMIT');
        console.log(`[FORCE-fix-all] Транзакцію зафіксовано.`);
        
        return {
          success: true,
          message: "Всі угоди виправлено, баланс скориговано, статистика оновлена",
          fixedTrades: fixedTradesCount,
          newBalance: roundedFinalBalance, 
          statistics: { green: greenCount, red: redCount, white: whiteCount }
        };
      } catch (innerError) {
        // Якщо сталася помилка, відкочуємо всі зміни
        await client.query('ROLLBACK');
        console.error("[FORCE-fix-all] Помилка всередині транзакції, відкат:", innerError);
        throw innerError; // Передаємо помилку далі
      }
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("[FORCE-fix-all] Загальна помилка:", error);
    return NextResponse.json({
      error: "Помилка бази даних при форсованому виправленні",
      details: error instanceof Error ? error.message : "Невідома помилка",
      stack: error instanceof Error ? error.stack : null 
    }, { status: 500 });
  }
} 