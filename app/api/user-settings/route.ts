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

    // Створюємо таблицю якщо не існує
    await db.query(`
      CREATE TABLE IF NOT EXISTS user_settings (
        user_id TEXT PRIMARY KEY,
        sdelka_mode TEXT DEFAULT 'on',
        win_percent NUMERIC DEFAULT 0.8
      )
    `);

    // Вставляємо default налаштування якщо не існують
    await db.query(`
      INSERT INTO user_settings (user_id, sdelka_mode, win_percent)
      VALUES ($1, 'on', 0.8)
      ON CONFLICT (user_id) DO NOTHING
    `, [userId]);

    // Отримуємо налаштування
    const result = await db.query(
      'SELECT * FROM user_settings WHERE user_id = $1',
      [userId]
    );

    const settings = result.rows[0] || {
      sdelka_mode: 'on',
      win_percent: 0.8
    };

    return NextResponse.json(settings);

  } catch (error) {
    console.error('Error in user settings API:', error);
    return NextResponse.json(
      { 
        sdelka_mode: 'on',
        win_percent: 0.8
      }
    );
  }
}
