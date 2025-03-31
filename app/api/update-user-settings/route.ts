import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    // Parse the request body to get the settings
    const body = await request.json();
    const { userId, settings } = body;  // Properly define settings variable here

    if (!userId || !settings) {
      return NextResponse.json({ error: "Missing required fields: userId and settings" }, { status: 400 });
    }

    console.log(`Updating settings for user ${userId}:`, settings);

    const result = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      
      // Check if table exists, create if not
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${userTable} (
          id SERIAL PRIMARY KEY,
          balance NUMERIC DEFAULT 100,
          sdelka_mode TEXT DEFAULT 'win',
          win_percent NUMERIC DEFAULT 0.8,
          settings JSONB DEFAULT '{}'::JSONB,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Check if any record exists
      const checkRecord = await client.query(`SELECT COUNT(*) FROM ${userTable}`);
      if (parseInt(checkRecord.rows[0].count) === 0) {
        // Insert initial record if none exists
        await client.query(`
          INSERT INTO ${userTable} (balance, sdelka_mode, settings)
          VALUES (100, 'win', $1)
        `, [JSON.stringify(settings)]);
      } else {
        // Update existing record
        await client.query(`
          UPDATE ${userTable}
          SET 
            settings = $1,
            updated_at = NOW()
          WHERE id = (SELECT MIN(id) FROM ${userTable})
        `, [JSON.stringify(settings)]);
      }

      // If specific settings fields are provided, update them directly
      if (settings.sdelka_mode !== undefined) {
        await client.query(`
          UPDATE ${userTable}
          SET sdelka_mode = $1
          WHERE id = (SELECT MIN(id) FROM ${userTable})
        `, [settings.sdelka_mode]);
      }

      if (settings.win_percent !== undefined) {
        await client.query(`
          UPDATE ${userTable}
          SET win_percent = $1
          WHERE id = (SELECT MIN(id) FROM ${userTable})
        `, [settings.win_percent]);
      }

      // Get updated user settings
      const updated = await client.query(`
        SELECT * FROM ${userTable}
        WHERE id = (SELECT MIN(id) FROM ${userTable})
      `);

      return updated.rows[0];
    });

    return NextResponse.json({ 
      success: true, 
      message: "User settings updated successfully",
      data: result
    });
  } catch (error) {
    console.error("Error updating user settings:", error);
    return NextResponse.json({ 
      error: "Failed to update user settings", 
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const userId = url.searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: "Missing required parameter: userId" }, { status: 400 });
    }

    const result = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      
      // Check if table exists, create if not
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${userTable} (
          id SERIAL PRIMARY KEY,
          balance NUMERIC DEFAULT 100,
          sdelka_mode TEXT DEFAULT 'win',
          win_percent NUMERIC DEFAULT 0.8,
          settings JSONB DEFAULT '{}'::JSONB,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Check if any record exists
      const checkRecord = await client.query(`SELECT COUNT(*) FROM ${userTable}`);
      if (parseInt(checkRecord.rows[0].count) === 0) {
        // Insert initial record if none exists
        await client.query(`
          INSERT INTO ${userTable} (balance, sdelka_mode)
          VALUES (100, 'win')
        `);
      }

      // Get user settings
      const userSettings = await client.query(`
        SELECT * FROM ${userTable}
        WHERE id = (SELECT MIN(id) FROM ${userTable})
      `);

      return userSettings.rows[0];
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error fetching user settings:", error);
    return NextResponse.json({ 
      error: "Failed to fetch user settings", 
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

// Додайте цей код в ендпоінт update-user-settings

// Гарантуємо, що sdelka_mode буде встановлено правильно
// Приймаємо 'win', 'on', 'true' як виграш, решту - як програш (loss)
if (settings.sdelka_mode === 'win' || settings.sdelka_mode === 'on' || settings.sdelka_mode === true || settings.sdelka_mode === 'true') {
  settings.sdelka_mode = 'win';
} else {
  // Всі інші значення (включаючи null, undefined, 'loss', 'off', false і т.д.) стають 'loss'
  settings.sdelka_mode = 'loss'; 
}

// Логуємо оновлене значення
console.log(`Оновлюємо налаштування для ${userId}: sdelka_mode=${settings.sdelka_mode}`); 

// --- Подальший код оновлення в базі даних ---
// Переконайтесь, що цей код використовує оновлене значення settings.sdelka_mode
// ... (код для оновлення бази даних) ... 