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

export async function GET(request: Request) {
  try {
    // Получаем timestamp из параметров запроса для логирования
    const url = new URL(request.url);
    const timestamp = url.searchParams.get('t') || Date.now();
    
    console.log(`[${timestamp}] 🔍 API запрос на получение минимальной суммы сделки`);
    
    const db = getDb();
    // Получение минимальной суммы сделки из настроек с использованием отключенного кэша
    const settings = await db.one('SELECT minimal_deal FROM bot_trade_settings LIMIT 1');
    
    if (!settings || settings.minimal_deal === undefined || settings.minimal_deal === null) {
      console.error(`[${timestamp}] ❌ Минимальная сумма сделки не найдена в базе данных`);
      return NextResponse.json({
        success: false,
        error: "Минимальная сумма сделки не найдена в базе данных"
      }, { 
        status: 500,
        headers: {
          'Cache-Control': 'no-store, must-revalidate, no-cache',
          'Pragma': 'no-cache',
          'Expires': '0',
        } 
      });
    }
    
    const minimalDeal = Number(settings.minimal_deal);
    console.log(`[${timestamp}] ✅ Минимальная сумма сделки получена: ${minimalDeal} USDT`);
    
    return NextResponse.json({
      success: true,
      minimalDeal: minimalDeal,
      timestamp: timestamp
    }, {
      headers: {
        'Cache-Control': 'no-store, must-revalidate, no-cache',
        'Pragma': 'no-cache',
        'Expires': '0',
      }
    });
  } catch (error) {
    const timestamp = new URL(request.url).searchParams.get('t') || Date.now();
    console.error(`[${timestamp}] ❌ Ошибка при получении минимальной суммы сделки:`, error);
    return NextResponse.json({ 
      success: false, 
      error: "Ошибка при получении минимальной суммы сделки",
      timestamp: timestamp
    }, { 
      status: 500,
      headers: {
        'Cache-Control': 'no-store, must-revalidate, no-cache',
        'Pragma': 'no-cache',
        'Expires': '0',
      } 
    });
  }
} 