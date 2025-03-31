// src/app/api/trade-volume/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

// Create a direct pool connection to avoid import issues
const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('user_id');

  if (!userId) {
    console.error('No user_id provided in the request.');
    return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
  }

  const tableName = `user_${userId}`;
  let client;

  try {
    // Get a client from the pool
    client = await pool.connect();
    
    // Execute the query directly
    const queryText = `SELECT trade_volume FROM "${tableName}" LIMIT 1;`;
    console.log(`Executing query: ${queryText}`);
    const result = await client.query(queryText);

    let tradeVolume: number | string = 0;
    if (result.rows.length > 0) {
      const volume = result.rows[0].trade_volume;
      tradeVolume = volume === null ? 0 : Number(volume);
    } else {
      console.warn(`No data found for table ${tableName}. Returning 0 trade volume.`);
      tradeVolume = 0;
    }

    return NextResponse.json({ trade_volume: tradeVolume });

  } catch (error: any) {
    console.error(`Database error fetching trade volume for ${tableName}:`, error);
    if (error.code === '42P01') { // PostgreSQL error code for undefined_table
      console.warn(`Table ${tableName} not found. Returning 0 trade volume.`);
      return NextResponse.json({ trade_volume: 0 });
    }
    return NextResponse.json({ error: 'Failed to fetch trade volume', details: error.message }, { status: 500 });
  } finally {
    if (client) {
      client.release(); // Important: release the client back to the pool
    }
  }
}