import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    const { userId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "userId обов'язковий" }, { status: 400 });
    }
    
    console.log(`Спроба виправлення схеми бази даних для користувача ${userId}`);
    
    const result = await executeQuery(async (client) => {
      // Виправлення таблиці користувача
      const userTable = `user_${userId}`;
      
      // Перевірка існування таблиці користувача
      const userTableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTable.toLowerCase()]);
      
      if (!userTableExists.rows[0].exists) {
        console.log(`Таблиця ${userTable} не існує, створюємо`);
        await client.query(`
          CREATE TABLE ${userTable} (
            id SERIAL PRIMARY KEY,
            balance NUMERIC DEFAULT 0,
            sdelka_mode TEXT DEFAULT 'win',
            created_at TIMESTAMP DEFAULT NOW()
          )
        `);
        
        // Додаємо початковий запис
        await client.query(`
          INSERT INTO ${userTable} (balance, sdelka_mode)
          VALUES (0, 'win')
        `);
        
        console.log(`Таблицю ${userTable} створено і додано початковий запис`);
      } else {
        // Перевіряємо тип колонки balance
        const balanceTypeResult = await client.query(`
          SELECT data_type 
          FROM information_schema.columns 
          WHERE table_name = $1 AND column_name = 'balance'
        `, [userTable.toLowerCase()]);
        
        if (balanceTypeResult.rows.length > 0 && balanceTypeResult.rows[0].data_type !== 'numeric') {
          console.log(`Змінюємо тип колонки balance у таблиці ${userTable} на NUMERIC`);
          await client.query(`
            ALTER TABLE ${userTable}
            ALTER COLUMN balance TYPE NUMERIC USING balance::numeric
          `);
        }
      }
      
      // Виправлення таблиці транзакцій
      const transactionsTable = `transactions_${userId}`;
      const transactionsTableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [transactionsTable.toLowerCase()]);
      
      if (transactionsTableExists.rows[0].exists) {
        console.log(`Змінюємо тип колонок у таблиці ${transactionsTable}`);
        
        try {
          await client.query(`
            ALTER TABLE ${transactionsTable}
            ALTER COLUMN amount TYPE NUMERIC USING amount::numeric,
            ALTER COLUMN profit_loss TYPE NUMERIC USING profit_loss::numeric
          `);
          console.log(`Типи колонок у таблиці ${transactionsTable} змінено`);
        } catch (err) {
          console.error(`Помилка при зміні типів колонок у таблиці ${transactionsTable}:`, err);
        }
      }
      
      return {
        success: true,
        message: "Схеми таблиць оновлено"
      };
    });
    
    return NextResponse.json(result);
  } catch (error) {
    console.error("Помилка при оновленні схеми:", error);
    return NextResponse.json({
      error: "Помилка бази даних",
      message: error instanceof Error ? error.message : "Невідома помилка"
    }, { status: 500 });
  }
} 