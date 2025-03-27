import { NextResponse } from "next/server";
import { Pool } from 'pg';
const db = require("../../../lib/db");

// Додайте ініціалізацію pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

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
    // Додаємо логування для цього запиту
    console.log("🔄 POST request to /api/balance");
    const body = await request.json();
    console.log("📝 Request body:", body);
    
    console.log(`
======== INCOMING BALANCE UPDATE REQUEST ========
Timestamp: ${new Date().toISOString()}
Method: POST
URL: /api/balance
Headers: ${JSON.stringify(request.headers)}
Body: ${JSON.stringify(body)}
==============================================
`);
    
    const { user_id, amount, operation } = body;
    
    if (!user_id || amount === undefined) {
      console.error("❌ Missing required fields: user_id or amount");
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    
    // Використовуємо db замість pool
    const userTable = `user_${user_id}`;
      
    // Перевіряємо наявність таблиці
    const tableExistsQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = $1
      )
    `;
    
    const tableExists = await db.query(tableExistsQuery, [userTable.toLowerCase()]);
    
    if (!tableExists.rows[0].exists) {
      console.error(`❌ Table ${userTable} does not exist`);
      return NextResponse.json({ error: "User table not found" }, { status: 404 });
    }
    
    // Отримуємо поточний баланс
    const balanceResult = await db.query(`SELECT balance FROM ${userTable} LIMIT 1`);
    const currentBalance = parseFloat(balanceResult.rows[0].balance) || 0;
    const newBalance = currentBalance + parseFloat(amount);
    
    console.log(`
========= BALANCE UPDATE API =========
User ID: ${user_id}
Table: ${userTable}
Current Balance: ${currentBalance}
Amount to Add: ${amount}
New Balance: ${newBalance}
Operation: ${operation || 'update'}
==============================
      `);
      
    // Оновлюємо баланс
    console.log(`
======== EXECUTING BALANCE UPDATE ========
UPDATE ${userTable} SET balance = ${newBalance}
Previous balance: ${currentBalance}
Amount to add: ${amount}
New balance: ${newBalance}
========================================
`);

    await db.query(`UPDATE ${userTable} SET balance = $1`, [newBalance]);
    
    return NextResponse.json({
      success: true,
      previousBalance: currentBalance,
      newBalance: newBalance,
      operation: operation
    });
  } catch (error: any) {
    console.error("❌ Database error:", error);
    console.error("❌ Error stack:", error.stack);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
