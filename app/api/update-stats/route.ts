import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    const { userId, column, increment } = await request.json();
    
    if (!userId || !column || increment === undefined) {
      return NextResponse.json({ 
        error: "userId, column та increment обов'язкові" 
      }, { status: 400 });
    }
    
    // Перевіряємо, чи column є одним з допустимих значень
    if (!['white', 'red', 'green'].includes(column)) {
      return NextResponse.json({ 
        error: "column має бути 'white', 'red' або 'green'" 
      }, { status: 400 });
    }
    
    const result = await executeQuery(async (client) => {
      const statTable = `stat_${userId}`;
      
      // Перевіряємо, чи існує таблиця статистики
      const tableCheckResult = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [statTable.toLowerCase()]);
      
      const tableExists = tableCheckResult.rows[0].exists;
      
      // Якщо таблиця не існує, створюємо її
      if (!tableExists) {
        await client.query(`
          CREATE TABLE ${statTable} (
            id SERIAL PRIMARY KEY,
            white INTEGER DEFAULT 0,
            red INTEGER DEFAULT 0,
            green INTEGER DEFAULT 0,
            last_updated TIMESTAMP DEFAULT NOW()
          )
        `);
        
        // Додаємо перший запис
        await client.query(`
          INSERT INTO ${statTable} (white, red, green)
          VALUES (0, 0, 0)
        `);
      }
      
      // Оновлюємо статистику, збільшуючи відповідну колонку
      const result = await client.query(`
        UPDATE ${statTable}
        SET ${column} = ${column} + $1,
            last_updated = NOW()
        WHERE id = (SELECT MIN(id) FROM ${statTable})
        RETURNING white, red, green
      `, [increment]);
      
      // Перевіряємо, чи був оновлений запис
      if (result.rows.length === 0) {
        // Якщо запису немає, створюємо новий
        const insertResult = await client.query(`
          INSERT INTO ${statTable} (white, red, green)
          VALUES (
            $1,
            $2,
            $3
          )
          RETURNING white, red, green
        `, [
          column === 'white' ? increment : 0,
          column === 'red' ? increment : 0,
          column === 'green' ? increment : 0
        ]);
        
        return {
          success: true,
          message: "Створено новий запис статистики",
          stats: insertResult.rows[0]
        };
      }
      
      return {
        success: true,
        message: `Збільшено колонку ${column} на ${increment}`,
        stats: result.rows[0]
      };
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("Помилка при оновленні статистики:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
} 