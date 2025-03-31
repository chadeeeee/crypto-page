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
      return NextResponse.json({ error: "Отсутствует или недействительный userId" }, { status: 400 });
    }
    if (!isValidUserId(userId)) {
      console.error(`Попытка использования недействительного формата userId: ${userId}`);
      return NextResponse.json({ error: "Недействительный формат userId" }, { status: 400 });
    }
    if (amount === undefined || amount === null) {
      return NextResponse.json({ error: "Отсутствует сумма (amount)" }, { status: 400 });
    }
    if (typeof amount !== 'number' && typeof amount !== 'string') {
        return NextResponse.json({ error: "Недействительный тип суммы (amount)" }, { status: 400 });
    }
    // Надійне перетворення на число
    tradeAmount = typeof amount === 'string' 
      ? parseFloat(amount) 
      : Number(amount);
    if (isNaN(tradeAmount) || tradeAmount <= 0) {
      console.error(`Недействительное значение суммы после конвертации: ${tradeAmount}`);
      return NextResponse.json({ 
        error: "Недействительная сумма после конвертации", 
        details: "Сумма должна быть числом больше нуля" 
      }, { status: 400 });
    }

    console.log(`Подготовлены значения для запроса: ${tradeAmount} (тип: ${typeof tradeAmount})`);

    // --- Логіка Бази Даних ---
    tableName = `user_${userId}`.toLowerCase(); // Назви таблиць краще тримати в нижньому регістрі для узгодженості
    console.log(`Обработка запроса для tableName: "${tableName}", userId: ${userId}, amount: ${tradeAmount}`);

    // Add detailed logging before the SQL query
    console.log(`Диагностика перед SQL-запросом: 
      Trade amount type: ${typeof tradeAmount}
      Trade amount value: ${tradeAmount}
      Trade amount after toString(): "${tradeAmount.toString()}"
      userId: ${userId}
      TABLE: ${tableName}
    `);

    // Отримання клієнта з пулу
    client = await pool.connect();
    console.log("Клиент базы данных получен из пула.");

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
      console.log(`Таблица "${tableName}" не существует. Создание...`);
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
        console.log(`Таблица "${tableName}" создана.`);

        // Вставка початкового запису
        const insertResult = await client.query(
          `INSERT INTO "${tableName}" (user_id, balance, trade_volume)
           VALUES ($1, 0, CAST($2 AS NUMERIC))
           RETURNING trade_volume`,
          [userId, tradeAmount]
        );
        await client.query('COMMIT'); // Завершення транзакції
        console.log(`Начальная запись вставлена в "${tableName}" для пользователя ${userId}. Объем: ${insertResult.rows[0].trade_volume}`);
        return NextResponse.json({
          success: true,
          message: "Таблица создана и объем торгов инициализирован",
          trade_volume: insertResult.rows[0].trade_volume,
        });
      } catch (creationError: any) {
        await client.query('ROLLBACK'); // Відкат транзакції у разі помилки
        console.error(`Ошибка при создании таблицы/начальной вставке для ${tableName}:`, creationError);
        // Викидання помилки, щоб вона була оброблена зовнішнім catch
        throw new Error(`Не удалось создать таблицу или вставить начальную запись: ${creationError.message}`);
      }
    } else {
      console.log(`Таблица "${tableName}" существует. Проверяем структуру...`);
      
      // Перевірка наявності колонки user_id
      const userIdCheck = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.columns 
          WHERE table_name = $1 
          AND column_name = 'user_id'
        )
      `, [tableName.replace(/"/g, '')]);
      
      if (!userIdCheck.rows[0].exists) {
        console.log(`Колонка user_id не найдена в ${tableName}. Добавляем...`);
        await client.query(`
          ALTER TABLE "${tableName}" 
          ADD COLUMN user_id TEXT UNIQUE
        `);
        
        // Заповнюємо значення user_id для існуючих записів
        await client.query(`
          UPDATE "${tableName}"
          SET user_id = $1
          WHERE user_id IS NULL
          LIMIT 1
        `, [userId]);
      }
      
      // Перевірка наявності обмеження UNIQUE для user_id
      const uniqueCheck = await client.query(`
        SELECT COUNT(*) FROM information_schema.table_constraints
        WHERE table_name = $1
        AND constraint_type = 'UNIQUE'
        AND constraint_name LIKE '%user_id%'
      `, [tableName.replace(/"/g, '')]);
      
      if (parseInt(uniqueCheck.rows[0].count) === 0) {
        console.log(`Ограничение UNIQUE не найдено для user_id в ${tableName}. Добавляем...`);
        await client.query(`
          ALTER TABLE "${tableName}"
          ADD CONSTRAINT ${tableName.replace(/"/g, '')}_user_id_unique UNIQUE (user_id)
        `);
      }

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
          console.log(`Тип колонки trade_volume в таблице ${tableName}: ${columnCheck.rows[0].data_type}`);
        } else {
          console.log(`Колонка trade_volume не найдена в таблице ${tableName}`);
        }
      } catch (columnCheckError: any) {
          console.error(`Ошибка проверки/добавления колонки trade_volume для "${tableName}":`, columnCheckError);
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
        console.log(`Добавляем колонку updated_at в таблицу ${tableName}`);
        await client.query(`
          ALTER TABLE "${tableName}" 
          ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        `);
      }

      // Перевірка і модифікація типу колонки trade_volume, якщо потрібно
      try {
        const columnTypeCheck = await client.query(`
          SELECT data_type
          FROM information_schema.columns 
          WHERE table_name = $1 
          AND column_name = 'trade_volume'
        `, [tableName.replace(/"/g, '')]);

        if (columnTypeCheck.rows.length > 0) {
          const columnInfo = columnTypeCheck.rows[0];
          console.log(`Информация о колонке trade_volume:`, columnInfo);
        }
      } catch (columnTypeError) {
        console.error(`Ошибка проверки типа колонки:`, columnTypeError);
      }

      // --- Основне оновлення (з використанням CASE для безпечного додавання) ---
      // Запит оновлює trade_volume для КОНКРЕТНОГО user_id
      console.log(`Попытка обновить trade_volume для user_id=${userId} в таблице "${tableName}", добавляя ${tradeAmount}`);

      // Модифікуємо основний запит оновлення
      try {
        // Оновлюємо або вставляємо запис, обробляючи trade_volume як text
        const updateResult = await client.query(`
          UPDATE "${tableName}" 
          SET trade_volume = CASE
            WHEN trade_volume IS NULL THEN $1::TEXT
            ELSE (COALESCE(trade_volume, '0')::NUMERIC + $1::NUMERIC)::TEXT
          END,
          updated_at = CURRENT_TIMESTAMP
          WHERE user_id = $2
          RETURNING trade_volume
        `, [tradeAmount.toString(), userId]);
        
        console.log(`Результат UPDATE для "${tableName}" (user_id=${userId}):`, updateResult);
        
        // Якщо запис не знайдено, вставляємо новий
        if (updateResult.rowCount === 0) {
          console.log(`Запись с user_id=${userId} не найдена. Создаем новую...`);
          const insertResult = await client.query(`
            INSERT INTO "${tableName}" (user_id, trade_volume, balance, updated_at)
            VALUES ($1, $2::TEXT, 0, CURRENT_TIMESTAMP)
            RETURNING trade_volume
          `, [userId, tradeAmount.toString()]);
          
          console.log(`Новая запись создана:`, insertResult.rows[0]);
          
          return NextResponse.json({
            success: true,
            message: "Запись создана и объем торгов обновлен",
            trade_volume: insertResult.rows[0].trade_volume
          });
        }
        
        return NextResponse.json({
          success: true,
          message: "Объем торгов обновлен",
          trade_volume: updateResult.rows[0].trade_volume
        });
      } catch (updateError) {
        console.error(`Ошибка при обновлении записи:`, updateError);
        throw updateError;
      }
    }
  } catch (error: any) {
    console.error('❌ Подробная информация об ошибке:', {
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
      error: "Ошибка базы данных",
      details: error.code === '42804' 
        ? "Несоответствие типов данных. Проверьте формат введенного числа." 
        : `Код ошибки: ${error.code}`,
      message: "Попробуйте ввести целое число или число с меньшим количеством десятичных знаков."
    }, { status: 500 });
  } finally {
    // Важливо завжди звільняти клієнта баз даних, щоб повернути його до пулу
    if (client) {
      client.release();
      console.log("Клиент базы данных освобожден и возвращен в пул.");
    }
  }
}