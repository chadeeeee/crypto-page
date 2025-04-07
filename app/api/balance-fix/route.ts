export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const amount = searchParams.get('amount');
    const mode = searchParams.get('mode') || 'direct'; // direct, incremental, or force
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    if (!amount) {
      return NextResponse.json({ error: 'Amount is required' }, { status: 400 });
    }
    
    const newAmount = parseFloat(amount);
    
    if (isNaN(newAmount)) {
      return NextResponse.json({ error: 'Amount must be a valid number' }, { status: 400 });
    }
    
    console.log(`
⚡⚡⚡ EMERGENCY BALANCE FIX ⚡⚡⚡
User ID: ${userId}
Amount: ${newAmount} (${mode} mode)
⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡⚡
    `);
    
    const result = await executeQuery(async (client) => {
      const userTable = `user_${userId}`;
      
      // First check if table exists and create if it doesn't
      try {
        await client.query(`
          CREATE TABLE IF NOT EXISTS ${userTable} (
            id SERIAL PRIMARY KEY,
            user_id TEXT,
            balance NUMERIC DEFAULT 0,
            username TEXT,
            sdelka_mode TEXT DEFAULT 'win',
            join_date TEXT,
            banned BOOLEAN DEFAULT false,
            verified BOOLEAN DEFAULT false
          )
        `);
        
        // Check if user row exists and create if doesn't
        const rowCheck = await client.query(`SELECT COUNT(*) FROM ${userTable}`);
        
        if (parseInt(rowCheck.rows[0].count) === 0) {
          await client.query(`
            INSERT INTO ${userTable} (user_id, balance) 
            VALUES ($1, $2)
          `, [userId, 0]);
          
          console.log(`[BALANCE-FIX] Created new row in ${userTable}`);
        }
      } catch (tableError) {
        console.error(`[BALANCE-FIX] Error creating/checking table:`, tableError);
        return { error: tableError.message, step: 'table_check' };
      }
      
      // Get current balance for logging
      let currentBalance;
      try {
        const balanceQuery = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
        currentBalance = parseFloat(balanceQuery.rows[0].balance) || 0;
      } catch (balanceError) {
        console.error(`[BALANCE-FIX] Error getting current balance:`, balanceError);
        return { error: balanceError.message, step: 'current_balance' };
      }
      
      // Update the balance based on the mode
      try {
        let updateQuery;
        let newBalance;
        
        if (mode === 'direct') {
          // Set balance to the exact amount provided
          updateQuery = `UPDATE ${userTable} SET balance = $1`;
          await client.query(updateQuery, [newAmount]);
          newBalance = newAmount;
        } else if (mode === 'incremental') {
          // Add the amount to the current balance
          updateQuery = `UPDATE ${userTable} SET balance = balance + $1`;
          await client.query(updateQuery, [newAmount]);
          newBalance = currentBalance + newAmount;
        } else if (mode === 'force') {
          // Force update with direct SQL (no parameters)
          updateQuery = `UPDATE ${userTable} SET balance = ${newAmount}`;
          await client.query(updateQuery);
          newBalance = newAmount;
        }
        
        // Check if update was successful
        const verifyQuery = await client.query(`SELECT balance FROM ${userTable} LIMIT 1`);
        const actualBalance = parseFloat(verifyQuery.rows[0].balance) || 0;
        
        return {
          success: true,
          previousBalance: currentBalance,
          expectedNewBalance: newBalance,
          actualBalance: actualBalance,
          change: actualBalance - currentBalance,
          updateSuccessful: Math.abs(actualBalance - newBalance) < 0.01
        };
      } catch (updateError) {
        console.error(`[BALANCE-FIX] Error updating balance:`, updateError);
        return { error: updateError.message, step: 'update' };
      }
    });
    
    return NextResponse.json({
      success: true,
      userId,
      ...result
    });
    
  } catch (error) {
    console.error('[BALANCE-FIX] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to fix balance',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 