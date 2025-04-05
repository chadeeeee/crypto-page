import { NextResponse } from 'next/server';
import { sql } from '@vercel/postgres'; // Або ваш спосіб підключення до БД (наприклад, pg-promise)
import { Pool } from 'pg';

export const dynamic = 'force-dynamic'; // Щоб уникнути кешування

// --- КОНФІГУРАЦІЯ ПІДКЛЮЧЕННЯ (як у /api/store-withdraw) ---
const dbConfig = {
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
  max: 5, // Можна менше для простого читання
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 2000,
};

const pool = new Pool(dbConfig);
// --- КІНЕЦЬ КОНФІГУРАЦІЇ ---

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('user_id');

  if (!userId) {
    return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
  }

  // Санітизація ID (важливо для безпеки)
  const sanitizedUserId = userId.replace(/[^a-zA-Z0-9_]/g, '_');
  const tableName = `user_${sanitizedUserId}`; // Ім'я таблиці

  try {
    console.log(`[API user-trading-balance] Fetching balance for table: ${tableName}`);

    // Використовуємо пул для виконання запиту
    const client = await pool.connect();
    try {
      // ЗАПИТ ДО КОНКРЕТНОЇ КОЛОНКИ 'balance' В ТАБЛИЦІ 'user_...'
      const result = await client.query(`SELECT balance FROM "${tableName}" LIMIT 1`);

      if (result.rows.length === 0) {
        console.error(`[API user-trading-balance] User table or user not found: ${tableName}`);
        // Можливо, користувача ще немає або таблиця не створена - повертаємо 0
        return NextResponse.json({ success: true, balance: '0' });
      }

      const userBalance = result.rows[0].balance;
      console.log(`[API user-trading-balance] Found balance for ${tableName}: ${userBalance}`);

      return NextResponse.json({ success: true, balance: userBalance?.toString() || '0' });

    } finally {
      client.release(); // Повертаємо клієнта до пулу
    }

  } catch (error: any) {
    console.error('[API user-trading-balance] Database error:', error);
    // Спроба надати більше інформації про помилку
    if (error.code === '42P01') { // 'undefined_table'
        console.warn(`[API user-trading-balance] Table "${tableName}" does not exist. Returning balance 0.`);
         return NextResponse.json({ success: true, balance: '0' });
    }
    return NextResponse.json({
      error: 'Failed to fetch user trading balance',
      details: error.message || 'Unknown database error'
    }, { status: 500 });
  }
} 