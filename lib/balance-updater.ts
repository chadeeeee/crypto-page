import { Pool } from 'pg';

// Ініціалізація пулу з'єднань із базою даних
const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});

/**
 * Оновлює баланс користувача у таблиці з існуючою структурою
 */
export async function updateBalanceDirectly(userId: string, amount: number): Promise<number> {
  console.warn(`🔄 DIRECT BALANCE UPDATE for user_${userId}, adding amount: ${amount}`);
  console.warn(`Stack trace: ${new Error().stack}`);
  
  let client;
  
  try {
    // Отримання з'єднання з пулу
    client = await pool.connect();
    
    // Спочатку перевіряємо і створюємо таблицю користувача, якщо її не існує
    const userTableName = `user_${userId}`;
    
    // Перевіряємо існування таблиці
    const tableExistsQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = $1
      )
    `;
    
    const tableResult = await client.query(tableExistsQuery, [userTableName.toLowerCase()]);
    const tableExists = tableResult.rows[0].exists;
    
    if (!tableExists) {
      console.warn(`Creating table ${userTableName} for user ${userId}`);
      
      // Створюємо таблицю
      await client.query(`
        CREATE TABLE ${userTableName} (
          id SERIAL PRIMARY KEY,
          user_id TEXT,
          join_date TEXT,
          first_name TEXT,
          username TEXT,
          banned BOOLEAN,
          trading_enabled BOOLEAN,
          verification_hidden BOOLEAN,
          withdraw_allowed BOOLEAN,
          auto_deposit BOOLEAN,
          verified BOOLEAN,
          balance NUMERIC DEFAULT 0,
          sdelka_mode TEXT
        )
      `);
      
      // Додаємо початковий запис
      await client.query(`INSERT INTO ${userTableName} (balance) VALUES (0)`);
    }
    
    // Отримуємо поточний баланс
    const balanceResult = await client.query(`SELECT balance FROM ${userTableName} LIMIT 1`);
    const currentBalance = parseFloat(balanceResult.rows[0]?.balance || '0');
    const intermediateBalance = currentBalance + amount;
    // Делим баланс на 2 после добавления суммы
    const newBalance = intermediateBalance / 2;
    
    console.warn(`
    ========= BALANCE UPDATE (DIRECT) =========
    User ID: ${userId}
    Table: ${userTableName}
    Current Balance: ${currentBalance}
    Amount to Add: ${amount}
    Intermediate Balance: ${intermediateBalance}
    New Balance (after division by 2): ${newBalance}
    SQL: UPDATE ${userTableName} SET balance = ${newBalance}
    ========================================
    `);
    
    // Оновлюємо баланс
    await client.query(`UPDATE ${userTableName} SET balance = $1`, [newBalance]);
    
    return newBalance;
  } catch (error: any) {
    console.error(`❌ FAILED BALANCE UPDATE for user_${userId}:`, error);
    throw error;
  } finally {
    if (client) client.release();
  }
}

/**
 * Отримує поточний баланс користувача
 */
export async function getCurrentBalanceDirect(userId: string): Promise<number> {
  let client;
  
  try {
    client = await pool.connect();
    
    // Спочатку перевіряємо в основній таблиці
    const userQuery = `SELECT balance FROM users WHERE id = $1 OR user_id = $1`;
    const userResult = await client.query(userQuery, [userId]);
    
    if (userResult.rows.length > 0) {
      return parseFloat(userResult.rows[0].balance) || 0;
    }
    
    // Якщо не знайдено, перевіряємо в таблиці користувача
    const userTableName = `user_${userId}`;
    
    // Перевіряємо існування таблиці
    const tableQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = $1
      )
    `;
    
    const tableExists = await client.query(tableQuery, [userTableName.toLowerCase()]);
    
    if (tableExists.rows[0].exists) {
      const balanceQuery = `SELECT balance FROM ${userTableName} LIMIT 1`;
      const balanceResult = await client.query(balanceQuery);
      
      if (balanceResult.rows.length > 0) {
        return parseFloat(balanceResult.rows[0].balance) || 0;
      }
    }
    
    throw new Error(`Не вдалося знайти баланс для користувача ${userId}`);
  } catch (error) {
    console.error('❌ ERROR GETTING BALANCE DIRECTLY:', error);
    throw error;
  } finally {
    if (client) client.release();
  }
} 