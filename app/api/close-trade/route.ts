import { NextResponse } from 'next/server';
import { pool } from '@/lib/db-server';
import { updateWinningTrade } from '@/lib/direct-trade-update';
import db from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { user_id, trade_id, trade_amount, trade_type } = await request.json();
    
    if (!user_id || !trade_id) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Серверний лог про отримання запиту
    console.log(`
========= MANUAL TRADE CLOSING REQUEST =========
User ID: ${user_id}
Trade ID: ${trade_id}
Trade Amount: ${trade_amount}
Trade Type: ${trade_type}
Timestamp: ${new Date().toISOString()}
==============================
    `);

    const client = await pool.connect();
    try {
      // Перевіряємо наявність таблиці користувача
      const userTable = `user_${user_id}`;
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = $1
        )
      `, [userTable.toLowerCase()]);
      
      if (!tableExists.rows[0].exists) {
        return NextResponse.json({ 
          error: "User table not found" 
        }, { status: 404 });    
      }

      // Отримуємо поточний баланс
      const balanceResult = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
      const currentBalance = parseFloat(balanceResult.rows[0].balance) || 0;
      
      console.log(`БАЛАНС ДО ЗАКРЫТИЯ СДЕЛКИ: ${currentBalance} USDT - ID сделки: ${trade_id}, Ставка: ${trade_amount}`);
      
      // --- Додано отримання win_percent з таблиці settings --- 
      let winPercentValue = 0.8; // Default value
      let rawWinPercent = null;
      try {
        const settingsResult = await db.query(
          `SELECT win_percent FROM settings`
        );
        
        if (settingsResult.rows.length > 0) {
          // Получаем значение из БД
          rawWinPercent = settingsResult.rows[0].win_percent;
          console.log(`[VERCEL-DEBUG] Raw win_percent value from DB: "${rawWinPercent}" (type: ${typeof rawWinPercent})`);
          
          // Преобразуем в число
          let parsedWinPercent = parseFloat(rawWinPercent);
          console.log(`[VERCEL-DEBUG] Parsed win_percent: ${parsedWinPercent} (type: ${typeof parsedWinPercent})`);
          
          if (!isNaN(parsedWinPercent) && parsedWinPercent > 0) {
            // ВАЖНО: всегда делим на 100, независимо от значения
            // Это гарантирует, что 10 станет 0.1, 80 станет 0.8, а 0.8 станет 0.008
            const normalizedWinPercent = parsedWinPercent / 100;
            
            // Проверка на реалистичность - win_percent должен быть между 0.001 и 0.95
            if (normalizedWinPercent < 0.001) {
              console.warn(`[API close-trade] Normalized win_percent too small: ${normalizedWinPercent}, using 0.1 instead`);
              winPercentValue = 0.1; // 10%
            } else if (normalizedWinPercent > 0.95) {
              console.warn(`[API close-trade] Normalized win_percent too large: ${normalizedWinPercent}, using 0.8 instead`);
              winPercentValue = 0.8; // 80%
            } else {
              winPercentValue = normalizedWinPercent;
            }
          }
        }
      } catch (settingsError) {
        console.error(`[API close-trade] Error fetching win_percent for user ${user_id}, using default:`, settingsError);
      }
      
      console.log(`[API close-trade] User ${user_id}, Trade ${trade_id}: Final win_percent = ${winPercentValue} (${winPercentValue * 100}%)`);
      // --- Кінець отримання win_percent ---
      
      const tradeAmount = parseFloat(trade_amount);
      // Проверка на валидность суммы сделки
      if (isNaN(tradeAmount) || tradeAmount <= 0) {
        console.error(`[API close-trade] Invalid trade amount: ${trade_amount}`);
        return NextResponse.json({ 
          error: "Неверная сумма сделки", 
          details: { received_amount: trade_amount }
        }, { status: 400 });
      }
      
      const isWin = Math.random() > 0.5;
      let profit;
      let totalAmountToAdd;
      
      console.log(`[API close-trade] РАСЧЕТ ПРОФИТА: Ставка=${tradeAmount}, WinPercentValue=${winPercentValue}, IsWin=${isWin}`);
      
      if (isWin) {
        // Расчет профита с округлением до 2 знаков
        profit = Math.round((tradeAmount * winPercentValue) * 100) / 100;
        
        // Проверка на адекватность результата
        if (profit <= 0) {
          console.error(`[API close-trade] Calculated profit is invalid: ${profit}, using default 10% profit`);
          profit = Math.round((tradeAmount * 0.1) * 100) / 100; // 10% default
        }
        
        // Дополнительная защита от неразумных профитов
        if (profit > tradeAmount) {
          console.warn(`[API close-trade] Profit (${profit}) exceeds trade amount (${tradeAmount}), capping at trade amount`);
          profit = tradeAmount;
        }
        
        // Профит - это только процент от ставки, НЕ суммируем со ставкой
        totalAmountToAdd = profit;
      } else {
        profit = -Math.abs(tradeAmount);
        totalAmountToAdd = 0;
      }
      console.log(`DEBUG: currentBalance=${currentBalance}, tradeAmount=${tradeAmount}, winPercentValue=${winPercentValue}, profit=${profit}, totalAmountToAdd=${totalAmountToAdd}`);
      
      if (profit > tradeAmount * 2) {
        console.error(`ОШИБКА: ПРОФИТ (${profit}) СЛИШКОМ БОЛЬШОЙ ДЛЯ СТАВКИ (${tradeAmount})! win_percent=${winPercentValue}, raw_win_percent=${rawWinPercent}`);
        return NextResponse.json({ error: 'Профит слишком большой, сделка не обработана. Проверь win_percent!' }, { status: 500 });
      }

      // Более подробное логирование
      console.log(`
