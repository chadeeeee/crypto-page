// lib/direct-trade-update.ts (або де у вас ці функції)
import { executeQuery } from '@/lib/db-pool';
import { logTradeWin, logTradeLoss } from '@/lib/logger';

/**
 * Specialized function to update balance for winning trades
 * This ensures that ONLY the profit is added back to the balance
 */
export async function updateWinningTrade(
  userId: string, 
  tradeId: number, 
  stakeAmount: number, 
  profitAmount: number
): Promise<{ success: boolean; finalBalance: number | null; reason?: string }> {
  const functionScope = `[WIN-UPDATE TradeID: ${tradeId}, User: ${userId}]`;
  
  // Валидация входных параметров
  console.log(`${functionScope} DEBUG - Тип profitAmount: ${typeof profitAmount}, Значение: ${profitAmount}`);
  if (isNaN(profitAmount) || profitAmount <= 0) {
    console.error(`${functionScope} Invalid profit amount: ${profitAmount}`);
    return { success: false, finalBalance: null };
  }
  
  // Строго гарантируем, что к балансу добавляется только профит
  const totalToAdd = parseFloat(profitAmount.toString());
  console.log(`
🚀🚀🚀 ${functionScope}: Starting updateWinningTrade...`);
  console.log(`   - Stake: ${stakeAmount}, Profit: ${profitAmount}, Total to Add (ТОЛЬКО ПРОФИТ): ${totalToAdd}`);
  console.log(`   - ⚠️ ВАЖНО: к балансу добавляется ТОЛЬКО профит (${totalToAdd}), а НЕ сумма сделки + профит`);
  
  try {
    const result = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      const transactionsTable = `transactions_${userId}`;
      
      await client.query('BEGIN');
      console.log(`   ${functionScope}: BEGIN transaction.`);

      try {
        // 1. Ensure transaction is not already completed and mark it first to prevent double updates
        console.log(`   ${functionScope}: First marking transaction as 'in progress' to prevent double processing...`);
        const checkTransaction = await client.query(`
          UPDATE ${transactionsTable}
          SET status = 'processing'
          WHERE id = $1 AND status != 'completed' AND balance_updated = false
          RETURNING id
        `, [tradeId]);
        
        if (!checkTransaction.rows || checkTransaction.rows.length === 0) {
          console.error(`   ${functionScope}: Transaction already processed or not found. Preventing double update.`);
          await client.query('ROLLBACK');
          return { success: false, finalBalance: null, reason: "already_processed" };
        }
        
        // 2. Now update balance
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
        
        // Вычисляем промежуточный баланс с добавлением профита
        const intermediateBalance = currentBalance + totalToAdd;
        
        // Делим финальный баланс на 2 после добавления профита
        const finalBalanceAfterDivision = intermediateBalance / 2;
        
        console.log(`   ${functionScope}: Intermediate balance after adding profit: ${intermediateBalance}`);
        console.log(`   ${functionScope}: Final balance after division by 2: ${finalBalanceAfterDivision}`);
        
        // Теперь обновляем с учетом деления на 2
        const updateUserTableResult = await client.query(`
          UPDATE ${userTable}
          SET balance = GREATEST($1::numeric, 0)
          WHERE id = (SELECT MIN(id) FROM ${userTable})
          RETURNING balance
        `, [finalBalanceAfterDivision]);

        if (!updateUserTableResult.rows || updateUserTableResult.rows.length === 0) {
          console.error(`   ${functionScope}: FAILED to update balance in ${userTable}. No rows returned.`);
          throw new Error(`Failed to update balance in ${userTable}`);
        }
        const finalBalance = parseFloat(updateUserTableResult.rows[0].balance);
        console.log(`   ${functionScope}: Balance updated successfully in ${userTable}. New raw balance: ${finalBalance}`);

        // 3. Mark trade as completed
        console.log(`   ${functionScope}: Attempting to mark trade ${tradeId} as completed in ${transactionsTable}...`);
        await client.query(`
          UPDATE ${transactionsTable}
          SET status = 'completed', balance_updated = true, stats_updated = true
          WHERE id = $1
        `, [tradeId]);
        console.log(`   ${functionScope}: Trade ${tradeId} marked as completed.`);

        await client.query('COMMIT');
        console.log(`   ${functionScope}: COMMIT transaction successful.`);

        // 4. Verify updates
        const verifyUserTable = await client.query(`
          SELECT balance FROM ${userTable} WHERE id = (SELECT MIN(id) FROM ${userTable})
        `);
        
        const verifiedBalance = parseFloat(verifyUserTable.rows[0].balance);
        console.log(`   ${functionScope}: Verified final balance: ${verifiedBalance}`);
        
        return { success: true, finalBalance: verifiedBalance };
      } catch (error) {
        console.error(`   ${functionScope}: Error in transaction:`, error);
        await client.query('ROLLBACK');
        console.log(`   ${functionScope}: ROLLBACK transaction due to error.`);
        return { success: false, finalBalance: null, reason: "transaction_error" };
      }
    });
    
    logTradeWin(tradeId, stakeAmount, profitAmount, totalToAdd, result.finalBalance || 0);
    return result;
  } catch (error) {
    console.error(`${functionScope}: Critical error in updateWinningTrade:`, error);
    return { success: false, finalBalance: null, reason: "critical_error" };
  }
}