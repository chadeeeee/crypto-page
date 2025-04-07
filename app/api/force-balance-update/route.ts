export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const amount = searchParams.get('amount');
    const tradeId = searchParams.get('tradeId');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    const amountToAdd = parseFloat(amount || '100');
    
    console.log(`[FORCE] Starting direct balance update for user ${userId}, adding ${amountToAdd}`);
    
    // Execute the direct update
    const result = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      
      // 1. Force create user table if it doesn't exist
      try {
        await client.query(`
          CREATE TABLE IF NOT EXISTS ${userTable} (
            id SERIAL PRIMARY KEY,
            user_id TEXT,
            balance NUMERIC DEFAULT 0,
            username TEXT,
            sdelka_mode TEXT,
            join_date TEXT,
            banned BOOLEAN DEFAULT false,
            verified BOOLEAN DEFAULT false
          )
        `);
        
        // Check if the table has any rows
        const rowCount = await client.query(`SELECT COUNT(*) FROM ${userTable}`);
        
        if (parseInt(rowCount.rows[0].count) === 0) {
          // Insert initial row if table is empty
          await client.query(`
            INSERT INTO ${userTable} (user_id, balance) 
            VALUES ($1, 100)
          `, [userId]);
          console.log(`[FORCE] Created initial row in ${userTable} with balance=100`);
        }
      } catch (tableError) {
        console.error(`[FORCE] Error ensuring table exists:`, tableError);
      }
      
      // 2. Get current balance
      const balanceQuery = await client.query(`
        SELECT balance FROM ${userTable} LIMIT 1
      `);
      
      if (!balanceQuery.rows || balanceQuery.rows.length === 0) {
        return {
          error: 'No rows in user table after creation attempt',
          userTable
        };
      }
      
      const currentBalance = parseFloat(balanceQuery.rows[0].balance) || 0;
      const newBalance = currentBalance + amountToAdd;
      
      console.log(`
[FORCE] Direct balance update:
User table: ${userTable}
Current balance: ${currentBalance}
Amount to add: ${amountToAdd}
New balance: ${newBalance}
      `);
      
      // 3. Force update with direct SQL (bypassing any constraints)
      await client.query(`
        UPDATE ${userTable}
        SET balance = ${newBalance}
        WHERE id = (SELECT MIN(id) FROM ${userTable})
      `);
      
      // 4. If tradeId provided, mark it as completed
      if (tradeId) {
        const transactionsTable = `transactions_${userId}`;
        try {
          await client.query(`
            UPDATE ${transactionsTable}
            SET status = 'completed', balance_updated = true
            WHERE id = $1
          `, [tradeId]);
          console.log(`[FORCE] Marked trade ${tradeId} as completed`);
        } catch (tradeError) {
          console.error(`[FORCE] Error updating trade:`, tradeError);
        }
      }
      
      // 5. Verify the update worked
      const verifyQuery = await client.query(`
        SELECT balance FROM ${userTable} LIMIT 1
      `);
      
      const updatedBalance = parseFloat(verifyQuery.rows[0].balance) || 0;
      const updateSuccessful = Math.abs(updatedBalance - newBalance) < 0.01;
      
      console.log(`
[FORCE] Update verification:
Expected: ${newBalance}
Actual: ${updatedBalance}
Success: ${updateSuccessful ? 'YES' : 'NO'}
      `);
      
      // 6. Add a history record
      try {
        await client.query(`
          CREATE TABLE IF NOT EXISTS balance_history (
            id SERIAL PRIMARY KEY,
            user_id TEXT NOT NULL,
            operation TEXT NOT NULL,
            amount NUMERIC NOT NULL,
            balance_before NUMERIC NOT NULL,
            balance_after NUMERIC NOT NULL,
            details TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `);
        
        await client.query(`
          INSERT INTO balance_history (
            user_id, operation, amount, balance_before, balance_after, details
          ) VALUES ($1, $2, $3, $4, $5, $6)
        `, [
          userId,
          'force_balance_update',
          amountToAdd,
          currentBalance,
          updatedBalance,
          JSON.stringify({
            trade_id: tradeId || 'none',
            timestamp: new Date().toISOString(),
            note: 'Direct manual balance update'
          })
        ]);
      } catch (historyError) {
        console.error(`[FORCE] Error logging to history:`, historyError);
      }
      
      return {
        success: updateSuccessful,
        userTable,
        previousBalance: currentBalance,
        amountAdded: amountToAdd,
        newBalance: updatedBalance
      };
    });
    
    return NextResponse.json(result);
  } catch (error) {
    console.error('[FORCE] Error in force-balance-update:', error);
    return NextResponse.json({ 
      error: 'Failed to update balance',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 