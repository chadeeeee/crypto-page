import { NextResponse } from "next/server";
import { processExpiredTrades } from "@/lib/trade-expiry-handler";

// Mark the route as dynamic
export const dynamic = 'force-dynamic';

// Трекер активних перевірок (по userId)
const activeChecks = new Set<string>();

export async function GET(request: Request) {
  let userId: string | null = null; // Define userId outside try
  try {
    const { searchParams } = new URL(request.url);
    userId = searchParams.get("userId"); // Assign userId
    const forceCheck = searchParams.get("forceCheck") === "true";
    
    if (!userId) {
      return NextResponse.json(
        { error: "User ID is required" },
        { status: 400 }
      );
    }
    
    console.log(`
========== CHECK TRADES REQUEST ==========
User ID: ${userId}
Force Check: ${forceCheck ? 'YES' : 'NO'}
Request Time: ${new Date().toLocaleTimeString()}
=========================================
    `);
    
    // Перевіряємо, чи не виконується вже перевірка для цього користувача
    if (activeChecks.has(userId) && !forceCheck) {
      console.log(`[CHECK-TRADES] ⚠️ Skipping trade check for user ${userId} - already in progress`);
      return NextResponse.json({
        processedCount: 0,
        skipped: true,
        message: "Trade check already in progress for this user",
        timestamp: new Date().toISOString(),
      });
    }
    
    // Додаємо користувача до активних перевірок
    activeChecks.add(userId);
    
    console.log(`[CHECK-TRADES] 🔄 Starting trade check for user ${userId}${forceCheck ? ' (FORCED)' : ''}`);
    
    try {
      const processedCount = await processExpiredTrades(userId);
      console.log(`[CHECK-TRADES] ✅ Processed ${processedCount} trades for user ${userId}`);
      
      if (processedCount > 0) {
        console.log(`[CHECK-TRADES] 📊 Successfully processed ${processedCount} expired trades. User balance should be updated.`);
      } else {
        console.log(`[CHECK-TRADES] ℹ️ No expired trades were processed. Either there were no expired trades, or they were already processed.`);
      }
      
      return NextResponse.json({
        processedCount,
        timestamp: new Date().toISOString(),
      });
    } finally {
      // Незалежно від результату, видаляємо користувача з активних перевірок
      activeChecks.delete(userId);
      console.log(`[CHECK-TRADES] 🏁 Finished trade check for user ${userId}. Removed from active checks.`);
    }
  } catch (error) {
    console.error("[CHECK-TRADES] ❌ Error:", error);
    
    // Переконуємося, що користувач видалений з активних перевірок навіть у випадку помилки
    if (userId) {
      activeChecks.delete(userId);
      console.log(`[CHECK-TRADES] ⚠️ Removed user ${userId} from active checks after error`);
    }
    
    return NextResponse.json(
      {
        error: "Failed to check trades",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
} 