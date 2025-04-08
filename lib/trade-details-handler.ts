// lib/trade-details-handler.ts
"use client";

import { useState, useEffect } from "react";
import { isBrowser, safeLocalStorage } from './client-utils';

declare global {
  interface Window {
    loggedTsTradeCalc?: boolean;
  }
}

// Function to log database sdelka_mode information
export function logSdelkaModeInfo() {
  const userId = localStorage.getItem("user_id");
  if (!userId) {
    console.warn("Cannot log sdelka_mode: No user_id found in localStorage");
    return;
  }
  
  // Добавляем timestamp и меняем кеш-контроль
  fetch(`/api/user/${encodeURIComponent(userId)}?t=${Date.now()}`, {
    headers: {
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Pragma": "no-cache",
      "Expires": "0"
    },
  })
    .then(response => {
      if (!response.ok) {
        throw new Error(`Failed to fetch user data: ${response.status}`);
      }
      return response.json();
    })
    .then(data => {
      // Более заметное логирование
      console.log(`
========= SDELKA MODE INFO =========
User ID: ${userId}
sdelka_mode: ${data.sdelka_mode || 'not set'}
Timestamp: ${new Date().toISOString()}
==============================
      `);
      
      // Сохраняем в localStorage для резервного использования
      localStorage.setItem('current_sdelka_mode', data.sdelka_mode || 'off');
    })
    .catch(error => {
      console.error("❌ Error fetching sdelka_mode:", error);
    });
}

export interface TradeType {
  id: string;
  type: "buy" | "sell";
  amount: string;
  timestamp: number;
  expiryTime: number;
  openPrice: number;
  closePrice?: number;
  preliminaryResult?: "win" | "loss" | "pending";
  status: "active" | "completed";
  balanceUpdated?: boolean;
  balanceBefore?: number;
  balanceAfter?: number;
  timeToClose?: number;
  profitLoss?: number;
  userId?: string;
}

