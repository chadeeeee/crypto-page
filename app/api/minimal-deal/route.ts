import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

// Create a single pgp instance that can be reused
const pgp = pgPromise({ capSQL: true });

// Create a connection function instead of a persistent connection
const getDb = () => {
  return pgp({
    user: "btsetrade",
    password: "btsetrade",
    host: "78.27.236.56",
    port: 5433,
    database: "btsetrade",
  });
};

export async function GET() {
  try {
    const db = getDb();
    // Получение минимальной суммы сделки из настроек
    const settings = await db.one('SELECT minimal_deal FROM bot_trade_settings LIMIT 1');
    
    if (!settings || settings.minimal_deal === undefined || settings.minimal_deal === null) {
      console.error("Минимальная сумма сделки не найдена в базе данных");
      return NextResponse.json({
        success: false,
        error: "Минимальная сумма сделки не найдена в базе данных"
      }, { status: 500 });
    }
    
    const minimalDeal = Number(settings.minimal_deal);
    console.log(`Минимальная сумма сделки: ${minimalDeal} USDT`);
    
    return NextResponse.json({
      success: true,
      minimalDeal: minimalDeal
    });
  } catch (error) {
    console.error("Ошибка при получении минимальной суммы сделки:", error);
    return NextResponse.json({ 
      success: false, 
      error: "Ошибка при получении минимальной суммы сделки"
    }, { status: 500 });
  }
} 