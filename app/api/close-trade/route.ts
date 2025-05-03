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
      let winPercentValue = 0.8;
      let rawWinPercent = null;
      try {
        const settingsResult = await db.query(
          `SELECT win_percent FROM settings`
        );
        if (settingsResult.rows.length > 0) {
          rawWinPercent = settingsResult.rows[0].win_percent;
          let parsedWinPercent = parseFloat(rawWinPercent);
          if (!isNaN(parsedWinPercent) && parsedWinPercent > 0) {
            winPercentValue = parsedWinPercent / 100;
          }
        }
      } catch (settingsError) {
        console.error(`[API close-trade] Error fetching win_percent for user ${user_id}, using default:`, settingsError);
      }
      console.log(`[API close-trade] User ${user_id}, Trade ${trade_id}: Using win_percent = ${winPercentValue}`);
      // --- Кінець отримання win_percent ---
      
      const tradeAmount = parseFloat(trade_amount);
      const isWin = Math.random() > 0.5;
      let profit;
      let totalAmountToAdd;
      let newBalance;
      console.log(`РАСЧЕТ ПРОФИТА: Ставка=${tradeAmount}, WinPercentValue=${winPercentValue}, IsWin=${isWin}`);
      if (isWin) {
        profit = tradeAmount * winPercentValue;
        profit = Math.round(profit * 100) / 100;
        totalAmountToAdd = profit;
        newBalance = currentBalance + profit;
      } else {
        profit = -Math.abs(tradeAmount);
        totalAmountToAdd = 0;
        newBalance = currentBalance;
      }
      console.log(`DEBUG: currentBalance=${currentBalance}, tradeAmount=${tradeAmount}, winPercentValue=${winPercentValue}, profit=${profit}, totalAmountToAdd=${totalAmountToAdd}, newBalance=${newBalance}`);
      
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
Total Amount to Add: ${totalAmountToAdd.toFixed(2)} USDT (Original Stake + Profit)
New Balance: ${newBalance} USDT
==============================
      `);
      
      // КАПС-ЛОГ ДЛЯ ТЕРМІНАЛУ
      const adminLog = `\n==============================\nЗАКРЫТИЕ СДЕЛКИ\nПОЛЬЗОВАТЕЛЬ: ${user_id}\nID СДЕЛКИ: ${trade_id}\nРЕЗУЛЬТАТ: ${isWin ? 'ВЫИГРЫШ' : 'ПРОИГРЫШ'}\nБАЛАНС ДО: ${currentBalance} USDT\nСТАВКА: ${tradeAmount} USDT\nWIN_PERCENT: ${winPercentValue * 100}%\nПРОФИТ: ${profit} USDT\nДОБАВИТСЯ К БАЛАНСУ: ${totalAmountToAdd} USDT\nБАЛАНС ПОСЛЕ: ${newBalance} USDT\n==============================\n`;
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
        console.log(`ПРОВЕРКА РАСЧЕТОВ: Текущий баланс: ${currentBalance}, Профит: ${profit}, Ожидаемый баланс: ${currentBalance + profit}`);
        const updateSuccess = await updateWinningTrade(
          user_id,
          trade_id,
          tradeAmount,  // Початкова ставка
          profit        // Прибуток
        );
        
        if (updateSuccess) {
          // Reconnect to get the latest balance *after* the update
          const finalClient = await pool.connect();
          let finalBalance = null;
          try {
              const finalBalanceResult = await finalClient.query(`SELECT balance FROM ${userTable} LIMIT 1`);
              if (finalBalanceResult.rows.length > 0) {
                   finalBalance = parseFloat(finalBalanceResult.rows[0].balance);
              }
               // Log the successful update and final balance
              console.log(`[MANUAL-CLOSE] ✅ Баланс успішно оновлено через спеціалізовану функцію. Фінальний баланс: ${finalBalance}`);
  
              // Log to trade_logs (use finalBalance if available, otherwise use calculated newBalance as fallback for logging)
              await finalClient.query(`
                  INSERT INTO trade_logs (
                    user_id, trade_id, trade_type, amount, profit, 
                    previous_balance, new_balance, is_win, admin_log
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
              `, [user_id, trade_id, trade_type, tradeAmount, profit, 
                  currentBalance, finalBalance ?? newBalance, isWin, adminLog]); // Log finalBalance
  
          } catch (readError) {
               console.error("[MANUAL-CLOSE] Error reading final balance after update:", readError);
               // Log to trade_logs using calculated balance as fallback
               await finalClient.query(`
                  INSERT INTO trade_logs (
                    user_id, trade_id, trade_type, amount, profit, 
                    previous_balance, new_balance, is_win, admin_log
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
               `, [user_id, trade_id, trade_type, tradeAmount, profit, 
                  currentBalance, newBalance, isWin, adminLog]);
          } finally {
              finalClient.release();
          }
  
          return NextResponse.json({ 
            message: "Trade closed successfully",
            balance_updated: true,
            new_balance: finalBalance ?? newBalance // Return the actual final balance
          }, { status: 200 });
        } else {
          console.error(`[MANUAL-CLOSE] ❌ Не вдалося оновити баланс через спеціалізовану функцію updateWinningTrade`);
          return NextResponse.json({ 
            error: "Не вдалося оновити баланс через updateWinningTrade",
            balance_updated: false
          }, { status: 500 });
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
          SET status = 'completed', balance_updated = false // Set balance_updated to false for loss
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