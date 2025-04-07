export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const amount = searchParams.get('amount');
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    const amountToAdd = parseFloat(amount || '100');
    const userTable = `user_${userId}`;
    
    console.log(`[TEST-BALANCE] Starting test balance update for ${userTable} (adding ${amountToAdd})`);
    
    const result = await executeQuery(async (client) => {
      // 1. First check if the user table exists
      const tableExistsQuery = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTable.toLowerCase()]);
      
      const tableExists = tableExistsQuery.rows[0].exists;
      
      if (!tableExists) {
        console.error(`[TEST-BALANCE] Table ${userTable} does not exist!`);
        return { error: 'User table does not exist', tableExists: false };
      }
      
      // Get table structure for debugging
      const tableStructureQuery = await client.query(`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = $1
      `, [userTable.toLowerCase()]);
      
      console.log(`[TEST-BALANCE] Table structure for ${userTable}:`, 
        tableStructureQuery.rows.map(row => `${row.column_name} (${row.data_type})`).join(', ')
      );
      
      // 2. Get current balance
      const initialBalanceQuery = await client.query(`
        SELECT balance FROM ${userTable} LIMIT 1
      `);
      
      if (!initialBalanceQuery.rows || initialBalanceQuery.rows.length === 0) {
        console.error(`[TEST-BALANCE] No rows found in ${userTable}!`);
        return { error: 'No rows in user table', rowsExist: false };
      }
      
      const initialBalance = parseFloat(initialBalanceQuery.rows[0].balance) || 0;
      const newBalance = initialBalance + amountToAdd;
      
      console.log(`
[TEST-BALANCE] Updating balance:
User table: ${userTable}
Current balance: ${initialBalance}
Amount to add: ${amountToAdd}
New balance: ${newBalance}
      `);
      
      // 3. Update balance using prepared statement
      try {
        await client.query(`
          UPDATE ${userTable} 
          SET balance = $1 
          WHERE id = (SELECT MIN(id) FROM ${userTable})
        `, [newBalance]);
        
        // 4. Verify update
        const verifyQuery = await client.query(`
          SELECT balance FROM ${userTable} LIMIT 1
        `);
        
        const updatedBalance = parseFloat(verifyQuery.rows[0].balance) || 0;
        
        console.log(`
[TEST-BALANCE] Verification:
Initial balance: ${initialBalance}
Expected new balance: ${newBalance}
Actual new balance: ${updatedBalance}
Update successful: ${Math.abs(updatedBalance - newBalance) < 0.01 ? 'YES' : 'NO'}
        `);
        
        return {
          success: true,
          initialBalance,
          amountAdded: amountToAdd,
          expectedNewBalance: newBalance,
          actualNewBalance: updatedBalance,
          updateSuccessful: Math.abs(updatedBalance - newBalance) < 0.01
        };
      } catch (updateError) {
        console.error(`[TEST-BALANCE] Error updating balance:`, updateError);
        return { error: 'Failed to update balance', updateError: updateError.message };
      }
    });
    
    return NextResponse.json(result);
  } catch (error) {
    console.error('[TEST-BALANCE] Error in test-balance-update endpoint:', error);
    return NextResponse.json({ 
      error: 'Failed to test balance update', 
      details: error instanceof Error ? error.message : 'Unknown error' 
    }, { status: 500 });
  }
} 