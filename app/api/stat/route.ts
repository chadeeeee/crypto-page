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
      return NextResponse.json({ color: "white" });
    }
    
    const safeTableName = pgp.as.name(tableName);
    
    // Get data from table
    const result = await db.one(`
      SELECT 
        white,
        green,
        red
      FROM ${safeTableName}
    `);

    console.log(`Table ${tableName} data:`, result);
    
    return NextResponse.json({
      stats: {
        white: result.white || 0,
        green: result.green || 0,
        red: result.red || 0
      }
    });

  } catch (error) {
    console.error("[STAT API] Error:", error);
    return NextResponse.json({ 
      stats: { white: 0, red: 0, green: 0 }
    });
  }
}
