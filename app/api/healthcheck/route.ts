import { NextResponse } from "next/server";
import { pool, executeQuery } from "@/lib/db-pool";

export async function GET() {
  try {
    // Get pool statistics
    const poolStatus = {
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
    };
    
    // Run a simple query to test connection
    const result = await executeQuery(async (client) => {
      return await client.query('SELECT NOW() as time');
    });
    
    return NextResponse.json({
      status: "ok",
      time: result.rows[0].time,
      pool: poolStatus
    });
  } catch (error) {
    console.error("Healthcheck failed:", error);
    return NextResponse.json({
      status: "error",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500 });
  }
} 