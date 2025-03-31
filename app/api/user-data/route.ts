// /app/api/user-data/route.ts (для App Router)
// Або /pages/api/user-data.ts (для Pages Router)

import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg'; // Або ваш клієнт БД

// Налаштування підключення до БД (винесіть у змінні середовища!)
const pool = new Pool({
  connectionString: process.env.POSTGRES_URL || 'postgresql://user:password@host:port/database',
  // Можливо, потрібні додаткові налаштування для SSL
  // ssl: {
  //   rejectUnauthorized: false, // УВАГА: Тільки для розробки або внутрішніх мереж!
  // },
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('user_id');

  // --- Базова валідація user_id ---
  if (!userId || userId === "0" || userId === "default" || !/^[a-zA-Z0-9_.-]+$/.test(userId)) {
    // Перевірка на валідні символи, щоб зменшити ризик ін'єкції в імені таблиці
    console.warn(`Invalid or missing user_id received: ${userId}`);
    return NextResponse.json({ error: 'Valid User ID is required' }, { status: 400 });
  }

  // --- УВАГА: ДИНАМІЧНЕ ІМ'Я ТАБЛИЦІ - ЦЕ РИЗИК БЕЗПЕКИ! ---
  // Цей підхід (user_${userId}) вкрай не рекомендується для продакшену
  // через ризики SQL-ін'єкцій та неефективність.
  // Краще мати одну таблицю `users` або `user_profiles` з колонкою `user_id`.
  // Якщо ви *змушені* використовувати цей підхід, переконайтеся, що userId
  // ретельно валідується/санітизується. Наведена вище перевірка regex - це мінімум.
  const tableName = `user_${userId}`;
  // --- КІНЕЦЬ ПОПЕРЕДЖЕННЯ ---

  let client;
  try {
    client = await pool.connect(); // Отримуємо з'єднання з пулу

    // --- Перевірка існування таблиці (опціонально, але може бути корисно) ---
    // Зауважте: Це додає ще один запит до БД
    // const checkTableQuery = `
    //   SELECT EXISTS (
    //     SELECT FROM information_schema.tables
    //     WHERE table_schema = 'public' AND table_name = $1
    //   );
    // `;
    // const tableExistsResult = await client.query(checkTableQuery, [tableName]);
    // if (!tableExistsResult.rows[0]?.exists) {
    //   console.log(`Table ${tableName} does not exist for user ${userId}. Returning 0 volume.`);
    //   // Якщо таблиці немає, вважаємо обсяг нульовим
    //   return NextResponse.json({ trade_volume: 0 });
    // }
    // --- Кінець перевірки існування таблиці ---


    // --- Основний запит на отримання trade_volume ---
    // Припускаємо, що в таблиці user_xxx є колонка trade_volume
    // і нам потрібне значення з (умовно) першого рядка або єдиного рядка.
    // Адаптуйте запит відповідно до вашої структури!
    // Використовуємо 따옴표 для імені таблиці, щоб уникнути проблем з спецсимволами (хоча їх валідували)
    const query = `SELECT trade_volume FROM "${tableName}" LIMIT 1;`;

    console.log(`Executing query for user ${userId}: SELECT trade_volume FROM "${tableName}" LIMIT 1;`); // Логування
    const result = await client.query(query);

    let tradeVolume: number = 0; // Значення за замовчуванням

    if (result.rows.length > 0 && result.rows[0].trade_volume !== null && result.rows[0].trade_volume !== undefined) {
        const rawVolume = result.rows[0].trade_volume;
        // Перетворюємо на число, обережно обробляючи різні типи
        if (typeof rawVolume === 'number') {
            tradeVolume = rawVolume;
        } else if (typeof rawVolume === 'string') {
            const parsedVolume = parseFloat(rawVolume.replace(',', '.')); // Заміна коми на крапку на випадок локалі
            if (!isNaN(parsedVolume)) {
                tradeVolume = parsedVolume;
            } else {
                 console.warn(`⚠️ Could not parse trade_volume string "${rawVolume}" for user ${userId}. Using 0.`);
            }
        } else {
            console.warn(`⚠️ Unexpected trade_volume type (${typeof rawVolume}) for user ${userId}. Using 0.`);
        }
    } else {
         console.log(`No trade_volume data found for user ${userId} in table ${tableName}. Returning default 0.`);
    }

    // Переконуємося, що значення не від'ємне (якщо це бізнес-логіка)
    tradeVolume = Math.max(0, tradeVolume);

    console.log(`📈 Fetched trade_volume for user ${userId}: ${tradeVolume}`);
    return NextResponse.json({ trade_volume: tradeVolume });

  } catch (error: any) {
    console.error(`❌ Error fetching trade volume for user ${userId} (table: ${tableName}):`, error);

    // Специфічна обробка помилки "relation does not exist" (таблиця не знайдена)
    if (error.code === '42P01' || (error.message && error.message.includes('does not exist'))) {
       console.warn(`Table "${tableName}" not found for user ${userId}. Returning 0 volume.`);
       return NextResponse.json({ trade_volume: 0 }); // Повертаємо 0, якщо таблиці немає
    }

    // Загальна помилка сервера
    return NextResponse.json({ error: 'Failed to fetch user data', details: error.message }, { status: 500 });
  } finally {
       if (client) {
         client.release(); // Повертаємо з'єднання в пул! Дуже важливо!
         console.log(`DB connection released for user ${userId}`);
       }
  }
}