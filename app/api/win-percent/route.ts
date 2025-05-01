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
    
    console.log(`[${timestamp}] 🔍 API запрос на получение процента выигрыша`);
    
    const db = getDb();
    // Получение процента выигрыша из настроек с использованием отключенного кэша
    const settings = await db.one('SELECT win_percent FROM bot_trade_settings LIMIT 1');
    
    if (!settings || settings.win_percent === undefined || settings.win_percent === null) {
      console.error(`[${timestamp}] ❌ Процент выигрыша не найден в базе данных`);
      return NextResponse.json({
        success: false,
        error: "Процент выигрыша не найден в базе данных",
        winPercent: 80 // Дефолтное значение 80%
      }, { 
        status: 500,
        headers: {
          'Cache-Control': 'no-store, must-revalidate, no-cache',
          'Pragma': 'no-cache',
          'Expires': '0',
        } 
      });
    }
    
    const winPercent = Number(settings.win_percent);
    console.log(`[${timestamp}] ✅ Процент выигрыша получен: ${winPercent}%`);
    
    return NextResponse.json({
      success: true,
      winPercent: winPercent,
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
    console.error(`[${timestamp}] ❌ Ошибка при получении процента выигрыша:`, error);
    return NextResponse.json({ 
      success: false, 
      error: "Ошибка при получении процента выигрыша",
      winPercent: 80, // Дефолтное значение 80%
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