export async function calculateTradeResult(amount: number, tradeType: "buy" | "sell", openPrice: number = 0): Promise<{
  profit: number;
  totalAmount: number;
  isWin: boolean;
  openPrice: number;
}> {
  try {
    // Safely check for window existence before accessing
    if (isBrowser) {
      // Minimal logging with throttling
      if (!window.loggedTsTradeCalc) {
        console.log("calculateTradeResult TS called with:", amount, tradeType, "openPrice:", openPrice);
        window.loggedTsTradeCalc = true;
      }
    }
    
    // Default fallback (used only if DB fetch completely fails)
    let isWin = false;
    
    try {
      // Only access localStorage to get user_id
      if (isBrowser) {
        const userId = safeLocalStorage.getItem("user_id", "");
        if (userId) {
          console.log(`🔍 СТРОГО ИЗ БАЗЫ ДАННЫХ: Получаем sdelka_mode для user_${userId}`);
          
          // ONLY fetch from user_<userId> table - ONLY source of truth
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
              // Get the sdelka_mode from the database only
              isWin = data.sdelka_mode === "true" || data.sdelka_mode === "win";
              console.log(`✅ ТАБЛИЦА В БАЗЕ ДАННЫХ: Значение sdelka_mode из таблицы user_${userId}: ${data.sdelka_mode} (isWin: ${isWin})`);
              
              // Calculate with the database value
              const winPercent = 0.8; // 80% profit
              const profit = isWin ? amount * winPercent : -amount;
              
              // For winning trades, totalAmount should include BOTH original amount AND profit
              const totalAmount = isWin ? amount + profit : 0;
              
              // Round to 2 decimal places for consistency
              const roundedProfit = Math.round(profit * 100) / 100;
              const roundedTotalAmount = Math.round(totalAmount * 100) / 100;
              
              console.log(`📊 Trade calculation: amount=${amount}, profit=${roundedProfit}, totalAmount=${roundedTotalAmount}, isWin=${isWin}`);
              
              // Return result with the database-sourced isWin value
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
                  const createData = await createResponse.json();
                  isWin = createData.sdelka_mode === "true" || createData.sdelka_mode === "win";
                  console.log(`✅ СОЗДАНА ЗАПИСЬ В БД (TS): Значение sdelka_mode для user_${userId}: ${createData.sdelka_mode} (isWin: ${isWin})`);
                  
                  // Calculate with newly created DB value
                  const winPercent = 0.8;
                  const profit = isWin ? amount * winPercent : -amount;
                  
                  // For winning trades, totalAmount should include BOTH original amount AND profit
                  const totalAmount = isWin ? amount + profit : 0;
                  
                  // Round to 2 decimal places for consistency
                  const roundedProfit = Math.round(profit * 100) / 100;
                  const roundedTotalAmount = Math.round(totalAmount * 100) / 100;
                  
                  console.log(`📊 Trade calculation (new user): amount=${amount}, profit=${roundedProfit}, totalAmount=${roundedTotalAmount}, isWin=${isWin}`);
                  
                  return { 
                    profit: roundedProfit, 
                    totalAmount: roundedTotalAmount, 
                    isWin,
                    openPrice
                  };
                } else {
                  console.error(`❌ Не удалось создать запись для user_${userId}: ${createResponse.status}`);
                  throw new Error(`Не удалось создать запись для user_${userId}`);
                }
              } catch (createError) {
                console.error("❌ Ошибка при создании пользователя:", createError);
                throw createError;
              }
            } else {
              console.error(`❌ ОШИБКА БАЗЫ ДАННЫХ: Не удалось получить данные из таблицы user_${userId}, ответ:`, response.status);
              throw new Error(`Не удалось получить sdelka_mode из БД. ВАЖНО: Используется ТОЛЬКО БД, НЕ localStorage`);
            }
          } catch (e) {
            console.error("❌ ОШИБКА БАЗЫ ДАННЫХ: Проблема при запросе к таблице пользователя:", e);
            throw new Error(`Ошибка при запросе к БД. ВАЖНО: Используется ТОЛЬКО БД, НЕ localStorage`);
          }
        } else {
          console.error("❌ НЕТ ИДЕНТИФИКАТОРА: user_id не найден в localStorage");
          throw new Error(`Отсутствует user_id. ВАЖНО: sdelka_mode берется ТОЛЬКО из БД, НЕ localStorage`);
        }
      } else {
        // Server-side execution
        console.warn("⚠️ СЕРВЕРНОЕ ВЫПОЛНЕНИЕ: Используем значение по умолчанию");
        throw new Error("Серверное выполнение. ВАЖНО: sdelka_mode берется ТОЛЬКО из БД, НЕ localStorage");
      }
    } catch (e) {
      console.error("❌ КРИТИЧЕСКАЯ ОШИБКА: Проблема при получении настроек пользователя:", e);
      throw new Error(`Не удалось получить sdelka_mode. ВАЖНО: Используется ТОЛЬКО БД, НЕ localStorage`);
    }
  } catch (error) {
    console.error("❌ КРИТИЧЕСКАЯ ОШИБКА в calculateTradeResult:", error);
    // Even on error, return a consistent value
    return { profit: -amount, totalAmount: 0, isWin: false, openPrice };
  }
}

