export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';
import { updateWinningTrade } from '@/lib/direct-trade-update';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const stakeAmount = searchParams.get('stake') ? parseFloat(searchParams.get('stake')!) : 100;
    const profitAmount = searchParams.get('profit') ? parseFloat(searchParams.get('profit')!) : 80;
    
    if (!userId) {
      return NextResponse.json({
        error: 'User ID is required',
        usage: '/api/test-winning-trade?userId=YOUR_ID&stake=100&profit=80'
      }, { status: 400 });
    }
    
    console.log(`
🧪 TEST WINNING TRADE UPDATE 🧪
User ID: ${userId}
Stake amount: ${stakeAmount.toFixed(2)} USDT
Profit amount: ${profitAmount.toFixed(2)} USDT
Total to add: ${(stakeAmount + profitAmount).toFixed(2)} USDT
===============================
    `);
    
    // Get initial balance for verification
    const initialBalanceResult = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      const balanceQuery = await client.query(`
        SELECT balance FROM ${userTable} LIMIT 1
      `);
      
      if (balanceQuery.rows && balanceQuery.rows.length > 0) {
        return parseFloat(balanceQuery.rows[0].balance) || 0;
      } else {
        return null;
      }
    });
    
    if (initialBalanceResult === null) {
      return NextResponse.json({
        error: 'User not found or no balance available'
      }, { status: 404 });
    }
    
    // Call our specialized function to update balance
    const updateSuccess = await updateWinningTrade(
      userId,
      'test-trade-' + Date.now(),
      stakeAmount,
      profitAmount
    );
    
    if (!updateSuccess) {
      return NextResponse.json({
        success: false,
        message: 'Balance update failed',
        initialBalance: initialBalanceResult
      }, { status: 500 });
    }
    
    // Get final balance for verification
    const finalBalanceResult = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      const balanceQuery = await client.query(`
        SELECT balance FROM ${userTable} LIMIT 1
      `);
      
      if (balanceQuery.rows && balanceQuery.rows.length > 0) {
        return parseFloat(balanceQuery.rows[0].balance) || 0;
      } else {
        return null;
      }
    });
    
    return NextResponse.json({
      success: true,
      message: 'Test winning trade update successful',
      initialBalance: initialBalanceResult,
      finalBalance: finalBalanceResult,
      stakeAdded: stakeAmount,
      profitAdded: profitAmount,
      totalAdded: stakeAmount + profitAmount,
      balanceIncrease: finalBalanceResult - initialBalanceResult,
      verification: Math.abs((finalBalanceResult - initialBalanceResult) - (stakeAmount + profitAmount)) < 0.01 ? 
        'CORRECT AMOUNT ADDED' : 'INCORRECT AMOUNT ADDED'
    });
    
  } catch (error) {
    console.error('[TEST-WIN] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to run test',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 