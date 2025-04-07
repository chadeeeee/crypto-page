export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { processExpiredTrades } from '@/lib/trade-expiry-handler';
import { executeQuery } from '@/lib/db-pool';

// Define an interface for the trade row structure
interface TradeRow {
  id: string;
  created_at: string;
  expiry_time: string;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    console.log(`[API] Checking expired trades for user ${userId}`);
    
    // First check if there are any trades eligible for expiration
    let hasEligibleTrades = false;
    
    try {
      hasEligibleTrades = await executeQuery(async (client) => {
        const now = Date.now();
        const transactionsTable = `transactions_${userId}`;
        
        // Find trades that should be expired (respecting full duration)
        const eligibleTradesResult = await client.query(`
          SELECT 
            id, 
            created_at, 
            expiry_time 
          FROM ${transactionsTable}
          WHERE status = 'active' 
          AND expiry_time < ${now}
          AND balance_updated = false
        `);
        
        // Apply the TradeRow type to the trade parameter
        const eligibleTrades = eligibleTradesResult.rows.filter((trade: TradeRow) => {
          const createdAt = parseInt(trade.created_at);
          const expiryTime = parseInt(trade.expiry_time);
          const elapsedTime = now - createdAt;
          const expectedDuration = expiryTime - createdAt;
          const timeSinceExpiry = now - expiryTime;
          
          // STRICT CHECK: Ensure both full duration elapsed AND expiry time passed
          const fullyElapsed = elapsedTime >= expectedDuration;
          const expiryTimeReached = timeSinceExpiry >= 0;
          const isEligible = fullyElapsed && expiryTimeReached;
          
          console.log(`
[API] Trade ${trade.id} eligibility check:
- Created: ${new Date(createdAt).toLocaleTimeString()} 
- Expiry: ${new Date(expiryTime).toLocaleTimeString()}
- Current: ${new Date(now).toLocaleTimeString()}
- Duration elapsed: ${Math.floor(elapsedTime/1000)}s/${Math.floor(expectedDuration/1000)}s
- Time since expiry: ${Math.floor(timeSinceExpiry/1000)}s
- Eligible for processing: ${isEligible ? '✓ YES' : '✗ NO'}
`);
          
          return isEligible;
        });
        
        console.log(`[API] Found ${eligibleTrades.length} trades eligible for expiration processing out of ${eligibleTradesResult.rows.length} expired trades`);
        
        return eligibleTrades.length > 0;
      });
    } catch (checkError) {
      console.error('[API] Error checking eligible trades:', checkError);
      hasEligibleTrades = false; // Don't proceed on error
    }
    
    if (!hasEligibleTrades) {
      console.log(`[API] No eligible trades for user ${userId}, skipping processing`);
      return NextResponse.json({
        success: true,
        message: 'No trades eligible for expiration',
        processedCount: 0
      });
    }
    
    try {
      // Process expired trades
      const processedCount = await processExpiredTrades(userId);
      
      console.log(`[API] Successfully processed ${processedCount} expired trades for user ${userId}`);
      
      return NextResponse.json({
        success: true,
        message: `Processed ${processedCount} expired trades`,
        processedCount
      });
    } catch (tradeError) {
      console.error('[API] Error in processExpiredTrades:', tradeError);
      
      // Check if tradeError is an Error instance
      let errorMessage = 'Unknown error';
      if (tradeError instanceof Error) {
        errorMessage = tradeError.message;
        // Log detailed error for debugging
        console.error('[API] Error details:', {
          message: tradeError.message,
          stack: tradeError.stack,
          name: tradeError.name
        });
      } else {
         console.error('[API] Caught non-Error object:', tradeError);
      }
      
      return NextResponse.json({ 
        error: 'Error processing expired trades', 
        details: errorMessage // Use the extracted or default message
      }, { status: 500 });
    }
  } catch (error) {
    console.error('[API] Error in check-expired-trades endpoint:', error);
    return NextResponse.json({ 
      error: 'Failed to check expired trades', 
      details: error instanceof Error ? error.message : 'Unknown error' 
    }, { status: 500 });
  }
} 