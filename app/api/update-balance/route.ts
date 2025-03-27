import { NextResponse } from "next/server";
import { Pool } from 'pg';

const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

export async function POST(request: Request) {
  try {
    // Добавляем логирование тела запроса для отладки
    const requestBody = await request.json();
    console.log("UPDATE BALANCE REQUEST BODY:", JSON.stringify(requestBody, null, 2));
    
    // Извлекаем параметры
    const { user_id, amount, operation = 'update', trade_details = {} } = requestBody;
    
    // Проверяем корректность данных
    if (!user_id || amount === undefined) {
      console.error("Missing required fields: user_id or amount");
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    
    console.log(`Attempting to update balance for user ${user_id} with amount ${amount}`);
    
    let client;
    
    try {
      client = await pool.connect();
      
      // Перевіряємо наявність користувача в основній таблиці
      const userQuery = `SELECT balance FROM users WHERE id = $1 OR user_id = $1`;
      const userResult = await client.query(userQuery, [user_id]);
      
      if (userResult.rows.length > 0) {
        // Користувача знайдено, оновлюємо баланс
        const currentBalance = parseFloat(userResult.rows[0].balance) || 0;
        const newBalance = currentBalance + parseFloat(amount);
        
        console.log(`
========= BALANCE UPDATE ========= update balance
User ID: ${user_id}
Table: users
Current Balance: ${currentBalance}
Amount to Add: ${amount}
New Balance: ${newBalance}
Operation: ${operation || 'update'}
==============================
        `);
        
        // Оновлюємо баланс
        await client.query(`
          UPDATE users 
          SET balance = $1, 
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $2 OR user_id = $2
        `, [newBalance, user_id]);
        
        // Додаємо логування деталей угоди
        if (operation === 'trade_result') {
          console.log(`
========= TRADE DETAILS =========
User ID: ${user_id}
Type: ${trade_details.type}
Initial Amount: ${trade_details.initial_amount} USDT
Result: ${trade_details.is_win ? 'WIN 🟢' : 'LOSS 🔴'}
Profit: ${trade_details.profit.toFixed(2)} USDT
Final Amount: ${(trade_details.initial_amount + trade_details.profit).toFixed(2)} USDT
==============================
          `);
        }

        // Зберігаємо результат угоди в окрему таблицю
        if (operation === 'trade_result') {
          await client.query(`
            INSERT INTO trade_results (
              user_id,
              trade_type,
              initial_amount,
              profit,
              is_win,
              created_at
            ) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
          `, [
            user_id,
            trade_details.type,
            trade_details.initial_amount,
            trade_details.profit,
            trade_details.is_win
          ]);
        }

        return NextResponse.json({
          success: true,
          previousBalance: currentBalance,
          amount: parseFloat(amount),
          newBalance: newBalance,
          operation,
          trade_details: operation === 'trade_result' ? trade_details : undefined
        });
      }
      
      // Якщо користувача не знайдено в основній таблиці, перевіряємо його таблицю
      const userTableName = `user_${user_id}`;
      
      // Перевіряємо наявність таблиці
      const tableQuery = `
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = $1
        )
      `;
      
      const tableExists = await client.query(tableQuery, [userTableName.toLowerCase()]);
      
      if (tableExists.rows[0].exists) {
        // Перевіряємо наявність колонки 'balance'
        const columnQuery = `
          SELECT EXISTS (
            SELECT FROM information_schema.columns 
            WHERE table_name = $1 
            AND column_name = 'balance'
          )
        `;
        
        const columnExists = await client.query(columnQuery, [userTableName.toLowerCase()]);
        
        if (columnExists.rows[0].exists) {
          // Отримуємо поточний баланс
          const balanceQuery = `SELECT balance FROM ${userTableName} LIMIT 1`;
          const balanceResult = await client.query(balanceQuery);
          
          if (balanceResult.rows.length > 0) {
            const currentBalance = parseFloat(balanceResult.rows[0].balance) || 0;
            const newBalance = currentBalance + parseFloat(amount);
            
            console.log(`
========= BALANCE UPDATE ========= update balance
User ID: ${user_id}
Table: ${userTableName}
Current Balance: ${currentBalance}
Amount to Add: ${amount}
New Balance: ${newBalance}
Operation: ${operation || 'update'}
==============================
            `);
            
            // Оновлюємо баланс
            await client.query(`UPDATE ${userTableName} SET balance = $1`, [newBalance]);
            
            // Зберігаємо результат угоди в окрему таблицю
            if (operation === 'trade_result') {
              await client.query(`
                INSERT INTO trade_results (
                  user_id,
                  trade_type,
                  initial_amount,
                  profit,
                  is_win,
                  created_at
                ) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
              `, [
                user_id,
                trade_details.type,
                trade_details.initial_amount,
                trade_details.profit,
                trade_details.is_win
              ]);
            }

            return NextResponse.json({
              success: true,
              previousBalance: currentBalance,
              amount: parseFloat(amount),
              newBalance: newBalance,
              operation,
              trade_details: operation === 'trade_result' ? trade_details : undefined
            });
          }
        }
      }
      
      // Якщо ми дійшли до цієї точки, це означає, що користувача не знайдено
      return NextResponse.json({
        error: "Користувача не знайдено",
        user_id
      }, { status: 404 });
    } finally {
      if (client) client.release();
    }
  } catch (error: any) {
    console.error("Error updating balance:", error);
    return NextResponse.json({
      error: "Database error",
      message: error.message
    }, { status: 500 });
  }
} 