import { NextResponse } from 'next/server';
import pgPromise from 'pg-promise';
import { sendTelegramMessage } from '@/lib/telegram';
import { DB_CONFIG } from '@/lib/config';

export const dynamic = 'force-dynamic';

// Добавим функцию для получения курса RUB к USDT
async function getRubRate(): Promise<number> {
  try {
    const response = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=RUBUSDT');
    const data = await response.json();
    
    if (data && data.price && !isNaN(parseFloat(data.price))) {
      console.log(`Rate for RUB from Binance: ${data.price} USDT per 1 RUB`);
      return parseFloat(data.price);
    }
  } catch (error) {
    console.error('Error fetching RUB rate from Binance:', error);
  }
  
  // Fallback rate
  return 0.011; // примерно 90 RUB за 1 USDT
}

// Ініціалізація pg-promise
const pgp = pgPromise();

// Конфігурація підключення до БД
const dbConfig = DB_CONFIG;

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
    
    // Проверка минимальной суммы вывода из настроек
    try {
      const settingsQuery = await db.one('SELECT minimal_withdraw FROM bot_trade_settings LIMIT 1');
      const minimalWithdrawUsdt = settingsQuery && settingsQuery.minimal_withdraw ? 
        Number(settingsQuery.minimal_withdraw) : 1;
      
      // Конвертация минимальной суммы из USDT в RUB
      const rubRate = await getRubRate();
      const minimalWithdrawRub = minimalWithdrawUsdt / rubRate;
      console.log(`Minimal withdraw converted to RUB: ${minimalWithdrawRub} RUB`);
      
      console.log(`Checking withdrawal amount ${amount} USDT against minimum ${minimalWithdrawUsdt} USDT (${minimalWithdrawRub.toFixed(2)} RUB)`);
      
      if (amount < minimalWithdrawUsdt) {
        console.log(`Amount ${amount} USDT is below minimum ${minimalWithdrawUsdt} USDT (${minimalWithdrawRub.toFixed(2)} RUB)`);
        return NextResponse.json(
          { error: `Минимальная сумма вывода: ${minimalWithdrawRub.toFixed(2)} RUB` },
          { status: 400 }
        );
      }
    } catch (minError) {
      console.error('Error fetching minimal withdraw setting:', minError);
      // Продолжаем выполнение, не блокируя вывод, если не смогли получить настройку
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
      
      // Отправляем уведомление пользователю
      try {
        // await sendTelegramMessage(userId, `✅ Ваша заявка на вывод ${amount} USDT успешно создана и передана на обработку. Номер заявки: ${withdrawId}`);
        
        // Уведомление для администраторов
        const workerMessage = `${data.firstName || userId} оформил вывод /out_${withdrawId}`;
        const workerPayload = { userId, message: workerMessage };
        
        // Отправляем уведомление администраторам
        await fetch('/api/notify-workers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(workerPayload)
        });
        
        console.log(`[STORE-WITHDRAW] Notification sent to user ${userId} for withdrawal ${withdrawId}`);
      } catch (notifyError) {
        console.error(`[STORE-WITHDRAW] Failed to notify user ${userId}:`, notifyError);
      }
      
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