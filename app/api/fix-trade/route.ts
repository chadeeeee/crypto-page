import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    const { userId, tradeId } = await request.json();
    
    if (!userId || !tradeId) {
      return NextResponse.json({ error: "Відсутні обов'язкові поля" }, { status: 400 });
    }
    
    console.log(`Виправлення угоди ${tradeId} для користувача ${userId}`);
    
    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      
      // Отримуємо налаштування користувача
      const userResult = await client.query(`
        SELECT sdelka_mode, balance FROM user_${userId}
        WHERE id = (SELECT MIN(id) FROM user_${userId})
        LIMIT 1
      `);
      
      if (userResult.rows.length === 0) {
        return { error: "Користувача не знайдено" };
      }
      
      const sdelkaMode = userResult.rows[0].sdelka_mode;
      const isWin = sdelkaMode === "win";
      const currentBalance = parseFloat(userResult.rows[0].balance) || 0;
      
      console.log(`Режим для користувача ${userId}: ${sdelkaMode}, isWin=${isWin}, поточний баланс: ${currentBalance}`);
      
      // Отримуємо деталі угоди
      const tradeResult = await client.query(`
        SELECT * FROM ${userTransactionsTable}
        WHERE id = $1
      `, [tradeId]);
      
      if (tradeResult.rows.length === 0) {
        return { error: "Угоду не знайдено" };
      }
      
      const trade = tradeResult.rows[0];
      const amount = parseFloat(trade.amount);
      const currentProfit = parseFloat(trade.profit_loss || '0');
      const wasBalanceUpdated = trade.balance_updated || false;
      
      // Розраховуємо правильний прибуток
      let newProfit;
      if (isWin) {
        newProfit = Math.abs(parseFloat(amount) * 0.8);
      } else {
        newProfit = -Math.abs(parseFloat(amount));
      }
      
      // Оновлюємо угоду
      await client.query(`
        UPDATE ${userTransactionsTable}
        SET 
          profit_loss = $1,
          preliminary_result = $2,
          balance_updated = true
        WHERE id = $3
      `, [
        newProfit, 
        isWin ? 'win' : 'loss', 
        tradeId
      ]);
      
      console.log(`Встановлено правильний прибуток для угоди ${tradeId}: ${newProfit}`);
      
      // Оновлюємо баланс, якщо його ще не було оновлено
      let balanceUpdated = false;
      let newBalance = currentBalance;
      
      if (trade.status === 'completed') {
        // Завжди оновлюємо баланс для закритої угоди, але враховуємо попередні оновлення
        if (!wasBalanceUpdated) {
          // Якщо баланс ще не оновлювався
          newBalance = currentBalance + newProfit;
          
          /* // ТИМЧАСОВО КОМЕНТУЄМО ОНОВЛЕННЯ БАЛАНСУ ДЛЯ ДІАГНОСТИКИ
          await client.query(`
            UPDATE user_${userId}
            SET balance = $1
            WHERE id = (SELECT MIN(id) FROM user_${userId})
          `, [newBalance]);
          */
          
          balanceUpdated = true;
          console.log(`Баланс вперше оновлено з ${currentBalance} на ${newBalance} (додано ${newProfit})`);
        } 
        else {
          // Навіть якщо баланс був оновлений, перевіряємо чи правильно
          const profitDifference = newProfit - currentProfit;
          
          if (Math.abs(profitDifference) > 0.01) { // Якщо різниця значуща (більше 1 копійки)
            newBalance = currentBalance + profitDifference;
            
            /* // ТИМЧАСОВО КОМЕНТУЄМО ОНОВЛЕННЯ БАЛАНСУ ДЛЯ ДІАГНОСТИКИ
            await client.query(`
              UPDATE user_${userId}
              SET balance = $1
              WHERE id = (SELECT MIN(id) FROM user_${userId})
            `, [newBalance]);
            */
            
            balanceUpdated = true; // Залишаємо true, щоб логіка виправлення угоди працювала, але без зміни балансу
            console.log(`ПОТЕНЦІЙНА КОРЕКЦІЯ БАЛАНСУ: з ${currentBalance} на ${newBalance} (різниця ${profitDifference}). ОНОВЛЕННЯ ВИМКНЕНО.`);
          } else {
            console.log(`Поточний прибуток (${currentProfit}) вже правильний, не потребує корекції.`);
          }
        }
      }
      
      return { 
        success: true,
        message: "Угоду виправлено",
        trade: {
          id: tradeId,
          amount,
          oldProfit: currentProfit,
          newProfit,
          isWin,
          balanceUpdated,
          oldBalance: currentBalance,
          newBalance
        }
      };
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("Детальна помилка при оновленні угоди:", error);
    
    return NextResponse.json({ 
      error: "Помилка при оновленні угоди", 
      details: error instanceof Error ? error.message : "Невідома помилка",
      stack: error instanceof Error ? error.stack : null
    }, { status: 500 });
  }
} 