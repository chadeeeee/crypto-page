const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || '78.27.236.56',
  port: process.env.DB_PORT ? parseInt(process.env.DB_PORT) : 5433,
  user: process.env.DB_USER || 'btsetrade',
  password: process.env.DB_PASSWORD || 'btsetrade',
  database: process.env.DB_NAME || 'btsetrade',
});

export default {
  query: (text, params) => pool.query(text, params),
};