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
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
      return response.text().then(text => {
        try {
          return text ? JSON.parse(text) : {};
        } catch (error) {
          console.error("Failed to parse JSON:", error);
          return {};
        }
      });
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
    if (!isBrowser) {
      console.warn("calculateTradeResult (TS) should run client-side. Returning default loss.");
      return { profit: -amount, totalAmount: 0, isWin: false, openPrice };
    }

    const userId = safeLocalStorage.getItem("user_id", "");
    if (!userId) {
      console.error("Critical Error: User ID not found in localStorage.");
      return { profit: -amount, totalAmount: 0, isWin: false, openPrice };
    }

    // --- Fetch settings from /api/user-settings --- 
    const userSettingsResponse = await fetch(`/api/user-settings?userId=${userId}&t=${Date.now()}`, {
      cache: 'no-store'
    });
    if (!userSettingsResponse.ok) {
      throw new Error(`Failed to fetch user settings: ${userSettingsResponse.status}`);
    }
    const userSettings = await userSettingsResponse.json();
    const rawWinPercent = userSettings.win_percent;
    let winPercent = parseFloat(rawWinPercent);
    if (isNaN(winPercent) || winPercent <= 0) {
      console.warn(`Invalid win_percent '${rawWinPercent}' from settings, using default 0.8`);
      winPercent = 0.8; 
    }
    console.log(`[calculateTradeResult TS] User ${userId}: Got win_percent=${winPercent} from settings.`);

    // --- Fetch user data (sdelka_mode) from /api/user --- 
    const userDataResponse = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
      cache: 'no-store'
    });
    if (!userDataResponse.ok) {
      // Consider handling 404 for new users if needed, otherwise throw
      throw new Error(`Failed to fetch user data: ${userDataResponse.status}`);
    }
    const userData = await userDataResponse.json();
    const isWin = userData.sdelka_mode === "true" || userData.sdelka_mode === "win";
    console.log(`[calculateTradeResult TS] User ${userId}: Got sdelka_mode=${userData.sdelka_mode} (isWin: ${isWin}) from user data.`);

    // --- Calculate result --- 
    let profit;
    let totalAmount;
    if (isWin) {
      if (winPercent > 1) {
        profit = amount * (winPercent / 100);
      } else {
        profit = amount * winPercent;
      }
      totalAmount = amount + profit;
    } else {
      profit = -amount;
      totalAmount = 0;
    }

    const roundedProfit = Math.round(profit * 100) / 100;
    const roundedTotalAmount = Math.round(totalAmount * 100) / 100;

    console.log(`📊 [calculateTradeResult TS] User ${userId}: amount=${amount}, profit=${roundedProfit}, totalAmount=${roundedTotalAmount}, isWin=${isWin}, winPercent=${winPercent}`);

    return {
      profit: roundedProfit,
      totalAmount: roundedTotalAmount,
      isWin,
      openPrice
    };

  } catch (error) {
    console.error("❌ Error in calculateTradeResult (TS):", error);
    // Return loss on error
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