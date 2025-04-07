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
      
      // 1. Get current balance and stats from both tables
      const [usersQuery, userTableQuery] = await Promise.all([
        client.query(`
          SELECT balance, total_trades, winning_trades, total_volume, total_profit
          FROM users 
          WHERE id = $1 OR user_id = $1 
          LIMIT 1
        `, [userId]),
        client.query(`
          SELECT balance
          FROM ${userTable}
          LIMIT 1
        `)
      ]);
      
      if (!usersQuery.rows || !usersQuery.rows.length || !userTableQuery.rows || !userTableQuery.rows.length) {
        console.error(`[WIN-UPDATE] No user found in one or both tables for ID ${userId}`);
        return false;
      }
      
      const usersData = usersQuery.rows[0];
      const userTableData = userTableQuery.rows[0];
      
      const currentBalanceUsers = parseFloat(usersData.balance) || 0;
      const currentBalanceUserTable = parseFloat(userTableData.balance) || 0;
      const totalToAdd = stakeAmount + profitAmount;
      const newBalanceUsers = currentBalanceUsers + totalToAdd;
      const newBalanceUserTable = currentBalanceUserTable + totalToAdd;
      
      // Calculate new stats
      const newTotalTrades = (parseInt(usersData.total_trades) || 0) + 1;
      const newWinningTrades = (parseInt(usersData.winning_trades) || 0) + 1;
      const newTotalVolume = (parseFloat(usersData.total_volume) || 0) + stakeAmount;
      const newTotalProfit = (parseFloat(usersData.total_profit) || 0) + profitAmount;
      
      console.log(`
[WIN-UPDATE] Stats update details:
- Total trades: ${usersData.total_trades} -> ${newTotalTrades}
- Winning trades: ${usersData.winning_trades} -> ${newWinningTrades}
- Total volume: ${usersData.total_volume} -> ${newTotalVolume}
- Total profit: ${usersData.total_profit} -> ${newTotalProfit}
      `);
      
      try {
        await client.query('BEGIN');
        
        // Update users table
        const updateUsersResult = await client.query(`
          UPDATE users
          SET 
            balance = $1,
            total_trades = $2,
            winning_trades = $3,
            total_volume = $4,
            total_profit = $5
          WHERE id = $6 OR user_id = $6
          RETURNING balance
        `, [newBalanceUsers, newTotalTrades, newWinningTrades, newTotalVolume, newTotalProfit, userId]);
        
        if (!updateUsersResult.rows || updateUsersResult.rows.length === 0) {
          throw new Error('Failed to update users table');
        }
        
        // Update user_{userId} table
        const updateUserTableResult = await client.query(`
          UPDATE ${userTable}
          SET balance = $1
          RETURNING balance
        `, [newBalanceUserTable]);
        
        if (!updateUserTableResult.rows || updateUserTableResult.rows.length === 0) {
          throw new Error('Failed to update user table');
        }
        
        // Mark trade as completed
        if (tradeId) {
          await client.query(`
            UPDATE ${transactionsTable}
            SET status = 'completed', balance_updated = true, stats_updated = true
            WHERE id = $1
          `, [tradeId]);
        }
        
        await client.query('COMMIT');
        
        // Verify updates
        const [verifyUsersQuery, verifyUserTableQuery] = await Promise.all([
          client.query(`
            SELECT balance, total_trades, winning_trades, total_volume, total_profit 
            FROM users 
            WHERE id = $1 OR user_id = $1 
            LIMIT 1
          `, [userId]),
          client.query(`
            SELECT balance
            FROM ${userTable}
            LIMIT 1
          `)
        ]);
        
        const updatedUsers = verifyUsersQuery.rows[0];
        const updatedUserTable = verifyUserTableQuery.rows[0];
        
        if (Math.abs(parseFloat(updatedUsers.balance) - newBalanceUsers) < 0.01 &&
            parseInt(updatedUsers.total_trades) === newTotalTrades &&
            parseInt(updatedUsers.winning_trades) === newWinningTrades &&
            Math.abs(parseFloat(updatedUserTable.balance) - newBalanceUserTable) < 0.01) {
          
          console.log(`
✅ BALANCE AND STATS UPDATE SUCCESSFUL ✅
User: ${userId}
Balance in users table: ${currentBalanceUsers.toFixed(2)} -> ${updatedUsers.balance} USDT
Balance in ${userTable}: ${currentBalanceUserTable.toFixed(2)} -> ${updatedUserTable.balance} USDT
Total trades: ${usersData.total_trades} -> ${updatedUsers.total_trades}
Winning trades: ${usersData.winning_trades} -> ${updatedUsers.winning_trades}
Total volume: ${usersData.total_volume} -> ${updatedUsers.total_volume}
Total profit: ${usersData.total_profit} -> ${updatedUsers.total_profit}
          `);
          
          return true;
        } else {
          throw new Error('Verification failed after update');
        }
      } catch (updateError) {
        await client.query('ROLLBACK');
        console.error(`[WIN-UPDATE] Update error:`, updateError);
        return false;
      }
    });
    
    return !!result;
  } catch (error) {
    console.error(`[WIN-UPDATE] Fatal error:`, error);
    return false;
  }
}

