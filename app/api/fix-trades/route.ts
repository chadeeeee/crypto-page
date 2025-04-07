export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';
import { updateUserBalance } from '@/lib/direct-balance-updater';
import { updateWinningTrade } from '@/lib/direct-trade-update';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    console.log(`[FIX-TRADES] Starting trade fix for user ${userId}`);
    
    const result = await executeQuery(async (client) => {
      const transactionsTable = `transactions_${userId}`;
      
      // 1. Find completed trades that haven't had balances updated
      const tradesQuery = await client.query(`
        SELECT * FROM ${transactionsTable}
        WHERE status = 'completed' 
        AND balance_updated = false
        ORDER BY created_at DESC
      `);
      
      const tradesToFix = tradesQuery.rows;
      console.log(`[FIX-TRADES] Found ${tradesToFix.length} trades to fix for user ${userId}`);
      
      if (tradesToFix.length === 0) {
        return { 
          message: 'No trades to fix',
          tradesFound: 0,
          tradesFixed: 0
        };
      }
      
      // 2. Process each trade
      let tradesFixed = 0;
      let balanceUpdateTotal = 0;
      
      for (const trade of tradesToFix) {
        try {
          console.log(`[FIX-TRADES] Processing trade ${trade.id}`);
          
          // Only add balance back for winning trades
          if (trade.preliminary_result === 'win') {
            const amount = parseFloat(trade.amount);
            const profit = parseFloat(trade.profit_loss);
            const amountToAdd = amount + profit; // IMPORTANT: Add BOTH stake and profit
            
            console.log(`
[FIX-TRADES] WIN TRADE ${trade.id}:
Stake amount: ${amount.toFixed(2)} USDT
Profit amount: ${profit.toFixed(2)} USDT
Total to add: ${amountToAdd.toFixed(2)} USDT (STAKE + PROFIT)           
            `);
            
            // Use our specialized winning trade updater
            console.log(`[FIX-TRADES] Using specialized winning trade updater for trade ${trade.id}`);
            const updateSuccess = await updateWinningTrade(
              userId,
              trade.id,
              amount,  // Stake amount
              profit   // Profit amount
            );
            
            if (updateSuccess) {
              console.log(`[FIX-TRADES] ✅ Balance updated with BOTH stake AND profit for trade ${trade.id}`);
              balanceUpdateTotal += amountToAdd;
              tradesFixed++;
            } else {
              console.error(`[FIX-TRADES] ❌ Specialized updater failed, trying fallback method`);
              
              // Fall back to old method
              const fallbackSuccess = await updateUserBalance(userId, amountToAdd);
              
              if (fallbackSuccess) {
                console.log(`[FIX-TRADES] ✅ Fallback balance update worked for trade ${trade.id}`);
                balanceUpdateTotal += amountToAdd;
                
                // Mark the trade as having had balance updated
                await client.query(`
                  UPDATE ${transactionsTable}
                  SET balance_updated = true
                  WHERE id = $1
                `, [trade.id]);
                
                tradesFixed++;
              } else {
                console.error(`[FIX-TRADES] ❌ Even fallback balance update failed for trade ${trade.id}`);
              }
            }
          } else {
            console.log(`[FIX-TRADES] Trade ${trade.id} is a loss, marking as processed.`);
            
            // For losses, just mark as balance_updated = true
            await client.query(`
              UPDATE ${transactionsTable}
              SET balance_updated = true
              WHERE id = $1
            `, [trade.id]);
            
            tradesFixed++;
          }
        } catch (tradeError) {
          console.error(`[FIX-TRADES] Error processing trade ${trade.id}:`, tradeError);
        }
      }
      
      return {
        tradesFound: tradesToFix.length,
        tradesFixed,
        balanceUpdateTotal: balanceUpdateTotal.toFixed(2)
      };
    });
    
    return NextResponse.json({
      success: true,
      userId,
      ...result
    });
    
  } catch (error) {
    console.error('[FIX-TRADES] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to fix trades',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 