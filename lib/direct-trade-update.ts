import { executeQuery } from '@/lib/db-pool';

/**
 * Specialized function to update balance for winning trades
 * This ensures that BOTH the original stake AND profit are added back
 */
export async function updateWinningTrade(
  userId: string, 
  tradeId: string, 
  stakeAmount: number, 
  profitAmount: number
): Promise<boolean> {
  console.log(`
🏆 WINNING TRADE UPDATE 🏆
User: ${userId}
Trade: ${tradeId}
Original Stake: ${stakeAmount.toFixed(2)} USDT
Profit: ${profitAmount.toFixed(2)} USDT
TOTAL TO ADD: ${(stakeAmount + profitAmount).toFixed(2)} USDT
==========================================
  `);
  
  try {
    const result = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      const transactionsTable = `transactions_${userId}`;
      
      // 1. Get current balance
      const balanceQuery = await client.query(`
        SELECT balance FROM ${userTable} LIMIT 1
      `);
      
      if (!balanceQuery.rows || balanceQuery.rows.length === 0) {
        console.error(`[WIN-UPDATE] No balance found for ${userTable}`);
        return false;
      }
      
      const currentBalance = parseFloat(balanceQuery.rows[0].balance) || 0;
      const totalToAdd = stakeAmount + profitAmount;
      const newBalance = currentBalance + totalToAdd;
      
      console.log(`
[WIN-UPDATE] Balance change details:
- Current balance: ${currentBalance.toFixed(2)} USDT
- Original stake returning: ${stakeAmount.toFixed(2)} USDT
- Profit being added: ${profitAmount.toFixed(2)} USDT
- Total being added: ${totalToAdd.toFixed(2)} USDT
- New balance will be: ${newBalance.toFixed(2)} USDT
      `);
      
      // 2. Use a more direct approach - try multiple simple methods in sequence
      
      // Method 1: Direct update
      try {
        await client.query(`
          UPDATE ${userTable}
          SET balance = ${newBalance}
        `);
        
        // Verify update
        const verifyQuery = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
        const updatedBalance = parseFloat(verifyQuery.rows[0].balance) || 0;
        
        if (Math.abs(updatedBalance - newBalance) < 0.01) {
          // Update successful - mark trade as completed
          if (tradeId) {
            await client.query(`
              UPDATE ${transactionsTable}
              SET status = 'completed', balance_updated = true
              WHERE id = $1
            `, [tradeId]);
          }
          
          console.log(`
✅ BALANCE UPDATE SUCCESSFUL ✅
User: ${userId}
Old balance: ${currentBalance.toFixed(2)} USDT
New balance: ${updatedBalance.toFixed(2)} USDT
Added total: ${totalToAdd.toFixed(2)} USDT (stake + profit)
          `);
          
          return true;
        }
      } catch (method1Error) {
        console.error(`[WIN-UPDATE] Method 1 error:`, method1Error);
      }
      
      // Method 2: Increment approach
      try {
        await client.query(`
          UPDATE ${userTable}
          SET balance = balance + ${totalToAdd}
        `);
        
        // Verify increment
        const verify2Query = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
        const updated2Balance = parseFloat(verify2Query.rows[0].balance) || 0;
        
        if (Math.abs(updated2Balance - (currentBalance + totalToAdd)) < 0.01) {
          // Update successful - mark trade as completed
          if (tradeId) {
            await client.query(`
              UPDATE ${transactionsTable}
              SET status = 'completed', balance_updated = true
              WHERE id = $1
            `, [tradeId]);
          }
          
          console.log(`
✅ BALANCE UPDATE SUCCESSFUL (Method 2) ✅
User: ${userId}
Old balance: ${currentBalance.toFixed(2)} USDT
New balance: ${updated2Balance.toFixed(2)} USDT
Added total: ${totalToAdd.toFixed(2)} USDT (stake + profit)
          `);
          
          return true;
        }
      } catch (method2Error) {
        console.error(`[WIN-UPDATE] Method 2 error:`, method2Error);
      }
      
      // If all methods fail
      console.error(`[WIN-UPDATE] All balance update methods failed`);
      return false;
    });
    
    return !!result;
  } catch (error) {
    console.error(`[WIN-UPDATE] Fatal error:`, error);
    return false;
  }
} 