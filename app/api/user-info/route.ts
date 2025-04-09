import { NextResponse } from "next/server";
import { Pool } from 'pg';

const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get('user_id') || url.searchParams.get('userId');
  const role = url.searchParams.get('role');
  
  let client;
  
  try {
    client = await pool.connect();

    // Если запрошены пользователи с определенной ролью (например, workers)
    if (role === 'worker') {
      const workersQuery = `SELECT * FROM workers_info`;
      const workersResult = await client.query(workersQuery);
      
      return NextResponse.json({
        success: true,
        users: workersResult.rows
      });
    }
    
    // Если user_id не указан и не запрашивается определенная роль - ошибка
    if (!userId) {
      return NextResponse.json({ error: "user_id is required" }, { status: 400 });
    }
    
    // Перевіряємо наявність таблиці для користувача
    const userTableName = `user_${userId}`;
    const tableQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = $1
      )
    `;
    
    const tableExists = await client.query(tableQuery, [userTableName.toLowerCase()]);
    
    if (tableExists.rows[0].exists) {
      // Отримуємо інформацію про структуру таблиці
      const columnsQuery = `
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = $1
      `;
      
      const columnsResult = await client.query(columnsQuery, [userTableName.toLowerCase()]);
      const columns = columnsResult.rows;
      
      // Отримуємо дані користувача
      const dataQuery = `SELECT * FROM ${userTableName} LIMIT 1`;
      const dataResult = await client.query(dataQuery);
      
      if (dataResult.rows.length > 0) {
        const userData = dataResult.rows[0];
        
        return NextResponse.json({
          success: true,
          userFound: true,
          userId,
          user: userData,
          tableName: userTableName,
          balance: parseFloat(userData.balance) || 0,
          tableColumns: columns.map(col => `${col.column_name} (${col.data_type})`)
        });
      } else {
        return NextResponse.json({
          success: true,
          userFound: false,
          userId,
          tableName: userTableName,
          tableExists: true,
          tableEmpty: true,
          tableColumns: columns.map(col => `${col.column_name} (${col.data_type})`)
        });
      }
    }
    
    return NextResponse.json({
      success: false,
      userFound: false,
      message: "Користувача не знайдено в окремій таблиці",
      userId
    });
  } catch (error) {
    console.error("Error fetching user info:", error);
    return NextResponse.json({
      error: "Database error",
      message: error.message,
      userId
    }, { status: 500 });
  } finally {
    if (client) client.release();
  }
} 