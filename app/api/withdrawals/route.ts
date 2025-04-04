import { NextResponse } from 'next/server';
import pgPromise from 'pg-promise';

// Ініціалізація з'єднання з базою даних
const pgp = pgPromise();
const db = pgp({
  host: process.env.POSTGRES_HOST,
  port: parseInt(process.env.POSTGRES_PORT || '5432'),
  database: process.env.POSTGRES_DB,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

export async function POST(request: Request) {
  try {
    const data = await request.json();
    const { userId, withdrawId, method, currency, amount, cardNumber, cardholderName, walletAddress, network } = data;

    if (!userId || !withdrawId || !method || !currency || !amount) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Перевірка балансу
    try {
      // Отримуємо поточний баланс з таблиці balances
      const balanceTableName = `balances_${userId}`;
      
      // Перевіряємо, чи існує таблиця
      const tableExists = await db.oneOrNone(`
        SELECT EXISTS(
          SELECT 1 FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [balanceTableName]);
      
      if (!tableExists || !tableExists.exists) {
        return NextResponse.json({ error: 'User balance table not found' }, { status: 404 });
      }

      // Отримуємо баланс валюти
      const currencyField = currency.toLowerCase();
      const balanceResult = await db.oneOrNone(`SELECT ${currencyField} FROM ${balanceTableName}`);
      
      if (!balanceResult || balanceResult[currencyField] === undefined) {
        return NextResponse.json({ error: 'Currency balance not found' }, { status: 404 });
      }

      const availableBalance = parseFloat(balanceResult[currencyField]);
      
      // Перевіряємо достатність коштів
      if (isNaN(availableBalance) || availableBalance < amount) {
        return NextResponse.json({ error: 'Insufficient funds' }, { status: 400 });
      }

      // Створюємо запис про вивід в таблиці withdrawals
      const withdrawResult = await db.one(`
        INSERT INTO withdrawals (
          user_id, withdraw_id, method, currency, amount, 
          card_number, cardholder_name, wallet_address, network, status
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending'
        ) RETURNING id
      `, [
        userId, withdrawId, method, currency, amount, 
        cardNumber || null, cardholderName || null, walletAddress || null, network || null
      ]);

      // Зменшуємо баланс користувача
      await db.none(`
        UPDATE ${balanceTableName} 
        SET ${currencyField} = ${currencyField} - $1
      `, [amount]);

      // Записуємо інформацію про транзакцію
      await db.none(`
        INSERT INTO transactions (
          user_id, type, amount, currency, related_id, status, details
        ) VALUES (
          $1, 'withdrawal', $2, $3, $4, 'completed', $5
        )
      `, [
        userId, amount, currency, withdrawResult.id, 
        JSON.stringify({
          method,
          card_number: cardNumber ? `${cardNumber.slice(0, 4)}****${cardNumber.slice(-4)}` : null,
          cardholder_name: cardholderName || null,
          wallet_address: walletAddress || null,
          network: network || null,
        })
      ]);

      return NextResponse.json({ 
        success: true, 
        message: 'Withdrawal request created successfully',
        withdrawId: withdrawId
      });
    } catch (dbError) {
      console.error('Database error:', dbError);
      return NextResponse.json({ error: 'Database error occurred' }, { status: 500 });
    }
  } catch (error) {
    console.error('Error processing withdrawal request:', error);
    return NextResponse.json({ error: 'Error processing withdrawal request' }, { status: 500 });
  }
} 