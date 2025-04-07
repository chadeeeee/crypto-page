export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';
import { updateUserBalance } from '@/lib/direct-balance-updater';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const amount = searchParams.get('amount');
    const fix = searchParams.get('fix') === 'true';
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    const amountToAdd = amount ? parseFloat(amount) : null;
    
    console.log(`
======== BALANCE DEBUG ========
User ID: ${userId}
Amount to add (if provided): ${amountToAdd}
Attempt to fix: ${fix}
===============================
    `);
    
    const result = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      const transactionsTable = `transactions_${userId}`;
      const diagnosticData = {};
      
      // 1. Check if user table exists
      try {
        const tableExists = await client.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_name = $1
          )
        `, [userTable]);
        
        diagnosticData.userTableExists = tableExists.rows[0].exists;
        
        if (diagnosticData.userTableExists) {
          // 2. Check current balance
          const balanceQuery = await client.query(`
            SELECT balance FROM ${userTable} LIMIT 1
          `);
          
          if (balanceQuery.rows && balanceQuery.rows.length > 0) {
            diagnosticData.currentBalance = parseFloat(balanceQuery.rows[0].balance) || 0;
          } else {
            diagnosticData.currentBalance = null;
            diagnosticData.balanceIssue = 'No balance row found';
          }
        } else {
          diagnosticData.balanceIssue = 'User table does not exist';
        }
      } catch (tableError) {
        diagnosticData.balanceError = tableError.message;
      }
      
      // 3. Check active trades
      try {
        const activeTradesQuery = await client.query(`
          SELECT COUNT(*) FROM ${transactionsTable}
          WHERE status = 'active'
        `);
        
        diagnosticData.activeTradesCount = parseInt(activeTradesQuery.rows[0].count) || 0;
        
        if (diagnosticData.activeTradesCount > 0) {
          // Get a sample of active trades
          const sampleTradesQuery = await client.query(`
            SELECT id, amount, profit_loss, preliminary_result, created_at
            FROM ${transactionsTable}
            WHERE status = 'active'
            ORDER BY created_at DESC
            LIMIT 5
          `);
          
          diagnosticData.activeTradeSamples = sampleTradesQuery.rows;
        }
      } catch (tradeError) {
        diagnosticData.tradeError = tradeError.message;
      }
      
      // 4. Check if completed trades have been properly updated
      try {
        const completedNotUpdatedQuery = await client.query(`
          SELECT COUNT(*) FROM ${transactionsTable}
          WHERE status = 'completed' AND balance_updated = false
        `);
        
        diagnosticData.completedNotUpdatedCount = parseInt(completedNotUpdatedQuery.rows[0].count) || 0;
        
        if (diagnosticData.completedNotUpdatedCount > 0) {
          // Get a sample of these trades
          const sampleCompletedQuery = await client.query(`
            SELECT id, amount, profit_loss, preliminary_result, created_at
            FROM ${transactionsTable}
            WHERE status = 'completed' AND balance_updated = false
            ORDER BY created_at DESC
            LIMIT 5
          `);
          
          diagnosticData.completedNotUpdatedSamples = sampleCompletedQuery.rows;
        }
      } catch (completedError) {
        diagnosticData.completedError = completedError.message;
      }
      
      // 5. Add balance if requested
      if (fix && amountToAdd !== null) {
        try {
          diagnosticData.balanceUpdateAttempted = true;
          const updateSuccess = await updateUserBalance(userId, amountToAdd);
          diagnosticData.balanceUpdateSuccess = updateSuccess;
          
          // Check new balance after update
          const newBalanceQuery = await client.query(`
            SELECT balance FROM ${userTable} LIMIT 1
          `);
          
          if (newBalanceQuery.rows && newBalanceQuery.rows.length > 0) {
            diagnosticData.newBalance = parseFloat(newBalanceQuery.rows[0].balance) || 0;
            diagnosticData.balanceChange = diagnosticData.newBalance - diagnosticData.currentBalance;
          }
        } catch (updateError) {
          diagnosticData.balanceUpdateError = updateError.message;
        }
      }
      
      return diagnosticData;
    });
    
    return NextResponse.json({
      success: true,
      userId,
      ...result
    });
    
  } catch (error) {
    console.error('[BALANCE-DEBUG] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to debug balance',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 