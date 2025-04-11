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

    const tableName = 'settings';

    // --- Додано перевірку та додавання колонки user_id --- 
    try {
      const columnCheck = await db.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = $1 AND column_name = $2
      `, [tableName, 'user_id']);
      
      if (columnCheck.rows.length === 0) {
        console.warn(`[API /user-settings GET] Column 'user_id' not found in table '${tableName}'. Attempting to add it...`);
        await db.query(`ALTER TABLE ${tableName} ADD COLUMN user_id TEXT`);
        console.log(`[API /user-settings GET] Column 'user_id' added successfully.`);
        
        // Спроба додати PRIMARY KEY (може не спрацювати, якщо є NULL або дублікати)
        try {
           await db.query(`ALTER TABLE ${tableName} ADD PRIMARY KEY (user_id)`);
           console.log(`[API /user-settings GET] PRIMARY KEY constraint added to 'user_id'.`);
        } catch (pkError: any) {
           console.warn(`[API /user-settings GET] Failed to add PRIMARY KEY constraint to 'user_id': ${pkError.message}. This might be ok if data exists.`);
        }
      }
    } catch (alterError: any) {
      console.error(`[API /user-settings GET] Error checking/altering table '${tableName}':`, alterError);
      // Не перериваємо роботу, можливо таблиця ще не створена
    }
    // --- Кінець перевірки та додавання колонки --- 

    // Створюємо таблицю якщо не існує (включаючи user_id)
    await db.query(`
      CREATE TABLE IF NOT EXISTS ${tableName} (
        user_id TEXT PRIMARY KEY,
        sdelka_mode TEXT DEFAULT 'on',
        win_percent TEXT DEFAULT '0.8'
      )
    `);

    // Вставляємо default налаштування якщо не існують
    // ON CONFLICT (user_id) спрацює коректно, якщо колонка і PK існують
    await db.query(`
      INSERT INTO ${tableName} (user_id, sdelka_mode, win_percent)
      VALUES ($1, 'on', '0.8')
      ON CONFLICT (user_id) DO NOTHING
    `, [userId]);

    // Отримуємо налаштування
    const result = await db.query(
      `SELECT * FROM ${tableName} WHERE user_id = $1`,
      [userId]
    );

    // Якщо запис для користувача не знайдено (після INSERT міг бути CONFLICT)
    // або таблиця була щойно створена, повертаємо дефолтні
    const settings = result.rows[0] || {
      user_id: userId,
      sdelka_mode: 'on',
      win_percent: '0.8'
    };
    
    console.log(`[API /user-settings GET] Fetched settings for user ${userId}:`, settings);

    return NextResponse.json(settings);

  } catch (error) {
    console.error('Error in user settings API:', error);
    const url = new URL(request.url);
    const userIdFromUrl = url.searchParams.get('userId'); 
    return NextResponse.json(
      { 
        user_id: userIdFromUrl || 'unknown',
        sdelka_mode: 'on',
        win_percent: '0.8'
      }
    );
  }
}