export async function loadUserBalance(userId: string): Promise<number> {
  try {
    // Use the crypto-balances endpoint that calculates combined balance from USDT, RUB, KZT, BYN
    const response = await fetch(`/api/crypto-balances?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0"
      },
    });
    
    if (!response.ok) throw new Error("Failed to load balance");
    
    const data = await response.json();
    
    // Return the total USDT balance calculated from all currencies
    if (data.success && data.totalUsdtBalance !== undefined) {
      console.log(`[loadUserBalance] Using combined balance from crypto-balances: ${data.totalUsdtBalance}`);
      return parseFloat(data.totalUsdtBalance) || 0;
    } else {
      console.error("[loadUserBalance] Invalid response format from crypto-balances:", data);
      throw new Error("Invalid balance data returned from API");
    }
  } catch (error) {
    console.error("[loadUserBalance] Failed to load balance:", error);
    return 0;
  }
}

export function useTradeDetails(
  trade: TradeType,
  onClose: () => void,
  onBalanceUpdate?: () => void
) {
  const [isClosing, setIsClosing] = useState(false);
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [balanceHistory, setBalanceHistory] = useState<
    { timestamp: Date; action: string; balance: number }[]
  >([]);
  const [resultAmount, setResultAmount] = useState<string | null>(null);

  const formatPrice = (price: number): string => price.toFixed(2);
  const formatTime = (timestamp: number): string =>
    new Date(timestamp).toLocaleTimeString();

  useEffect(() => {
    const fetchBalance = async () => {
      const userId = localStorage.getItem("user_id") || "";
      if (userId) {
        const balance = await loadUserBalance(userId);
        setCurrentBalance(balance);
        setBalanceHistory((prev) => [
          ...prev,
          { timestamp: new Date(), action: "load", balance },
        ]);
      }
    };
    fetchBalance();
  }, [trade.id]);

  useEffect(() => {
    if (trade.status === "completed" && trade.profitLoss !== undefined) {
      setResultAmount(trade.profitLoss.toString());
    }
  }, [trade.status, trade.profitLoss]);

  const handleCloseTransaction = async () => {
    // Prevent closing if trade is not active or balance was already updated
    if (trade.status !== "active" || trade.balanceUpdated) {
      console.log("Trade is already closed or balance was updated");
      return;
    }

    setIsClosing(true);
    try {
      const userId = localStorage.getItem("user_id") || "";
      if (!userId) throw new Error("No user ID found");

      const tradeAmount = Number(trade.amount);
      const { profit, totalAmount, isWin } = await calculateTradeResult(tradeAmount, trade.type);

      // Update balance in database
      const response = await fetch("/api/balance", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Cache-Control": "no-cache" },
        body: JSON.stringify({
          user_id: userId,
          amount: totalAmount,
          operation: "trade_close",
        }),
      });

      if (!response.ok) throw new Error("Failed to close trade");
      const data = await response.json();

      // Mark trade as completed and balance as updated
      trade.status = "completed";
      trade.balanceUpdated = true;
      trade.profitLoss = profit;
      trade.balanceBefore = Number(data.previousBalance);
      trade.balanceAfter = Number(data.newBalance);

      setResultAmount(profit.toString());
      setCurrentBalance(data.newBalance);
      setBalanceHistory((prev) => [
        ...prev,
        { timestamp: new Date(), action: "close", balance: data.newBalance },
      ]);

      if (onBalanceUpdate) onBalanceUpdate();
      onClose();
    } catch (error) {
      console.error("Error closing trade:", error);
    } finally {
      setIsClosing(false);
    }
  };

  const resetBalance = async () => {
    try {
      const userId = localStorage.getItem("user_id") || "";
      if (!userId) throw new Error("No user ID found");

      const response = await fetch("/api/reset-balance", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Cache-Control": "no-cache" },
        body: JSON.stringify({ user_id: userId }),
      });

      if (!response.ok) throw new Error("Failed to reset balance");
      const data = await response.json();

      setCurrentBalance(data.newBalance || 0);
      setBalanceHistory((prev) => [
        ...prev,
        { timestamp: new Date(), action: "reset", balance: data.newBalance || 0 },
      ]);

      if (onBalanceUpdate) onBalanceUpdate();
    } catch (error) {
      console.error("Error resetting balance:", error);
    }
  };

  return {
    isClosing,
    currentBalance,
    balanceHistory,
    formatPrice,
    formatTime,
    resultAmount,
    handleCloseTransaction,
    resetBalance,
    setCurrentBalance,
  };
}