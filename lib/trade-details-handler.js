"use client";

// This is a JavaScript version of the TS file for broader compatibility
// Import client utilities
import { isBrowser, safeLocalStorage } from './client-utils';

// Define window interface extension for browser
if (typeof window !== 'undefined') {
  window.loggedJsTradeCalc = window.loggedJsTradeCalc || false;
}

// Function to log database sdelka_mode information
export async function logSdelkaModeInfo() {
  try {
    const userId = localStorage.getItem("user_id") || "";
    if (!userId) {
      console.log("❌ No user_id found in localStorage");
      return;
    }
    
    console.log("🔍 Database query info for sdelka_mode:");
    console.log(`📋 Table name: user_${userId}`);
    console.log(`📊 Column name: sdelka_mode`);
    
    try {
      // Try to fetch the actual value from API
      const response = await fetch(`/api/user-settings?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache",
          "Pragma": "no-cache",
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log(`✅ Value in database: ${data.sdelka_mode}`);
      } else {
        console.log(`❌ Failed to fetch sdelka_mode value from API: ${response.status} ${response.statusText}`);
      }
    } catch (e) {
      console.log("❌ Error fetching sdelka_mode:", e);
    }
    
  } catch (error) {
    console.error("Error in logSdelkaModeInfo:", error);
  }
}

// Function to calculate trade result
export async function calculateTradeResult(amount, tradeType, openPrice = 0) {
  try {
    // Log only once for performance
    if (isBrowser && !window.loggedJsTradeCalc) {
      console.log("calculateTradeResult JS called with:", amount, tradeType, "openPrice:", openPrice);
      window.loggedJsTradeCalc = true;
    }
    
    // Default to loss until we confirm from database
    let isWin = false;
    
    try {
      if (isBrowser) {
        const userId = safeLocalStorage.getItem("user_id");
        if (!userId) {
          console.error("❌ КРИТИЧЕСКАЯ ОШИБКА: Нет user_id в localStorage");
        } else {
          console.log(`🔍 СТРОГО ИЗ БАЗЫ ДАННЫХ (JS): Получаем sdelka_mode для user_${userId}`);
          
          // Make a direct database query - no localStorage fallback
          try {
            const response = await fetch(`/api/user/${encodeURIComponent(userId)}?t=${Date.now()}`, {
              headers: {
                "Cache-Control": "no-cache, no-store, must-revalidate",
                "Pragma": "no-cache",
                "Expires": "0"
              },
            });
            
            if (response.ok) {
              const data = await response.json();
              // Get sdelka_mode from database and convert to boolean
              isWin = data.sdelka_mode === "true";
              console.log(`✅ ТАБЛИЦА В БАЗЕ ДАННЫХ (JS): Значение sdelka_mode из таблицы user_${userId}: ${data.sdelka_mode} (isWin: ${isWin})`);
              
              // Calculate with DB value
              const winPercent = 0.8;
              const profit = isWin ? amount * winPercent : -amount;
              const totalAmount = isWin ? amount + profit : 0;
              
              return { 
                profit, 
                totalAmount, 
                isWin,
                openPrice
              };
            } else {
              console.error(`❌ ОШИБКА БАЗЫ ДАННЫХ (JS): Не удалось получить данные из таблицы user_${userId}, ответ:`, response.status);
            }
          } catch (e) {
            console.error("❌ ОШИБКА ЗАПРОСА (JS): Проблема при запросе к таблице пользователя:", e);
          }
        }
      } else {
        console.warn("⚠️ JS: Server-side execution detected, using default isWin value");
      }
    } catch (e) {
      console.error("❌ ОБЩАЯ ОШИБКА (JS): Проблема при получении настроек пользователя:", e);
    }
    
    // Default calculation if all else fails
    console.error("❌ КРИТИЧЕСКИЙ СБОЙ (JS): Используем значение по умолчанию isWin = false");
    const winPercent = 0.8;
    const profit = isWin ? amount * winPercent : -amount;
    const totalAmount = isWin ? amount + profit : 0;
    
    // Return a consistent structure
    return { 
      profit, 
      totalAmount, 
      isWin,
      openPrice
    };
  } catch (error) {
    console.error("❌ КРИТИЧЕСКАЯ ОШИБКА в calculateTradeResult JS:", error);
    // Even on error, return a consistent value
    return { profit: -amount, totalAmount: 0, isWin: false, openPrice };
  }
}