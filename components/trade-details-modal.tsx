// components/trade-details-modal.tsx
"use client";

import { ArrowLeft } from "lucide-react";
import { useState, useEffect } from "react";
import { type TradeType } from "../lib/trade-details-handler";
import { logUserActivity } from "../lib/activity-logger";

// Add the window interface extension
declare global {
  interface Window {
    loggedModalTradeCalc?: boolean;
  }
}

interface TradeDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  trade: TradeType;
  onBalanceUpdate?: () => void;
}

// Debug function to directly check user settings
async function debugUserSettings() {
  try {
    const userId = localStorage.getItem("user_id") || "";
    if (!userId) return null;
    
    // Try to get user settings from API
    try {
      const response = await fetch(`/api/user-settings?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache",
          "Pragma": "no-cache",
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log("DIRECT API CHECK - All user settings:", data);
        return data;
      }
    } catch (e) {
      console.log("API not available, using fallback");
    }
    
    // Fallback: check if there's a value in localStorage
    const sdelkaMode = localStorage.getItem("sdelka_mode") || "true";
    console.log("Using localStorage fallback for sdelka_mode:", sdelkaMode);
    return { sdelka_mode: sdelkaMode };
  } catch (error) {
    console.error("Debug user settings error:", error);
    return { sdelka_mode: "true" }; // Default to wins if all else fails
  }
}

async function loadUserBalance(userId: string): Promise<number> {
  try {
    const response = await fetch(`/api/balance?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
      headers: {
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
      },
    });
    if (!response.ok) throw new Error("Failed to load balance");
    const data = await response.json();
    console.log("loadUserBalance response:", data);
    return Number(data.balance || 0);
  } catch (error) {
    console.error("Failed to load balance:", error);
    return 0;
  }
}

async function calculateTradeResult(amount: number, tradeType: "buy" | "sell", openPrice: number = 0): Promise<{
  profit: number;
  totalAmount: number;
  isWin: boolean;
  openPrice: number;
}> {
  try {
    // Minimal logging with throttling
    if (typeof window !== 'undefined' && !window.loggedModalTradeCalc) {
      console.log("Modal calculateTradeResult called with:", amount, tradeType, "openPrice:", openPrice);
      window.loggedModalTradeCalc = true;
    }
    
    // Get actual database value instead of hardcoding
    let isWin = false; // Default fallback
    
    try {
      const userId = localStorage.getItem("user_id") || "";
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
            console.log(`Modal: Using database sdelka_mode value: ${data.sdelka_mode} (isWin: ${isWin})`);
            success = true;
          }
        } catch (e) {
          console.log("Modal: First API format failed, trying alternative");
        }
        
        // If first format failed, try fallback format
        if (!success) {
          try {
            // Try using the debugUserSettings approach
            const response = await fetch(`/api/user/${encodeURIComponent(userId)}/settings?t=${Date.now()}`, {
              headers: {
                "Cache-Control": "no-cache",
                "Pragma": "no-cache",
              },
            });
            
            if (response.ok) {
              const data = await response.json();
              isWin = data.sdelka_mode === "true";
              console.log(`Modal: Using fallback API with sdelka_mode value: ${data.sdelka_mode} (isWin: ${isWin})`);
              success = true;
            }
          } catch (e) {
            console.log("Modal: Alternative API format also failed");
          }
        }
        
        // Last resort: check localStorage if all API attempts failed
        if (!success) {
          const localStorageMode = localStorage.getItem("sdelka_mode");
          if (localStorageMode !== null) {
            isWin = localStorageMode === "true";
            console.log(`Modal: Using localStorage sdelka_mode value: ${localStorageMode} (isWin: ${isWin})`);
          } else {
            console.log("Modal: No sdelka_mode in localStorage, using default isWin = false");
          }
        }
      }
    } catch (e) {
      console.log("Modal: Error fetching user settings, using default isWin = false");
    }
    
    // Do NOT override the sdelka_mode in localStorage
    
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

