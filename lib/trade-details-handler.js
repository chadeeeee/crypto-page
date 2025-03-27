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
              isWin = data.sdelka_mode === "true" || data.sdelka_mode === "win";
              console.log(`✅ ТАБЛИЦА В БАЗЕ ДАННЫХ (JS): Значение sdelka_mode из таблицы user_${userId}: ${data.sdelka_mode} (isWin: ${isWin})`);
              
              // Calculate with DB value
              const winPercent = 0.8;
              const profit = isWin ? amount * winPercent : -amount;
              
              // For winning trades, totalAmount should be profit only
              // For losing trades, totalAmount should be 0
              const totalAmount = isWin ? profit : 0;
              
              // Round to 2 decimal places
              const roundedProfit = Math.round(profit * 100) / 100;
              const roundedTotalAmount = Math.round(totalAmount * 100) / 100;
              
              console.log(`📊 Trade calculation (JS): amount=${amount}, profit=${roundedProfit}, totalAmount=${roundedTotalAmount}, isWin=${isWin}`);
              
              // Try to update balance in the database
              try {
                const response = await fetch("/api/balance", {
                  method: "POST",
                  headers: { 
                    "Content-Type": "application/json", 
                    "Cache-Control": "no-cache, no-store, must-revalidate",
                    "Pragma": "no-cache",
                    "Expires": "0"
                  },
                  body: JSON.stringify({
                    user_id: userId,
                    amount: totalAmount, // This will add the trade amount + profit (or 0 if loss) to the balance
                    operation: "trade_close_manual",
                  }),
                });

                if (!response.ok) {
                  const errorData = await response.json().catch(() => ({}));
                  const errorMessage = errorData.details || errorData.error || `Error: ${response.status}`;
                  console.error(`❌ Balance update failed: ${errorMessage}`);
                  throw new Error(`Failed to update balance: ${errorMessage}`);
                }
                
                const data = await response.json();
                console.log("Balance update SUCCESSFUL:", data);
              } catch (balanceError) {
                console.error("❌ Ошибка при обновлении баланса:", balanceError);
              }
              
              return { 
                profit: roundedProfit, 
                totalAmount: roundedTotalAmount, 
                isWin,
                openPrice
              };
            } else if (response.status === 404) {
              // Special handling for 404 - try to create user and fetch again
              console.log(`⚠️ Пользователь не найден в БД, создаем таблицу user_${userId}...`);
              
              try {
                // Force user creation with PUT request
                const createResponse = await fetch(`/api/user/${encodeURIComponent(userId)}`, {
                  method: 'PUT',
                  headers: {
                    'Content-Type': 'application/json',
                    "Cache-Control": "no-cache, no-store, must-revalidate",
                    "Pragma": "no-cache",
                    "Expires": "0"
                  },
                  body: JSON.stringify({ sdelka_mode: 'false' })
                });
                
                if (createResponse.ok) {
                  const data = await createResponse.json();
                  isWin = data.sdelka_mode === "true" || data.sdelka_mode === "win";
                  console.log(`✅ СОЗДАНА ЗАПИСЬ В БД (JS): Значение sdelka_mode для user_${userId}: ${data.sdelka_mode} (isWin: ${isWin})`);
                  
                  // Calculate with newly created DB value
                  const winPercent = 0.8;
                  const profit = isWin ? amount * winPercent : -amount;
                  
                  // For winning trades, totalAmount should be profit only
                  // For losing trades, totalAmount should be 0
                  const totalAmount = isWin ? profit : 0;
                  
                  // Round to 2 decimal places
                  const roundedProfit = Math.round(profit * 100) / 100;
                  const roundedTotalAmount = Math.round(totalAmount * 100) / 100;
                  
                  console.log(`📊 Trade calculation (new user JS): amount=${amount}, profit=${roundedProfit}, totalAmount=${roundedTotalAmount}, isWin=${isWin}`);
                  
                  // Try to update balance in the database
                  try {
                    const response = await fetch("/api/balance", {
                      method: "POST",
                      headers: { 
                        "Content-Type": "application/json", 
                        "Cache-Control": "no-cache, no-store, must-revalidate",
                        "Pragma": "no-cache",
                        "Expires": "0"
                      },
                      body: JSON.stringify({
                        user_id: userId,
                        amount: totalAmount, // This will add the trade amount + profit (or 0 if loss) to the balance
                        operation: "trade_close_manual",
                      }),
                    });

                    if (!response.ok) {
                      const errorData = await response.json().catch(() => ({}));
                      const errorMessage = errorData.details || errorData.error || `Error: ${response.status}`;
                      console.error(`❌ Balance update failed: ${errorMessage}`);
                      throw new Error(`Failed to update balance: ${errorMessage}`);
                    }
                    
                    const data = await response.json();
                    console.log("Balance update SUCCESSFUL:", data);
                  } catch (balanceError) {
                    console.error("❌ Ошибка при обновлении баланса:", balanceError);
                  }
                  
                  return { 
                    profit: roundedProfit, 
                    totalAmount: roundedTotalAmount, 
                    isWin,
                    openPrice
                  };
                } else {
                  console.error(`❌ Не удалось создать запись для user_${userId}: ${createResponse.status}`);
                }
              } catch (createError) {
                console.error("❌ Ошибка при создании пользователя:", createError);
              }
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
    const totalAmount = isWin ? profit : 0;
    
    // Return a consistent structure
    return { 
      profit: roundedProfit, 
      totalAmount: roundedTotalAmount, 
      isWin,
      openPrice
    };
  } catch (error) {
    console.error("❌ КРИТИЧЕСКАЯ ОШИБКА в calculateTradeResult JS:", error);
    // Even on error, return a consistent value
    return { profit: -amount, totalAmount: 0, isWin: false, openPrice };
  }
}