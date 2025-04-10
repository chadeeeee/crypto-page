import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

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
      let firstName = userId; // За замовчуванням використовуємо ID
      try {
          const user = await prisma.user.findUnique({
              where: { id: userId },
              select: { firstName: true },
          });
          if (user?.firstName) {
              firstName = user.firstName;
          }
      } catch (nameError) {
          console.warn(`[WITHDRAW] Could not fetch firstName for user ${userId}:`, nameError);
      }

      // Формуємо повідомлення
      const notificationMessage = `${firstName} оформил вывод /out_${withdrawId}`;

      const notifyResponse = await fetch('/api/notify-workers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          message: notificationMessage // Передаємо userId та готове повідомлення
          // Видалено amount, currency, withdrawId з тіла запиту
        }),
      });

      // Перевіряємо статус відповіді від /api/notify-workers
      if (!notifyResponse.ok) {
        const errorBody = await notifyResponse.text();
        console.error(`Failed to notify workers (status ${notifyResponse.status}):`, errorBody);
      } else {
        const result = await notifyResponse.json();
        console.log('Notify workers response:', result);
        // Тут можна додати логіку в залежності від відповіді (напр., якщо result.status === 'NO_WORKER_FOUND')
      }
    } catch (error) {
      console.error('Error calling /api/notify-workers:', error);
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