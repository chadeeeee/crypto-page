// trade-expiry-handler.ts
import { executeQuery } from '@/lib/db-pool';
// Переконайтесь, що шлях до цих функцій правильний!
import { updateWinningTrade, updateLosingTrade } from '@/lib/direct-trade-update'; // Або ваш правильний шлях

/**
 * Processes expired trades and updates user balances/stats
 * @param userId The user ID to process trades for
 */
export async function processExpiredTrades(userId: string): Promise<number> { // Додамо тип повернення Promise<number>
  // Дуже помітний лог запуску
  const handlerScope = `[ExpiryHandler User: ${userId}]`;
  console.log(`\n\n🚀🚀🚀 ${handlerScope} RUNNING at ${new Date().toISOString()} 🚀🚀🚀\n\n`);

  let processedCount = 0; // Лічильник оброблених угод

  try {
    // Перевірка валідності userId
    if (!userId || typeof userId !== 'string') {
      console.error(`${handlerScope} Invalid userId received:`, userId);
      return 0; // Виходимо, якщо ID некоректний
    }

    const result = await executeQuery(async (client) => {
      const now = Date.now();
      const transactionsTable = `transactions_${userId}`;
      console.log(`${handlerScope} Current time (timestamp): ${now} (${new Date(now).toISOString()})`);
      console.log(`${handlerScope} Looking for expired trades in table: ${transactionsTable}`);

      let expiredTrades = []; // Масив для знайдених угод

      // --- Крок 1: Знайти прострочені угоди ---
      try {
        const expiredTradesResult = await client.query(`
          SELECT * FROM ${transactionsTable}
          WHERE status = 'active'
          AND expiry_time < $1 -- Використовуємо параметризований запит
          AND balance_updated = false
          ORDER BY expiry_time ASC -- Обробляємо старіші спочатку (опціонально)
        `, [now]); // Передаємо now як параметр

        expiredTrades = expiredTradesResult.rows;
        console.log(`${handlerScope} Found ${expiredTrades.length} raw candidate trades from DB query.`);

        if (expiredTrades.length > 0) {
            // Логуємо ID знайдених угод для ясності
             console.log(`${handlerScope} Candidate trade IDs: ${expiredTrades.map((t: any) => t.id).join(', ')}`);
        } else {
             console.log(`${handlerScope} No active, expired, unprocessed trades found.`);
             return 0; // Немає чого обробляти
        }

      } catch (dbQueryError) {
          console.error(`${handlerScope} **** DATABASE ERROR fetching expired trades ****`, dbQueryError);
          // Не можемо продовжити, якщо не отримали дані
          // Не робимо rollback, бо це був SELECT
          return 0; // Повертаємо 0 оброблених
      }

       // --- Крок 2: Обробка кожної знайденої угоди ---
      processedCount = 0; // Скидаємо лічильник
      for (const trade of expiredTrades) {
        const tradeId = parseInt(trade.id, 10); // Перетворюємо ID в число
        const tradeScope = `${handlerScope} [TradeID: ${tradeId}]`; // Лог-префікс для конкретної угоди

        console.log(`\n--- ${tradeScope} Processing candidate trade ---`);
        console.log(`${tradeScope} Data:`, {
            id: trade.id, // Оригінальний ID для логу
            type: trade.type,
            amount: trade.amount,
            status: trade.status,
            expiry_time: trade.expiry_time ? new Date(parseInt(trade.expiry_time, 10)).toISOString() : 'Invalid expiry',
            created_at: trade.created_at ? new Date(parseInt(trade.created_at, 10)).toISOString() : 'Invalid created_at',
            balance_updated: trade.balance_updated,
            preliminary_result: trade.preliminary_result,
            profit_loss: trade.profit_loss
        });

         // Додаткові перевірки даних угоди
         if (isNaN(tradeId) || tradeId <= 0) {
            console.error(`${tradeScope} Invalid trade ID found in data. Skipping.`);
            continue; // Пропускаємо цю угоду
         }
         if (trade.status !== 'active') {
             console.warn(`${tradeScope} Trade status is not 'active' (${trade.status}). Skipping (should not happen based on query).`);
             continue;
         }
          if (trade.balance_updated === true) {
             console.warn(`${tradeScope} Trade balance_updated is already true. Skipping (should not happen based on query).`);
             continue;
         }
          const expiryTimestamp = parseInt(trade.expiry_time, 10);
          if (isNaN(expiryTimestamp) || expiryTimestamp >= now) {
             console.warn(`${tradeScope} Invalid expiry time or not yet expired (${expiryTimestamp >= now}). Skipping (should not happen based on query).`);
             continue;
         }


         // --- Крок 3: Визначення результату та виклик відповідної функції ---
         const stakeAmount = parseFloat(trade.amount);
         const profitLoss = parseFloat(trade.profit_loss);

         // Перевірка числових значень
         if (isNaN(stakeAmount) || stakeAmount < 0) {
             console.error(`${tradeScope} Invalid stake amount (${trade.amount}). Skipping trade.`);
             continue;
         }
          if (isNaN(profitLoss)) {
             console.error(`${tradeScope} Invalid profit/loss value (${trade.profit_loss}). Skipping trade.`);
             continue;
         }


         if (trade.preliminary_result === 'win') {
            console.log(`${tradeScope} Determined outcome: WIN. Preparing to call updateWinningTrade...`);
            console.log(`${tradeScope} Calling updateWinningTrade with: userId=${userId}, tradeId=${tradeId}, stakeAmount=${stakeAmount}, profitAmount=${profitLoss}`);

            // Викликаємо функцію оновлення для виграшної угоди
            const winSuccess = await updateWinningTrade(userId, tradeId, stakeAmount, profitLoss);

            if (winSuccess) {
              console.log(`✅ ${tradeScope} updateWinningTrade reported SUCCESS.`);
              processedCount++;
            } else {
              console.error(`❌ ${tradeScope} updateWinningTrade reported FAILURE.`);
              // Тут можна додати логіку повторної спроби або сповіщення
            }
         } else if (trade.preliminary_result === 'loss') {
             console.log(`${tradeScope} Determined outcome: LOSS. Preparing to call updateLosingTrade...`);
             console.log(`${tradeScope} Calling updateLosingTrade with: userId=${userId}, tradeId=${tradeId}, stakeAmount=${stakeAmount}`);

             // Викликаємо функцію оновлення для програшної угоди
             const lossSuccess = await updateLosingTrade(userId, tradeId, stakeAmount);

             if (lossSuccess) {
                 console.log(`✅ ${tradeScope} updateLosingTrade reported SUCCESS.`);
                 processedCount++;
             } else {
                 console.error(`❌ ${tradeScope} updateLosingTrade reported FAILURE.`);
             }
         } else {
            console.warn(`${tradeScope} Unknown preliminary_result: '${trade.preliminary_result}'. Skipping trade.`);
         }
         console.log(`--- ${tradeScope} Finished processing candidate trade ---\n`);
      } // Кінець циклу for

      console.log(`${handlerScope} Finished processing loop. Total processed in this run: ${processedCount}`);
      return processedCount; // Повертаємо кількість оброблених
    }); // Кінець executeQuery

    // Перевіряємо результат executeQuery (має бути число)
    return typeof result === 'number' ? result : 0;

  } catch (error) {
    console.error(`\n\n💥💥💥 ${handlerScope} FATAL ERROR in processExpiredTrades 💥💥💥\n`, error, `\n💥💥💥 End of Fatal Error 💥💥💥\n\n`);
    return 0; // Повертаємо 0 при будь-якій зовнішній помилці
  } finally {
      console.log(`\n🏁🏁🏁 ${handlerScope} FINISHED RUN at ${new Date().toISOString()} 🏁🏁🏁\n`);
  }
}

// Якщо ви запускаєте цей обробник окремо, можливо, вам потрібен код для його виклику:
// Наприклад, для тестування одного користувача:
/*
const testUserId = '6198344326'; // Замініть на реальний ID для тесту
if (require.main === module) { // Запускати тільки якщо файл викликано напряму
    console.log(`Manually running processExpiredTrades for user ${testUserId}...`);
    processExpiredTrades(testUserId)
        .then(count => console.log(`Manual run finished. Processed ${count} trades.`))
        .catch(err => console.error('Manual run failed:', err));
}
*/

// Або, якщо це частина серверного процесу, переконайтесь, що ця функція викликається регулярно
// (наприклад, через setInterval або cron) для всіх активних користувачів.