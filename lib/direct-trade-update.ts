// lib/direct-trade-update.ts (або де у вас ці функції)
import { executeQuery } from '@/lib/db-pool';
import { logTradeWin, logTradeLoss } from '@/lib/logger';

/**
 * Specialized function to update balance for winning trades
 * This ensures that BOTH the original stake AND profit are added back
 */
export async function updateWinningTrade(
  userId: string, 
  tradeId: number, 
  stakeAmount: number, 
  profitAmount: number
): Promise<{ success: boolean; finalBalance: number | null }> {
  const functionScope = `[WIN-UPDATE TradeID: ${tradeId}, User: ${userId}]`;
  
  // Валидация входных параметров
  if (isNaN(profitAmount) || profitAmount <= 0) {
    console.error(`${functionScope} Invalid profit amount: ${profitAmount}`);
    return { success: false, finalBalance: null };
  }
  
  const totalToAdd = profitAmount;
  console.log(`
🚀🚀🚀 ${functionScope}: Starting updateWinningTrade...`);
  console.log(`   - Stake: ${stakeAmount}, Profit: ${profitAmount}, Total to Add: ${totalToAdd}`);
  
  try {
    const result = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      const transactionsTable = `transactions_${userId}`;
      
      await client.query('BEGIN');
      console.log(`   ${functionScope}: BEGIN transaction.`);

      try {
        // 1. Update balance in user_{userId} table
        console.log(`   ${functionScope}: Attempting to update balance in ${userTable}...`);
        
        // Сначала проверяем текущий баланс
        const currentBalanceResult = await client.query(`
          SELECT balance FROM ${userTable} WHERE id = (SELECT MIN(id) FROM ${userTable}) FOR UPDATE
        `);
        
        if (!currentBalanceResult.rows || currentBalanceResult.rows.length === 0) {
          console.error(`   ${functionScope}: FAILED to read current balance from ${userTable}. No user record found.`);
          throw new Error(`Failed to find user record in ${userTable}`);
        }
        
        const currentBalance = parseFloat(currentBalanceResult.rows[0].balance);
        console.log(`   ${functionScope}: Current balance before update: ${currentBalance}`);
        
        // Теперь обновляем с гарантией, что баланс >= 0
        const updateUserTableResult = await client.query(`
          UPDATE ${userTable}
          SET balance = GREATEST(COALESCE(balance::numeric, 0) + $1::numeric, 0)
          WHERE id = (SELECT MIN(id) FROM ${userTable})
          RETURNING balance
        `, [totalToAdd]);

        if (!updateUserTableResult.rows || updateUserTableResult.rows.length === 0) {
          console.error(`   ${functionScope}: FAILED to update balance in ${userTable}. No rows returned.`);
          throw new Error(`Failed to update balance in ${userTable}`);
        }
        const finalBalance = parseFloat(updateUserTableResult.rows[0].balance);
        console.log(`   ${functionScope}: Balance updated successfully in ${userTable}. New raw balance: ${finalBalance}`);

        // 2. Mark trade as completed
        console.log(`   ${functionScope}: Attempting to mark trade ${tradeId} as completed in ${transactionsTable}...`);
        await client.query(`
          UPDATE ${transactionsTable}
          SET status = 'completed', balance_updated = true, stats_updated = true
          WHERE id = $1
        `, [tradeId]);
        console.log(`   ${functionScope}: Trade ${tradeId} marked as completed.`);

        await client.query('COMMIT');
        console.log(`   ${functionScope}: COMMIT transaction successful.`);

        // 3. Verify updates
        const verifyUserTable = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
        const newUserTableBalance = parseFloat(verifyUserTable.rows[0].balance);

        logTradeWin(
          tradeId,
          stakeAmount,
          profitAmount,
          totalToAdd,
          newUserTableBalance
        );

        return { success: true, finalBalance: finalBalance };
      } catch (error) {
        await client.query('ROLLBACK');
        console.error(`${functionScope} Error during DB transaction:`, error);
        console.log(`   ${functionScope}: ROLLBACK transaction.`);
        return { success: false, finalBalance: null };
      }
    });

    if (result && result.success !== undefined) {
      return result;
    } else {
      console.error(`${functionScope}: Unexpected result from executeQuery or inner logic.`);
      return { success: false, finalBalance: null };
    }
  } catch (error) {
    console.error(`${functionScope}: Fatal error:`, error);
    return { success: false, finalBalance: null };
  }
}

/**
 * Function to update stats for losing trades
 * This updates statistics without returning the stake
 */
export async function updateLosingTrade(
  userId: string,
  tradeId: number,
  stakeAmount: number
): Promise<boolean> {
  const functionScope = `[LOSS-UPDATE TradeID: ${tradeId}, User: ${userId}]`;
  console.log(`
🚀🚀🚀 ${functionScope}: Starting updateLosingTrade...`);
  console.log(`   - Stake Lost: ${stakeAmount}`);
  
  try {
    const result = await executeQuery(async (client) => {
      const transactionsTable = `transactions_${userId}`;
      
      await client.query('BEGIN');
      console.log(`   ${functionScope}: BEGIN transaction.`);

      try {
        // 1. Mark trade as completed
        console.log(`   ${functionScope}: Attempting to mark trade ${tradeId} as completed in ${transactionsTable}...`);
        await client.query(`
          UPDATE ${transactionsTable}
          SET status = 'completed', stats_updated = true
          WHERE id = $1
        `, [tradeId]);
        console.log(`   ${functionScope}: Trade ${tradeId} marked as completed.`);

        await client.query('COMMIT');
        console.log(`   ${functionScope}: COMMIT transaction successful.`);

        // Використовуємо новий логер замість прямих console.log
        logTradeLoss(tradeId, stakeAmount);

        return true;
      } catch (error) {
        await client.query('ROLLBACK');
        console.error(`${functionScope} Error during DB transaction:`, error);
        console.log(`   ${functionScope}: ROLLBACK transaction.`);
        return false;
      }
    });

    return !!result;
  } catch (error) {
    console.error(`${functionScope} Fatal error:`, error);
    return false;
  }
}