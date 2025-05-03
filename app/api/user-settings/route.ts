export const dynamic = 'force-dynamic';

import { NextResponse } from "next/server";
import db from '../../../lib/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: "Missing userId parameter" }, { status: 400 });
    }

    // Используем правильное имя таблицы
    const tableName = 'bot_trade_settings';

    // Получаем общие настройки из таблицы bot_trade_settings (без привязки к user_id)
    const result = await db.query(`SELECT * FROM ${tableName} LIMIT 1`);

    let settings;
    if (result.rows.length > 0) {
      settings = {
        user_id: userId,
        ...result.rows[0]  // Включаем все поля из bot_trade_settings
      };
    } else {
      // Если в таблице нет данных, возвращаем значения по умолчанию
      settings = {
        user_id: userId,
        win_percent: 0.8, // Значение по умолчанию
        minimal_deal: 50, // Значение по умолчанию
        minimal_exchange: 100, // Значение по умолчанию
        minimal_withdraw: 10 // Значение по умолчанию
      };
    }
    
    // Добавляем логирование для проверки
    console.log(`[API /user-settings GET] Fetched settings from ${tableName} for user ${userId}:`, settings);

    return NextResponse.json(settings);

  } catch (error) {
    console.error('Error in user settings API:', error);
    
    // Возвращаем дефолтные значения в случае ошибки
    const url = new URL(request.url);
    const userIdFromUrl = url.searchParams.get('userId'); 
    
    return NextResponse.json(
      { 
        user_id: userIdFromUrl || 'unknown',
        win_percent: 0.8,
        minimal_deal: 50,
        minimal_exchange: 100,
        minimal_withdraw: 10
      }
    );
  }
}