/**
 * Function to update stats for losing trades
 * This updates statistics without returning the stake
 */
export async function updateLosingTrade(
  userId: string,
  tradeId: string,
  stakeAmount: number
): Promise<boolean> {
  console.log(`
❌ LOSING TRADE UPDATE ❌
User: ${userId}
Trade: ${tradeId}
Lost Stake: ${stakeAmount.toFixed(2)} USDT
==========================================
  `);
  
  try {
    const result = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      const transactionsTable = `transactions_${userId}`;
      
      // Get current stats from both tables
      const [usersQuery, userTableQuery] = await Promise.all([
        client.query(`
          SELECT total_trades, total_volume
          FROM users 
          WHERE id = $1 OR user_id = $1 
          LIMIT 1
        `, [userId]),
        client.query(`
          SELECT balance
          FROM ${userTable}
          LIMIT 1
        `)
      ]);
      
      if (!usersQuery.rows || !usersQuery.rows.length || !userTableQuery.rows || !userTableQuery.rows.length) {
        console.error(`[LOSS-UPDATE] No user found in one or both tables for ID ${userId}`);
        return false;
      }
      
      const usersData = usersQuery.rows[0];
      const userTableData = userTableQuery.rows[0];
      
      // Calculate new stats
      const newTotalTrades = (parseInt(usersData.total_trades) || 0) + 1;
      const newTotalVolume = (parseFloat(usersData.total_volume) || 0) + stakeAmount;
      
      try {
        await client.query('BEGIN');
        
        // Update users table
        const updateUsersResult = await client.query(`
          UPDATE users
          SET 
            total_trades = $1,
            total_volume = $2
          WHERE id = $3 OR user_id = $3
          RETURNING total_trades, total_volume
        `, [newTotalTrades, newTotalVolume, userId]);
        
        if (!updateUsersResult.rows || updateUsersResult.rows.length === 0) {
          throw new Error('Failed to update users table');
        }
        
        // Mark trade as completed
        if (tradeId) {
          await client.query(`
            UPDATE ${transactionsTable}
            SET status = 'completed', stats_updated = true
            WHERE id = $1
          `, [tradeId]);
        }
        
        await client.query('COMMIT');
        
        // Verify updates
        const verifyQuery = await client.query(`
          SELECT total_trades, total_volume 
          FROM users 
          WHERE id = $1 OR user_id = $1 
          LIMIT 1
        `, [userId]);
        
        const updated = verifyQuery.rows[0];
        
        if (parseInt(updated.total_trades) === newTotalTrades) {
          console.log(`
✅ STATS UPDATE SUCCESSFUL (LOSING TRADE) ✅
User: ${userId}
Total trades: ${usersData.total_trades} -> ${updated.total_trades}
Total volume: ${usersData.total_volume} -> ${updated.total_volume}
          `);
          
          return true;
        } else {
          throw new Error('Verification failed after update');
        }
      } catch (updateError) {
        await client.query('ROLLBACK');
        console.error(`[LOSS-UPDATE] Update error:`, updateError);
        return false;
      }
    });
    
    return !!result;
  } catch (error) {
    console.error(`[LOSS-UPDATE] Fatal error:`, error);
    return false;
  }
}