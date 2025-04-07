export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';
import { updateUserBalance } from '@/lib/direct-balance-updater';
import { updateWinningTrade } from '@/lib/direct-trade-update';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const tradeId = searchParams.get('tradeId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    console.log(`
================== FORCE CLOSE REQUEST ==================
User ID: ${userId}
Trade ID: ${tradeId || 'ALL TRADES'}
Request time: ${new Date().toLocaleTimeString()}
=======================================================
    `);
    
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
      
      if (tradesToClose.length === 0) {
        console.log(`[FORCE-CLOSE] No active trades found for user ${userId}${tradeId ? ` with ID ${tradeId}` : ''}`);
        return {
          tradesFound: 0,
          tradesProcessed: 0,
          tradesUpdated: 0,
          balanceUpdates: 0
        };
      }
      
      // 2. Process each trade
      for (const trade of tradesToClose) {
        try {
          console.log(`
========= FORCE CLOSING TRADE ${trade.id} =========
Type: ${trade.type}
Amount: ${trade.amount} USDT
Created at: ${new Date(parseInt(trade.created_at)).toLocaleTimeString()}
Expiry time: ${new Date(parseInt(trade.expiry_time)).toLocaleTimeString()}
Status: ${trade.status}
Preliminary result: ${trade.preliminary_result}
========================================
          `);
          
          // Only add balance back for winning trades
          if (trade.preliminary_result === 'win') {
            const amount = parseFloat(trade.amount);
            const profit = parseFloat(trade.profit_loss);
            const amountToAdd = amount + profit;
            
            console.log(`
[FORCE-CLOSE] 🟢 WIN TRADE ${trade.id}:
Original stake: ${amount.toFixed(2)} USDT
Profit amount: ${profit.toFixed(2)} USDT
TOTAL to add: ${amountToAdd.toFixed(2)} USDT (STAKE + PROFIT)           
            `);
            
            // Use our specialized winning trade updater for maximum reliability
            console.log(`[FORCE-CLOSE] Using specialized winning trade updater for trade ${trade.id}`);
            const updateSuccess = await updateWinningTrade(
              userId,
              trade.id,
              amount,  // Stake amount
              profit   // Profit amount
            );
            
            if (updateSuccess) {
              console.log(`[FORCE-CLOSE] ✅ Balance updated successfully with BOTH stake AND profit for trade ${trade.id}`);
              balanceUpdates++;
            } else {
              console.error(`[FORCE-CLOSE] ❌ Balance update failed, trying fallback method`);
              
              // Try the direct user balance update method
              console.log(`[FORCE-CLOSE] Trying fallback direct update with amount: ${amountToAdd}`);
              const fallbackSuccess = await updateUserBalance(userId, amountToAdd);
              
              if (fallbackSuccess) {
                console.log(`[FORCE-CLOSE] ✅ Fallback balance update worked for trade ${trade.id}`);
                balanceUpdates++;
                
                // Mark the trade as completed if not done by the update
                await client.query(`
                  UPDATE ${transactionsTable}
                  SET status = 'completed', balance_updated = true
                  WHERE id = $1
                `, [trade.id]);
              } else {
                console.error(`[FORCE-CLOSE] ❌ Even fallback balance update failed for trade ${trade.id}, trying LAST RESORT method`);
                
                // LAST RESORT: Try a direct SQL update to add the balance
                try {
                  // First get current balance
                  const userTable = `user_${userId}`;
                  const balanceResult = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
                  if (balanceResult.rows.length > 0) {
                    const currentBalance = parseFloat(balanceResult.rows[0].balance) || 0;
                    const newBalance = currentBalance + amountToAdd;
                    
                    console.log(`
[FORCE-CLOSE] 🆘 LAST RESORT UPDATE:
Current balance: ${currentBalance.toFixed(2)} USDT
Amount to add: ${amountToAdd.toFixed(2)} USDT
New balance: ${newBalance.toFixed(2)} USDT
                    `);
                    
                    // Direct SQL update
                    await client.query(`
                      UPDATE ${userTable}
                      SET balance = ${newBalance}
                    `);
                    
                    console.log(`[FORCE-CLOSE] ✅ LAST RESORT balance update worked for trade ${trade.id}`);
                    balanceUpdates++;
                    
                    // Mark trade as completed
                    await client.query(`
                      UPDATE ${transactionsTable}
                      SET status = 'completed', balance_updated = true
                      WHERE id = $1
                    `, [trade.id]);
                  }
                } catch (lastResortError) {
                  console.error(`[FORCE-CLOSE] 💥 EVEN LAST RESORT FAILED:`, lastResortError);
                }
              }
            }
          } else {
            console.log(`[FORCE-CLOSE] Trade ${trade.id} is a loss, no balance update needed.`);
            
            // Always mark the trade as completed
            await client.query(`
              UPDATE ${transactionsTable}
              SET status = 'completed', balance_updated = true
              WHERE id = $1
            `, [trade.id]);
          }
          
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