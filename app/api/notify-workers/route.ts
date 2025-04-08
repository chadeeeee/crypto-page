import { NextResponse } from 'next/server';
// Не використовується в цьому коді, але залишаю, якщо потрібно для інших цілей
// import { getServerSession } from 'next-auth';
// import { authOptions } from '@/lib/auth';
// import prisma from '@/lib/prisma'; // Не використовується, замінено на pg Pool
import { sendTelegramMessage } from '@/lib/telegram'; // Переконайтесь, що шлях правильний
import { Pool } from 'pg';

interface TelegramResponse {
  ok: boolean;
  result?: {
    message_id: number;
    date: number;
    chat: {
      id: number;
    };
  };
}

// --- Налаштування Підключення до Бази Даних ---
// Переконайтесь, що ці дані правильні і доступні як змінні середовища в продакшені
const pool = new Pool({
  user: process.env.DB_USER || "btsetrade", // Краще використовувати змінні середовища
  password: process.env.DB_PASSWORD || "btsetrade", // Краще використовувати змінні середовища
  host: process.env.DB_HOST || "78.27.236.56", // Краще використовувати змінні середовища
  port: parseInt(process.env.DB_PORT || "5433", 10), // Краще використовувати змінні середовища
  database: process.env.DB_NAME || "btsetrade", // Краще використовувати змінні середовища
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false, // Додайте, якщо потрібен SSL
});

// Примусово робить маршрут динамічним, щоб він не кешувався
export const dynamic = 'force-dynamic';

// --- Обробник POST запиту ---
export async function POST(request: Request) {
  console.log("--- [API /api/notify-worker] Received POST request ---");

  let client; // Оголошуємо клієнт тут, щоб він був доступний у finally

  try {
    // 1. Отримання та валідація даних з тіла запиту
    const { userId, amount, currency, withdrawId } = await request.json();

    console.log("[API] Request Body:", { userId, amount, currency, withdrawId });

    if (!userId || !amount || !currency || !withdrawId) {
      console.error("[API] Validation Error: Missing required fields.");
      return NextResponse.json(
        { error: 'Missing required fields: userId, amount, currency, or withdrawId' },
        { status: 400 }
      );
    }

    // 2. Підключення до бази даних
    console.log("[API] Connecting to database...");
    client = await pool.connect();
    console.log("[API] Database connection successful.");

    // 3. Пошук таблиці та workerId
    console.log(`[DB] Searching for tables like 'clients_%'`);
    const { rows: tables } = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name LIKE 'clients_%'
    `);
    console.log("[DB] Found tables:", tables.map(r => r.table_name));

    // Get username from user table
    const { rows: userRows } = await client.query(
      `SELECT first_name FROM user_${userId} LIMIT 1`
    );
    const firstName = userRows[0]?.first_name || userId;

    let workerId = null;
    let foundInTable = null;

    for (const { table_name } of tables) {
      const { rows } = await client.query(
        `SELECT EXISTS (SELECT 1 FROM ${table_name} WHERE user_id = $1)`,
        [userId]
      );

      if (rows[0].exists) {
        foundInTable = table_name;
        // Витягуємо ID воркера з назви таблиці (припускаємо формат 'clients_WORKERID')
        const potentialWorkerId = table_name.replace('clients_', '');
        // Додаткова перевірка, чи це число (або чи відповідає формату ID)
        if (/^\d+$/.test(potentialWorkerId)) {
          workerId = potentialWorkerId;
          console.log(`✅ [DB] User ${userId} FOUND in table ${foundInTable}. Extracted workerId: ${workerId}`);
          break; // Виходимо з циклу, як тільки знайшли
        } else {
          console.warn(`[DB] Found user ${userId} in table ${foundInTable}, but extracted ID '${potentialWorkerId}' is not numeric. Skipping.`);
        }
      } else {
        console.log(`[DB] User ${userId} NOT found in ${table_name}`);
      }
    }

    // 4. Перевірка, чи знайдено workerId
    if (!workerId) {
      console.error(`❌ [API] Worker ID not found for userId ${userId} after checking all relevant tables.`);
      // Не забуваємо звільнити клієнта перед виходом
      if (client) {
         await client.release();
         console.log("[DB] Database connection released (worker not found).");
      }
      return NextResponse.json({
        success: false,
        error: 'Worker not found for this user',
        details: {
          userId,
          status: 'USER_NOT_FOUND',
          message: 'User was not found in any worker table'
        }
      }, { status: 404 });
    }

    // 5. Формування та відправка повідомлення в Telegram
    console.log(`[API] Final workerId determined: ${workerId}. Preparing Telegram notification.`);
    const message = `${firstName} оформил вывод /out_${withdrawId}`;
    console.log(`[TG] Message to send: "${message}" to workerId: ${workerId}`);

    try {
      console.log("[TG] Calling sendTelegramMessage function...");
      const telegramResponse = await sendTelegramMessage(workerId, message) as TelegramResponse;
      console.log("✅ [TG] sendTelegramMessage call completed successfully (according to the function).");

      // 6. Успішна відповідь
      return NextResponse.json({
        success: true,
        details: {
          userId,
          workerId,
          withdrawId,
          amount,
          currency,
          status: 'NOTIFICATION_SENT',
          message: 'Notification sent successfully',
          telegramResponse: {
            messageId: telegramResponse.result?.message_id,
            date: telegramResponse.result?.date,
            chatId: telegramResponse.result?.chat?.id
          }
        }
      });

    } catch (telegramError: any) {
        console.error("❌ [TG] Error occurred DURING sendTelegramMessage call:", telegramError);
        // Повертаємо помилку, що саме відправка в Телеграм не вдалася
        return NextResponse.json({
            success: false,
            error: 'Failed to send Telegram notification',
            details: {
                userId,
                workerId,
                withdrawId,
                amount,
                currency,
                status: 'NOTIFICATION_FAILED',
                message: telegramError.message || 'Unknown Telegram sending error',
                errorDetails: telegramError
            }
        }, { status: 500 });
    }

  } catch (error: any) {
    // 7. Обробка загальних помилок (підключення до БД, помилки запитів, тощо)
    console.error("❌ [API] An unexpected error occurred in the POST handler:", error);
    return NextResponse.json({
      success: false,
      error: 'Internal server error',
      details: {
        status: 'INTERNAL_ERROR',
        message: error.message,
        errorDetails: error
      }
    }, { status: 500 });
  } finally {
    // 8. Гарантоване звільнення клієнта БД
    if (client) {
      try {
        await client.release();
        console.log("[DB] Database connection released in finally block.");
      } catch (releaseError) {
        console.error("[DB] Error releasing database client:", releaseError);
      }
    }
     console.log("--- [API /api/notify-worker] Finished POST request processing ---");
  }
}