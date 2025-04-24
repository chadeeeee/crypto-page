import { NextResponse } from 'next/server';
import db from '@/lib/db';

// Добавим функцию для получения курса RUB к USDT
async function getRubRate(): Promise<number> {
  try {
    const response = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=RUBUSDT');
    const data = await response.json();
    
    if (data && data.price && !isNaN(parseFloat(data.price))) {
      console.log(`Rate for RUB from Binance: ${data.price} USDT per 1 RUB`);
      return parseFloat(data.price);
    }
  } catch (error) {
    console.error('Error fetching RUB rate from Binance:', error);
  }
  
  // Fallback rate
  return 0.011; // примерно 90 RUB за 1 USDT
}

export async function GET() {
  try {
    // Получение минимальной суммы вывода из настроек
    const settings = await db.query(`SELECT minimal_withdraw FROM bot_trade_settings LIMIT 1`);
    const minimalWithdrawUsdt = settings.rows.length > 0 ? Number(settings.rows[0].minimal_withdraw) : 1;
    
    // Конвертация минимальной суммы из USDT в RUB
    const rubRate = await getRubRate();
    const minimalWithdrawRub = minimalWithdrawUsdt;
    
    console.log(`Минимальная сумма вывода: ${minimalWithdrawUsdt} USDT (${minimalWithdrawRub.toFixed(2)} RUB)`);
    
    return NextResponse.json({
      success: true,
      minimalWithdraw: minimalWithdrawUsdt,
      minimalWithdrawRub: minimalWithdrawRub
    });
  } catch (error) {
    console.error("Ошибка при получении минимальной суммы вывода:", error);
    return NextResponse.json({ 
      success: false, 
      error: "Не удалось получить минимальную сумму вывода",
      minimalWithdraw: 1, // Значение по умолчанию в USDT
      minimalWithdrawRub: 90 // Значение по умолчанию в RUB (примерно 90 RUB за 1 USDT)
    }, { status: 500 });
  }
} 