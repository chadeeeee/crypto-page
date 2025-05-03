// app/api/record-trade/route.ts
import { NextResponse } from "next/server";
import { executeQuery, logPoolStats } from "@/lib/db-pool";
import { logTradeOpen } from '@/lib/logger';

// Функції generate... залишаємо без змін

export async function POST(request: Request) {
  const requestStartTime = Date.now();
  logPoolStats('record-trade - START');
  let userId: string | null = null;

  try {
    const body = await request.json();
    userId = body.userId;
    console.log('[record-trade] Received request with body:', JSON.stringify(body)); // Логируем весь body
    
    const { cryptoName, amount, tradeType /*, openPrice */ } = body; // openPrice прибрано з використання

    if (!userId || !cryptoName || !amount || !tradeType) {
      console.warn('[record-trade] Missing required fields:', { userId, cryptoName, amount, tradeType });
      return NextResponse.json({ error: "Відсутні обов'язкові поля" }, { status: 400 });
    }
    
    console.log(`[record-trade] Extracted trading flags: trading_enabled=${body.trading_enabled}, tradingEnabled=${body.tradingEnabled}`);

    // Check if trading is enabled from the request
    // Улучшаем проверку - считаем, что торговля включена, если явно не отключена
    const trading_enabled = body.trading_enabled !== false;
    const tradingEnabled = body.tradingEnabled !== false;
    
    // Торговля разрешена, если оба флага не запрещают ее
    const isTradingAllowed = trading_enabled && tradingEnabled;
    
    if (!isTradingAllowed) {
      console.warn(`[record-trade] Trading disabled for user ${userId}. Trading flags: trading_enabled=${body.trading_enabled}, tradingEnabled=${body.tradingEnabled}`);
      return NextResponse.json({ error: "Торгівля відключена для вашого аккаунта" }, { status: 403 });
    }

    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
        console.warn(`[record-trade] Invalid amount for user ${userId}:`, amount);
        return NextResponse.json({ error: "Некоректна сума угоди" }, { status: 400 });
    }

    console.log(`[record-trade] User ${userId}: Attempting to create trade`, { cryptoName, amount: numericAmount, tradeType });

    // --- Отримуємо актуальні налаштування --- 
    let sdelkaMode = 'win'; // Значення за замовчуванням
    let winPercent = 0.8; // Значення за замовчуванням

    // --- Отримуємо актуальні налаштування --- 
    try {
        // Спочатку отримуємо win_percent з /api/user-settings
        const userSettingsResponse = await fetch(`${origin}/api/user-settings?userId=${userId}&t=${Date.now()}`, { cache: 'no-store' });
        if (userSettingsResponse.ok) {
            const settingsData = await userSettingsResponse.json();
            const rawWinPercent = settingsData.win_percent;
            const parsedWinPercent = parseFloat(rawWinPercent);
            if (!isNaN(parsedWinPercent) && parsedWinPercent > 0) {
                winPercent = parsedWinPercent;
                console.log(`[record-trade] User ${userId}: Got win_percent=${winPercent} from settings.`);
            } else {
                console.warn(`[record-trade] User ${userId}: Invalid win_percent '${rawWinPercent}' from settings, using default ${winPercent}.`);
            }
        } else {
             console.warn(`[record-trade] User ${userId}: Failed to fetch user settings (status ${userSettingsResponse.status}), using default win_percent ${winPercent}.`);
        }
        
        // Потім отримуємо sdelka_mode з /api/user
        const userDataResponse = await fetch(`${origin}/api/user/${userId}?t=${Date.now()}`, { cache: 'no-store' });
        if (userDataResponse.ok) {
            const userData = await userDataResponse.json();
            if (userData && userData.sdelka_mode) {
                sdelkaMode = userData.sdelka_mode === 'off' ? 'off' : 'win';
                console.log(`[record-trade] User ${userId}: Got sdelka_mode=${sdelkaMode} from user data.`);
            }
        } else {
             console.warn(`[record-trade] User ${userId}: Failed to fetch user data (status ${userDataResponse.status}), using default sdelka_mode ${sdelkaMode}.`);
        }
      } catch (fetchErr) {
          console.error(`[record-trade] User ${userId}: Error fetching settings: `, fetchErr);
          console.warn(`[record-trade] User ${userId}: Using default settings due to fetch error.`);
      }
    // --- Кінець отримання налаштувань --- 

    const expiryTime = Date.now() + 30000; // 30 секунд

    // --- ПОЧАТОК ОПЕРАЦІЙ З БАЗОЮ ДАНИХ ---
    const result = await executeQuery(async (client) => {
      console.log(`[record-trade] User ${userId}: Starting database transaction`);
      await client.query('BEGIN');

      const userTable = `user_${userId}`; // Правильна назва таблиці користувача
      const userTransactionsTable = `transactions_${userId}`;
      // const usersStatsTable = 'users'; // ВИДАЛЕНО - таблиці users немає

      try {
        // 1. Перевірити і ВІДНЯТИ баланс в user_{userId}
        console.log(`[record-trade] User ${userId}: Checking balance in ${userTable}`);
        const balanceCheck = await client.query(
          `SELECT balance FROM ${userTable} WHERE id = (SELECT MIN(id) FROM ${userTable}) FOR UPDATE`
        );
        let currentBalance = 0;
        if (balanceCheck.rows && balanceCheck.rows.length > 0) {
          currentBalance = parseFloat(balanceCheck.rows[0].balance) || 0;
        } else {
          console.error(`[record-trade] User ${userId}: User record not found in ${userTable}. Rolling back.`);
          await client.query('ROLLBACK');
          return { success: false, error: `Користувача ${userId} не знайдено`, userNotFound: true };
        }
        console.log(`[record-trade] User ${userId}: Current balance: ${currentBalance}, Stake: ${numericAmount}`);
        if (currentBalance < numericAmount) {
          console.warn(`[record-trade] User ${userId}: Insufficient funds. Balance: ${currentBalance}, Stake: ${numericAmount}. Rolling back.`);
          await client.query('ROLLBACK');
          return { success: false, error: "Недостатньо коштів", insufficientFunds: true };
        }
        const newBalance = currentBalance - numericAmount;
        console.log(`[record-trade] User ${userId}: Updating balance in ${userTable}: ${currentBalance} -> ${newBalance}`);
        console.log(`ОТКРЫТИЕ СДЕЛКИ: БЫЛ БАЛАНС ${currentBalance} USDT -> СТАВКА ${numericAmount} USDT -> НОВЫЙ БАЛАНС ${newBalance} USDT`);
        const updateResult = await client.query(
          `UPDATE ${userTable} SET balance = $1 WHERE id = (SELECT MIN(id) FROM ${userTable})`,
          [newBalance]
        );
        console.log(`[record-trade] User ${userId}: Результат обновления баланса (строк изменено): ${updateResult.rowCount}`);
        if (updateResult.rowCount === 0) {
          console.error(`[record-trade] User ${userId}: БАЛАНС НЕ ОБНОВИЛСЯ! Ошибка или пользователя не существует. Откат транзакции.`);
          await client.query('ROLLBACK');
          return { success: false, error: `Не вдалося оновити баланс для ${userId}`, userNotFound: true };
        }
        console.log(`[record-trade] User ${userId}: Balance updated successfully in ${userTable}.`);

        // 2. Розрахувати попередній результат
        const isWin = sdelkaMode === 'win';
        let profitLoss = isWin ? numericAmount * winPercent : -numericAmount;
        profitLoss = Math.round(profitLoss * 100) / 100;
        console.log(`[record-trade] User ${userId}: Calculated result: isWin=${isWin}, profitLoss=${profitLoss}`);

        // 3. Створити запис про транзакцію в transactions_{userId}
        const now = Date.now();
        const status = 'active';
        const preliminaryResult = isWin ? 'win' : 'loss';
        const balanceUpdated = false;
        const tradeId = Math.floor(Math.random() * 1000000);

        // Використовуємо новий логер замість прямих console.log
        logTradeOpen(
          tradeId,
          new Date(now),
          new Date(expiryTime),
          tradeType,
          cryptoName,
          numericAmount,
          preliminaryResult
        );

        console.log('\n');
        console.log('='.repeat(50));
        console.log('🎲 НОВАЯ СДЕЛКА 🎲');
        console.log('='.repeat(50));
        console.log(`ID сделки: ${tradeId}`);
        console.log(`Время открытия: ${new Date(now).toLocaleTimeString()}`);
        console.log(`Время закрытия: ${new Date(expiryTime).toLocaleTimeString()}`);
        console.log(`Тип: ${tradeType}`);
        console.log(`Пара: ${cryptoName}`);
        console.log(`Ставка: ${numericAmount.toFixed(2)} USDT`);
        console.log(`Предварительный результат: ${preliminaryResult === 'win' ? 'ВЫИГРЫШ 🟢' : 'ПРОИГРЫШ 🔴'}`);
        console.log('='.repeat(50));
        console.log('\n');

        console.log(`[record-trade] User ${userId}: Inserting trade into ${userTransactionsTable}`);
        // Вставляємо дані (без id, stats_updated, open_price)
        const insertResult = await client.query(`
          INSERT INTO ${userTransactionsTable} (
            type, amount, created_at, expiry_time, status,
            preliminary_result, profit_loss, balance_updated, pair
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING id
        `, [
          tradeType, numericAmount.toString(), now, expiryTime, status,
          preliminaryResult, profitLoss, balanceUpdated, cryptoName
        ]);

        const generatedTradeId = insertResult.rows[0]?.id;
        if (!generatedTradeId) {
             throw new Error("Failed to retrieve generated trade ID after insert.");
        }
        console.log(`[record-trade] User ${userId}: Trade inserted successfully with generated ID: ${generatedTradeId}`);

        // 4. Оновити статистику (trade_volume) В ТАБЛИЦІ user_{userId}
        //    ЗМІНЕНО: Цільова таблиця тепер userTable (`user_{userId}`)
        //    ЗМІНЕНО: Назва колонки trade_volume (відповідно до скріншоту)
        console.log(`[record-trade] User ${userId}: Updating trade_volume in ${userTable}`);
        // УВАГА: Колонка trade_volume має тип TEXT. Це може призвести до проблем з математикою.
        // Рекомендовано змінити тип колонки trade_volume в БД на NUMERIC або DECIMAL.
        // Поки що спробуємо додати, приводячи до NUMERIC.
        const statsUpdateResult = await client.query(`
          UPDATE ${userTable}
          SET trade_volume = (COALESCE(trade_volume::numeric, 0) + $1)::text -- Конвертуємо в число, додаємо, конвертуємо назад в текст
          WHERE id = (SELECT MIN(id) FROM ${userTable}) -- Оновлюємо єдиний запис користувача
          RETURNING id -- Перевіряємо, чи відбулося оновлення
        `, [numericAmount]); // Додаємо суму поточної угоди

        if (statsUpdateResult.rowCount === 0) {
             // Це не має статися, якщо перевірка балансу пройшла успішно, але перевіряємо
             console.error(`[record-trade] User ${userId}: Failed to update trade_volume in ${userTable}. User row disappeared? Rolling back.`);
             await client.query('ROLLBACK');
             return { success: false, error: `Не вдалося оновити статистику для ${userId}`, userNotFound: true };
        } else {
             console.log(`[record-trade] User ${userId}: Stats (trade_volume) updated successfully in ${userTable}.`);
        }


        // 5. Запис у таблицю data_{userId} (залишаємо без змін, якщо вона потрібна)
        const dataTable = `data_${userId}`;
        // ... (код запису в data_{userId} залишається той самий) ...
         try {
            const direction = tradeType === "buy" ? "Вверх" : "Вниз";
            const profitWithSign = profitLoss >= 0 ? `+${profitLoss.toFixed(2)}` : `${profitLoss.toFixed(2)}`;
            const tradeRecord = `${cryptoName}USDT | ${amount} USDT | ${direction} | ${profitWithSign} USDT`;
            await client.query(`CREATE TABLE IF NOT EXISTS ${dataTable} (sdelki TEXT, deposit TEXT, vyvod TEXT, obmen TEXT, text TEXT)`);
            await client.query(`INSERT INTO ${dataTable} (sdelki, deposit, vyvod, obmen, text) VALUES ($1, $2, $3, $4, $5)`, [tradeRecord, "", "", "", ""]);
            console.log(`[record-trade] User ${userId}: Record inserted into ${dataTable}`);
        } catch (dataInsertError) {
             console.error(`[record-trade] User ${userId}: Failed to insert record into ${dataTable}. Continuing transaction...`, dataInsertError);
        }


        // --- КОМІТ ТРАНЗАКЦІЇ ---
        await client.query('COMMIT');
        const duration = Date.now() - requestStartTime;
        console.log(`[record-trade] User ${userId}: Transaction for trade ${generatedTradeId} COMMITTED successfully. Duration: ${duration}ms`);
        logPoolStats('record-trade - END');

        return {
            success: true,
            message: "Угода успішно створена",
            tradeId: generatedTradeId,
            newBalance: newBalance
        };

      } catch (dbError) { // Обробка помилок БД (залишаємо без змін)
          console.error(`[record-trade] User ${userId}: DATABASE ERROR inside transaction. Rolling back...`, dbError);
          await client.query('ROLLBACK');
          console.log(`[record-trade] User ${userId}: Transaction rolled back due to error.`);
          throw dbError;
      }

    }); // --- КІНЕЦЬ executeQuery ---

    // Обробка результату executeQuery (залишаємо без змін)
    // ... (код обробки результату залишається той самий) ...
     if (result?.success) {
      return NextResponse.json(result);
    } else if (result?.insufficientFunds) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    } else if (result?.userNotFound) {
       return NextResponse.json({ error: result.error }, { status: 404 });
    } else {
      throw new Error(result?.error || 'Не вдалося виконати операцію з базою даних.');
    }


  } catch (error) { // Обробка зовнішніх помилок (залишаємо без змін)
      // ... (код обробки зовнішніх помилок залишається той самий) ...
      const duration = Date.now() - requestStartTime;
      logPoolStats('record-trade - ERROR');
      console.error(`[record-trade] User ${userId || 'UNKNOWN'}: Fatal error processing request. Duration: ${duration}ms`, error);
      const errorMessage = error instanceof Error ? error.message : "Невідома серверна помилка";
      let status = 500;
       if (errorMessage.includes("Недостатньо коштів")) status = 400;
       if (errorMessage.includes("не знайдено")) status = 404;

      return NextResponse.json({
        error: "Не вдалося створити угоду",
        message: errorMessage
      }, { status });
  }
}