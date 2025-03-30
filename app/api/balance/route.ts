import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    const { user_id, amount, operation } = await request.json();
    
    if (!user_id || amount === undefined) {
      return NextResponse.json({ error: "user_id та amount обов'язкові" }, { status: 400 });
    }
    
    console.log(`
========= BALANCE UPDATE API CALL =========
User ID: ${user_id}
Amount: ${amount}
Operation: ${operation || 'update'}
Timestamp: ${new Date().toISOString()}
==============================
    `);
    
    const result = await executeQuery(async (client) => {
      const userTable = `user_${user_id}`;
      
      // Перевіряємо чи існує таблиця
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTable.toLowerCase()]);
      
      // Якщо таблиця не існує, створюємо її
      if (!tableExists.rows[0].exists) {
        await client.query(`
          CREATE TABLE ${userTable} (
            id SERIAL PRIMARY KEY,
            balance NUMERIC DEFAULT 0,
            sdelka_mode TEXT DEFAULT 'win',
            created_at TIMESTAMP DEFAULT NOW()
          )
        `);
        
        // Додаємо перший запис
        await client.query(`
          INSERT INTO ${userTable} (balance, sdelka_mode)
          VALUES (0, 'win')
        `);
      }
      
      // Отримуємо поточний баланс
      const balanceResult = await client.query(`
        SELECT balance FROM ${userTable}
        WHERE id = (SELECT MIN(id) FROM ${userTable})
      `);
      
      let currentBalance = 0;
      
      if (balanceResult.rows.length > 0) {
        currentBalance = parseFloat(balanceResult.rows[0].balance) || 0;
      } else {
        // Створюємо запис, якщо не існує
        await client.query(`
          INSERT INTO ${userTable} (balance, sdelka_mode)
          VALUES (0, 'win')
        `);
      }
      
      // Розраховуємо новий баланс
      const parsedAmount = parseFloat(amount);
      const newBalance = currentBalance + parsedAmount;
      
      console.log(`
========= BALANCE UPDATE DETAILS =========
User ID: ${user_id}
Table: ${userTable}
Current Balance: ${currentBalance}
Amount to Add: ${parsedAmount}
New Balance: ${newBalance}
Operation: ${operation || 'update'}
==============================
      `);
      
      // Оновлюємо баланс в таблиці - ВАЖЛИВО: використовуємо MIN(id), а не id = 1
      await client.query(`
        UPDATE ${userTable}
        SET balance = $1
        WHERE id = (SELECT MIN(id) FROM ${userTable})
      `, [newBalance]);
      
      // Оновлюємо статистику, якщо це закриття сделки
      if (operation === 'trade_close_expired' && parsedAmount !== 0) {
        const statTable = `stat_${user_id}`;
        
        // Перевіряємо чи існує таблиця статистики
        const statTableExists = await client.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_name = $1
          )
        `, [statTable.toLowerCase()]);
        
        // Якщо таблиця не існує, створюємо її
        if (!statTableExists.rows[0].exists) {
          await client.query(`
            CREATE TABLE ${statTable} (
              id SERIAL PRIMARY KEY,
              white INTEGER DEFAULT 0,
              red INTEGER DEFAULT 0,
              green INTEGER DEFAULT 0,
              updated_at TIMESTAMP DEFAULT NOW()
            )
          `);
          
          // Додаємо перший запис
          await client.query(`
            INSERT INTO ${statTable} (white, red, green)
            VALUES (0, 0, 0)
          `);
        }
        
        // Оновлюємо white (зменшуємо) і green або red (збільшуємо)
        const column = parsedAmount > 0 ? 'green' : 'red';
        
        await client.query(`
          UPDATE ${statTable}
          SET white = GREATEST(white - 1, 0),
              ${column} = ${column} + 1
          WHERE id = (SELECT MIN(id) FROM ${statTable})
        `);
      }
      
      // Якщо відкриття угоди, збільшуємо white
      if (operation === 'trade_open') {
        const statTable = `stat_${user_id}`;
        
        // Перевіряємо чи існує таблиця статистики
        const statTableExists = await client.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_name = $1
          )
        `, [statTable.toLowerCase()]);
        
        // Якщо таблиця не існує, створюємо її
        if (!statTableExists.rows[0].exists) {
          await client.query(`
            CREATE TABLE ${statTable} (
              id SERIAL PRIMARY KEY,
              white INTEGER DEFAULT 0,
              red INTEGER DEFAULT 0,
              green INTEGER DEFAULT 0,
              updated_at TIMESTAMP DEFAULT NOW()
            )
          `);
          
          // Додаємо перший запис
          await client.query(`
            INSERT INTO ${statTable} (white, red, green)
            VALUES (0, 0, 0)
          `);
        }
        
        // Збільшуємо white
        await client.query(`
          UPDATE ${statTable}
          SET white = white + 1
          WHERE id = (SELECT MIN(id) FROM ${statTable})
        `);
      }
      
      return {
        success: true,
        previousBalance: currentBalance,
        newBalance: newBalance,
        change: parsedAmount
      };
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("Помилка при оновленні балансу:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const user_id = url.searchParams.get('user_id');
  
  if (!user_id) {
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }
  
  try {
    const result = await executeQuery(async (client) => {
      const userTable = `user_${user_id}`;
      
      // Перевіряємо чи існує таблиця
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTable.toLowerCase()]);
      
      // Якщо таблиця не існує, створюємо її
      if (!tableExists.rows[0].exists) {
        await client.query(`
          CREATE TABLE ${userTable} (
            id SERIAL PRIMARY KEY,
            balance NUMERIC DEFAULT 0,
            sdelka_mode TEXT DEFAULT 'win',
            created_at TIMESTAMP DEFAULT NOW()
          )
        `);
        
        // Додаємо перший запис
        await client.query(`
          INSERT INTO ${userTable} (balance, sdelka_mode)
          VALUES (0, 'win')
        `);
        
        return { balance: 0 };
      }
      
      // Отримуємо баланс
      const balanceResult = await client.query(`
        SELECT balance FROM ${userTable}
        WHERE id = (SELECT MIN(id) FROM ${userTable})
      `);
      
      if (balanceResult.rows.length === 0) {
        // Якщо запису немає, створюємо новий
        await client.query(`
          INSERT INTO ${userTable} (balance, sdelka_mode)
          VALUES (0, 'win')
        `);
        
        return { balance: 0 };
      }
      
      return { 
        balance: parseFloat(balanceResult.rows[0].balance) || 0 
      };
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error(`Error fetching balance for user ${user_id}:`, error);
    return NextResponse.json(
      { error: "Database error", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
