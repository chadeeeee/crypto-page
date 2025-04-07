export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const tradeId = searchParams.get('tradeId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    console.log(`
=== BALANCE CALCULATION DIAGNOSTIC ===
User ID: ${userId}
Trade ID: ${tradeId || 'all active trades'}
===============================
    `);
    
    const result = await executeQuery(async (client) => {
      const transactionsTable = `transactions_${userId}`;
      const userTable = `user_${userId}`;
      
      // 1. Get current balance
      let currentBalance = 0;
      try {
        const balanceQuery = await client.query(`
          SELECT balance FROM ${userTable} LIMIT 1
        `);
        
        if (balanceQuery.rows && balanceQuery.rows.length > 0) {
          currentBalance = parseFloat(balanceQuery.rows[0].balance) || 0;
        } else {
          return {
            error: 'User not found or balance not available',
            userTable
          };
        }
      } catch (balanceError) {
        return {
          error: 'Error getting balance',
          details: balanceError.message
        };
      }
      
      // 2. Get trades to analyze
      let tradesQuery;
      try {
        if (tradeId) {
          tradesQuery = await client.query(`
            SELECT * FROM ${transactionsTable}
            WHERE id = $1
          `, [tradeId]);
        } else {
          tradesQuery = await client.query(`
            SELECT * FROM ${transactionsTable}
            WHERE status = 'active'
            ORDER BY created_at DESC
            LIMIT 10
          `);
        }
      } catch (tradesError) {
        return {
          error: 'Error getting trades',
          details: tradesError.message
        };
      }
      
      const trades = tradesQuery.rows;
      if (!trades || trades.length === 0) {
        return {
          message: 'No trades found for analysis',
          currentBalance
        };
      }
      
      // 3. Analyze each trade to see what would happen when it completes
      const tradeAnalysis = trades.map(trade => {
        const amount = parseFloat(trade.amount);
        const profitLoss = parseFloat(trade.profit_loss);
        const isWin = trade.preliminary_result === 'win';
        
        // IMPORTANT: Calculate exactly what would be added to balance
        const returnAmount = isWin ? amount : 0; // Original stake is returned on win
        const profitAmount = isWin ? profitLoss : 0; // Profit is added on win
        const totalToAdd = returnAmount + profitAmount;
        
        return {
          tradeId: trade.id,
          status: trade.status,
          createdAt: new Date(parseInt(trade.created_at)).toLocaleString(),
          expiryTime: new Date(parseInt(trade.expiry_time)).toLocaleString(),
          type: trade.type,
          amount,
          preliminaryResult: trade.preliminary_result,
          profitLoss,
          
          // Balance calculation breakdown
          returnStake: isWin ? amount : 0,
          profitAmount: profitAmount,
          totalToAdd,
          
          // What the balance would be after completion
          expectedBalanceAfterUpdate: currentBalance + totalToAdd,
          
          // Balance update status
          balanceUpdated: trade.balance_updated
        };
      });
      
      // 4. Return summary
      return {
        currentBalance,
        tradesAnalyzed: trades.length,
        tradeAnalysis,
        disclaimer: 'This tool shows how balance would be calculated when trades complete'
      };
    });
    
    return NextResponse.json({
      success: true,
      ...result
    });
    
  } catch (error) {
    console.error('[BALANCE-CALC] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to analyze balance calculation',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 