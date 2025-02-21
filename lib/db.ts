import { Pool } from "pg"

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: Number.parseInt(process.env.DB_PORT || "5432"),
})

export async function getUserInfo(userId: string) {
  const client = await pool.connect()
  try {
    const result = await client.query(
      "SELECT banned, trading_enabled, verifacation_hidden, withdrawal_allowed FROM users WHERE id = $1",
      [userId],
    )
    return result.rows[0]
  } finally {
    client.release()
  }
}