function useTradeDetails(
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
  const [localTrade, setLocalTrade] = useState<TradeType>(trade);

  const formatPrice = (price: number): string => price.toFixed(2);
  const formatTime = (timestamp: number): string =>
    new Date(timestamp).toLocaleTimeString();

  const safeSetCurrentBalance = (value: any) => {
    const numericValue = Number(value);
    console.log("Setting currentBalance:", value, "->", numericValue, typeof numericValue);
    setCurrentBalance(numericValue);
  };

  useEffect(() => {
    setLocalTrade(trade);
  }, [trade]);

  useEffect(() => {
    const fetchBalance = async () => {
      const userId = localStorage.getItem("user_id") || "";
      if (userId) {
        const balance = await loadUserBalance(userId);
        safeSetCurrentBalance(balance);
        setBalanceHistory((prev) => [
          ...prev,
          { timestamp: new Date(), action: "load", balance: Number(balance) },
        ]);
      }
    };
    fetchBalance();
  }, [localTrade.id]);

  useEffect(() => {
    if (localTrade.status === "completed" && localTrade.profitLoss !== undefined) {
      setResultAmount(localTrade.profitLoss.toString());
    } else {
      const fetchCalculatedResult = async () => {
        if (localTrade.status === "completed") {
          const tradeAmount = Number(localTrade.amount);
          const { profit } = await calculateTradeResult(tradeAmount, localTrade.type, localTrade.openPrice);
          setResultAmount(profit.toString());
        } else {
          setResultAmount("");
        }
      };
      
      fetchCalculatedResult();
    }
  }, [localTrade.status, localTrade.profitLoss, localTrade.openPrice, localTrade.amount, localTrade.type]);

  const handleCloseTransaction = async () => {
    if (localTrade.status !== "active") return;

    setIsClosing(true);
    try {
      const userId = localStorage.getItem("user_id") || "";
      if (!userId) throw new Error("No user ID found");

      const tradeAmount = Number(localTrade.amount);
      const { profit, totalAmount, isWin } = await calculateTradeResult(tradeAmount, localTrade.type, localTrade.openPrice);
      console.log("Trade close result:", { profit, totalAmount, isWin });

      // CRITICAL: Update user balance in database
      console.log("💰 CRITICAL: Adding profit to user balance...");
      const response = await fetch("/api/balance", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Cache-Control": "no-cache" },
        body: JSON.stringify({
          user_id: userId,
          amount: totalAmount, // This will add the trade amount + profit (or 0 if loss) to the balance
          operation: "trade_close_manual",
        }),
      });

      if (!response.ok) throw new Error("Failed to close trade");
      const data = await response.json();
      console.log("Balance update SUCCESSFUL:", data);
      
      // Verify the balance was updated correctly
      console.log(`Previous balance: ${data.previousBalance}, New balance: ${data.newBalance}`);
      console.log(`Expected change: ${totalAmount}, Actual change: ${data.newBalance - data.previousBalance}`);

      // Update UI
      setResultAmount(profit.toString());
      safeSetCurrentBalance(data.newBalance);
      setBalanceHistory((prev) => [
        ...prev,
        { timestamp: new Date(), action: "close", balance: Number(data.newBalance) },
      ]);

      setLocalTrade((prev) => ({
        ...prev,
        status: "completed",
        profitLoss: profit,
      }));

      if (onBalanceUpdate) onBalanceUpdate();
      
      // Record the completed trade result in the database
      try {
        await fetch("/api/record-trade", {
          method: "POST",
          headers: { 
            "Content-Type": "application/json",
            "Cache-Control": "no-cache"
          },
          body: JSON.stringify({
            userId,
            cryptoName: localTrade.id.split("-")[0] || "BTC",
            amount: tradeAmount,
            tradeType: localTrade.type,
            profit: profit
          }),
        });
        console.log("Trade result recorded in database");
      } catch (recordError) {
        console.error("Error recording trade result:", recordError);
        // Non-blocking - continue even if record fails
      }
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

      safeSetCurrentBalance(data.newBalance || 0);
      setBalanceHistory((prev) => [
        ...prev,
        { timestamp: new Date(), action: "reset", balance: Number(data.newBalance || 0) },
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
    setCurrentBalance: safeSetCurrentBalance,
  };
}

export function TradeDetailsModal({ isOpen, onClose, trade, onBalanceUpdate }: TradeDetailsModalProps) {
  if (!isOpen) return null;

  const {
    isClosing,
    currentBalance,
    balanceHistory,
    formatPrice,
    formatTime,
    resultAmount,
    handleCloseTransaction,
    resetBalance,
    setCurrentBalance,
  } = useTradeDetails(trade, onClose, onBalanceUpdate);

  useEffect(() => {
    if (isOpen) {
      logUserActivity("modal_open", {
        component: "TradeDetailsModal",
        tradeId: trade.id,
        tradeType: trade.type,
        tradeAmount: trade.amount,
        tradeStatus: trade.status,
      });

      const userId = localStorage.getItem("user_id") || "";
      if (userId) {
        loadUserBalance(userId).then((balance) => setCurrentBalance(Number(balance)));
      }
    }

    return () => {
      if (isOpen) {
        logUserActivity("modal_close", {
          component: "TradeDetailsModal",
          tradeId: trade.id,
        });
      }
    };
  }, [isOpen, trade.id, trade.type, trade.amount, trade.status, setCurrentBalance]);

  const handleCloseWithLogging = async () => {
    logUserActivity("button_click", {
      action: "close_trade",
      tradeId: trade.id,
      tradeType: trade.type,
      tradeAmount: trade.amount,
      currentBalance,
    });
    await handleCloseTransaction();
  };

  return (
    <div className="fixed inset-0 bg-white z-50" style={{ pointerEvents: "auto" }}>
      <div className="flex flex-col h-full">
        <div className="sticky top-0 flex items-center p-4 border-b">
          <button
            onClick={() => {
              logUserActivity("button_click", { action: "close_modal", component: "TradeDetailsModal" });
              onClose();
            }}
            className="text-black"
          >
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h2 className="ml-4 text-xl font-medium text-black">Детали сделки</h2>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Результат</div>
            {resultAmount && (
              <div
                className={`text-lg font-medium ${
                  Number(resultAmount) >= 0 ? "text-green-500" : "text-red-500"
                }`}
              >
                {Number(resultAmount).toFixed(2)} USDT
              </div>
            )}
          </div>

          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Цена открытия</div>
            <div className="text-lg font-medium text-black">
              {formatPrice(trade.openPrice)} USDT
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Тип операции</div>
            <div className="text-lg font-medium text-black">
              {trade.type === "buy" ? "Вверх" : "Вниз"}
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Время открытия</div>
            <div className="text-lg font-medium text-black">{formatTime(trade.timestamp)}</div>
          </div>

          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Экспирация</div>
            <div className="text-lg font-medium text-black">{formatTime(trade.expiryTime)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}