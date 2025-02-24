import { Pool } from "pg";

export const db = new Pool({
  user: "postgres",
  host: "78.27.236.56",
  database: "postgres",
  password: "postgres",
  port: 5432,
});