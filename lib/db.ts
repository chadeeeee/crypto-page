import { Pool } from 'pg';

// Create a single pool instance that can be reused across the application
const pool = new Pool({
  user: process.env.DB_USER || "btsetrade",
  password: process.env.DB_PASSWORD || "btsetrade",
  host: process.env.DB_HOST || "78.27.236.56",
  port: parseInt(process.env.DB_PORT || "5433"),
  database: process.env.DB_NAME || "btsetrade",
  ssl: process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : false
});

// Test the connection on startup
pool.query('SELECT 1')
  .then(() => console.log('Database pool initialized successfully'))
  .catch(err => console.error('!!! Database pool initialization failed:', err));

export default pool;

// Експортуємо функцію для виконання запитів
export async function executeQuery(query: string, params: any[] = []) {
  const client = await pool.connect();
  try {
    const result = await client.query(query, params);
    return result;
  } finally {
    client.release();
  }
} 