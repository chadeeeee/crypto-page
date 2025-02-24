import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

const pgp = pgPromise();
const db = pgp({
  host: "78.27.236.56", // Замініть на ваш хост
  port: 5432, // Замініть на ваш порт
  database: "postgres", // Замініть на вашу базу даних
  user: "postgres", // Замініть на вашого користувача
  password: "postgres", // Замініть на ваш пароль
});

export async function POST(request: Request) {
  try {
    const { userId, crypto, amount_usdt, direction } = await request.json();

    // Перевірка, чи всі дані є
    if (!userId || !crypto || !amount_usdt || !direction) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    console.log("Received trade request:", { userId, crypto, amount_usdt, direction });

    // Формуємо назву таблиці з user_id
    const tableName = `data_${userId}`;

    // Створюємо таблицю, якщо її немає
    await db.none(
      `CREATE TABLE IF NOT EXISTS ${tableName} (
        sdelki TEXT,
        deposit TEXT,
        vyvod TEXT,
        obmen TEXT,
        text TEXT
      )`
    );

    // Інсерт у таблицю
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
        "", // deposit
        "", // vyvod
        "", // obmen
        "", // text
      ]
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Detailed error:", error);
    return NextResponse.json({ error: "Failed to save trade: " + error.message }, { status: 500 });
  }
}