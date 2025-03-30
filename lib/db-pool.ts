import { Pool } from 'pg';
import pgPromise from 'pg-promise';

// Configuration
const DB_CONFIG = {
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
};

// Define connection pool options
const POOL_CONFIG = {
  max: 10, // Reduce max from 20 to 10
  idleTimeoutMillis: 10000, // Reduce idle timeout to 10 seconds
  connectionTimeoutMillis: 2000,
  allowExitOnIdle: true, // Allow pool to clean up clients
};

// Create pg-promise instance with a custom connect function
// that uses the shared connection pool
const pgp = pgPromise({
  capSQL: true,
  connect: (client, dc, useCount) => {
    if (useCount === 0) {
      console.log('Connected to database:', client.connectionParameters.database);
    }
  },
  disconnect: (client, dc) => {
    console.log('Disconnecting from database');
  }
});

// Create a shared Pool instance with connection limits
export const pool = new Pool({
  ...DB_CONFIG,
  ...POOL_CONFIG
});

// Log all connection events
pool.on('connect', (client) => {
  console.log('New client connected to the pool');
});

pool.on('remove', (client) => {
  console.log('Client removed from the pool');
});

pool.on('error', (err, client) => {
  console.error('Unexpected error on idle client', err);
});

// Create pgp database with external connection pool
const pg = require('pg');
// This connects pgPromise to use the same connection pool as node-postgres
export const db = pgp({
  ...DB_CONFIG,
  max: POOL_CONFIG.max
});

// Helper function to properly execute a query and release the client
export async function executeQuery(queryFn: (client: any) => Promise<any>) {
  const client = await pool.connect();
  try {
    return await queryFn(client);
  } finally {
    // Ensure client is released back to the pool
    client.release();
    console.log('Client released back to the pool');
  }
}

// Function to clean up connections when shutting down
export async function closeConnections() {
  console.log('Closing all database connections...');
  await pgp.end();
  await pool.end();
  console.log('All database connections closed');
}

// Add this function to your existing db-pool.ts file

export function logPoolStats(routeName: string) {
  try {
    console.log(`
    📊 DB POOL STATS - ${routeName}
    Total connections: ${pool.totalCount}
    Idle connections: ${pool.idleCount}
    Waiting clients: ${pool.waitingCount}
    `);
  } catch (error) {
    console.error('Error logging pool stats:', error);
  }
} 