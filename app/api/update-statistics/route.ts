import { NextResponse } from 'next/server';
import pool from '@/lib/db';

// Логуємо DATABASE_URL при запуску сервера
console.log('DATABASE_URL on startup:', process.env.DATABASE_URL ? 'Loaded' : '!!! NOT LOADED !!!');

export async function POST(request: Request) {
  try {
    // Явно починаємо транзакцію
    await pool.query('BEGIN');
    console.log('Transaction started');
    
    // Отримуємо дані з запиту
    const body = await request.json();
    const { tableName, action, sdelka_mode, columnToUpdate } = body;

    console.log('--- Received request to /api/update-statistics ---');
    
    // Test the connection
    try {
      const connectTest = await pool.query('SELECT 1');
      console.log('DB connection test successful within request:', connectTest.rows);
    } catch (connectErr) {
      console.error('!!! DB connection test FAILED within request:', connectErr);
      return NextResponse.json({
        error: 'Failed to update statistics',
        details: `Database connection failed: ${connectErr instanceof Error ? connectErr.message : 'Unknown connection error'}`
      }, { status: 500 });
    }

    if (!tableName || !action) {
      console.error('!!! Missing required fields:', { tableName, action });
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    console.log(`📊 Processing stats update: table=${tableName}, action=${action}, sdelka_mode=${sdelka_mode}`);

    // Обгортаємо кожний запит в try-catch для детальної діагностики
    let tableExistsResult;
    try {
      const checkTableQuery = `
        SELECT EXISTS (
          SELECT FROM information_schema.tables
          WHERE table_name = $1
        )
      `;
      console.log('Executing checkTableQuery:', checkTableQuery, [tableName]);
      tableExistsResult = await pool.query(checkTableQuery, [tableName]);
      console.log('checkTableQuery result:', tableExistsResult.rows);
    } catch (checkTableError) {
      console.error('!!! Error executing checkTableQuery:', checkTableError);
      throw new Error(`Failed checking table existence: ${checkTableError instanceof Error ? checkTableError.message : checkTableError}`);
    }

    if (!tableExistsResult.rows[0]?.exists) {
      console.log(`Table ${tableName} does not exist. Creating...`);
      try {
        // Створення таблиці
        const createTableQuery = `
          CREATE TABLE ${tableName} (
            id SERIAL PRIMARY KEY,
            white INTEGER DEFAULT 0,
            red INTEGER DEFAULT 0,
            green INTEGER DEFAULT 0,
            last_updated TIMESTAMP DEFAULT NOW()
          )
        `;
        console.log('Executing createTableQuery:', createTableQuery);
        await pool.query(createTableQuery);
        console.log(`Table ${tableName} created.`);

        // Перевіряємо наявність колонки id
        console.log(`Checking if id column exists in ${tableName}...`);
        const idColumnExistsQuery = `
          SELECT EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = $1 AND column_name = 'id'
          )
        `;
        const idColumnExistsResult = await pool.query(idColumnExistsQuery, [tableName.toLowerCase()]);
        const idColumnExists = idColumnExistsResult.rows[0].exists;

        if (!idColumnExists) {
          console.log(`Column 'id' does not exist in ${tableName}. Adding it...`);
          // Додаємо колонку id та last_updated
          await pool.query(`
            ALTER TABLE ${tableName}
            ADD COLUMN id SERIAL PRIMARY KEY,
            ADD COLUMN IF NOT EXISTS last_updated TIMESTAMP DEFAULT NOW()
          `);
          console.log(`Columns added to ${tableName}.`);
        }

        // Перевіряємо, чи є хоч один запис у таблиці
        const rowCountQuery = `SELECT COUNT(*) FROM ${tableName}`;
        const rowCountResult = await pool.query(rowCountQuery);
        const rowCount = parseInt(rowCountResult.rows[0].count);

        if (rowCount === 0) {
          console.log(`No records in ${tableName}. Inserting initial record...`);
          // Додаємо початковий запис
          await pool.query(`
            INSERT INTO ${tableName} (white, red, green, last_updated)
            VALUES (0, 0, 0, NOW())
          `);
          console.log(`Initial record inserted into ${tableName}.`);
        }

      } catch (createTableError) {
        console.error('!!! Error creating table or inserting initial record:', createTableError);
        throw new Error(`Failed creating table/inserting record: ${createTableError instanceof Error ? createTableError.message : createTableError}`);
      }
    } else {
        console.log(`Table ${tableName} already exists.`);
        
        // Додаємо перевірку колонки id для існуючих таблиць
        console.log(`Checking if id column exists in ${tableName}...`);
        const idColumnExistsQuery = `
          SELECT EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = $1 AND column_name = 'id'
          )
        `;
        const idColumnExistsResult = await pool.query(idColumnExistsQuery, [tableName.toLowerCase()]);
        const idColumnExists = idColumnExistsResult.rows[0].exists;

        if (!idColumnExists) {
          console.log(`Column 'id' does not exist in ${tableName}. Adding it...`);
          // Додаємо колонку id та last_updated
          await pool.query(`
            ALTER TABLE ${tableName}
            ADD COLUMN id SERIAL PRIMARY KEY,
            ADD COLUMN IF NOT EXISTS last_updated TIMESTAMP DEFAULT NOW()
          `);
          console.log(`Columns added to ${tableName}.`);
        }

        // Перевіряємо, чи є хоч один запис у таблиці
        const rowCountQuery = `SELECT COUNT(*) FROM ${tableName}`;
        const rowCountResult = await pool.query(rowCountQuery);
        const rowCount = parseInt(rowCountResult.rows[0].count);

        if (rowCount === 0) {
          console.log(`No records in ${tableName}. Inserting initial record...`);
          // Додаємо початковий запис
          await pool.query(`
            INSERT INTO ${tableName} (white, red, green, last_updated)
            VALUES (0, 0, 0, NOW())
          `);
          console.log(`Initial record inserted into ${tableName}.`);
        }
    }

    // Перевіряємо кількість записів у таблиці ще раз перед оновленням
    const countQuery = `SELECT COUNT(*) FROM ${tableName}`;
    console.log('Executing count query before update:', countQuery);
    const countResult = await pool.query(countQuery);
    const count = parseInt(countResult.rows[0].count);
    console.log(`Current record count in ${tableName}: ${count}`);

    // Якщо немає записів, додаємо перший запис
    if (count === 0) {
      console.log(`No records found in ${tableName}, inserting initial record...`);
      const insertQuery = `
        INSERT INTO ${tableName} (white, red, green, last_updated)
        VALUES (0, 0, 0, NOW())
        RETURNING *
      `;
      console.log('Executing insert query:', insertQuery);
      const insertResult = await pool.query(insertQuery);
      console.log('Insert result:', insertResult.rows[0]);
    }

    // Додайте після перевірки наявності колонки id
    // Перевірка індексу на колонку id
    const indexCheckQuery = `
      SELECT EXISTS (
        SELECT FROM pg_indexes 
        WHERE tablename = $1 AND indexname = '${tableName.toLowerCase()}_pkey'
      )
    `;
    const indexCheckResult = await pool.query(indexCheckQuery, [tableName.toLowerCase()]);
    console.log(`Index check result for ${tableName}: ${JSON.stringify(indexCheckResult.rows)}`);

    // Отримуємо поточну статистику перед оновленням
    const getCurrentStatsQuery = `SELECT * FROM ${tableName} WHERE id = (SELECT MIN(id) FROM ${tableName})`;
    console.log(`📊 Fetching current statistics before update:`, getCurrentStatsQuery);
    const currentStatsResult = await pool.query(getCurrentStatsQuery);
    const currentStats = currentStatsResult.rows[0] || { white: 0, red: 0, green: 0 };
    console.log(`📊 Current statistics before update:`, currentStats);

    // 1. Додайте перевірку колонки last_updated
    const lastUpdatedColumnExistsQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_name = $1 AND column_name = 'last_updated'
      )
    `;
    const lastUpdatedColumnExistsResult = await pool.query(lastUpdatedColumnExistsQuery, [tableName.toLowerCase()]);
    const lastUpdatedColumnExists = lastUpdatedColumnExistsResult.rows[0].exists;

    const updatedAtColumnExistsQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_name = $1 AND column_name = 'updated_at'
      )
    `;
    const updatedAtColumnExistsResult = await pool.query(updatedAtColumnExistsQuery, [tableName.toLowerCase()]);
    const updatedAtColumnExists = updatedAtColumnExistsResult.rows[0].exists;

    // 2. Встановлюємо назву колонки на основі перевірки
    const timeColumnName = lastUpdatedColumnExists ? 'last_updated' : 
                           updatedAtColumnExists ? 'updated_at' : null;

    console.log(`📊 Time column for ${tableName}: ${timeColumnName || 'NONE FOUND'}`);

    // 3. Замініть SQL запит, щоб врахувати можливу відсутність колонки часу
    let updateQuery;

    if (action === 'trade_open') {
      const columnToUpdate = sdelka_mode === 'win' ? 'green' : 'red';
      
      console.log(`📊 Preparing to update statistics for table ${tableName}:`);
      console.log(`   - Action: ${action}`);
      console.log(`   - Mode: ${sdelka_mode}`);
      console.log(`   - Column to update: ${columnToUpdate}`);
      
      updateQuery = `
        UPDATE ${tableName}
        SET 
          white = white + 1,
          ${columnToUpdate} = ${columnToUpdate} + 1
          ${timeColumnName ? `, ${timeColumnName} = NOW()` : ''}
        WHERE EXISTS (SELECT 1 FROM ${tableName})
        RETURNING *
      `;
    } else {
      // Для інших дій використовуємо стандартну логіку
      console.log(`📊 Preparing to update statistics for table ${tableName}:`);
      console.log(`   - Action: ${action}`);
      console.log(`   - Column to update: ${body.columnToUpdate}`);
      
      updateQuery = `
        UPDATE ${tableName}
        SET ${body.columnToUpdate} = ${body.columnToUpdate} + 1,
            last_updated = NOW()
        WHERE id = (SELECT MIN(id) FROM ${tableName})
        RETURNING *
      `;
    }

    // Виконання запиту на оновлення та збереження результату
    let updateResult;
    try {
      console.log('📊 Executing updateQuery:', updateQuery);
      
      // Спершу перевірте кількість записів у таблиці
      const countQuery = `SELECT COUNT(*) FROM ${tableName}`;
      const countResult = await pool.query(countQuery);
      const rowCount = parseInt(countResult.rows[0].count);
      
      if (rowCount === 0) {
        console.log(`📊 No records found in ${tableName}, inserting initial record`);
        // Якщо записів немає, додаємо початковий запис
        await pool.query(`
          INSERT INTO ${tableName} (white, red, green, last_updated)
          VALUES (1, 0, 0, NOW())
        `);
        
        // Повертаємо вставлені дані
        const newData = await pool.query(`SELECT * FROM ${tableName} LIMIT 1`);
        updateResult = newData;
      } else {
        // Якщо записи є, виконуємо оновлення
        updateResult = await pool.query(updateQuery);
      }
      
      console.log(`📊 Statistics updated in ${tableName}. Affected rows: ${updateResult.rowCount}`);
      console.log('📊 Updated data:', updateResult.rows[0]);
      
      if (updateResult.rowCount === 0) {
        console.error(`📊 UPDATE query did not affect any rows in ${tableName}!`);
        
        // Спробуємо отримати поточний стан
        const currentState = await pool.query(`SELECT * FROM ${tableName} LIMIT 1`);
        console.log(`📊 Current state of ${tableName}:`, currentState.rows[0]);
        
        // Якщо таблиця порожня, додаємо запис
        if (currentState.rows.length === 0) {
          console.log(`📊 Table ${tableName} is empty, inserting new record`);
          await pool.query(`
            INSERT INTO ${tableName} (white, red, green, last_updated)
            VALUES (1, ${sdelka_mode === 'win' ? 1 : 0}, ${sdelka_mode === 'win' ? 0 : 1}, NOW())
          `);
          
          const newResult = await pool.query(`SELECT * FROM ${tableName} LIMIT 1`);
          updateResult = newResult;
        }
      }
      
      // Явно фіксуємо транзакцію
      await pool.query('COMMIT');

      // Після оновлення - виводимо нову статистику і порівнюємо зміни
      if (updateResult.rows.length > 0) {
        const newStats = updateResult.rows[0];
        console.log('📊 Statistics UPDATED:');
        console.log(`   ├── Before: white=${currentStats.white || 0}, green=${currentStats.green || 0}, red=${currentStats.red || 0}`);
        console.log(`   └── After:  white=${newStats.white}, green=${newStats.green}, red=${newStats.red}`);
        
        // Показуємо зміни
        console.log('📊 Changes:');
        console.log(`   ├── white: ${currentStats.white || 0} → ${newStats.white} (${newStats.white - (currentStats.white || 0) > 0 ? '+' : ''}${newStats.white - (currentStats.white || 0)})`);
        console.log(`   ├── green: ${currentStats.green || 0} → ${newStats.green} (${newStats.green - (currentStats.green || 0) > 0 ? '+' : ''}${newStats.green - (currentStats.green || 0)})`);
        console.log(`   └── red: ${currentStats.red || 0} → ${newStats.red} (${newStats.red - (currentStats.red || 0) > 0 ? '+' : ''}${newStats.red - (currentStats.red || 0)})`);
      }
    } catch (updateError) {
      // У випадку помилки відкатуємо транзакцію
      try {
        await pool.query('ROLLBACK');
        console.error('📊 Transaction rolled back due to error');
      } catch (rollbackError) {
        console.error('📊 Error during rollback:', rollbackError);
      }
      
      // Детально логуємо помилку для діагностики
      console.error('📊 Error executing updateQuery:', updateError);
      console.error('📊 Error details:', updateError instanceof Error ? updateError.message : 'Unknown error');
      console.error('📊 Error code:', updateError instanceof Error && 'code' in updateError ? (updateError as any).code : 'Unknown code');
      console.error('📊 Error query:', updateQuery);
      
      throw new Error(`Failed updating statistics: ${updateError instanceof Error ? updateError.message : JSON.stringify(updateError)}`);
    }

    // Змінюємо, щоб використовувати результат оновлення замість додаткового SELECT
    let selectResult = { rows: updateResult.rows };

    console.log('--- Request to /api/update-statistics completed successfully ---');
    console.log(`📊 Transaction completed successfully`);
    return NextResponse.json({
      success: true, 
      message: "Statistics updated successfully",
      data: selectResult.rows[0] || {}
    });
  } catch (error) {
    console.error('📊 Error processing request:', error);
    
    // Перевіряємо, чи транзакція активна, і робимо ROLLBACK якщо потрібно
    try {
      await pool.query('ROLLBACK');
      console.error('📊 Transaction rolled back in global error handler');
    } catch (rollbackError) {
      console.error('📊 Error during rollback in global handler:', rollbackError);
    }
    
    return NextResponse.json({ 
      error: 'Failed to update statistics',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}