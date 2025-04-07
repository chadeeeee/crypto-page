export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { updateUserBalance } from '@/lib/direct-balance-updater';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const amount = searchParams.get('amount');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    const amountToAdd = parseFloat(amount || '100');
    
    console.log(`[API] Starting DIRECT balance update for user ${userId}, adding ${amountToAdd}`);
    
    const success = await updateUserBalance(userId, amountToAdd);
    
    return NextResponse.json({
      success,
      userId,
      amountAdded: amountToAdd,
      message: success ? 'Balance updated successfully' : 'Failed to update balance'
    });
  } catch (error) {
    console.error('[API] Error in direct-balance-update:', error);
    return NextResponse.json({ 
      error: 'Balance update failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 