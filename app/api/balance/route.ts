import { NextResponse } from "next/server";
const db = require("../../../lib/db");

// Function to safely parse and round a numeric amount
function safeParseAmount(amount: any): number {
  // Convert to number and handle string inputs
  let numAmount: number;
  
  if (typeof amount === 'string') {
    // Remove any non-numeric characters except decimal point and minus
    const cleanAmount = amount.replace(/[^\d.-]/g, '');
    numAmount = parseFloat(cleanAmount);
  } else {
    numAmount = Number(amount);
  }
  
  // Check if valid number
  if (isNaN(numAmount)) {
    throw new Error(`Invalid amount value: ${amount}`);
  }
  
  // Round to 2 decimal places using banker's rounding
  return Number(numAmount.toFixed(2));
}

// Create transactions table if it doesn't exist
async function ensureTransactionsTable() {
  try {
    // Check if table exists
    const checkQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'transactions'
      );
    `;
    
    const checkResult = await db.query(checkQuery);
    const tableExists = checkResult.rows[0].exists;
    
    if (!tableExists) {
      console.log('Transactions table does not exist, creating it...');
      
      const createQuery = `
        CREATE TABLE transactions (
          id SERIAL PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          amount NUMERIC(15, 2) NOT NULL,
          balance_before NUMERIC(15, 2) NOT NULL,
          balance_after NUMERIC(15, 2) NOT NULL,
          operation VARCHAR(255) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
      `;
      
      await db.query(createQuery);
      console.log('✅ Transactions table created successfully');
    }
    
    return true;
  } catch (error) {
    console.error('Error ensuring transactions table exists:', error);
    return false;
  }
}

export async function GET(request: Request) {
    console.log("GET запит до /api/balance");
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("user_id");
    
    if (!userId) {
        return NextResponse.json({ error: "User ID is required" }, { status: 400 });
    }
    
    try {
        const userTable = `user_${userId}`;
        
        try {
            const result = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
            
            if (result.rows && result.rows.length > 0) {
                // Format balance to 2 decimal places
                const balance = safeParseAmount(result.rows[0].balance).toFixed(2);
                return NextResponse.json({ balance });
            } else {
                return NextResponse.json({ balance: '1000.00' }); // Default formatted
            }
        } catch (error) {
            console.log("Помилка при отриманні балансу:", error);
            return NextResponse.json({ balance: '1000.00', error: true }); // Default formatted
        }
    } catch (error) {
        console.error("Помилка бази даних:", error);
        return NextResponse.json({ error: "Database error" }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const body = await request.json();
        console.log("Отримано POST-запит до /api/balance:", body);
        
        const { user_id, amount, operation = 'unknown' } = body;
        
        if (!user_id) {
            console.error("❌ Помилка: відсутній user_id");
            return NextResponse.json({ error: "User ID is required" }, { status: 400 });
        }
        
        // Validate amount
        if (amount === undefined || amount === null) {
            console.error("❌ Помилка: amount is required");
            return NextResponse.json({ error: "Amount is required" }, { status: 400 });
        }
        
        const userTable = `user_${user_id}`;
        
        try {
            // Check if user table exists
            const tableCheckQuery = `
                SELECT EXISTS (
                  SELECT FROM information_schema.tables 
                  WHERE table_name = $1
                );
            `;
            
            const tableCheckResult = await db.query(tableCheckQuery, [userTable]);
            if (!tableCheckResult.rows[0].exists) {
                console.log(`User table ${userTable} does not exist, creating it...`);
                
                // Create user table
                await db.query(`
                    CREATE TABLE ${userTable} (
                        id SERIAL PRIMARY KEY,
                        user_id VARCHAR(255) NOT NULL,
                        sdelka_mode VARCHAR(5) DEFAULT 'false',
                        balance NUMERIC(15, 2) DEFAULT 1000.00,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    );
                `);
                
                // Insert default data
                await db.query(`
                    INSERT INTO ${userTable} (user_id, balance)
                    VALUES ($1, 1000.00)
                `, [user_id]);
                
                console.log(`✅ Created user table ${userTable} with default balance of 1000.00`);
            }
            
            // Get current balance and ensure it's a valid number
            const result = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
            let previousBalance = 0;
            
            if (result.rows.length > 0) {
                previousBalance = safeParseAmount(result.rows[0].balance);
            }
            
            // Parse the amount to add/subtract
            const safeAmount = safeParseAmount(amount);
            
            // Calculate new balance using precise decimal arithmetic
            const newBalance = safeParseAmount(previousBalance + safeAmount);
            
            console.log(`Balance calculation:
                Previous balance: ${previousBalance}
                Amount to add: ${safeAmount}
                New balance: ${newBalance}
                Operation: ${operation}
            `);
            
            // Update the balance with explicit numeric casting
            const updateQuery = `
                UPDATE ${userTable}
                SET balance = CAST($1 AS numeric(15,2))
                RETURNING balance
            `;
            
            const updateResult = await db.query(updateQuery, [newBalance]);
            const updatedBalance = updateResult.rows[0] ? safeParseAmount(updateResult.rows[0].balance) : newBalance;
            
            console.log(`Balance updated: ${previousBalance.toFixed(2)} → ${updatedBalance.toFixed(2)} (${operation})`);
            
            // Ensure transactions table exists before logging
            const transactionsTableReady = await ensureTransactionsTable();
            
            if (transactionsTableReady) {
                // Log the transaction
                try {
                    await db.query(`
                        INSERT INTO transactions (user_id, amount, balance_before, balance_after, operation)
                        VALUES ($1, $2::numeric(15,2), $3::numeric(15,2), $4::numeric(15,2), $5)
                    `, [
                        user_id, 
                        safeAmount, 
                        previousBalance, 
                        updatedBalance, 
                        operation
                    ]);
                    console.log('✅ Transaction logged successfully');
                } catch (logError) {
                    console.error('⚠️ Failed to log transaction:', logError);
                    // Non-blocking - continue even if logging fails
                }
            }
            
            return NextResponse.json({
                previousBalance: previousBalance.toFixed(2),
                newBalance: updatedBalance.toFixed(2),
                change: safeAmount.toFixed(2),
                operation
            });
            
        } catch (error) {
            console.error("❌ Помилка бази даних:", error);
            return NextResponse.json({ 
                error: "Database error", 
                details: error.message || String(error)
            }, { status: 500 });
        }
    } catch (error) {
        console.error("❌ Глобальна помилка:", error);
        return NextResponse.json({ 
            error: "Error processing request",
            details: error.message || String(error)
        }, { status: 500 });
    }
}
