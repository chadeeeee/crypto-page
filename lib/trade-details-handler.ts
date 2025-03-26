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
export async function logSdelkaModeInfo() {
  // Only run this in browser environment
  if (!isBrowser) {
    console.log('logSdelkaModeInfo: Running in server environment, skipping');
    return;
  }

  try {
    const userId = safeLocalStorage.getItem("user_id", "");
    if (!userId) {
      console.log("logSdelkaModeInfo: No user_id found in localStorage");
      return;
    }

    // Log the mode first from localStorage
    const localStorageMode = safeLocalStorage.getItem("sdelka_mode", "");
    console.log(`SDELKA MODE from localStorage: ${localStorageMode}`);

    // Try to fetch from database
    try {
      const response = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache",
          "Pragma": "no-cache"
        }
      });

      if (response.ok) {
        const userData = await response.json();
        console.log(`SDELKA MODE from database: ${userData.sdelka_mode}`);
        
        // Log if they match or not
        if (localStorageMode === userData.sdelka_mode) {
          console.log("✓ Values match between localStorage and database");
        } else {
          console.log("⚠ WARNING: Mismatch between localStorage and database values");
        }
      }
    } catch (err) {
      console.error("Failed to fetch sdelka_mode from database:", err);
    }
  } catch (err) {
    console.error("Error in logSdelkaModeInfo:", err);
  }
}

export interface TradeType {
  id: string;
  type: "buy" | "sell";
  amount: string;
  timestamp: number;
  expiryTime: number;
  openPrice: number;
  preliminaryResult?: "win" | "loss" | "pending";
  status: "active" | "completed";
  balanceUpdated?: boolean;
  balanceBefore?: number;
  balanceAfter?: number;
  timeToClose?: number;
  profitLoss?: number;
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
    
    // Get sdelka_mode from database (not hardcoded)
    let isWin = false; // Default fallback
    
    try {
      // Only access localStorage in browser environment
      if (isBrowser) {
        const userId = safeLocalStorage.getItem("user_id", "");
        if (userId) {
          console.log(`🔍 Getting sdelka_mode for user_${userId} from database`);
          
          // Directly fetch from user_<userId> table
          try {
            // Direct query to user's table - primary source of truth
            const response = await fetch(`/api/user/${encodeURIComponent(userId)}?t=${Date.now()}`, {
              headers: {
                "Cache-Control": "no-cache, no-store, must-revalidate",
                "Pragma": "no-cache",
                "Expires": "0"
              },
            });
            
            if (response.ok) {
              const data = await response.json();
              // The database stores sdelka_mode as a string "true"/"false"
              isWin = data.sdelka_mode === "true";
              console.log(`✅ ИСПОЛЬЗУЕМ БАЗУ ДАННЫХ: Значение sdelka_mode из таблицы user_${userId}: ${data.sdelka_mode} (isWin: ${isWin})`);
              
              // Always sync localStorage with DB value for future use
              safeLocalStorage.setItem("sdelka_mode", data.sdelka_mode);
              return { 
                profit: isWin ? amount * 0.8 : -amount, 
                totalAmount: isWin ? amount + (amount * 0.8) : 0, 
                isWin,
                openPrice
              };
            } else {
              console.log(`⚠️ Не удалось получить данные из таблицы user_${userId}, ответ:`, response.status);
            }
          } catch (e) {
            console.log("❌ Ошибка при запросе к таблице пользователя:", e);
          }
          
          // If we got here, the database request failed
          // Check localStorage as fallback
          const localStorageMode = safeLocalStorage.getItem("sdelka_mode");
          if (localStorageMode !== null) {
            isWin = localStorageMode === "true";
            console.log(`⚠️ ИСПОЛЬЗУЕМ ЛОКАЛЬНОЕ ХРАНИЛИЩЕ (не удалось получить из БД): sdelka_mode = ${localStorageMode} (isWin: ${isWin})`);
          } else {
            console.log("⚠️ Не удалось получить sdelka_mode из БД или localStorage, используем значение по умолчанию isWin = false");
          }
        }
      } else {
        // Server-side execution
        console.log("⚠️ Серверное выполнение, используем значение по умолчанию");
      }
    } catch (e) {
      console.log("❌ Ошибка при получении настроек пользователя:", e);
    }
    
    // Calculate profit
    const winPercent = 0.8; // 80% profit
    const profit = isWin ? amount * winPercent : -amount;
    const totalAmount = isWin ? amount + profit : 0;
    
    return { 
      profit, 
      totalAmount, 
      isWin,
      openPrice
    };
  } catch (error) {
    console.error("❌ Ошибка в calculateTradeResult:", error);
    // Even on error, return a consistent value
    return { profit: -amount, totalAmount: 0, isWin: false, openPrice };
  }
}

export async function loadUserBalance(userId: string): Promise<number> {
  try {
    const response = await fetch(`/api/balance?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
      headers: {
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
      },
    });
    if (!response.ok) throw new Error("Failed to load balance");
    const data = await response.json();
    return data.balance || 0;
  } catch (error) {
    console.error("Failed to load balance:", error);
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
    if (trade.status !== "active") return;

    setIsClosing(true);
    try {
      const userId = localStorage.getItem("user_id") || "";
      if (!userId) throw new Error("No user ID found");

      const tradeAmount = Number(trade.amount);
      const { profit, totalAmount, isWin } = await calculateTradeResult(tradeAmount, trade.type);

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