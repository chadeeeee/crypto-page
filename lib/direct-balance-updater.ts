import { executeQuery } from '@/lib/db-pool';

/**
 * Simple utility to directly update user balance with maximum reliability
 */
export async function updateUserBalance(userId: string, amountToAdd: number): Promise<boolean> {
  // ===> ADDED LOGGING HERE <===
  console.log(`[DIRECT-UPDATER] Received call for user ${userId} with amountToAdd: ${amountToAdd} (Type: ${typeof amountToAdd})`);
  // ===> END ADDED LOGGING <===
  
  console.log(`
====== DIRECT BALANCE UPDATER ======
🔄 UPDATING BALANCE FOR USER ${userId}
💰 AMOUNT TO ADD: ${amountToAdd.toFixed(2)} USDT
==================================
  `);
  
  // Add trace information for better debugging
  const trace = new Error().stack;
  console.log(`[DIRECT-UPDATER] Call trace: ${trace}`);
  
  try {
    const result = await executeQuery(async (client) => {
      const balancesTable = `balances_${userId}`;
      
      // 1. Ensure table exists
      try {
        await client.query(`
          CREATE TABLE IF NOT EXISTS ${balancesTable} (
            user_id TEXT PRIMARY KEY,
            usdt NUMERIC DEFAULT 0
          )
        `);
        
        // Check if the table has any rows
        const rowCount = await client.query(`SELECT COUNT(*) FROM ${balancesTable}`);
        
        if (parseInt(rowCount.rows[0].count) === 0) {
          // Insert initial row if table is empty
          await client.query(`
            INSERT INTO ${balancesTable} (user_id, usdt) 
            VALUES ($1, 0)
          `, [userId]);
        }
      } catch (tableError) {
        console.error(`[DIRECT-UPDATER] Error ensuring table exists:`, tableError);
        return false;
      }
      
      // 2. Get current balance
      const balanceQuery = await client.query(`
        SELECT usdt FROM ${balancesTable} LIMIT 1
      `);
      
      if (!balanceQuery.rows || balanceQuery.rows.length === 0) {
        console.error(`[DIRECT-UPDATER] No rows in balances table after creation attempt`);
        return false;
      }
      
      const currentBalance = parseFloat(balanceQuery.rows[0].usdt) || 0;
      const newBalance = currentBalance + amountToAdd;
      
      console.log(`
[DIRECT-UPDATER] Balance update info:
- Balances table: ${balancesTable}
- Column: usdt
- Current balance: ${currentBalance.toFixed(2)} USDT
- Amount to add: ${amountToAdd.toFixed(2)} USDT
- New balance: ${newBalance.toFixed(2)} USDT
- IMPORTANT: This includes BOTH the original stake AND the profit for winning trades
      `);
      
      // Try 3 different update methods, one should work

      // METHOD 1: UPDATE with parameterized query (safest)
      try {
        const updateResult = await client.query(
          `UPDATE ${balancesTable} SET usdt = $1`,
          [newBalance]
        );
        
        console.log(`[DIRECT-UPDATER] Method 1 - Parameterized update rows affected: ${updateResult.rowCount}`);
        
        // Verify update
        const verifyQuery = await client.query(`SELECT usdt FROM ${balancesTable} LIMIT 1`);
        const updatedBalance = parseFloat(verifyQuery.rows[0].usdt);
        
        console.log(`[DIRECT-UPDATER] Method 1 verification - Updated balance: ${updatedBalance}`);
        
        if (Math.abs(updatedBalance - newBalance) < 0.01) {
          console.log(`[DIRECT-UPDATER] ✅ METHOD 1 SUCCESS - Balance updated to ${updatedBalance}`);
          return true;
        } else {
          console.log(`[DIRECT-UPDATER] ❌ METHOD 1 FAILED - Balance is ${updatedBalance}, expected ${newBalance}`);
          // Continue to next method
        }
      } catch (method1Error) {
        console.error(`[DIRECT-UPDATER] Method 1 error:`, method1Error);
        // Continue to next method
      }
      
      // METHOD 2: Direct SQL (no parameters)
      try {
        await client.query(`UPDATE ${balancesTable} SET usdt = ${newBalance}`);
        
        console.log(`[DIRECT-UPDATER] Method 2 - Direct SQL executed`);
        
        const verify2Query = await client.query(`SELECT usdt FROM ${balancesTable} LIMIT 1`);
        const updated2Balance = parseFloat(verify2Query.rows[0].usdt);
        
        console.log(`[DIRECT-UPDATER] Method 2 verification - Updated balance: ${updated2Balance}`);
        
        if (Math.abs(updated2Balance - newBalance) < 0.01) {
          console.log(`[DIRECT-UPDATER] ✅ METHOD 2 SUCCESS - Balance updated to ${updated2Balance}`);
          return true;
        } else {
          console.log(`[DIRECT-UPDATER] ❌ METHOD 2 FAILED - Balance is ${updated2Balance}, expected ${newBalance}`);
          // Continue to method 3
        }
      } catch (method2Error) {
        console.error(`[DIRECT-UPDATER] Method 2 error:`, method2Error);
        // Continue to method 3
      }
      
      // METHOD 3: Increment approach as last resort
      try {
        console.log(`[DIRECT-UPDATER] Trying method 3 (increment)...`);
        await client.query(`
          UPDATE ${balancesTable} 
          SET usdt = usdt + ${amountToAdd}
        `);
        
        const verify3Query = await client.query(`SELECT usdt FROM ${balancesTable} LIMIT 1`);
        const updated3Balance = parseFloat(verify3Query.rows[0].usdt);
        
        console.log(`
[DIRECT-UPDATER] Method 3 verification:
- Original balance: ${currentBalance}
- Amount added: ${amountToAdd}
- Expected result: ${currentBalance + amountToAdd}
- Actual result: ${updated3Balance}
        `);
        
        if (Math.abs(updated3Balance - (currentBalance + amountToAdd)) < 0.01) {
          console.log(`[DIRECT-UPDATER] ✅ METHOD 3 SUCCESS - Balance updated to ${updated3Balance}`);
          return true;
        } else {
          console.log(`[DIRECT-UPDATER] ❌ METHOD 3 FAILED - Balance is ${updated3Balance}, expected ${currentBalance + amountToAdd}`);
          return false;
        }
      } catch (method3Error) {
        console.error(`[DIRECT-UPDATER] Method 3 error:`, method3Error);
        return false;
      }
    });
    
    return result;
  } catch (error) {
    console.error(`[DIRECT-UPDATER] Fatal error:`, error);
    return false;
  }
} 