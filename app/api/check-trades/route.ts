import { NextResponse } from "next/server";
import { processExpiredTrades } from "@/lib/trade-expiry-handler";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");
    
    if (!userId) {
      return NextResponse.json(
        { error: "User ID is required" },
        { status: 400 }
      );
    }
    
    console.log(`[CHECK-TRADES] Starting trade check for user ${userId}`);
    
    const processedCount = await processExpiredTrades(userId);
    
    console.log(`[CHECK-TRADES] Processed ${processedCount} trades for user ${userId}`);
    
    return NextResponse.json({
      processedCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[CHECK-TRADES] Error:", error);
    return NextResponse.json(
      {
        error: "Failed to check trades",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
} 