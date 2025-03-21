import { Pool } from 'pg';

// This file should only be imported in server components or API routes
export const pool = new Pool({
  user: "btsetrade",
  password: "btsetrade",
  host: "78.27.236.56",
  port: 5433,
  database: "btsetrade",
}); 