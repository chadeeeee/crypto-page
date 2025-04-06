import { NextResponse } from 'next/server';
import { executeQuery } from '@/lib/db-pool';

export async function GET(request: Request) {
  try {
    console.log(`[DEBUG] Starting user tables debug scan`);
    
    const result = await executeQuery(async (client) => {
      // Get all user tables
      const tablesQuery = await client.query(`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_name LIKE 'user_%'
      `);
      
      const userTables = tablesQuery.rows.map(row => row.table_name);
      console.log(`[DEBUG] Found ${userTables.length} user tables: ${userTables.join(', ')}`);
      
      const tableDetails = [];
      
      // For each table, get the balance column and first row
      for (const tableName of userTables) {
        try {
          // Get table structure
          const columnsQuery = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = $1
          `, [tableName]);
          
          const hasBalanceColumn = columnsQuery.rows.some(row => row.column_name === 'balance');
          
          // Get first row if balance column exists
          let firstRow = null;
          if (hasBalanceColumn) {
            const rowQuery = await client.query(`
              SELECT * FROM ${tableName} LIMIT 1
            `);
            
            if (rowQuery.rows.length > 0) {
              firstRow = rowQuery.rows[0];
            }
          }
          
          tableDetails.push({
            tableName,
            columnCount: columnsQuery.rows.length,
            columns: columnsQuery.rows.map(r => ({ name: r.column_name, type: r.data_type })),
            hasBalanceColumn,
            firstRowBalance: firstRow ? firstRow.balance : null,
            firstRowId: firstRow ? firstRow.id : null
          });
          
        } catch (tableError) {
          console.error(`[DEBUG] Error getting details for ${tableName}:`, tableError);
          tableDetails.push({
            tableName,
            error: tableError.message
          });
        }
      }
      
      return {
        tableCount: userTables.length,
        tables: tableDetails
      };
    });
    
    return NextResponse.json(result);
  } catch (error) {
    console.error('[DEBUG] Error scanning user tables:', error);
    return NextResponse.json({ 
      error: 'Failed to scan user tables', 
      details: error instanceof Error ? error.message : 'Unknown error' 
    }, { status: 500 });
  }
} 