import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";
import db from '@/lib/db'; // Импортируем db для прямого запроса к 'settings'

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, settings } = body;

    if (!userId || !settings) {
      return NextResponse.json({ error: "Missing required fields: userId and settings" }, { status: 400 });
    }

    console.log(`[API update-user-settings POST] Updating settings for user ${userId}:`, settings);

    const updates: { [key: string]: any } = {};
    const values: any[] = [];
    let valueIndex = 1;

    // Добавляем sdelka_mode если есть
    if (settings.sdelka_mode !== undefined) {
      // Нормализуем sdelka_mode
      const normalizedSdelkaMode = 
        settings.sdelka_mode === 'win' || settings.sdelka_mode === 'on' || 
        settings.sdelka_mode === true || settings.sdelka_mode === 'true'
          ? 'win'
          : 'loss';
      updates['sdelka_mode'] = normalizedSdelkaMode;
      values.push(normalizedSdelkaMode);
      console.log(`[API update-user-settings POST] User ${userId}: Normalized sdelka_mode to ${normalizedSdelkaMode}`);
    }

    // Добавляем win_percent если есть
    if (settings.win_percent !== undefined) {
      // Храним как строку для совместимости
      const winPercentStr = String(settings.win_percent);
      updates['win_percent'] = winPercentStr;
      values.push(winPercentStr);
      console.log(`[API update-user-settings POST] User ${userId}: Setting win_percent to string '${winPercentStr}'`);
    }

    if (values.length === 0) {
      return NextResponse.json({ error: "No valid settings provided to update" }, { status: 400 });
    }

    const setClauses = Object.keys(updates).map(key => `${key} = $${valueIndex++}`);
    values.push(userId); // Добавляем userId для WHERE

    const updateQuery = `
      UPDATE settings 
      SET ${setClauses.join(', ')}
      WHERE user_id = $${valueIndex}
      RETURNING *
    `;
    
    console.log(`[API update-user-settings POST] Executing query: ${updateQuery} with values: ${JSON.stringify(values)}`);

    const result = await db.query(updateQuery, values);

    // Проверка, была ли запись обновлена
    if (result.rows.length === 0) {
       // Если запись не найдена для обновления, попробуем вставить (хотя API user-settings должен был создать)
       console.warn(`[API update-user-settings POST] User ${userId} not found in settings table for update. Attempting insert.`);
       try {
          const insertQuery = `
             INSERT INTO settings (user_id, sdelka_mode, win_percent)
             VALUES ($1, $2, $3)
             ON CONFLICT (user_id) DO NOTHING
             RETURNING *
          `;
          const insertValues = [
             userId,
             updates['sdelka_mode'] !== undefined ? updates['sdelka_mode'] : 'on', // Default sdelka_mode
             updates['win_percent'] !== undefined ? updates['win_percent'] : '0.8' // Default win_percent as string
          ];
          const insertResult = await db.query(insertQuery, insertValues);
          if (insertResult.rows.length > 0) {
             console.log(`[API update-user-settings POST] Inserted new settings for user ${userId}:`, insertResult.rows[0]);
             return NextResponse.json({ 
               success: true, 
               message: "User settings created and updated successfully",
               data: insertResult.rows[0]
             });
          } else {
             // Конфликт при вставке (уже существует, но UPDATE не сработал? Странно)
             console.error(`[API update-user-settings POST] Failed to update or insert settings for user ${userId}.`);
             return NextResponse.json({ error: "Failed to update or insert settings" }, { status: 500 });
          }
       } catch (insertError) {
          console.error("[API update-user-settings POST] Error during insert attempt:", insertError);
          return NextResponse.json({ error: "Database error during insert attempt" }, { status: 500 });
       }
    }

    console.log(`[API update-user-settings POST] Successfully updated settings for user ${userId}:`, result.rows[0]);

    return NextResponse.json({ 
      success: true, 
      message: "User settings updated successfully",
      data: result.rows[0]
    });

  } catch (error) {
    console.error("Error updating user settings:", error);
    return NextResponse.json({ 
      error: "Failed to update user settings", 
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

// GET остается без изменений, так как он уже использует /api/user-settings
export { GET } from './../user-settings/route'; 