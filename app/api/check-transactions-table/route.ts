import { NextResponse } from "next/server";
import { Pool } from 'pg';

// Инициализация пула подключений к базе данных
const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get('user_id');
  
  if (!userId) {
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }
  
  let client;
  const userTransactionsTable = `transactions_${userId}`;
  
  try {
    client = await pool.connect();
    
    // Проверяем существование таблицы сделок пользователя
    const tableCheckResult = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = $1
      )
    `, [userTransactionsTable]);
    
    const tableExists = tableCheckResult.rows[0].exists;
    
    if (!tableExists) {
      return NextResponse.json({
        success: false,
        message: `Таблица ${userTransactionsTable} не существует`
      });
    }
    
    // Получаем информацию о структуре таблицы
    const columnsResult = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = $1
    `, [userTransactionsTable]);
    
    // Проверяем наличие необходимых колонок
    const columns = columnsResult.rows.map(row => row.column_name);
    const requiredColumns = [
      'id', 'type', 'amount', 'created_at', 'expiry_time', 
      'status', 'preliminary_result', 'profit_loss', 'balance_updated', 'pair'
    ];
    
    const missingColumns = requiredColumns.filter(col => !columns.includes(col));
    
    return NextResponse.json({
      success: true,
      tableExists,
      columns: columnsResult.rows,
      missingColumns,
      tableName: userTransactionsTable
    });
  } catch (error: unknown) {
    console.error("Ошибка при проверке таблицы транзакций:", error);
    return NextResponse.json({
      error: "Database error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  } finally {
    if (client) client.release();
  }
} 