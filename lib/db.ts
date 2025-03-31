import { Pool } from 'pg';

const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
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