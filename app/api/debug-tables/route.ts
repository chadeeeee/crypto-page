import { NextResponse } from 'next/server';
import pool from '@/lib/db';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const userId = url.searchParams.get('userId') || 'default';
    const tableName = `stat_${userId}`;
    
    console.log(`Debugging table structure for ${tableName}`);
    
    // 1. Перевіряємо існування таблиці
    const tableExists = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = $1
      )
    `, [tableName.toLowerCase()]);
    
    const exists = tableExists.rows[0].exists;
    
    if (!exists) {
      return NextResponse.json({
        status: 'error',
        message: `Table ${tableName} does not exist`
      });
    }
    
    // 2. Отримуємо структуру таблиці
    const columns = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = $1
    `, [tableName.toLowerCase()]);
    
    // 3. Отримуємо перший запис
    const firstRecord = await pool.query(`
      SELECT * FROM ${tableName} LIMIT 1
    `);
    
    return NextResponse.json({
      status: 'success',
      tableName,
      structure: columns.rows,
      sample: firstRecord.rows[0] || null
    });
  } catch (error) {
    console.error('Error debugging tables:', error);
    return NextResponse.json({
      status: 'error',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
} 