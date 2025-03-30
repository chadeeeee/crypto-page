import { NextResponse } from "next/server";
import { executeQuery, logPoolStats } from "@/lib/db-pool";

export async function POST(request: Request) {
  logPoolStats('fix-all-trades - START');
  try {
    const { userId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }
    
    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      const userTable = `user_${userId}`;
      const statsTable = `stat_${userId}`;
      
      // Check if table exists
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTransactionsTable]);
      
      if (!tableExists.rows[0].exists) {
        return {
          success: false,
          message: "User transactions table does not exist"
        };
      }
      
      // Start a transaction
      await client.query('BEGIN');
      
      try {
        // 1. Fix inconsistent trade statuses
        const inconsistentTrades = await client.query(`
          SELECT id, profit_loss, preliminary_result  
          FROM ${userTransactionsTable}
          WHERE (profit_loss >= 0 AND preliminary_result = 'loss')
             OR (profit_loss < 0 AND preliminary_result = 'win')
        `);
        
        for (const trade of inconsistentTrades.rows) {
          const correctPreliminaryResult = parseFloat(trade.profit_loss) >= 0 ? 'win' : 'loss';
          
          await client.query(`
            UPDATE ${userTransactionsTable}
            SET preliminary_result = $1
            WHERE id = $2
          `, [correctPreliminaryResult, trade.id]);
        }
        
        // 2. Complete any expired active trades
        const now = Date.now();
        const expiredTrades = await client.query(`
          SELECT * FROM ${userTransactionsTable}
          WHERE status = 'active' AND expiry_time <= $1
        `, [now]);
        
        // Reset stats counters to accurate values
        let activeCount = 0;
        let winCount = 0;
        let lossCount = 0;
        
        // Process each expired trade
        for (const trade of expiredTrades.rows) {
          // Update trade status
          await client.query(`
            UPDATE ${userTransactionsTable}
            SET 
              status = 'completed',
              balance_updated = true
            WHERE id = $1
          `, [trade.id]);
          
          // Add profit/loss to balance based on preliminary_result
          if (trade.preliminary_result === 'win') {
            // For winning trades, add the profit to the balance
            await client.query(`
              UPDATE ${userTable}
              SET balance = balance + $1
              WHERE id = 1
            `, [parseFloat(trade.profit_loss)]);
            
            winCount++;
          } else {
            lossCount++;
          }
        }
        
        // 3. Fix balance_updated flag for all completed trades
        await client.query(`
          UPDATE ${userTransactionsTable}
          SET balance_updated = true
          WHERE status = 'completed' AND balance_updated = false
        `);
        
        // 4. Count active, win, and loss trades
        const activeTrades = await client.query(`
          SELECT COUNT(*) FROM ${userTransactionsTable}
          WHERE status = 'active'
        `);
        
        activeCount = parseInt(activeTrades.rows[0].count);
        
        if (!expiredTrades.rows.length) {
          // Only count completed trades if we didn't just process expired ones
          const completedWins = await client.query(`
            SELECT COUNT(*) FROM ${userTransactionsTable}
            WHERE status = 'completed' AND preliminary_result = 'win'
          `);
          
          const completedLosses = await client.query(`
            SELECT COUNT(*) FROM ${userTransactionsTable}
            WHERE status = 'completed' AND preliminary_result = 'loss'
          `);
          
          winCount = parseInt(completedWins.rows[0].count);
          lossCount = parseInt(completedLosses.rows[0].count);
        }
        
        // 5. Reset stats table to correct values
        await client.query(`
          UPDATE ${statsTable}
          SET 
            white = $1,
            green = $2,
            red = $3
        `, [activeCount, winCount, lossCount]);
        
        await client.query('COMMIT');
        
        return {
          success: true,
          message: "All trades fixed successfully",
          fixedInconsistentTrades: inconsistentTrades.rows.length,
          completedExpiredTrades: expiredTrades.rows.length,
          stats: {
            active: activeCount,
            wins: winCount,
            losses: lossCount
          }
        };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    });
    
    logPoolStats('fix-all-trades - END');
    return NextResponse.json(result);
    
  } catch (error) {
    logPoolStats('fix-all-trades - ERROR');
    console.error("Error fixing all trades:", error);
    return NextResponse.json({ 
      error: "Failed to fix all trades", 
      message: error instanceof Error ? error.message : "Unknown error" 
    }, { status: 500 });
  }
} 