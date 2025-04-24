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
  console.log("--- [API /api/notify-workers] Received POST request ---");
  let client;

  try {
    // 1. Отримання та валідація даних з тіла запиту
    // Очікуємо userId та message
    const { userId, message } = await request.json();
    console.log("[API] Request Body:", { userId, message });

    if (!userId) {
      console.error("[API] Validation Error: Missing required field 'userId'.");
      return NextResponse.json(
        { error: "Missing required field: userId" },
        { status: 400 }
      );
    }
    
    // Если сообщение уже предоставлено, используем его
    let finalMessage = message;
    
    // Если сообщение не предоставлено, получаем данные пользователя
    if (!message) {
      console.error("[API] Validation Error: Missing required field 'message'.");
      return NextResponse.json(
        { error: "Missing required field: message" },
        { status: 400 }
      );
    }

    // 2. Підключення до бази даних
    console.log("[API] Connecting to database...");
    client = await pool.connect();
    console.log("[API] Database connection successful.");

    // 3. Пошук всіх таблиць clients_*
    console.log(`[DB] Searching for tables like 'clients_%'`);
    const { rows: tables } = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name LIKE 'clients_%'
    `);
    console.log("[DB] Found potential worker tables:", tables.map(r => r.table_name));

    const foundWorkerIds: string[] = [];

    // 4. Пошук userId у кожній таблиці та збір workerId
    for (const { table_name } of tables) {
      try {
        const { rows } = await client.query(
          // Використовуємо параметризований запит для безпеки
          `SELECT EXISTS (SELECT 1 FROM ${client.escapeIdentifier(table_name)} WHERE user_id = $1)`,
          [userId]
        );

        if (rows[0].exists) {
          const potentialWorkerId = table_name.replace('clients_', '');
          // Перевірка, чи ID воркера - це число (або відповідає вашому формату ID)
          if (/^\d+$/.test(potentialWorkerId)) {
            console.log(`✅ [DB] User ${userId} FOUND in table ${table_name}. Adding workerId: ${potentialWorkerId}`);
            foundWorkerIds.push(potentialWorkerId);
          } else {
            console.warn(`[DB] Found user ${userId} in table ${table_name}, but extracted ID '${potentialWorkerId}' is not numeric. Skipping.`);
          }
        } else {
          // console.log(`[DB] User ${userId} NOT found in ${table_name}`); // Можна закоментувати для чистоти логів
        }
      } catch (tableError: any) {
        // Логуємо помилку доступу до конкретної таблиці, але продовжуємо з іншими
        console.error(`❌ [DB] Error querying table ${table_name}:`, tableError.message);
        // Можна додати перевірку на 'relation "..." does not exist' і ігнорувати її, якщо потрібно
      }
    }

    // 5. Перевірка, чи знайдено хоча б одного воркера
    if (foundWorkerIds.length === 0) {
      console.warn(`⚠️ [API] No worker found for userId ${userId} after checking all relevant tables.`);
      // Успішна відповідь, але з інформацією, що воркери не знайдені
      return NextResponse.json({
        success: true, // Запит оброблено, але дія не виконана
        status: 'NO_WORKER_FOUND',
        message: `User ${userId} not found in any worker list. No notification sent.`,
        details: { userId }
      }, { status: 200 }); // Статус 200, оскільки запит був валідний, просто не було результату
    }

    console.log(`[API] Found ${foundWorkerIds.length} workers for user ${userId}: ${foundWorkerIds.join(', ')}. Preparing notifications.`);

    // --- Опціонально: Отримати ім'я користувача для повідомлення ---
    // Можна розкоментувати, якщо 'message' не містить імені
    /*
    let firstName = userId; // Default to userId if name not found
    try {
      const userTable = `user_${userId}`;
      const { rows: userRows } = await client.query(
        `SELECT first_name FROM ${client.escapeIdentifier(userTable)} LIMIT 1`
      );
      if (userRows.length > 0 && userRows[0].first_name) {
        firstName = userRows[0].first_name;
        console.log(`[DB] Fetched user's first name: ${firstName}`);
      } else {
         console.log(`[DB] Could not fetch first_name for user ${userId}. Using ID.`);
      }
    } catch (userTableError: any) {
       console.error(`[DB] Error fetching first_name for user ${userId}:`, userTableError.message);
    }
    // Потім можна використовувати firstName у повідомленні:
    // const finalMessage = `${firstName} ${message}`; // Наприклад
    */

    // 6. Відправка повідомлень кожному знайденому воркеру
    const results: any[] = [];
    let allSentSuccessfully = true;

    for (const workerId of foundWorkerIds) {
      try {
        console.log(`[TG] Sending message to worker ${workerId}: "${finalMessage}"`);
        const telegramResponse = await sendTelegramMessage(workerId, finalMessage) as TelegramResponse;
        console.log(`✅ [TG] Message sent successfully to worker ${workerId}. Response OK: ${telegramResponse.ok}`);
        results.push({
          workerId,
          success: telegramResponse.ok,
          messageId: telegramResponse.result?.message_id,
          error: !telegramResponse.ok ? 'Telegram API indicated failure' : null
        });
        if (!telegramResponse.ok) {
          allSentSuccessfully = false;
        }
      } catch (telegramError: any) {
        console.error(`❌ [TG] Failed to send message to worker ${workerId}:`, telegramError);
        allSentSuccessfully = false;
        results.push({
          workerId,
          success: false,
          error: telegramError.message || 'Unknown Telegram sending error',
          errorDetails: telegramError
        });
      }
    }

    // 7. Фінальна відповідь
    console.log("[API] Finished sending notifications.");
    return NextResponse.json({
      success: allSentSuccessfully, // Загальний успіх, якщо всі повідомлення відправлено
      status: allSentSuccessfully ? 'NOTIFICATIONS_SENT' : 'PARTIAL_FAILURE',
      message: allSentSuccessfully ? 'Notifications sent successfully to all relevant workers.' : 'Failed to send notifications to one or more workers.',
      details: {
        userId,
        sentToWorkers: foundWorkerIds,
        results // Детальна інформація по кожному воркеру
      }
    });

  } catch (error: any) {
    // 8. Обробка загальних помилок
    console.error("❌ [API] An unexpected error occurred:", error);
    // Не розкриваємо деталі помилки клієнту в продакшені
    return NextResponse.json({
      success: false,
      error: 'Internal server error',
      status: 'INTERNAL_ERROR',
      // message: error.message // Можна додати для дебагу
    }, { status: 500 });
  } finally {
    // 9. Гарантоване звільнення клієнта БД
    if (client) {
      try {
        await client.release();
        console.log("[DB] Database connection released in finally block.");
      } catch (releaseError) {
        console.error("[DB] Error releasing database client:", releaseError);
      }
    }
    console.log("--- [API /api/notify-workers] Finished POST request processing ---");
  }
}