import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

const pgp = pgPromise({ capSQL: true });

const db = pgp({
  user: "btsetrade",
  password: "btsetrade", 
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tableName = searchParams.get("table");
    
    if (!tableName) {
      return NextResponse.json({ stats: { white: 0, red: 0, green: 0 } });
    }
    
    const safeTableName = pgp.as.name(tableName);
    
    // Create table if not exists
    await db.none(`
      CREATE TABLE IF NOT EXISTS ${safeTableName} (
        white INTEGER DEFAULT 0,
        red INTEGER DEFAULT 0,
        green INTEGER DEFAULT 0
      );
    `);

    // Insert default values if table is empty
    await db.none(`
      INSERT INTO ${safeTableName} (white, red, green)
      SELECT 0, 0, 0
      WHERE NOT EXISTS (SELECT 1 FROM ${safeTableName});
    `);

    // Get current stats
    const stats = await db.one(`
      SELECT 
        white::INTEGER as white,
        red::INTEGER as red,
        green::INTEGER as green
      FROM ${safeTableName};
    `);

    console.log(`Stats for table ${tableName}:`, stats);
    
    return NextResponse.json({ stats });

  } catch (error) {
    console.error("[STAT API] Error:", error);
    return NextResponse.json({ 
      stats: { white: 0, red: 0, green: 0 }
    });
  }
}
