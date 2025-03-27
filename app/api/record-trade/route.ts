import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

// Initialize pgPromise with SQL caching disabled
const pgp = pgPromise({ capSQL: true });

// Initialize database with configuration
const db = pgp({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

export async function POST(request: Request) {
  try {
    const { userId, cryptoName, amount, tradeType, profit } = await request.json();

    if (!userId || !cryptoName || !amount || !tradeType) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    console.log("Recording trade:", { userId, cryptoName, amount, tradeType, profit });

    // Отримуємо налаштування користувача для розрахунку правильного прибутку
    const settingsResponse = await fetch(`${request.headers.get('origin') || 'http://localhost:3000'}/api/user-settings?userId=${userId}&t=${Date.now()}`, {
      cache: 'no-store'
    });
    
    // Розраховуємо прибуток, якщо він не переданий
    let calculatedProfit = profit;
    
    if (!calculatedProfit || calculatedProfit === 0) {
      if (settingsResponse.ok) {
        const settings = await settingsResponse.json();
        const isWin = settings.sdelka_mode === 'win' || settings.sdelka_mode === 'on';
        const winPercent = settings.win_percent && typeof settings.win_percent === 'number' && settings.win_percent > 0
          ? settings.win_percent
          : 0.8;
          
        calculatedProfit = isWin ? amount * winPercent : -amount;
        calculatedProfit = Math.round(calculatedProfit * 100) / 100;
        
        console.log(`Calculated profit for trade: ${calculatedProfit}`);
      }
    }

    // Оновлюємо баланс користувача після закриття угоди - НОВИЙ КОД
    try {
      // Це правильний розрахунок - він вже враховує початкову суму плюс прибуток
      const totalAmount = calculatedProfit + parseFloat(amount);
      
      // Запит на оновлення балансу
      const balanceResponse = await fetch(`${request.headers.get('origin') || 'http://localhost:3000'}/api/update-balance`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        },
        body: JSON.stringify({
          user_id: userId,
          amount: totalAmount,
          operation: 'trade_result',
          trade_details: {
            type: tradeType,
            initial_amount: parseFloat(amount),
            profit: calculatedProfit,
            is_win: calculatedProfit > 0
          }
        })
      });
      
      if (balanceResponse.ok) {
        const result = await balanceResponse.json();
        console.log(`✅ Баланс успішно оновлено. Новий баланс: ${result.newBalance}`);
      } else {
        console.error(`❌ Помилка оновлення балансу: ${balanceResponse.status}`);
      }
    } catch (balanceError) {
      console.error('❌ Помилка при оновленні балансу:', balanceError);
    }

    // Format the trade record string as requested
    const direction = tradeType === "buy" ? "Вверх" : "Вниз";
    const profitWithSign = typeof calculatedProfit === 'number' && !isNaN(calculatedProfit)
      ? (calculatedProfit >= 0 ? `+${calculatedProfit.toFixed(2)}` : `${calculatedProfit.toFixed(2)}`)
      : '+0.00';
    const tradeRecord = `${cryptoName}USDT | ${amount} USDT | ${direction} | ${profitWithSign} USDT`;

    const tableName = pgp.as.name(`data_${userId}`);
    console.log(`Using table: data_${userId}`);

    // Create the data table if it doesn't exist
    await db.none(
      `CREATE TABLE IF NOT EXISTS ${tableName} (
        sdelki TEXT,
        deposit TEXT,
        vyvod TEXT,
        obmen TEXT,
        text TEXT
      )`
    );

    // Insert the trade record into the sdelki column
    await db.none(
      `INSERT INTO ${tableName} (sdelki, deposit, vyvod, obmen, text) VALUES ($1, $2, $3, $4, $5)`,
      [
        tradeRecord,
        "",
        "",
        "",
        "",
      ]
    );

    console.log("Trade recorded successfully:", tradeRecord);
    return NextResponse.json({ 
      success: true, 
      profit: calculatedProfit,
      balanceUpdated: true
    });
  } catch (error) {
    console.error("Error recording trade:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
} 