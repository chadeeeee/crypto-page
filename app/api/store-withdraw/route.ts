import { NextResponse } from 'next/server';
import pgPromise from 'pg-promise';

export const dynamic = 'force-dynamic';

// Ініціалізація pg-promise
const pgp = pgPromise();

// Конфігурація підключення до БД
const dbConfig = {
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
};

const db = pgp(dbConfig);

export async function POST(request: Request) {
  try {
    console.log('Received withdraw request');
    const data = await request.json();
    
    const {
      userId,
      withdrawId,
      amount: rawAmount,
      status,
      cardNumber,
      fio,
      walletAddress,
      network,
    } = data;

    // Валідація
    const amount = parseFloat(rawAmount);
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Invalid amount value' }, { status: 400 });
    }

    if (!userId || !status) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const sanitizedUserId = userId.replace(/[^a-zA-Z0-9_]/g, '_');
    const tableName = `receipt_${sanitizedUserId}`;
    
    try {
      // Спочатку перевіряємо з'єднання з базою
      console.log('Testing database connection...');
      await db.one('SELECT 1 AS connected');
      console.log('Database connection successful');
      
      // Створюємо таблицю, якщо вона не існує
      await db.none(`
        CREATE TABLE IF NOT EXISTS "${tableName}" (
          id SERIAL PRIMARY KEY,
          withdraw_id VARCHAR(50) NOT NULL,
          amount DECIMAL(18, 8) NOT NULL,
          status VARCHAR(50) NOT NULL,
          card_number VARCHAR(255),
          fio VARCHAR(255),
          wallet_address VARCHAR(255),
          network VARCHAR(50),
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )
      `);
      console.log(`Table "${tableName}" is ready`);
      
      // Вставляємо дані
      const result = await db.one(`
        INSERT INTO "${tableName}" 
          (withdraw_id, amount, status, card_number, fio, wallet_address, network) 
        VALUES 
          ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id
      `, [
        withdrawId,
        amount,
        status,
        cardNumber || null,
        fio || null,
        walletAddress || null,
        network || null
      ]);
      
      console.log(`✅ Record #${result.id} added to database table "${tableName}" successfully!`);
      
      // Виводимо SQL-запити для діагностики
      console.log(`
-------------------------------------------------------------------------
SQL TABLE STRUCTURE:
-------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "${tableName}" (
  id SERIAL PRIMARY KEY,
  withdraw_id VARCHAR(50) NOT NULL,
  amount DECIMAL(18, 8) NOT NULL,
  status VARCHAR(50) NOT NULL,
  card_number VARCHAR(255),
  fio VARCHAR(255),
  wallet_address VARCHAR(255),
  network VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

EXECUTED INSERT:
-------------------------------------------------------------------------
INSERT INTO "${tableName}" 
  (withdraw_id, amount, status, card_number, fio, wallet_address, network) 
VALUES 
  ('${withdrawId}', ${amount}, '${status}', ${cardNumber ? `'${cardNumber}'` : 'NULL'}, ${fio ? `'${fio}'` : 'NULL'}, ${walletAddress ? `'${walletAddress}'` : 'NULL'}, ${network ? `'${network}'` : 'NULL'});
-------------------------------------------------------------------------
      `);

      return NextResponse.json({
        success: true,
        message: 'Withdrawal request stored in database successfully',
        recordId: result.id,
        withdrawId: withdrawId,
        tableName: tableName
      });

    } catch (dbError: any) {
      console.error('Database Error:', dbError);
      console.error('Error Code:', dbError.code);
      console.error('Error Message:', dbError.message);
      if (dbError.query) console.error('Failed Query:', dbError.query);
      
      return NextResponse.json({
        error: 'Database operation failed',
        details: dbError.message || 'Unknown database error'
      }, { status: 500 });
    }
  } catch (error: any) {
    console.error('Error processing request:', error);
    return NextResponse.json({
      error: 'Error processing request',
      message: error.message || 'Unknown error'
    }, { status: 500 });
  }
} 