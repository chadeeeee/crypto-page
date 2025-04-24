import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import db from '@/lib/db';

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

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, amount, withdrawalType, details } = body;

    if (!userId || !amount || !withdrawalType || !details) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    if (amount <= 0) {
      return NextResponse.json(
        { error: 'Invalid withdrawal amount' },
        { status: 400 }
      );
    }

    // Получение минимальной суммы вывода из настроек
    const settings = await db.query(`SELECT minimal_withdraw FROM bot_trade_settings LIMIT 1`);
    const minimalWithdrawUsdt = settings.rows.length > 0 ? Number(settings.rows[0].minimal_withdraw) : 1;
    
    // Конвертация минимальной суммы из USDT в RUB
    const rubRate = await getRubRate();
    const minimalWithdrawRub = minimalWithdrawUsdt / rubRate;
    console.log(`Minimal withdraw converted to RUB: ${minimalWithdrawRub} RUB`);
    
    if (amount < minimalWithdrawUsdt) {
      console.log(`Amount ${amount} USDT is below minimum ${minimalWithdrawUsdt} USDT (${minimalWithdrawRub.toFixed(2)} RUB)`);
      return NextResponse.json(
        { error: `Минимальная сумма вывода: ${minimalWithdrawRub.toFixed(2)} RUB` },
        { status: 400 }
      );
    }

    // Generate withdrawId
    const withdrawId = Math.random().toString(36).substring(2, 10);

    // Create withdrawal record
    const withdrawal = await prisma.withdrawal.create({
      data: {
        userId,
        amount,
        type: withdrawalType,
        status: 'PENDING',
        details: details,
        withdrawId: withdrawId,
      },
    });

    // Notify workers about the withdrawal
    try {
      // Отримуємо ім'я користувача для повідомлення
      let firstName = body.firstName || userId; // Используем переданное имя или ID по умолчанию
      
      // Формуємо повідомлення для админов
      const workerNotificationMessage = `${firstName} оформил вывод /out_${withdrawId}`;
      
      // Формуємо повідомлення для пользователя
      // const userNotificationMessage = `✅ Ваша заявка на вывод средств успешно создана. ID заявки: ${withdrawId}`;
      
      // Проверяем наличие обязательных параметров
      if (!userId) {
        console.error('[WITHDRAW] Missing userId for notification');
        return;
      }
      
      // Уведомляем администраторов
      const payloadToWorkers = {
        userId,
        message: workerNotificationMessage
      };
      
      console.log('[WITHDRAW] Sending notification to workers:', payloadToWorkers);

      const notifyWorkersResponse = await fetch('/api/notify-workers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payloadToWorkers),
      });

      // Проверяем статус ответа от workers
      if (!notifyWorkersResponse.ok) {
        const errorBody = await notifyWorkersResponse.text();
        console.error(`Failed to notify workers (status ${notifyWorkersResponse.status}):`, errorBody);
      } else {
        const result = await notifyWorkersResponse.json();
        console.log('Notify workers response:', result);
      }
      
      // Теперь отправляем уведомление пользователю
      try {
        await fetch(`/api/send-telegram-message`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            chatId: userId,
            text: userNotificationMessage
          }),
        });
        console.log(`[WITHDRAW] Notification sent to user ${userId}`);
      } catch (userMessageError) {
        console.error(`[WITHDRAW] Failed to send notification to user ${userId}:`, userMessageError);
      }
      
    } catch (error) {
      console.error('Error notifying about withdrawal:', error);
      // Continue with the withdrawal even if notification fails
    }

    return NextResponse.json({
      success: true,
      withdrawalId: withdrawal.id,
      withdrawId: withdrawId,
      message: 'Withdrawal request submitted successfully',
    });
  } catch (error) {
    console.error('[WITHDRAW] Error:', error);
    return NextResponse.json(
      { error: 'Failed to process withdrawal request' },
      { status: 500 }
    );
  }
} 