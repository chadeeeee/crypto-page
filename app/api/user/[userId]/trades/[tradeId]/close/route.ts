import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: { userId: string; tradeId: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { userId, tradeId } = params;
    const { closePrice } = await request.json();

    if (!closePrice) {
      return NextResponse.json(
        { error: 'Close price is required' },
        { status: 400 }
      );
    }

    // Verify that the user owns this trade
    const trade = await prisma.trade.findUnique({
      where: {
        id: tradeId,
        userId: userId,
      },
    });

    if (!trade) {
      return NextResponse.json({ error: 'Trade not found' }, { status: 404 });
    }

    if (trade.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Trade is already closed' },
        { status: 400 }
      );
    }

    // Calculate P&L
    const pnl = trade.type === 'LONG'
      ? (closePrice - trade.entryPrice) * trade.amount
      : (trade.entryPrice - closePrice) * trade.amount;

    // Update the trade
    const updatedTrade = await prisma.trade.update({
      where: {
        id: tradeId,
      },
      data: {
        status: 'CLOSED',
        closePrice,
        closeTime: new Date(),
        pnl,
      },
    });

    return NextResponse.json(updatedTrade);
  } catch (error) {
    console.error('Error closing trade:', error);
    return NextResponse.json(
      { error: 'Failed to close trade' },
      { status: 500 }
    );
  }
} 