import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

// Create a pgp instance
const pgp = pgPromise({ capSQL: true });

// Create a connection function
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
    const url = new URL(request.url);
    const timestamp = url.searchParams.get('t') || Date.now();
    
    console.log(`[${timestamp}] 🔍 API request for minimum withdraw amount`);
    
    const db = getDb();
    const settings = await db.oneOrNone('SELECT minimal_withdraw FROM bot_trade_settings LIMIT 1');
    
    if (!settings || settings.minimal_withdraw === undefined || settings.minimal_withdraw === null) {
      console.error(`[${timestamp}] ❌ Minimum withdraw amount not found in database`);
      return NextResponse.json({
        success: false,
        error: "Minimum withdraw amount not found in database"
      }, { 
        status: 500,
        headers: {
          'Cache-Control': 'no-store, must-revalidate, no-cache',
          'Pragma': 'no-cache',
          'Expires': '0',
        } 
      });
    }
    
    const minimalWithdraw = Number(settings.minimal_withdraw);
    console.log(`[${timestamp}] ✅ Minimum withdraw amount: ${minimalWithdraw} USDT`);
    
    return NextResponse.json({
      success: true,
      minimalWithdraw: minimalWithdraw,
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
    console.error(`[${timestamp}] ❌ Error fetching minimum withdraw amount:`, error);
    return NextResponse.json({ 
      success: false, 
      error: "Error fetching minimum withdraw amount",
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