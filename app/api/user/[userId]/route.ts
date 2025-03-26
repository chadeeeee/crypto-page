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
      return NextResponse.json(result.rows[0]);
      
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
  try {
    const userId = params.userId;
    
    if (!userId) {
      return NextResponse.json({ error: "Missing userId parameter" }, { status: 400 });
    }
    
    const data = await request.json();
    console.log(`🔧 API: Updating settings for user_${userId}:`, data);
    
    // Validate the sdelka_mode value
    if (data.sdelka_mode !== undefined && data.sdelka_mode !== 'true' && data.sdelka_mode !== 'false') {
      return NextResponse.json({ 
        error: "sdelka_mode must be 'true' or 'false'" 
      }, { status: 400 });
    }
    
    try {
      // Create table if it doesn't exist (same as in GET)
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
      
      // Insert default data if table is empty
      const checkData = await db.query(`SELECT COUNT(*) FROM user_${userId}`);
      
      if (parseInt(checkData.rows[0].count) === 0) {
        await db.query(`
          INSERT INTO user_${userId} (user_id, sdelka_mode, balance)
          VALUES ($1, $2, 1000)
        `, [userId, data.sdelka_mode || 'false']);
      } else {
        // Update the existing record
        const setClause = [];
        const values = [];
        let valueIndex = 1;
        
        if (data.sdelka_mode !== undefined) {
          setClause.push(`sdelka_mode = $${valueIndex}`);
          values.push(data.sdelka_mode);
          valueIndex++;
        }
        
        if (setClause.length > 0) {
          setClause.push(`last_updated = CURRENT_TIMESTAMP`);
          
          const query = `
            UPDATE user_${userId}
            SET ${setClause.join(', ')}
            WHERE id = (SELECT MIN(id) FROM user_${userId})
          `;
          
          await db.query(query, values);
        }
      }
      
      // Return the updated user data
      const result = await db.query(`SELECT * FROM user_${userId} LIMIT 1`);
      
      if (result.rows.length === 0) {
        console.log(`❌ API: No data found for user_${userId} after update`);
        return NextResponse.json({ 
          sdelka_mode: data.sdelka_mode || 'false',
          balance: 1000,
          updated: true
        });
      }
      
      console.log(`✅ API: Successfully updated user_${userId}:`, result.rows[0]);
      return NextResponse.json({
        ...result.rows[0],
        updated: true
      });
      
    } catch (dbError: any) {
      console.error(`❌ API: Database error for user_${userId}:`, dbError);
      
      return NextResponse.json({ 
        sdelka_mode: data.sdelka_mode || 'false',
        error: dbError.message,
        updated: false
      }, { status: 500 });
    }
  } catch (error: any) {
    console.error('❌ API: General error in user/[userId] PUT route:', error);
    return NextResponse.json(
      { 
        error: error.message,
        updated: false
      },
      { status: 500 }
    );
  }
} 