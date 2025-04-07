export const dynamic = 'force-dynamic';

import { NextResponse } from "next/server";
import { pool } from "@/lib/db-pool";

export async function GET(request: Request) {
  try {
    // Отримуємо параметр table з URL
    const url = new URL(request.url);
    const tableName = url.searchParams.get('table');

    if (!tableName) {
      return NextResponse.json({
        error: "Необхідно вказати параметр table"
      }, { status: 400 });
    }

    console.log(`📊 GET /api/stat: Fetching statistics for table ${tableName}`);

    // Перевіряємо існування таблиці
    const checkTableQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_name = $1
      )
    `;
    const tableExists = await pool.query(checkTableQuery, [tableName.toLowerCase()]);

    if (!tableExists.rows[0].exists) {
      console.log(`📊 Table ${tableName} does not exist. Creating...`);
      // Створюємо таблицю з правильною назвою колонки last_updated
      const createTableQuery = `
        CREATE TABLE ${tableName} (
          id SERIAL PRIMARY KEY,
          white INTEGER DEFAULT 0,
          red INTEGER DEFAULT 0,
          green INTEGER DEFAULT 0,
          last_updated TIMESTAMP DEFAULT NOW()
        )
      `;
      await pool.query(createTableQuery);
      console.log(`📊 Table ${tableName} created.`);

      // Додаємо перший запис
      await pool.query(`
        INSERT INTO ${tableName} (white, red, green)
        VALUES (0, 0, 0)
      `);
      console.log(`📊 Initial record inserted into ${tableName}. Values: white=0, red=0, green=0`);
    } else {
      // ДОДАНО: Перевірка наявності колонки id для існуючої таблиці
      console.log(`📊 Checking if id column exists in ${tableName}...`);
      const idColumnExistsQuery = `
        SELECT EXISTS (
          SELECT FROM information_schema.columns 
          WHERE table_name = $1 AND column_name = 'id'
        )
      `;
      const idColumnExistsResult = await pool.query(idColumnExistsQuery, [tableName.toLowerCase()]);
      const idColumnExists = idColumnExistsResult.rows[0].exists;

      if (!idColumnExists) {
        console.log(`📊 Column 'id' does not exist in ${tableName}. Adding it...`);
        // Додаємо колонку id та last_updated замість updated_at
        await pool.query(`
          ALTER TABLE ${tableName}
          ADD COLUMN id SERIAL PRIMARY KEY,
          ADD COLUMN IF NOT EXISTS last_updated TIMESTAMP DEFAULT NOW()
        `);
        console.log(`📊 Columns added to ${tableName}.`);
      }
    }

    // ЗМІНЕНО: використовуємо last_updated замість updated_at
    try {
      const result = await pool.query(`
        SELECT white, red, green, last_updated
        FROM ${tableName}
        LIMIT 1
      `);

      if (result.rows.length === 0) {
        console.log(`📊 No records found in ${tableName}. Inserting initial record.`);
        // Додаємо перший запис, якщо таблиця порожня
        await pool.query(`
          INSERT INTO ${tableName} (white, red, green)
          VALUES (0, 0, 0)
          RETURNING *
        `);
        const newResult = await pool.query(`
          SELECT white, red, green, last_updated
          FROM ${tableName}
          LIMIT 1
        `);
        
        console.log(`📊 [API] GET /api/stat: New record created for ${tableName}:`, newResult.rows[0]);
        
        return NextResponse.json({ 
          success: true,
          stats: newResult.rows[0] || { white: 0, red: 0, green: 0 }
        });
      }

      console.log(`📊 [API] GET /api/stat: Current statistics for ${tableName}:`, result.rows[0]);
      
      return NextResponse.json({ 
        success: true,
        stats: result.rows[0] || { white: 0, red: 0, green: 0 }
      });
    } catch (queryError) {
      // Check if queryError is an Error instance before accessing message
      let errorMessage = "Unknown query error";
      if (queryError instanceof Error) {
        errorMessage = queryError.message;
      }
      // Якщо виникла помилка з колонкою, спробуємо запит без last_updated
      console.log(`📊 Error with query including last_updated: ${errorMessage}. Trying without this column...`);
      
      const result = await pool.query(`
        SELECT white, red, green
        FROM ${tableName}
        LIMIT 1
      `);
      
      console.log(`📊 [API] GET /api/stat: Current statistics for ${tableName} (without last_updated):`, result.rows[0]);
      
      return NextResponse.json({ 
        success: true,
        stats: result.rows[0] || { white: 0, red: 0, green: 0 }
      });
    }
  } catch (error) {
    console.error("📊 Error fetching statistics:", error);
    return NextResponse.json({
      error: "Помилка при отриманні статистики",
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
