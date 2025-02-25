import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

const pgp = pgPromise();
const db = pgp({
  host: "btsetrade-btsetrade.d.aivencloud.com",
  port: 16386,
  database: "defaultdb", 
  user: "avnadmin", 
  password: "AVNS_vsItSdXUa7s09X_Ha4Z",
});

export async function POST(request: Request) {
  try {
    const { userId, crypto, amount_usdt, direction } = await request.json();

    if (!userId || !crypto || !amount_usdt || !direction) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    console.log("Received trade request:", { userId, crypto, amount_usdt, direction });

    const tableName = `data_${userId}`;

    await db.none(
      `CREATE TABLE IF NOT EXISTS ${tableName} (
        sdelki TEXT,
        deposit TEXT,
        vyvod TEXT,
        obmen TEXT,
        text TEXT
      )`
    );


    const timestamp = new Date().toISOString();
    await db.none(
      `INSERT INTO ${tableName} (sdelki, deposit, vyvod, obmen, text) VALUES ($1, $2, $3, $4, $5)`,
      [
        JSON.stringify({
          crypto,
          amount_usdt,
          direction,
          timestamp,
        }),
        "", 
        "", 
        "",
        "",
      ]
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Detailed error:", error);
    return NextResponse.json({ error: "Failed to save trade: " + error.message }, { status: 500 });
  }
}