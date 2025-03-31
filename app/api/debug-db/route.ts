import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

// Create a direct pool connection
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
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }
  
  const tableName = `user_${userId}`;
  let client;
  
  try {
    client = await pool.connect();
    
    // Check if table exists
    const tableCheck = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = $1
      )
    `, [tableName.toLowerCase()]);
    
    const tableExists = tableCheck.rows[0].exists;
    
    if (!tableExists) {
      return NextResponse.json({
        status: "error",
        message: `Table ${tableName} does not exist`
      });
    }
    
    // Check table structure
    const columnsQuery = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = $1
    `, [tableName.toLowerCase()]);
    
    // Get table data
    const dataQuery = await client.query(`SELECT * FROM "${tableName}" LIMIT 5`);
    
    return NextResponse.json({
      status: "success",
      table: tableName,
      structure: columnsQuery.rows,
      data: dataQuery.rows
    });
    
  } catch (error: any) {
    return NextResponse.json({
      status: "error",
      message: error.message,
      stack: error.stack
    }, { status: 500 });
  } finally {
    if (client) client.release();
  }
} 