========= TRADE CLOSED MANUALLY - SERVER SIDE =========
User ID: ${user_id}
Trade ID: ${trade_id}
Result: ${isWin ? 'WIN 🟢' : 'LOSS 🔴'}
Previous Balance: ${currentBalance} USDT
Original Stake: ${tradeAmount.toFixed(2)} USDT
Win Percent Used: ${winPercentValue} (${winPercentValue > 1 ? winPercentValue + '%' : winPercentValue * 100 + '%' })
Profit Amount: ${profit.toFixed(2)} USDT
Total Amount to Add: ${totalAmountToAdd.toFixed(2)} USDT (Only Profit)
New Balance: {БУДЕ ВИЗНАЧЕНО ПІСЛЯ ОНОВЛЕННЯ}
==============================
      `);
      
      // КАПС-ЛОГ ДЛЯ ТЕРМІНАЛУ
      const adminLog = `\n==============================\nЗАКРЫТИЕ СДЕЛКИ\nПОЛЬЗОВАТЕЛЬ: ${user_id}\nID СДЕЛКИ: ${trade_id}\nРЕЗУЛЬТАТ: ${isWin ? 'ВЫИГРЫШ' : 'ПРОИГРЫШ'}\nБАЛАНС ДО: ${currentBalance} USDT\nСТАВКА: ${tradeAmount} USDT\nWIN_PERCENT: ${winPercentValue * 100}%\nПРОФИТ: ${profit} USDT\nДОБАВИТСЯ К БАЛАНСУ: ${totalAmountToAdd} USDT (ТОЛЬКО ПРОФИТ)\nБАЛАНС ПОСЛЕ: {БУДЕ ВИЗНАЧЕНО ПІСЛЯ ОНОВЛЕННЯ}\n==============================\n`;
      console.log(adminLog);

      // Додаю admin_log у trade_logs
      await client.query(`
        CREATE TABLE IF NOT EXISTS trade_logs (
          id SERIAL PRIMARY KEY,
          user_id TEXT NOT NULL,
          trade_id TEXT NOT NULL,
          trade_type TEXT NOT NULL,
          amount NUMERIC NOT NULL,
          profit NUMERIC NOT NULL,
          previous_balance NUMERIC NOT NULL,
          new_balance NUMERIC NOT NULL,
          is_win BOOLEAN NOT NULL,
          admin_log TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      
      if (isWin) {
        // ОНОВЛЕНО: Для виграшних трейдів використовуємо спеціалізовану функцію updateWinningTrade
        // Звільняємо клієнта, оскільки updateWinningTrade сама створює підключення
        client.release();
        
        console.log(`[MANUAL-CLOSE] Використовуємо спеціалізовану функцію для оновлення балансу`);
        
        // Проверяем, не закрыта ли уже сделка (защита от двойного начисления)
        const checkClient = await pool.connect();
        let alreadyProcessed = false;
        
        try {
          const transactionsTable = `transactions_${user_id}`;
          
          // Убедимся, что колонка processing_lock существует
          try {
            await checkClient.query(`
              ALTER TABLE ${transactionsTable} 
              ADD COLUMN IF NOT EXISTS processing_lock BOOLEAN DEFAULT FALSE
            `);
          } catch (alterError) {
            console.error(`[MANUAL-CLOSE] Could not add processing_lock column: ${alterError}`);
          }
          
          // Получаем и блокируем транзакцию на время проверки
          const tradeStatusResult = await checkClient.query(`
            SELECT status, balance_updated FROM ${transactionsTable}
            WHERE id = $1 FOR UPDATE
          `, [trade_id]);
          
          if (tradeStatusResult.rows.length > 0) {
            const tradeStatus = tradeStatusResult.rows[0].status;
            const balanceUpdated = tradeStatusResult.rows[0].balance_updated;
            
            if (tradeStatus === 'completed' || balanceUpdated === true) {
              console.warn(`[MANUAL-CLOSE] ⚠️ Сделка ${trade_id} уже была закрыта (status=${tradeStatus}, balance_updated=${balanceUpdated}). Предотвращено повторное начисление.`);
              alreadyProcessed = true;
              
              // Получаем текущий баланс для возврата в API
              const currentBalanceResult = await checkClient.query(`SELECT balance FROM ${userTable} LIMIT 1`);
              const finalBalance = parseFloat(currentBalanceResult.rows[0].balance);
              
              checkClient.release();
              return NextResponse.json({ 
                message: "Trade already closed",
                balance_updated: false, 
                already_processed: true,
                new_balance: finalBalance
              }, { status: 200 });
            }
          }
          
          // Помечаем сделку как в процессе обновления
          await checkClient.query(`
            UPDATE ${transactionsTable}
            SET processing_lock = true
            WHERE id = $1
          `, [trade_id]);
          
          checkClient.release();
        } catch (checkError) {
          console.error(`[MANUAL-CLOSE] Error checking trade status: ${checkError}`);
          checkClient.release();
        }
        
        if (!alreadyProcessed) {
          const updateResult = await updateWinningTrade(
            user_id,
            trade_id,
            tradeAmount,  // Початкова ставка
            profit        // Прибуток
          );
          
          // После обновления, снимаем блокировку обработки
          const unlockClient = await pool.connect();
          try {
            const transactionsTable = `transactions_${user_id}`;
            await unlockClient.query(`
              UPDATE ${transactionsTable}
              SET processing_lock = false
              WHERE id = $1
            `, [trade_id]);
          } catch (unlockError) {
            console.error(`[MANUAL-CLOSE] Error removing processing lock: ${unlockError}`);
          } finally {
            unlockClient.release();
          }
          
          if (updateResult.success) {
            const finalBalance = updateResult.finalBalance;
            console.log(`[MANUAL-CLOSE] ✅ Баланс успішно оновлено. Фінальний баланс: ${finalBalance}`);
            
            // Log to trade_logs using the final balance returned
            const logClient = await pool.connect(); // Need a client to log
            try {
               await logClient.query(`
                INSERT INTO trade_logs (
                  user_id, trade_id, trade_type, amount, profit, 
                    previous_balance, new_balance, is_win, admin_log
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
              `, [user_id, trade_id, trade_type, tradeAmount, profit, 
                  currentBalance, finalBalance, isWin, adminLog.replace('{БУДЕ ВИЗНАЧЕНО ПІСЛЯ ОНОВЛЕННЯ}', String(finalBalance))]); // Update adminLog placeholder
            } catch (logError) {
               console.error("[MANUAL-CLOSE] Error logging trade after successful update:", logError);
            } finally {
               logClient.release();
            }
            
            return NextResponse.json({ 
              message: "Trade closed successfully",
              balance_updated: true,
              new_balance: finalBalance // Return the actual final balance
            }, { status: 200 });
          } else {
            console.error(`[MANUAL-CLOSE] ❌ Не вдалося оновити баланс через спеціалізовану функцію updateWinningTrade`);
            return NextResponse.json({ 
              error: "Не вдалося оновити баланс через updateWinningTrade",
              balance_updated: false
            }, { status: 500 });
          }
        }
      } else {
        // Для програшу просто позначаємо трейд як завершений, баланс не змінюється
        
        // Зберігаємо результат у таблицю логів
        await client.query(`
          INSERT INTO trade_logs (
            user_id, trade_id, trade_type, amount, profit, 
            previous_balance, new_balance, is_win, admin_log
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        `, [user_id, trade_id, trade_type, tradeAmount, profit, 
            currentBalance, currentBalance, isWin, adminLog]);
        
        // Оновлюємо статус трейду в таблиці транзакцій
        const transactionsTable = `transactions_${user_id}`;
        await client.query(`
          UPDATE ${transactionsTable}
          SET status = 'completed', balance_updated = true // Важно установить balance_updated = true
          WHERE id = $1
        `, [trade_id]);
        
        client.release();
        return NextResponse.json({ message: "Trade closed successfully (loss)", new_balance: currentBalance }, { status: 200 }); // Return current balance for loss
      }
    } catch (error) {
      console.error("Error closing trade:", error);
      client.release();
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  } catch (error) {
    console.error("Error parsing request:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}