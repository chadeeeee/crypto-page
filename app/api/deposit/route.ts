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
    const { userId, currency, amount, timestamp } = await request.json();
    if (!userId || !currency || !amount) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    console.log("Received deposit request:", { userId, currency, amount, timestamp });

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

    let currentDeposits: any[] = [];
    try {
      const result = await db.oneOrNone(`SELECT deposit FROM ${tableName} LIMIT 1`);
      if (result && result.deposit) {
        currentDeposits = JSON.parse(result.deposit) || [];
      }
    } catch (error) {
      console.warn("No existing deposits or parse error, starting fresh:", error);
    }

    currentDeposits.push({
      currency,
      amount: Number(amount),
      timestamp,
    });

    await db.none(
      `INSERT INTO ${tableName} (deposit, sdelki, vyvod, obmen, text) 
       VALUES ($1, $2, $3, $4, $5) 
       ON CONFLICT (do nothing) 
       DO UPDATE SET deposit = EXCLUDED.deposit`,
      [JSON.stringify(currentDeposits), "", "", "", ""]
    );

    return NextResponse.json({ success: true, message: "Deposit saved successfully" });
  } catch (error) {
    console.error("Detailed error:", error);
    return NextResponse.json({ error: "Failed to save deposit: " + error.message }, { status: 500 });
  } finally {
    await db.$pool.end();
  }
}