// /app/api/update-trade-volume/route.ts (або ваш відповідний шлях)

import { NextRequest, NextResponse } from 'next/server';
import { Pool, Client, PoolClient } from 'pg';


const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
  // Рекомендовані налаштування для пулу:
  max: 20, // Максимальна кількість клієнтів у пулі
  idleTimeoutMillis: 30000, // Час простою перед закриттям з'єднання
  connectionTimeoutMillis: 5000, // 
});

// Допоміжна функція для базової валідації userId
function isValidUserId(userId: string): boolean {
  // Дозволяє літери, цифри, підкреслення. Довжина від 1 до 63 символів.
  // Важливо для запобігання SQL-ін'єкцій при формуванні імені таблиці.
  return /^[a-zA-Z0-9_]+$/.test(userId) && userId.length > 0 && userId.length < 64;
}

export async function POST(request: NextRequest) {
  let client: PoolClient | null = null; // Використовуємо PoolClient для роботи з пулом
  let userId: string | null = null;
  let amount: number | string | undefined = undefined;
  let tradeAmount: number | undefined = undefined;
  let tableName: string | null = null;

  // --- ПОПЕРЕДЖЕННЯ ЩОДО ДИЗАЙНУ СХЕМИ БД ---
  // Створення окремої таблиці для кожного користувача (`user_userid`) є
  // АНТИ-ПАТЕРНОМ і сильно ускладнює управління базою даних,
  // запити між користувачами, резервне копіювання та масштабування.
  // Набагато кращим підходом є використання ОДНІЄЇ таблиці
  // (наприклад, `user_stats`) зі стовпцями `user_id`, `balance`, `trade_volume`.
  // Код нижче працює з вашою поточною структурою, але рекомендується її змінити.

  try {
    const body = await request.json();
    userId = body.userId;
    amount = body.amount;

    // --- Валідація ---
    if (!userId || typeof userId !== 'string') {
      return NextResponse.json({ error: "Відсутній або недійсний userId" }, { status: 400 });
    }
    if (!isValidUserId(userId)) {
      console.error(`Спроба використання недійсного формату userId: ${userId}`);
      return NextResponse.json({ error: "Недійсний формат userId" }, { status: 400 });
    }
    if (amount === undefined || amount === null) {
      return NextResponse.json({ error: "Відсутня сума (amount)" }, { status: 400 });
    }
    if (typeof amount !== 'number' && typeof amount !== 'string') {
        return NextResponse.json({ error: "Недійсний тип суми (amount)" }, { status: 400 });
    }
    // Надійне перетворення на число
    tradeAmount = typeof amount === 'string' 
      ? parseFloat(amount) 
      : Number(amount);
    if (isNaN(tradeAmount) || tradeAmount <= 0) {
      console.error(`Недійсне значення суми після конвертації: ${tradeAmount}`);
      return NextResponse.json({ 
        error: "Недійсна сума після конвертації", 
        details: "Сума повинна бути числом більше нуля" 
      }, { status: 400 });
    }

    console.log(`Підготовлено значення для запиту: ${tradeAmount} (тип: ${typeof tradeAmount})`);

    // --- Логіка Бази Даних ---
    tableName = `user_${userId}`.toLowerCase(); // Назви таблиць краще тримати в нижньому регістрі для узгодженості
    console.log(`Обробка запиту для tableName: "${tableName}", userId: ${userId}, amount: ${tradeAmount}`);

    // Отримання клієнта з пулу
    client = await pool.connect();
    console.log("Клієнт бази даних отримано з пулу.");

    // Перевірка існування таблиці
    const checkTableResult = await client.query(
      `SELECT EXISTS (
         SELECT FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = $1
       )`,
       [tableName]
    );
    const tableExists = checkTableResult.rows[0].exists;

    if (!tableExists) {
      console.log(`Таблиця "${tableName}" не існує. Створення...`);
      await client.query('BEGIN'); // Початок транзакції
      try {
        // ВИПРАВЛЕНО: Забрано зайву кому після останнього стовпця
        await client.query(`
          CREATE TABLE "${tableName}" (
            id SERIAL PRIMARY KEY,
            user_id TEXT NOT NULL UNIQUE, -- Додано UNIQUE для user_id в межах таблиці
            balance NUMERIC DEFAULT 0,
            trade_volume NUMERIC DEFAULT 0
          )
        `);
        console.log(`Таблиця "${tableName}" створена.`);

        // Вставка початкового запису
        const insertResult = await client.query(
          `INSERT INTO "${tableName}" (user_id, balance, trade_volume)
           VALUES ($1, 0, $2)
           RETURNING trade_volume`,
          [userId, tradeAmount]
        );
        await client.query('COMMIT'); // Завершення транзакції
        console.log(`Початковий запис вставлено в "${tableName}" для користувача ${userId}. Обсяг: ${insertResult.rows[0].trade_volume}`);
        return NextResponse.json({
          success: true,
          message: "Таблицю створено та обсяг торгів ініціалізовано",
          trade_volume: insertResult.rows[0].trade_volume,
        });
      } catch (creationError: any) {
        await client.query('ROLLBACK'); // Відкат транзакції у разі помилки
        console.error(`Помилка під час створення таблиці/початкової вставки для ${tableName}:`, creationError);
        // Викидання помилки, щоб вона була оброблена зовнішнім catch
        throw new Error(`Не вдалося створити таблицю або вставити початковий запис: ${creationError.message}`);
      }
    } else {
      console.log(`Таблиця "${tableName}" існує. Оновлення обсягу торгів...`);

      // --- Необов'язково, але рекомендовано: Перевірка/Додавання стовпця ---
      // Це допомагає, якщо схема могла бути змінена вручну або некоректно створена
      try {
        const columnCheck = await client.query(`
          SELECT data_type 
          FROM information_schema.columns 
          WHERE table_name = $1 
          AND column_name = 'trade_volume'
        `, [tableName.replace(/"/g, '')]);

        if (columnCheck.rows.length > 0) {
          console.log(`Тип колонки trade_volume в таблиці ${tableName}: ${columnCheck.rows[0].data_type}`);
        } else {
          console.log(`Колонка trade_volume не знайдена в таблиці ${tableName}`);
        }
      } catch (columnCheckError: any) {
          console.error(`Помилка перевірки/додавання колонки trade_volume для "${tableName}":`, columnCheckError);
          // Можливо, продовжити виконання або повернути помилку, залежно від вашої логіки
      }

      // Перевірте наявність колонки updated_at
      const columnCheck = await client.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = $1 
        AND column_name = 'updated_at'
      `, [tableName.replace(/"/g, '')]);

      // Якщо колонки updated_at немає, додайте її
      if (columnCheck.rows.length === 0) {
        console.log(`Додаємо колонку updated_at до таблиці ${tableName}`);
        await client.query(`
          ALTER TABLE "${tableName}" 
          ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        `);
      }

      // --- Основне оновлення (з використанням CASE для безпечного додавання) ---
      // Запит оновлює trade_volume для КОНКРЕТНОГО user_id
      console.log(`Спроба оновити trade_volume для user_id=${userId} у таблиці "${tableName}", додаючи ${tradeAmount}`);

      // Спрощений запит
      const updateResult = await client.query(`
        UPDATE "${tableName}" 
        SET trade_volume = COALESCE(trade_volume, 0) + $1
        WHERE user_id = $2 
        RETURNING trade_volume
      `, [tradeAmount, userId]);

      console.log(`Результат UPDATE для "${tableName}" (user_id=${userId}): rowCount=${updateResult.rowCount}`);

      if (updateResult.rowCount === 0) {
        // Це може статися, якщо таблиця існує, але запису для цього user_id немає
        console.warn(`UPDATE не змінив жодного рядка для user_id=${userId} у "${tableName}". Спроба INSERT.`);
        // Потрібно впевнитися, що не порушується UNIQUE обмеження на user_id (якщо воно є)
        // Використання INSERT ... ON CONFLICT може бути безпечнішим варіантом
        const insertFallbackResult = await client.query(
          `INSERT INTO "${tableName}" (user_id, trade_volume, balance)
           VALUES ($1, $2, 0)
           ON CONFLICT (user_id) DO UPDATE -- Якщо user_id вже існує (що не мало б статися після rowCount=0, але для безпеки)
           SET trade_volume = "${tableName}".trade_volume + $2 -- Оновлюємо, якщо конфлікт
           RETURNING trade_volume`,
          [userId, tradeAmount]
        );

        if (insertFallbackResult.rowCount > 0) {
            console.log(`Резервна вставка/оновлення INSERT ON CONFLICT успішна для user_id=${userId} у "${tableName}"`);
            return NextResponse.json({
                success: true,
                message: "Запис вставлено/оновлено, оскільки початковий UPDATE не змінив рядків",
                trade_volume: insertFallbackResult.rows[0].trade_volume,
            });
        } else {
            console.error(`Критична помилка: UPDATE повернув 0 рядків, і резервний INSERT ON CONFLICT також не спрацював для user_id=${userId} у "${tableName}".`);
            // Можливо, проблема з правами доступу або блокуванням таблиці
            throw new Error(`Не вдалося оновити або вставити trade_volume для користувача ${userId}.`);
        }
      } else if (updateResult.rowCount > 1) {
          // Це не повинно статися, якщо user_id є унікальним у таблиці
          console.warn(`Увага: UPDATE змінив ${updateResult.rowCount} рядків для user_id=${userId} у "${tableName}". Очікувався 1. Перевірте унікальність user_id.`);
           return NextResponse.json({
            success: true,
            message: `Обсяг торгів успішно оновлено (${updateResult.rowCount} рядків змінено, очікувався 1)`,
            trade_volume: updateResult.rows[0].trade_volume, // Повертаємо значення з першого оновленого рядка
           });
      } else {
         // Успішне оновлення одного рядка
         console.log(`Обсяг торгів успішно оновлено для user_id=${userId} у "${tableName}"`);
         return NextResponse.json({
            success: true,
            message: "Обсяг торгів успішно оновлено",
            trade_volume: updateResult.rows[0].trade_volume,
         });
      }
    }
  } catch (error: any) {
    console.error('❌ Детальна інформація про помилку:', {
      error: error.message,
      code: error.code,
      detail: error.detail,
      sqlState: error.sqlState,
      hint: error.hint,
      userInput: {
        userId,
        originalAmount: amount,
        parsedAmount: tradeAmount
      }
    });
    
    // Повідомлення для користувача:
    return NextResponse.json({
      error: "Помилка бази даних",
      details: error.code === '42804' 
        ? "Невідповідність типів даних. Перевірте формат введеного числа." 
        : `Код помилки: ${error.code}`,
      message: "Спробуйте ввести ціле число або число з меншою кількістю десяткових знаків."
    }, { status: 500 });
  } finally {
    // Важливо завжди звільняти клієнта баз даних, щоб повернути його до пулу
    if (client) {
      client.release();
      console.log("Клієнт бази даних звільнено та повернуто до пулу.");
    }
  }
}