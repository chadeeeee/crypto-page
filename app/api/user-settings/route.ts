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

    // Используем таблицу 'settings'
    const tableName = 'settings';

    // Создаем таблицу если не существует
    await db.query(`
      CREATE TABLE IF NOT EXISTS ${tableName} (
        user_id TEXT PRIMARY KEY,
        sdelka_mode TEXT DEFAULT 'on',
        win_percent TEXT DEFAULT '0.8' -- Используем TEXT для win_percent
      )
    `);

    // Вставляем default налаштування если не существуют
    await db.query(`
      INSERT INTO ${tableName} (user_id, sdelka_mode, win_percent)
      VALUES ($1, 'on', '0.8') -- Вставляем как строку '0.8'
      ON CONFLICT (user_id) DO NOTHING
    `, [userId]);

    // Получаем настройки
    const result = await db.query(
      `SELECT * FROM ${tableName} WHERE user_id = $1`,
      [userId]
    );

    const settings = result.rows[0] || {
      user_id: userId,
      sdelka_mode: 'on',
      win_percent: '0.8' // Возвращаем как строку по умолчанию
    };
    
    // Добавляем логирование для проверки
    console.log(`[API /user-settings GET] Fetched settings for user ${userId}:`, settings);

    return NextResponse.json(settings);

  } catch (error) {
    console.error('Error in user settings API:', error);
    // Возвращаем строку и в случае ошибки
    // Объявляем userId здесь, если он не доступен в catch блоке
    const url = new URL(request.url); // Получаем URL снова, если нужно
    const userIdFromUrl = url.searchParams.get('userId'); 
    
    return NextResponse.json(
      { 
        user_id: userIdFromUrl || 'unknown', // Используем полученный userId или 'unknown'
        sdelka_mode: 'on',
        win_percent: '0.8'
      }
    );
  }
}
