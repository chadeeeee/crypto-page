import { NextResponse } from "next/server";
const db = require("../../../lib/db");

export async function GET(request: Request) {
  console.log("GET запит до /api/user-balance");
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId");
  
  console.log("UserId з запиту:", userId);
  
  if (!userId) {
    return NextResponse.json({ error: "User ID is required" }, { status: 400 });
  }
  
  try {
    const userTable = `user_${userId}`;
    console.log("Виконання SQL запиту:", `SELECT balance FROM ${userTable} LIMIT 1`);
    
    const result = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
    console.log("Результат запиту:", result);
    
    if (result.rows && result.rows.length > 0) {
      console.log("Знайдено баланс:", result.rows[0].balance);
      return NextResponse.json({ balance: result.rows[0].balance });
    } else {
      console.log("Користувача не знайдено");
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
  } catch (error) {
    console.error("Помилка бази даних:", error);
    return NextResponse.json({ 
      error: "Database error", 
      details: error.message 
    }, { status: 500 });
  }
}

export async function POST(request: Request) {
  console.log("========= USDT BALANCE UPDATE (from Trade Close/Open) =========");
  
  try {
    const body = await request.json();
    console.log("Request body:", body);
    
    const { userId, amount, operation, trade_details } = body;
    
    if (!userId || amount === undefined) {
      console.error("[API Error] User ID and amount are required");
      return NextResponse.json({ error: "User ID and amount are required" }, { status: 400 });
    }

    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount)) {
      console.error("[API Error] Invalid amount provided:", amount);
      return NextResponse.json({ error: "Invalid amount provided" }, { status: 400 });
    }
    
    // Target the specific balances table and USDT column
    const balancesTable = `balances_${userId}`;
    const targetColumn = 'usdt'; // Explicitly target USDT column
    
    // Check if table exists
    try {
        await db.query(`SELECT 1 FROM ${balancesTable} LIMIT 1`);
        console.log(`[DB] Balances table '${balancesTable}' exists.`);
    } catch (tableError: any) {
        if (tableError.code === '42P01') { // Code for undefined table
            console.warn(`[DB Warn] Balances table '${balancesTable}' not found. Returning 404.`);
            return NextResponse.json({ error: `Balances table for user ${userId} not found.` }, { status: 404 });
        } else {
            console.error(`[DB Error] Error checking balances table '${balancesTable}':`, tableError);
            throw tableError; // Re-throw other DB errors
        }
    }

    // Get current USDT balance
    console.log(`[DB] Getting current ${targetColumn} balance from ${balancesTable}`);
    const result = await db.query(`SELECT ${targetColumn} FROM ${balancesTable} LIMIT 1`);
    
    if (result.rows && result.rows.length > 0) {
      // Ensure the column exists and handle potential null/undefined values
      const currentUsdtBalance = parseFloat(result.rows[0][targetColumn] || '0');
      if (isNaN(currentUsdtBalance)) {
          console.error(`[API Error] Failed to parse current USDT balance from DB for ${userId}. Value:`, result.rows[0][targetColumn]);
          return NextResponse.json({ error: `Invalid current balance found for ${targetColumn}.` }, { status: 500 });
      }
      
      // Calculate new balance
      let newUsdtBalance: number;
      if (operation === 'trade_close') {
        // Per user request: divide the final balance by 2 after adding stake+profit
        newUsdtBalance = (currentUsdtBalance + numericAmount) / 2;
        console.log(`[Balance Calculation] Operation is 'trade_close'. Applying division by 2.`);
        console.log(`[Balance Calculation] (${currentUsdtBalance} + ${numericAmount}) / 2 = ${newUsdtBalance}`);
      } else {
        newUsdtBalance = currentUsdtBalance + numericAmount;
        console.log(`[Balance Calculation] Operation is '${operation}'. Standard addition.`);
        console.log(`[Balance Calculation] ${currentUsdtBalance} + ${numericAmount} = ${newUsdtBalance}`);
      }

      // Ensure balance doesn't go below zero
      if (newUsdtBalance < 0) {
          console.warn(`[API Warn] Calculated balance ${newUsdtBalance} is negative. Setting to 0.`);
          newUsdtBalance = 0;
      }
      
      console.log(`
=== USDT BALANCE UPDATE ===
User ID: ${userId}
Table: ${balancesTable}
Column: ${targetColumn}
Current balance: ${currentUsdtBalance.toFixed(8)}
Amount to add/subtract: ${numericAmount.toFixed(8)} (${operation || 'N/A'})
Final calculated balance: ${newUsdtBalance.toFixed(8)} // Changed log message
${trade_details ? `Trade details: ${JSON.stringify(trade_details, null, 2)}` : ''}
===========================
      `);
      
      // Update user's USDT balance
      console.log(`[DB] Updating ${targetColumn} to ${newUsdtBalance} in ${balancesTable}`);
      // Use parameterized query to prevent SQL injection
      await db.query(`UPDATE ${balancesTable} SET ${targetColumn} = $1`, [newUsdtBalance]); // Use the calculated newUsdtBalance
      console.log(`[DB] ${targetColumn} balance updated successfully for ${userId}.`);
      
      // Log the transaction to balance_history (optional, keep if needed)
      if (operation && (operation.startsWith('trade_') || operation === 'deposit' || operation === 'withdraw')) { // Log relevant operations
        try {
          await db.query(`
            INSERT INTO balance_history (user_id, operation, currency, amount, balance_before, balance_after, details)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
          `, [userId, operation, targetColumn.toUpperCase(), numericAmount, currentUsdtBalance, newUsdtBalance, JSON.stringify(trade_details || {})]);
          console.log(`[DB] Balance history logged for operation: ${operation}`);
        } catch (logError) {
          console.error(`[DB Error] Failed to log balance history for ${userId}:`, logError);
          // Don't fail the whole request if logging fails, but log the error
        }
      }
      
      // Return the updated USDT balance
      return NextResponse.json({ success: true, newBalance: newUsdtBalance });
      
    } else {
      // This case should ideally be caught by the table check above, but keep as fallback
      console.error(`[API Error] No row found in ${balancesTable} for user ${userId}, though table exists.`);
      return NextResponse.json({ error: "User balance record not found" }, { status: 404 });
    }
  } catch (error: any) {
    console.error("[API Error] Database error during balance update:", error);
    return NextResponse.json({ 
      success: false,
      error: "Database error", 
      details: error.message 
    }, { status: 500 });
  }
}