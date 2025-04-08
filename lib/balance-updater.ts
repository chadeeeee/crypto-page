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
 * Оновлює баланс користувача у таблиці balances_{userId} в колонці usdt
 */
export async function updateBalanceDirectly(userId: string, amount: number): Promise<number> {
  console.warn(`🔄 DIRECT BALANCE UPDATE for balances_${userId}, adding amount: ${amount} to usdt column`);
  console.warn(`Stack trace: ${new Error().stack}`);
  
  let client;
  
  try {
    // Отримання з'єднання з пулу
    client = await pool.connect();
    
    // Спочатку перевіряємо і створюємо таблицю балансів, якщо її не існує
    const balancesTableName = `balances_${userId}`;
    
    // Перевіряємо існування таблиці
    const tableExistsQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = $1
      )
    `;
    
    const tableResult = await client.query(tableExistsQuery, [balancesTableName.toLowerCase()]);
    const tableExists = tableResult.rows[0].exists;
    
    if (!tableExists) {
      console.warn(`Creating table ${balancesTableName} for user ${userId}`);
      
      // Створюємо таблицю
      await client.query(`
        CREATE TABLE ${balancesTableName} (
          user_id TEXT PRIMARY KEY,
          usdt NUMERIC DEFAULT 0
        )
      `);
      
      // Додаємо початковий запис
      await client.query(`INSERT INTO ${balancesTableName} (user_id, usdt) VALUES ($1, 0)`, [userId]);
    }
    
    // Перевіряємо, чи існує колонка usdt
    const columnExistsQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = $1
        AND column_name = 'usdt'
      )
    `;
    
    const columnResult = await client.query(columnExistsQuery, [balancesTableName.toLowerCase()]);
    const columnExists = columnResult.rows[0].exists;
    
    if (!columnExists) {
      // Додаємо колонку usdt, якщо її не існує
      await client.query(`ALTER TABLE ${balancesTableName} ADD COLUMN usdt NUMERIC DEFAULT 0`);
    }
    
    // Отримуємо поточний баланс
    const balanceResult = await client.query(`SELECT usdt FROM ${balancesTableName} LIMIT 1`);
    const currentBalance = parseFloat(balanceResult.rows[0]?.usdt || '0');
    const newBalance = currentBalance + amount;
    
    console.warn(`
    ========= BALANCE UPDATE (DIRECT) =========
    User ID: ${userId}
    Table: ${balancesTableName}
    Column: usdt
    Current Balance: ${currentBalance}
    Amount to Add: ${amount}
    New Balance: ${newBalance}
    SQL: UPDATE ${balancesTableName} SET usdt = ${newBalance}
    ========================================
    `);
    
    // Оновлюємо баланс в колонці usdt
    await client.query(`UPDATE ${balancesTableName} SET usdt = $1`, [newBalance]);
    
    return newBalance;
  } catch (error: any) {
    console.error(`❌ FAILED BALANCE UPDATE for balances_${userId}:`, error);
    throw error;
  } finally {
    if (client) client.release();
  }
}

/**
 * Отримує поточний баланс користувача з колонки usdt в таблиці balances_{userId}
 */
export async function getCurrentBalanceDirect(userId: string): Promise<number> {
  let client;
  
  try {
    client = await pool.connect();
    
    // Перевіряємо в таблиці балансів
    const balancesTableName = `balances_${userId}`;
    
    // Перевіряємо існування таблиці
    const tableQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = $1
      )
    `;
    
    const tableExists = await client.query(tableQuery, [balancesTableName.toLowerCase()]);
    
    if (tableExists.rows[0].exists) {
      const balanceQuery = `SELECT usdt FROM ${balancesTableName} LIMIT 1`;
      const balanceResult = await client.query(balanceQuery);
      
      if (balanceResult.rows.length > 0) {
        return parseFloat(balanceResult.rows[0].usdt) || 0;
      }
    }
    
    // Якщо таблиці не існує або баланс не знайдено, перевіряємо в старій таблиці користувача
    const userTableName = `user_${userId}`;
    const userTableExists = await client.query(tableQuery, [userTableName.toLowerCase()]);
    
    if (userTableExists.rows[0].exists) {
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