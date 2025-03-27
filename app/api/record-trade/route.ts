import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

// Initialize pgPromise with SQL caching disabled
const pgp = pgPromise({ capSQL: true });

// Initialize database with configuration
const db = pgp({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

export async function POST(request: Request) {
  try {
    const { userId, cryptoName, amount, tradeType, profit } = await request.json();

    if (!userId || !cryptoName || !amount || !tradeType) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    console.log("Recording trade:", { userId, cryptoName, amount, tradeType, profit });

    // Format the trade record string as requested
    const direction = tradeType === "buy" ? "Вверх" : "Вниз";
    const profitWithSign = typeof profit === 'number' && !isNaN(profit)
      ? (profit >= 0 ? `+${profit.toFixed(2)}` : `${profit.toFixed(2)}`)
      : '+0.00';
    const tradeRecord = `${cryptoName}USDT | ${amount} USDT | ${direction} | ${profitWithSign} USDT`;

    const tableName = pgp.as.name(`data_${userId}`);
    console.log(`Using table: data_${userId}`);

    // Create the data table if it doesn't exist
    await db.none(
      `CREATE TABLE IF NOT EXISTS ${tableName} (
        sdelki TEXT,
        deposit TEXT,
        vyvod TEXT,
        obmen TEXT,
        text TEXT
      )`
    );

    // Insert the trade record into the sdelki column
    await db.none(
      `INSERT INTO ${tableName} (sdelki, deposit, vyvod, obmen, text) VALUES ($1, $2, $3, $4, $5)`,
      [
        tradeRecord,
        "",
        "",
        "",
        "",
      ]
    );

    console.log("Trade recorded successfully:", tradeRecord);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error recording trade:", error);
    return NextResponse.json({ error: "Failed to record trade: " + (error as Error).message }, { status: 500 });
  }
} 