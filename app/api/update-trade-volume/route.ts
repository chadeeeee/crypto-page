// /app/api/update-trade-volume/route.ts (або ваш відповідний шлях)

import { NextRequest, NextResponse } from 'next/server';
import { Pool, PoolClient } from 'pg';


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
  let client: PoolClient | null = null;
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
      console.error(`Недействительный формат userId: ${userId}`);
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
      console.error(`Недействительное значение суммы: ${tradeAmount}`);
      return NextResponse.json({ 
        error: "Недействительная сумма", 
        details: "Сумма должна быть числом больше нуля" 
      }, { status: 400 });
    }

    console.log(`Подготовлены значения для запроса: ${tradeAmount} (тип: ${typeof tradeAmount})`);

    // --- Логіка Бази Даних ---
    tableName = `user_${userId}`;
    console.log(`Обработка запроса для таблицы: "${tableName}", userId: ${userId}, amount: ${tradeAmount}`);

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
       [tableName.toLowerCase()]
    );
    const tableExists = checkTableResult.rows[0].exists;

    if (!tableExists) {
      console.log(`Таблица "${tableName}" не существует. Создание...`);
      
      // Создаем таблицу согласно предоставленной структуре
      await client.query(`
        CREATE TABLE "${tableName}" (
          id SERIAL PRIMARY KEY,
          user_id TEXT,
          join_date TEXT DEFAULT now()::text,
          first_name TEXT DEFAULT 'Unknown',
          username TEXT DEFAULT 'Unknown',
          banned BOOLEAN DEFAULT false,
          trading_enabled BOOLEAN DEFAULT true,
          verification_hidden BOOLEAN DEFAULT false,
          withdrawal_allowed BOOLEAN DEFAULT true,
          auto_deposit BOOLEAN DEFAULT false,
          verified BOOLEAN DEFAULT false,
          balance NUMERIC DEFAULT 0, 
          sdelka_mode TEXT DEFAULT 'off',
          trade_volume TEXT DEFAULT '0.00'
        )
      `);
      
      // Добавляем запись пользователя
      await client.query(`
        INSERT INTO "${tableName}" (user_id, trade_volume)
        VALUES ($1, $2)
      `, [userId, tradeAmount.toString()]);
      
      console.log(`Таблица "${tableName}" создана и инициализирована для пользователя ${userId}.`);
      
      return NextResponse.json({
        success: true,
        message: "Таблица создана и объем торгов инициализирован",
        trade_volume: tradeAmount.toString()
      });
    } else {
      // Проверяем наличие колонки trade_volume
      const columnCheck = await client.query(`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = $1 
        AND column_name = 'trade_volume'
      `, [tableName.toLowerCase()]);
      
      if (columnCheck.rows.length === 0) {
        console.log(`Колонка trade_volume не найдена в ${tableName}. Добавляем...`);
        await client.query(`
          ALTER TABLE "${tableName}" 
          ADD COLUMN trade_volume TEXT DEFAULT '0.00'
        `);
      } else if (columnCheck.rows[0].data_type !== 'text') {
        console.log(`Колонка trade_volume имеет тип ${columnCheck.rows[0].data_type}, а должна быть TEXT. Изменяем...`);
        
        try {
          await client.query(`
            ALTER TABLE "${tableName}" 
            ALTER COLUMN trade_volume TYPE TEXT USING trade_volume::text
          `);
        } catch (error) {
          console.error(`Ошибка при изменении типа колонки:`, error);
        }
      }
      
      // Обновляем значение trade_volume
      const getTradeVolumeResult = await client.query(`
        SELECT trade_volume FROM "${tableName}" 
        WHERE user_id = $1
      `, [userId]);
      
      let currentTradeVolume = '0.00';
      let newTradeVolume = tradeAmount.toString();
      
      if (getTradeVolumeResult.rows.length > 0 && getTradeVolumeResult.rows[0].trade_volume) {
        try {
          currentTradeVolume = getTradeVolumeResult.rows[0].trade_volume;
          const currentValue = parseFloat(currentTradeVolume) || 0;
          newTradeVolume = (currentValue + tradeAmount).toString();
        } catch (error) {
          console.error(`Ошибка при парсинге текущего значения ${currentTradeVolume}:`, error);
        }
      }
      
      const updateResult = await client.query(`
        UPDATE "${tableName}" 
        SET trade_volume = $1
        WHERE user_id = $2
        RETURNING trade_volume
      `, [newTradeVolume, userId]);
      
      // Если записи с таким user_id нет, создаем новую
      if (updateResult.rowCount === 0) {
        console.log(`Запись с user_id=${userId} не найдена. Создаем новую...`);
        
        const insertResult = await client.query(`
          INSERT INTO "${tableName}" (user_id, trade_volume)
          VALUES ($1, $2)
          RETURNING trade_volume
        `, [userId, newTradeVolume]);
        
        console.log(`Создана новая запись с trade_volume=${insertResult.rows[0].trade_volume}`);
        
        return NextResponse.json({
          success: true,
          message: "Создана новая запись и обновлен объем торгов",
          trade_volume: insertResult.rows[0].trade_volume
        });
      }
      
      console.log(`Обновлен trade_volume: ${currentTradeVolume} -> ${updateResult.rows[0].trade_volume}`);
      
      return NextResponse.json({
        success: true,
        message: "Объем торгов успешно обновлен",
        trade_volume: updateResult.rows[0].trade_volume
      });
    }
  } catch (error: any) {
    console.error('❌ Ошибка при обновлении объема торгов:', {
      error: error.message,
      code: error.code,
      detail: error.detail,
      userInput: {
        userId,
        amount
      }
    });
    
    return NextResponse.json({
      error: "Ошибка базы данных",
      details: `Код ошибки: ${error.code || 'неизвестный'}`,
      message: error.message || "Произошла ошибка при обновлении объема торгов"
    }, { status: 500 });
  } finally {
    // Важливо завжди звільняти клієнта баз даних, щоб повернути його до пулу
    if (client) {
      client.release();
      console.log("Клиент базы данных освобожден и возвращен в пул.");
    }
  }
}