import { NextResponse } from "next/server";
import { executeQuery, logPoolStats } from "@/lib/db-pool";

export async function POST(request: Request) {
  logPoolStats('fix-trade-status - START');
  try {
    const { userId, tradeId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }
    
    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      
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
      
      // If tradeId is provided, fix only that trade
      if (tradeId) {
        const tradeResult = await client.query(`
          SELECT * FROM ${userTransactionsTable}
          WHERE id = $1
        `, [tradeId]);
        
        if (tradeResult.rows.length === 0) {
          return {
            success: false,
            message: "Trade not found"
          };
        }
        
        const trade = tradeResult.rows[0];
        
        // Ensure preliminary_result and profit_loss are consistent
        // If profit_loss is positive, preliminary_result should be "win"
        // If profit_loss is negative, preliminary_result should be "loss"
        const correctPreliminaryResult = parseFloat(trade.profit_loss) >= 0 ? 'win' : 'loss';
        
        if (trade.preliminary_result !== correctPreliminaryResult) {
          await client.query(`
            UPDATE ${userTransactionsTable}
            SET preliminary_result = $1
            WHERE id = $2
          `, [correctPreliminaryResult, tradeId]);
          
          return {
            success: true,
            message: `Fixed trade status for ID: ${tradeId}`,
            oldStatus: trade.preliminary_result,
            newStatus: correctPreliminaryResult
          };
        }
        
        return {
          success: true,
          message: "Trade status is already correct",
          status: trade.preliminary_result
        };
      }
      
      // Fix all trades with inconsistent status
      const inconsistentTrades = await client.query(`
        SELECT id, profit_loss, preliminary_result  
        FROM ${userTransactionsTable}
        WHERE (profit_loss >= 0 AND preliminary_result = 'loss')
           OR (profit_loss < 0 AND preliminary_result = 'win')
      `);
      
      if (inconsistentTrades.rows.length === 0) {
        return {
          success: true,
          message: "No inconsistent trade statuses found"
        };
      }
      
      // Fix each inconsistent trade
      for (const trade of inconsistentTrades.rows) {
        const correctPreliminaryResult = parseFloat(trade.profit_loss) >= 0 ? 'win' : 'loss';
        
        await client.query(`
          UPDATE ${userTransactionsTable}
          SET preliminary_result = $1
          WHERE id = $2
        `, [correctPreliminaryResult, trade.id]);
      }
      
      return {
        success: true,
        message: `Fixed ${inconsistentTrades.rows.length} inconsistent trade statuses`,
        fixedTrades: inconsistentTrades.rows.map(t => ({
          id: t.id,
          oldStatus: t.preliminary_result,
          newStatus: parseFloat(t.profit_loss) >= 0 ? 'win' : 'loss'
        }))
      };
    });
    
    logPoolStats('fix-trade-status - END');
    return NextResponse.json(result);
    
  } catch (error) {
    logPoolStats('fix-trade-status - ERROR');
    console.error("Error fixing trade status:", error);
    return NextResponse.json({ 
      error: "Failed to fix trade status", 
      message: error instanceof Error ? error.message : "Unknown error" 
    }, { status: 500 });
  }
} 