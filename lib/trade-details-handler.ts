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
    
    // Get actual database value instead of hardcoding
    let isWin = false; // Default fallback
    
    try {
      // Only access localStorage in browser environment
      if (isBrowser) {
        const userId = safeLocalStorage.getItem("user_id", "");
        if (userId) {
          // Try multiple API formats
          let success = false;
          
          // Try first format
          try {
            const response = await fetch(`/api/user-settings?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
              headers: {
                "Cache-Control": "no-cache",
                "Pragma": "no-cache",
              },
            });
            
            if (response.ok) {
              const data = await response.json();
              // The database stores sdelka_mode as a string "true"/"false"
              isWin = data.sdelka_mode === "true";
              console.log(`TS: Using database sdelka_mode value: ${data.sdelka_mode} (isWin: ${isWin})`);
              success = true;
            }
          } catch (e) {
            console.log("TS: First API format failed, trying alternative");
          }
          
          // If first format failed, try fallback format
          if (!success) {
            try {
              // Try using the debugUserSettings approach from trade-details-modal.tsx
              const response = await fetch(`/api/user/${encodeURIComponent(userId)}/settings?t=${Date.now()}`, {
                headers: {
                  "Cache-Control": "no-cache",
                  "Pragma": "no-cache",
                },
              });
              
              if (response.ok) {
                const data = await response.json();
                isWin = data.sdelka_mode === "true";
                console.log(`TS: Using fallback API with sdelka_mode value: ${data.sdelka_mode} (isWin: ${isWin})`);
                success = true;
              }
            } catch (e) {
              console.log("TS: Alternative API format also failed");
            }
          }
          
          // Last resort: check localStorage if all API attempts failed
          if (!success) {
            const localStorageMode = safeLocalStorage.getItem("sdelka_mode");
            if (localStorageMode !== null) {
              isWin = localStorageMode === "true";
              console.log(`TS: Using localStorage sdelka_mode value: ${localStorageMode} (isWin: ${isWin})`);
            } else {
              console.log("TS: No sdelka_mode in localStorage, using default isWin = false");
            }
          }
        }
      } else {
        // Server-side execution
        // Use a default value when running on server
        console.log("TS: Server-side execution detected, using default isWin value");
      }
    } catch (e) {
      console.log("TS: Error fetching user settings, using default isWin = false");
    }
    
    // Calculate profit without adding openPrice
    const winPercent = 0.8; // 80% profit
    
    // Calculate profit without adding openPrice
    const profit = isWin ? amount * winPercent : -amount;
    const totalAmount = isWin ? amount + profit : 0;
    
    // Return openPrice as a separate value for display purposes
    return { 
      profit, 
      totalAmount, 
      isWin,
      openPrice  // Include openPrice in the result for reference
    };
  } catch (error) {
    console.error("Error in calculateTradeResult:", error);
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