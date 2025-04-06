import { executeQuery } from '@/lib/db-pool';
import { updateUserBalance } from '@/lib/direct-balance-updater';

/**
 * Processes expired trades and updates user balances
 * @param userId The user ID to process trades for
 */
export async function processExpiredTrades(userId: string) {
  console.log(`[TradeExpiryHandler] Processing expired trades for user ${userId}`);
  
  // First check if the user exists and get their current balance
  let initialBalance = 0;
  let finalBalance = 0;
  const userTable = `user_${userId}`;
  
  try {
    // First check if the user exists and get their current balance
    try {
      const userBalanceCheck = await executeQuery(async (client) => {
        const balanceCheck = await client.query(`
          SELECT balance FROM ${userTable} LIMIT 1
        `);
        
        if (balanceCheck.rows && balanceCheck.rows.length > 0) {
          initialBalance = parseFloat(balanceCheck.rows[0].balance) || 0;
          console.log(`
[TradeExpiryHandler] Initial balance check for ${userTable}:
Current balance: ${initialBalance}
          `);
          return true;
        } else {
          console.error(`[TradeExpiryHandler] ERROR: Could not find user table ${userTable} or no rows returned`);
          return false;
        }
      });
      
      if (!userBalanceCheck) {
        console.error(`[TradeExpiryHandler] Skipping trade processing as user table verification failed`);
        return 0;
      }
    } catch (balanceCheckError) {
      console.error(`[TradeExpiryHandler] Error checking user balance:`, balanceCheckError);
      return 0;
    }
    
    return await executeQuery(async (client) => {
      const now = Date.now();
      const transactionsTable = `transactions_${userId}`;
      
      // Find active trades that have expired but haven't been processed
      const expiredTradesResult = await client.query(`
        SELECT * FROM ${transactionsTable}
        WHERE status = 'active' 
        AND expiry_time < ${now}
        AND balance_updated = false
      `);
      
      const expiredTrades = expiredTradesResult.rows;
      console.log(`[TradeExpiryHandler] Found ${expiredTrades.length} expired trades to process`);
      
      if (expiredTrades.length === 0) {
        return 0; // No trades to process
      }
      
      // Process each expired trade
      let processedCount = 0;
      for (const trade of expiredTrades) {
        // Calculate exact time since trade creation
        const tradeCreatedAt = parseInt(trade.created_at);
        const tradeExpiryTime = parseInt(trade.expiry_time);
        const timeSinceCreation = now - tradeCreatedAt;
        const expectedDuration = tradeExpiryTime - tradeCreatedAt;
        
        // STRICT CHECK: Only process if the full duration has passed AND current time is past expiry
        if (timeSinceCreation < expectedDuration || now < tradeExpiryTime) {
          console.log(`
[TradeExpiryHandler] Trade ${trade.id} duration not fully elapsed or expiry time not reached.
Created: ${new Date(tradeCreatedAt).toLocaleString()}
Expected expiry: ${new Date(tradeExpiryTime).toLocaleString()}
Current time: ${new Date(now).toLocaleString()}
Elapsed: ${Math.floor(timeSinceCreation/1000)}s of ${Math.floor(expectedDuration/1000)}s expected
Time until expiry: ${Math.max(0, Math.floor((tradeExpiryTime - now)/1000))}s
Skipping for now.
          `);
          continue; // Skip this trade
        }
        
        console.log(`
=== PROCESSING EXPIRED TRADE ===
Trade ID: ${trade.id}
Type: ${trade.type}
Amount: ${trade.amount} USDT
Created: ${new Date(parseInt(trade.created_at)).toLocaleString()}
Expired: ${new Date(parseInt(trade.expiry_time)).toLocaleString()}
Current time: ${new Date(now).toLocaleString()}
Preliminary Result: ${trade.preliminary_result}
Full Duration Elapsed: ✓ (${Math.floor(timeSinceCreation/1000)}s of ${Math.floor(expectedDuration/1000)}s)
Expiry time reached: ✓ (${Math.floor((now - tradeExpiryTime)/1000)}s ago)
===========================
        `);
        
        // PROMINENT TRADE EXPIRY NOTICE
        console.log(`
⚠️⚠️⚠️ TRADE ${trade.id} EXPIRED - ${trade.preliminary_result.toUpperCase()} ⚠️⚠️⚠️
🕒 CREATED: ${new Date(tradeCreatedAt).toLocaleTimeString()}
🕒 EXPIRED: ${new Date(tradeExpiryTime).toLocaleTimeString()}
💰 AMOUNT: ${parseFloat(trade.amount).toFixed(2)} USDT
📊 RESULT: ${trade.preliminary_result === 'win' ? '✅ WIN' : '❌ LOSS'}
        `);
        
        // For winning trades, add the stake + profit back to the user's balance
        if (trade.preliminary_result === 'win') {
          const amount = parseFloat(trade.amount);
          const profit = parseFloat(trade.profit_loss);
          const amountToAdd = amount + profit;
          
          console.log(`
[TradeExpiryHandler] PROCESSING WIN TRADE ${trade.id}:
Trade amount: ${amount} USDT
Profit amount: ${profit} USDT
Total to add: ${amountToAdd} USDT
Now directly updating balance in user_${userId}...
          `);
          
          // USE THE DIRECT BALANCE UPDATER - Try up to 3 times to ensure it works
          let updateSuccess = false;
          let attempts = 0;
          
          while (!updateSuccess && attempts < 3) {
            attempts++;
            console.log(`[TradeExpiryHandler] Balance update attempt #${attempts} for trade ${trade.id}`);
            
            try {
              updateSuccess = await updateUserBalance(userId, amountToAdd);
              
              if (updateSuccess) {
                console.log(`[TradeExpiryHandler] ✅ DIRECT BALANCE UPDATE SUCCESSFUL for trade ${trade.id} (attempt #${attempts})`);
                
                // BOLD BALANCE UPDATE LOGGING on success
                console.log(`
====== BALANCE UPDATED SUCCESSFULLY ======
ORIGINAL STAKE RETURNED: ${amount.toFixed(2)} USDT
PROFIT ADDED: ${profit.toFixed(2)} USDT
TOTAL ADDED: ${amountToAdd.toFixed(2)} USDT (STAKE + PROFIT)
=======================================
                `);
                
                // Mark the trade as completed and balance updated separately
                try {
                  await client.query(`
                    UPDATE ${transactionsTable}
                    SET status = 'completed', balance_updated = true
                    WHERE id = $1
                  `, [trade.id]);
                  console.log(`[TradeExpiryHandler] Trade ${trade.id} marked as completed.`);
                } catch (markError) {
                  console.error(`[TradeExpiryHandler] Error marking trade ${trade.id} as completed:`, markError);
                  // Continue anyway since the balance was updated
                }
              } else {
                console.error(`[TradeExpiryHandler] ❌ DIRECT BALANCE UPDATE FAILED for trade ${trade.id} (attempt #${attempts})`);
                
                if (attempts < 3) {
                  console.log(`[TradeExpiryHandler] Will retry balance update in 1 second...`);
                  await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second before retrying
                }
              }
            } catch (directUpdateError) {
              console.error(`[TradeExpiryHandler] ❌ Error in direct balance update (attempt #${attempts}):`, directUpdateError);
              
              if (attempts < 3) {
                console.log(`[TradeExpiryHandler] Will retry after error in 1 second...`);
                await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second before retrying
              }
            }
          }
          
          // If all update attempts failed, try a final fallback method
          if (!updateSuccess) {
            console.log(`[TradeExpiryHandler] ⚠️ All direct update attempts failed, trying fallback method...`);
            
            try {
              // Direct SQL as final fallback
              await client.query(`
                UPDATE user_${userId}
                SET balance = balance + ${amountToAdd}
              `);
              
              console.log(`[TradeExpiryHandler] ✅ FALLBACK BALANCE UPDATE SUCCESSFUL for trade ${trade.id}`);
              
              // Mark the trade as completed
              await client.query(`
                UPDATE ${transactionsTable}
                SET status = 'completed', balance_updated = true
                WHERE id = $1
              `, [trade.id]);
              
              updateSuccess = true; // Mark as successful for processing count
            } catch (fallbackError) {
              console.error(`[TradeExpiryHandler] ❌ Even fallback balance update failed:`, fallbackError);
            }
          }
          
          // Skip incrementing processed count if all update attempts failed
          if (!updateSuccess) {
            console.error(`[TradeExpiryHandler] ⚠️ SKIPPING trade ${trade.id} due to balance update failures`);
            continue;
          }
          
        } else { // Handle loss case (no balance update, just mark trade)
          console.log(`[TradeExpiryHandler] Trade ${trade.id} was a loss, only marking as completed.`);
          // PROMINENT LOSS MESSAGE
          console.log(`
====== TRADE LOSS ======
TRADE ${trade.id} RESULT: LOSS
AMOUNT LOST: ${parseFloat(trade.amount).toFixed(2)} USDT
NO FUNDS RETURNED TO BALANCE
========================
          `);
          
          // Mark the trade as completed and balance updated (balance_updated=true still, means processed)
          try {
            await client.query(`
              UPDATE ${transactionsTable}
              SET status = 'completed', balance_updated = true
              WHERE id = $1
            `, [trade.id]);
             console.log(`[TradeExpiryHandler] Loss trade ${trade.id} marked as completed.`);
          } catch (lossUpdateError) {
             console.error(`[TradeExpiryHandler] Error marking loss trade ${trade.id} as completed:`, lossUpdateError);
             continue; // Skip incrementing processed count if update fails
          }
        }
        
        // Increment processed count ONLY if successfully processed (win tx committed or loss marked)
        processedCount++;
        console.log(`[TradeExpiryHandler] Trade ${trade.id} processing completed. Processed count: ${processedCount}`);

        // BOLD, CAPS CONSOLE LOGGING WITH TRADE DETAILS
        console.log(`
████████████████████████████████████████████████████████████████
█                                                            █
█                   TRADE ${trade.id} CLOSED                   
█                                                            █
█  TRADE TYPE: ${trade.type.toUpperCase()}                   
█  AMOUNT BET: ${parseFloat(trade.amount).toFixed(2)} USDT       
█  RESULT: ${trade.preliminary_result === 'win' ? '✅ WIN' : '❌ LOSS'}
█  ${trade.preliminary_result === 'win' ? 
           `PROFIT: +${parseFloat(trade.profit_loss).toFixed(2)} USDT` : 
           `LOSS: ${parseFloat(trade.profit_loss).toFixed(2)} USDT`}
█  ${trade.preliminary_result === 'win' ? 
           `RETURNED TO BALANCE: +${parseFloat(trade.amount).toFixed(2)} USDT (ORIGINAL STAKE)` : 
           `ORIGINAL STAKE LOST: ${parseFloat(trade.amount).toFixed(2)} USDT`}
█  ${trade.preliminary_result === 'win' ? 
           `TOTAL ADDED TO BALANCE: +${(parseFloat(trade.amount) + parseFloat(trade.profit_loss)).toFixed(2)} USDT (STAKE + PROFIT)` : 
           `NOTHING RETURNED TO BALANCE`}
█                                                            █
████████████████████████████████████████████████████████████████
        `);
      }
      
      return processedCount;
    });
  } catch (error) {
    console.error('[TradeExpiryHandler] Error processing expired trades:', error);
    throw error;
  } finally {
    // Check final balance after all processing
    try {
      await executeQuery(async (client) => {
        const userTable = `user_${userId}`;
        const finalBalanceCheck = await client.query(`
          SELECT balance FROM ${userTable} LIMIT 1
        `);
        
        if (finalBalanceCheck.rows && finalBalanceCheck.rows.length > 0) {
          const finalBalance = parseFloat(finalBalanceCheck.rows[0].balance) || 0;
          console.log(`
[TradeExpiryHandler] Final balance check for ${userTable}:
Initial balance: ${initialBalance}
Current balance: ${finalBalance}
Change: ${finalBalance - initialBalance}
          `);
        }
      });
    } catch (finalCheckError) {
      console.error(`[TradeExpiryHandler] Error checking final balance:`, finalCheckError);
    }
  }
} 