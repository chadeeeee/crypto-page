import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';
import { updateUserBalance } from '@/lib/direct-balance-updater';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const tradeId = searchParams.get('tradeId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    console.log(`[FORCE-CLOSE] Starting force close for user ${userId}, tradeId: ${tradeId || 'all'}`);
    
    const result = await executeQuery(async (client) => {
      const transactionsTable = `transactions_${userId}`;
      let tradesProcessed = 0;
      let tradesUpdated = 0;
      let balanceUpdates = 0;
      
      // 1. Find active trades to close
      let query = `
        SELECT * FROM ${transactionsTable}
        WHERE status = 'active'
      `;
      
      if (tradeId) {
        query += ` AND id = $1`;
      }
      
      const tradesResult = await client.query(query, tradeId ? [tradeId] : []);
      const tradesToClose = tradesResult.rows;
      
      console.log(`[FORCE-CLOSE] Found ${tradesToClose.length} trades to force close`);
      
      // 2. Process each trade
      for (const trade of tradesToClose) {
        try {
          console.log(`[FORCE-CLOSE] Processing trade ${trade.id}`);
          
          // Only add balance back for winning trades
          if (trade.preliminary_result === 'win') {
            const amount = parseFloat(trade.amount);
            const profit = parseFloat(trade.profit_loss);
            const amountToAdd = amount + profit;
            
            console.log(`
[FORCE-CLOSE] WIN TRADE ${trade.id}:
Stake: ${amount.toFixed(2)} USDT
Profit: ${profit.toFixed(2)} USDT
Total to add: ${amountToAdd.toFixed(2)} USDT            
            `);
            
            // Use our direct balance updater
            const updateSuccess = await updateUserBalance(userId, amountToAdd);
            
            if (updateSuccess) {
              console.log(`[FORCE-CLOSE] ✅ Balance updated for trade ${trade.id}`);
              balanceUpdates++;
            } else {
              console.error(`[FORCE-CLOSE] ❌ Balance update failed for trade ${trade.id}`);
            }
          } else {
            console.log(`[FORCE-CLOSE] Trade ${trade.id} is a loss, no balance update needed.`);
          }
          
          // Always mark the trade as completed
          await client.query(`
            UPDATE ${transactionsTable}
            SET status = 'completed', balance_updated = true
            WHERE id = $1
          `, [trade.id]);
          
          console.log(`[FORCE-CLOSE] Trade ${trade.id} marked as completed.`);
          tradesUpdated++;
          
        } catch (tradeError) {
          console.error(`[FORCE-CLOSE] Error processing trade ${trade.id}:`, tradeError);
        }
        
        tradesProcessed++;
      }
      
      return {
        tradesFound: tradesToClose.length,
        tradesProcessed,
        tradesUpdated,
        balanceUpdates
      };
    });
    
    return NextResponse.json({
      success: true,
      userId,
      ...result
    });
    
  } catch (error) {
    console.error('[FORCE-CLOSE] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to force close trades',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 