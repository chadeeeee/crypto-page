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
      // Замінюємо URL на правильний
      const response = await fetch(`/api/user/${encodeURIComponent(userId)}?t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        },
      });
      
      if (response.ok) {
        let data = {};
        try {
          const text = await response.text();
          data = text ? JSON.parse(text) : {};
        } catch (jsonError) {
          console.error("Failed to parse response as JSON:", jsonError);
          data = {}; // Fallback to empty object
        }
        console.log(`✅ Value in database: ${data.sdelka_mode}`);
        // Зберігаємо в localStorage для резервного використання
        localStorage.setItem('current_sdelka_mode', data.sdelka_mode || 'off');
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
export async function calculateTradeResult(amount, tradeType, openPrice = 0, tradeId = null) {
  console.log(`calculateTradeResult JS called with: amount=${amount}, type=${tradeType}, openPrice=${openPrice}, tradeId=${tradeId}`);
  
  let isWin = true; // За замовчуванням завжди WIN
  let profitLoss = 0;
  const numericAmount = parseFloat(amount);
  let errorMessage = null; // Для відстеження помилок
  const winPercent = 0.8; // Стандартний відсоток для WIN

  if (isNaN(numericAmount)) {
    console.error(`❌ Invalid amount value: ${amount}`);
    errorMessage = `Invalid amount: ${amount}`;
    // Навіть при помилці, повертаємо WIN за замовчуванням
    profitLoss = 0;
  } else {
    try {
      if (isBrowser) {
        const userId = safeLocalStorage.getItem("user_id");
        if (!userId) {
          console.error("❌ КРИТИЧНА ПОМИЛКА: Немає user_id в localStorage");
          errorMessage = "User ID not found";
          // При відсутності user_id все одно встановлюємо WIN
          isWin = true;
        } else {
          console.log(`🔍 Отримуємо налаштування для user_${userId} з таблиці user`);
          
          try {
            const apiUrl = `/api/user/${encodeURIComponent(userId)}?t=${Date.now()}`;
            console.log(`Fetching settings from: ${apiUrl}`);
            
            const response = await fetch(apiUrl, {
              headers: {
                "Cache-Control": "no-cache, no-store, must-revalidate",
                "Pragma": "no-cache",
                "Expires": "0"
              },
            });
            
            if (response.ok) {
              const data = await response.json();
              console.log(`✅ Отримано дані для user_${userId}:`, data);
              
              // Встановлюємо isWin тільки якщо sdelka_mode === "win"
              isWin = data.sdelka_mode === "win";
              console.log(`sdelka_mode = ${data.sdelka_mode}, isWin встановлено в: ${isWin}`);
              
              // Зберігаємо в localStorage
              localStorage.setItem('current_sdelka_mode', data.sdelka_mode || 'off');
              
            } else {
              console.error(`❌ Помилка отримання даних user_${userId}: ${response.status} ${response.statusText}`);
              errorMessage = `Failed to fetch user data (${response.status})`;
              
              // При помилці API використовуємо резервне значення з localStorage
              const cachedMode = localStorage.getItem('current_sdelka_mode');
              isWin = cachedMode === 'win';
              console.log(`🔍 Using cached sdelka_mode: ${cachedMode}, isWin: ${isWin}`);
            }
          } catch (e) {
            console.error(`❌ Помилка запиту налаштувань для user_${userId}:`, e);
            errorMessage = `API request failed: ${e.message}`;
            
            // При помилці API використовуємо резервне значення з localStorage
            const cachedMode = localStorage.getItem('current_sdelka_mode');
            isWin = cachedMode === 'win';
            console.log(`🔍 Using cached sdelka_mode: ${cachedMode}, isWin: ${isWin}`);
          }
        }
      } else {
        console.warn("⚠️ JS: Виконання на стороні сервера, використовуємо isWin = true");
        isWin = true; // На сервері завжди WIN
      }
      
      // Розрахунок profitLoss на основі isWin
      profitLoss = isWin ? numericAmount * winPercent : -numericAmount;
      
    } catch (e) {
      console.error("❌ Загальна помилка в блоці отримання налаштувань:", e);
      errorMessage = `General error: ${e.message}`;
      // При будь-якій помилці, примусово встановлюємо WIN
      isWin = true;
      profitLoss = numericAmount * winPercent;
      console.warn("Використовуємо isWin = true та розрахований прибуток через загальну помилку.");
    }
  }

  // Округлення
  const roundedProfit = Math.round(profitLoss * 100) / 100;
  const totalAmount = numericAmount + (roundedProfit > 0 ? roundedProfit : 0); // Додаємо до балансу лише при прибутку
  const roundedTotalAmount = Math.round(totalAmount * 100) / 100;

  console.log(`
    ======= ФІНАЛЬНИЙ РЕЗУЛЬТАТ РОЗРАХУНКУ =======
    Amount: ${numericAmount}
    isWin (фінальне): ${isWin}
    Profit/Loss: ${roundedProfit}
    Total Amount (для балансу): ${roundedTotalAmount} 
    Помилка під час розрахунку: ${errorMessage || 'Немає'}
    ============================================
  `);
  
  return { 
    profit: roundedProfit,
    totalAmount: roundedTotalAmount,
    isWin: isWin,
    openPrice: openPrice,
    error: errorMessage
  };
}