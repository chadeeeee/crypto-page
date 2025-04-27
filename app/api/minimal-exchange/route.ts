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
    // Получение минимальной суммы обмена из настроек в рублях
    const settings = await db.one('SELECT minimal_exchange FROM bot_trade_settings LIMIT 1');
    
    if (!settings || settings.minimal_exchange === undefined || settings.minimal_exchange === null) {
      console.error("Минимальная сумма обмена не найдена в базе данных");
      return NextResponse.json({
        success: false,
        error: "Минимальная сумма обмена не найдена в базе данных"
      }, { status: 500 });
    }
    
    const minimalExchange = Number(settings.minimal_exchange);
    console.log(`Минимальная сумма обмена: ${minimalExchange} RUB`);
    
    return NextResponse.json({
      success: true,
      minimalExchange: minimalExchange
    });
  } catch (error) {
    console.error("Ошибка при получении минимальной суммы обмена:", error);
    return NextResponse.json({ 
      success: false, 
      error: "Ошибка при получении минимальной суммы обмена"
    }, { status: 500 });
  }
} 