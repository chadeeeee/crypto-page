import { NextResponse } from "next/server";
import { executeQuery, logPoolStats } from "@/lib/db-pool";

export async function POST(request: Request) {
  logPoolStats('record-trade - START');
  try {
    const { userId, cryptoName, amount, tradeType, openPrice } = await request.json();
    
    if (!userId || !cryptoName || !amount || !tradeType) {
      return NextResponse.json({ error: "Відсутні обов'язкові поля" }, { status: 400 });
    }
    
    console.log(`Створення угоди для користувача ${userId}:`, { cryptoName, amount, tradeType });
    
    // Отримуємо налаштування користувача
    const origin = request.headers.get('origin') || 'http://localhost:3000';
    const settingsResponse = await fetch(`${origin}/api/user-settings?userId=${userId}&t=${Date.now()}`, {
      cache: 'no-store'
    });
    
    // За замовчуванням - перемога з 80% прибутку
    let isWin = true;
    let winPercent = 0.8;
    
    if (settingsResponse.ok) {
      const settings = await settingsResponse.json();
      console.log(`Налаштування користувача ${userId}:`, settings);
      
      // Перевіряємо налаштування
      isWin = settings.sdelka_mode === 'win' || settings.sdelka_mode === 'on';
      winPercent = settings.win_percent && typeof settings.win_percent === 'number' && settings.win_percent > 0
        ? settings.win_percent
        : 0.8;
    } else {
      console.warn(`Не вдалося отримати налаштування для користувача ${userId}, використовуємо значення за замовчуванням`);
    }
    
    // Розраховуємо прибуток - ЗАВЖДИ позитивний для перемоги, негативний для програшу
    const numericAmount = parseFloat(amount);
    let profitLoss = isWin ? numericAmount * winPercent : -numericAmount;
    
    // Округляємо до 2 знаків після коми
    profitLoss = Math.round(profitLoss * 100) / 100;
    
    console.log(`Результат угоди: isWin=${isWin}, profitLoss=${profitLoss}`);
    
    // Генеруємо унікальний ID угоди
    const tradeId = generateTradeId();
    const now = Date.now();
    const expiryTime = now + 60000; // 60 секунд
    
    await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      
      // Створюємо таблицю, якщо не існує
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${userTransactionsTable} (
          id TEXT PRIMARY KEY,
          crypto_name TEXT,
          amount NUMERIC,
          type TEXT,
          status TEXT DEFAULT 'active',
          open_price NUMERIC,
          close_price NUMERIC,
          timestamp BIGINT,
          expiry_time BIGINT, 
          balance_updated BOOLEAN DEFAULT false,
          preliminary_result TEXT,
          profit_loss NUMERIC
        )
      `);
      
      // Створюємо нову угоду
      await client.query(`
        INSERT INTO ${userTransactionsTable} (
          id, 
          crypto_name, 
          amount, 
          type, 
          open_price, 
          timestamp, 
          expiry_time,
          preliminary_result,
          profit_loss,
          status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [
        tradeId,
        cryptoName,
        numericAmount,
        tradeType,
        openPrice || 0,
        now,
        expiryTime,
        isWin ? 'win' : 'loss',
        profitLoss, // Вже визначено правильно: позитивне для win, негативне для loss
        'active'
      ]);
      
      // Оновлюємо баланс користувача (віднімаємо суму угоди)
      const userTable = `user_${userId}`;
      await client.query(`
        UPDATE ${userTable} 
        SET balance = balance - $1 
        WHERE id = (SELECT MIN(id) FROM ${userTable})
      `, [numericAmount]);
      
      // Оновлюємо статистику
      const statsTable = `stat_${userId}`;
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${statsTable} (
          id SERIAL PRIMARY KEY,
          white INTEGER DEFAULT 0,
          red INTEGER DEFAULT 0,
          green INTEGER DEFAULT 0,
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);
      
      await client.query(`
        INSERT INTO ${statsTable} (white, red, green)
        VALUES (0, 0, 0)
        ON CONFLICT (id) DO NOTHING
        WHERE NOT EXISTS (SELECT 1 FROM ${statsTable})
      `);
      
      await client.query(`
        UPDATE ${statsTable}
        SET white = white + 1,
            updated_at = NOW()
        WHERE id = (SELECT MIN(id) FROM ${statsTable})
      `);
    });
    
    // Відформатуємо запис для таблиці даних
    const direction = tradeType === "buy" ? "Вверх" : "Вниз";
    const profitWithSign = profitLoss >= 0 ? `+${profitLoss.toFixed(2)}` : `${profitLoss.toFixed(2)}`;
    const tradeRecord = `${cryptoName}USDT | ${amount} USDT | ${direction} | ${profitWithSign} USDT`;
    
    // Запис у таблицю даних
    await executeQuery(async (client) => {
      const dataTable = `data_${userId}`;
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${dataTable} (
          sdelki TEXT,
          deposit TEXT,
          vyvod TEXT,
          obmen TEXT,
          text TEXT
        )
      `);
      
      await client.query(`
        INSERT INTO ${dataTable} (sdelki, deposit, vyvod, obmen, text) 
        VALUES ($1, $2, $3, $4, $5)
      `, [tradeRecord, "", "", "", ""]);
    });
    
    console.log(`Угоду успішно створено: ID=${tradeId}, користувач=${userId}, прибуток=${profitLoss}`);
    logPoolStats('record-trade - END');
    
    return NextResponse.json({ 
      success: true, 
      tradeId,
      profit: profitLoss,
      preliminaryResult: isWin ? 'win' : 'loss'
    });
    
  } catch (error) {
    logPoolStats('record-trade - ERROR');
    console.error("Помилка створення угоди:", error);
    return NextResponse.json({ 
      error: "Не вдалося створити угоду", 
      message: error instanceof Error ? error.message : "Невідома помилка" 
    }, { status: 500 });
  }
}

// Функція для генерації унікального ID угоди
function generateTradeId(length = 9) {
  const characters = 'abcdefghijklmnopqrstuvwxyz';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
} 