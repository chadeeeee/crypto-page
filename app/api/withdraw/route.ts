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
      const notifyResponse = await fetch('/api/notify-workers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount,
          currency: 'USDT', // Assuming USDT as default currency
          userId,
          withdrawId,
        }),
      });

      if (!notifyResponse.ok) {
        console.error('Failed to notify workers:', await notifyResponse.text());
      }
    } catch (error) {
      console.error('Error notifying workers:', error);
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