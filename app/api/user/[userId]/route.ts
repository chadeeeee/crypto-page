import { NextResponse } from "next/server";
import db from '@/lib/db';

/**
 * API endpoint for getting user data
 * This is the endpoint that all components use to fetch user settings
 * It automatically creates users if they don't exist 
 */
export async function GET(
  request: Request,
  { params }: { params: { userId: string } }
) {
  try {
    const userId = params.userId;
    
    if (!userId) {
      return NextResponse.json({ error: "Missing userId parameter" }, { status: 400 });
    }

    console.log(`🔍 API: Fetching data for user_${userId}`);

    // First check if user table exists
    try {
      // Try to create the user table if it doesn't exist
      await db.query(`
        CREATE TABLE IF NOT EXISTS user_${userId} (
          id SERIAL PRIMARY KEY,
          user_id TEXT,
          sdelka_mode TEXT DEFAULT 'false',
          balance NUMERIC DEFAULT 1000,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      
      console.log(`✅ API: Created or verified user_${userId} table exists`);

      // Insert default data if the table is empty
      const checkData = await db.query(`SELECT COUNT(*) FROM user_${userId}`);
      
      if (parseInt(checkData.rows[0].count) === 0) {
        console.log(`✨ API: Initializing user_${userId} with default data`);
        
        await db.query(`
          INSERT INTO user_${userId} (user_id, sdelka_mode, balance)
          VALUES ($1, 'false', 1000)
        `, [userId]);
      }
      
      // Get the user data
      const result = await db.query(`SELECT * FROM user_${userId} LIMIT 1`);
      
      if (result.rows.length === 0) {
        console.log(`❌ API: No data found for user_${userId} after creation`);
        return NextResponse.json({ 
          sdelka_mode: "false",
          balance: 1000
        });
      }
      
      console.log(`✅ API: Successfully fetched data for user_${userId}:`, result.rows[0]);
      // If we have user data, return it
      if (result.rows.length > 0) {
        const userData = result.rows[0];
        // Ensure balance is always formatted to 2 decimal places
        if (userData.balance) {
          userData.balance = Number(userData.balance).toFixed(2);
        }
        return NextResponse.json(userData);
      }
      
      // If we don't have data yet, return default values
      console.log(`✅ No data found for user_${userId}, returning default values`);
      return NextResponse.json({
        id: null,
        user_id: userId,
        sdelka_mode: 'false',
        balance: '1000.00', // Default value formatted with 2 decimal places
        created_at: new Date().toISOString(),
        last_updated: new Date().toISOString()
      });
      
    } catch (dbError: any) {
      console.error(`❌ API: Database error for user_${userId}:`, dbError);
      
      // Provide default values as fallback
      return NextResponse.json({ 
        sdelka_mode: "false",
        balance: 1000,
        error: dbError.message
      });
    }
  } catch (error: any) {
    console.error('❌ API: General error in user/[userId] route:', error);
    return NextResponse.json(
      { 
        sdelka_mode: "false",
        balance: 1000,
        error: error.message
      },
      { status: 500 }
    );
  }
}

/**
 * Update user settings
 */
export async function PUT(
  request: Request,
  { params }: { params: { userId: string } }
) {
  const userId = params.userId;
  
  // Validate userId
  if (!userId) {
    return NextResponse.json({ error: "Missing userId parameter" }, { status: 400 });
  }
  
  console.log(`⚙️ PUT API: Processing update for user_${userId}`);
  
  try {
    // Parse request body
    const data = await request.json();
    console.log(`📄 Received data:`, data);
    
    // Validate sdelka_mode value
    if (data.sdelka_mode !== undefined && data.sdelka_mode !== 'true' && data.sdelka_mode !== 'false' && data.sdelka_mode !== 'win') {
      return NextResponse.json({ error: "Invalid sdelka_mode value. Must be 'true', 'false', or 'win'" }, { status: 400 });
    }
    
    // Validate balance if provided
    if (data.balance !== undefined) {
      // Convert to number, validate and format to 2 decimal places
      const numBalance = Number(data.balance);
      if (isNaN(numBalance)) {
        return NextResponse.json({ error: "Invalid balance value" }, { status: 400 });
      }
      // Round to 2 decimal places
      data.balance = Math.round(numBalance * 100) / 100;
    }
    
    // Check if the table exists - similar to the GET method
    const checkTableQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'user_${userId}'
      );
    `;
    
    const checkResult = await db.query(checkTableQuery);
    const tableExists = checkResult.rows[0].exists;

    if (!tableExists) {
      console.log(`⚠️ Table user_${userId} doesn't exist, creating it...`);
      
      // Define and create the user table
      const createTableQuery = `
        CREATE TABLE user_${userId} (
          id SERIAL PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          sdelka_mode VARCHAR(5) DEFAULT 'false',
          balance NUMERIC(15, 2) DEFAULT 1000.00,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
      `;
      
      await db.query(createTableQuery);
      console.log(`✅ Created table user_${userId}`);
      
      // Insert default data with provided sdelka_mode
      const insertQuery = `
        INSERT INTO user_${userId} (user_id, sdelka_mode, balance)
        VALUES ($1, $2, $3)
        RETURNING *;
      `;
      
      const sdelkaMode = data.sdelka_mode || 'false';
      const balance = data.balance !== undefined ? data.balance : 1000.00;
      
      const insertResult = await db.query(insertQuery, [userId, sdelkaMode, balance]);
      console.log(`✅ Inserted default data for user_${userId} with sdelka_mode=${sdelkaMode} and balance=${balance}`);
      
      // Format the balance to 2 decimal places in the response
      const userData = insertResult.rows[0];
      if (userData.balance) {
        userData.balance = Number(userData.balance).toFixed(2);
      }
      
      return NextResponse.json(userData);
    } else {
      // If table exists, update the record
      console.log(`ℹ️ Table user_${userId} exists, updating data...`);
      
      // Construct the update query dynamically based on provided fields
      let updateQuery = `UPDATE user_${userId} SET `;
      const queryParams = [];
      let paramIndex = 1;
      
      if (data.sdelka_mode !== undefined) {
        updateQuery += `sdelka_mode = $${paramIndex}`;
        queryParams.push(data.sdelka_mode);
        paramIndex++;
      }
      
      if (data.balance !== undefined) {
        if (paramIndex > 1) updateQuery += ', ';
        updateQuery += `balance = $${paramIndex}`;
        queryParams.push(data.balance);
        paramIndex++;
      }
      
      updateQuery += ` RETURNING *;`;
      
      // Execute update if we have parameters to update
      if (queryParams.length > 0) {
        const updateResult = await db.query(updateQuery, queryParams);
        console.log(`✅ Updated user_${userId} data:`, updateResult.rows[0]);
        
        // Format the balance to 2 decimal places in the response
        const userData = updateResult.rows[0];
        if (userData.balance) {
          userData.balance = Number(userData.balance).toFixed(2);
        }
        
        return NextResponse.json(userData);
      } else {
        // If no fields to update, just fetch and return current data
        const selectQuery = `SELECT * FROM user_${userId} LIMIT 1;`;
        const selectResult = await db.query(selectQuery);
        
        // Format the balance to 2 decimal places in the response
        const userData = selectResult.rows[0];
        if (userData.balance) {
          userData.balance = Number(userData.balance).toFixed(2);
        }
        
        return NextResponse.json(userData);
      }
    }
    
  } catch (error: any) {
    console.error(`❌ Error processing PUT request for user_${userId}:`, error);
    return NextResponse.json(
      { error: `Failed to update user data: ${error.message}` },
      { status: 500 }
    );
  }
} 