import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

/**
 * API endpoint for getting user data
 * This is the endpoint that all components use to fetch user settings
 * It automatically creates users if they don't exist 
 */
export async function GET(
  request: Request,
  { params }: { params: { userId: string } }
) {
  const userId = params.userId;
  
  if (!userId) {
    return NextResponse.json({ error: "User ID is required" }, { status: 400 });
  }
  
  try {
    const result = await executeQuery(async (client) => {
      // Перевіряємо існування таблиці
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [`user_${userId.toLowerCase()}`]);
      
      // Якщо таблиця не існує, створюємо її
      if (!tableExists.rows[0].exists) {
        await client.query(`
          CREATE TABLE user_${userId} (
            id SERIAL PRIMARY KEY,
            balance NUMERIC DEFAULT 0,
            sdelka_mode TEXT DEFAULT 'off',
            premium BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT NOW()
          )
        `);
        
        // Додаємо перший запис з режимом 'off' за замовчуванням
        await client.query(`
          INSERT INTO user_${userId} (balance, sdelka_mode, premium)
          VALUES (0, 'off', FALSE)
        `);
      }
      
      // Отримуємо дані користувача
      const userDataQuery = await client.query(`
        SELECT * FROM user_${userId}
        WHERE id = (SELECT MIN(id) FROM user_${userId})
        LIMIT 1
      `);
      
      let userData = userDataQuery.rows[0];

      if (!userData) {
        // Якщо записів немає (можливо, таблиця була порожня), створюємо новий
        const insertResult = await client.query(`
          INSERT INTO user_${userId} (balance, sdelka_mode, premium)
          VALUES (0, 'off', FALSE)
          RETURNING *
        `);
        userData = insertResult.rows[0];
      }
      
      // Ensure premium is explicitly returned, defaulting to false if somehow null/undefined
      return {
        ...userData,
        premium: userData.premium === true,
      };
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error(`Error fetching user ${userId}:`, error);
    return NextResponse.json(
      { error: "Database error", details: error instanceof Error ? error.message : "Unknown error" },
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

    // Validate premium if provided
    if (data.premium !== undefined && typeof data.premium !== 'boolean') {
      return NextResponse.json({ error: "Invalid premium value. Must be a boolean." }, { status: 400 });
    }
    
    // Check if the table exists - similar to the GET method
    const checkTableQuery = `
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'user_${userId}'
      );
    `;
    
    const tableExists = await executeQuery(async (client) => {
      const result = await client.query(checkTableQuery);
      return result.rows[0].exists;
    });

    let updatedUserData;

    if (!tableExists) {
      console.log(`⚠️ Table user_${userId} doesn't exist, creating it...`);
      
      // Define and create the user table
      await executeQuery(async (client) => {
        await client.query(`
          CREATE TABLE user_${userId} (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR(255) NOT NULL,
            sdelka_mode VARCHAR(5) DEFAULT 'false',
            balance NUMERIC(15, 2) DEFAULT 0,
            premium BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
        `);
        console.log(`✅ Created table user_${userId}`);
      });
      
      // Insert default data with provided values or defaults
      updatedUserData = await executeQuery(async (client) => {
        const insertQuery = `
          INSERT INTO user_${userId} (user_id, sdelka_mode, balance, premium)
          VALUES ($1, $2, $3, $4)
          RETURNING *;
        `;
        
        const sdelkaMode = data.sdelka_mode || 'false';
        const balance = data.balance !== undefined ? data.balance : 0;
        const premium = typeof data.premium === 'boolean' ? data.premium : false;
        
        const insertResult = await client.query(insertQuery, [userId, sdelkaMode, balance, premium]);
        console.log(`✅ Inserted default data for user_${userId} with sdelka_mode=${sdelkaMode}, balance=${balance}, premium=${premium}`);
        
        const userData = insertResult.rows[0];
        if (userData.balance) {
          userData.balance = Number(userData.balance).toFixed(2);
        }
        userData.premium = userData.premium === true;
        return userData;
      });
      
    } else {
      // If table exists, update the record
      console.log(`ℹ️ Table user_${userId} exists, updating data...`);
      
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

      if (data.premium !== undefined) {
        if (paramIndex > 1) updateQuery += ', ';
        updateQuery += `premium = $${paramIndex}`;
        queryParams.push(data.premium);
        paramIndex++;
      }
      
      // Only execute update if there are fields to update
      if (paramIndex > 1) {
        updateQuery += ` WHERE id = (SELECT MIN(id) FROM user_${userId}) RETURNING *;`;
        
        updatedUserData = await executeQuery(async (client) => {
          const updateResult = await client.query(updateQuery, queryParams);
          if (updateResult.rows.length === 0) {
            console.warn(`⚠️ Update for user_${userId} did not affect any rows.`);
            const currentData = await client.query(`SELECT * FROM user_${userId} WHERE id = (SELECT MIN(id) FROM user_${userId}) LIMIT 1;`);
            return currentData.rows[0];
          }
          console.log(`✅ Updated user_${userId} data:`, updateResult.rows[0]);
          
          const userData = updateResult.rows[0];
          if (userData.balance) {
            userData.balance = Number(userData.balance).toFixed(2);
          }
          userData.premium = userData.premium === true;
          return userData;
        });
      } else {
        updatedUserData = await executeQuery(async (client) => {
            const currentData = await client.query(`SELECT * FROM user_${userId} WHERE id = (SELECT MIN(id) FROM user_${userId}) LIMIT 1;`);
            const userData = currentData.rows[0];
            if (userData && userData.balance) {
                userData.balance = Number(userData.balance).toFixed(2);
            }
            if (userData) {
                userData.premium = userData.premium === true;
            }
            return userData;
        });
      }
    }
    return NextResponse.json(updatedUserData);
    
  } catch (error: any) {
    console.error(`❌ Error processing PUT request for user_${userId}:`, error);
    return NextResponse.json(
      { error: `Failed to update user data: ${error.message}` },
      { status: 500 }
    );
  }
}