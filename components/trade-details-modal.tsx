// components/trade-details-modal.tsx
"use client";

import { ArrowLeft, X } from "lucide-react";
import { useState, useEffect } from "react";
import { type TradeType } from "../lib/trade-details-handler";
import { logUserActivity } from "../lib/activity-logger";
import { formatPrice } from "@/lib/utils";
import type { Transaction } from "@/app/types/app";
import { calculateTradeResult } from "@/lib/trade-details-handler";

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
  const [profit, setProfit] = useState<number | null>(null);
  const [totalAmount, setTotalAmount] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [openPrice, setOpenPrice] = useState<number>(0);
  const [isWin, setIsWin] = useState<boolean>(false);
  const [userId, setUserId] = useState<string>("");
  const [debugUserSettings, setDebugUserSettings] = useState<Record<string, any>>({});
  
  // Safe check for window before using it
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const storedUserId = localStorage.getItem("user_id") || "";
      setUserId(storedUserId);
    }
  }, []);

  useEffect(() => {
    async function fetchUserSettings() {
      if (!userId) return;
      
      try {
        const response = await fetch(`/api/user/${userId}/settings?t=${Date.now()}`, {
          headers: {
            "Cache-Control": "no-cache",
            "Pragma": "no-cache",
          },
        });
        
        if (response.ok) {
          const data = await response.json();
          setDebugUserSettings(data);
        }
      } catch (err) {
        console.error("Error fetching user settings:", err);
      }
    }
    
    fetchUserSettings();
  }, [userId]);
  
  useEffect(() => {
    if (!isOpen || !trade) return;
    
    async function calculateResult() {
      setIsLoading(true);
      try {
        const tradeAmount = parseFloat(trade.amount);
        if (isNaN(tradeAmount)) throw new Error("Invalid trade amount");
        
        const result = await calculateTradeResult(tradeAmount, trade.type, trade.openPrice);
        
        // Extract values from the result
        setProfit(result.profit);
        setTotalAmount(result.totalAmount);
        setOpenPrice(result.openPrice);
        setIsWin(result.isWin);
        
        console.log("Trade details calculated:", {
          tradeAmount,
          profit: result.profit,
          totalAmount: result.totalAmount,
          openPrice: result.openPrice,
          isWin: result.isWin
        });
      } catch (err) {
        console.error("Error calculating trade result:", err);
      } finally {
        setIsLoading(false);
      }
    }
    
    calculateResult();
  }, [isOpen, trade]);

  if (!isOpen || !trade) return null;

  const handleCloseAndAddToBalance = async () => {
    try {
      if (typeof window === 'undefined') {
        console.log('Running in server environment, cannot update balance');
        return;
      }
      
      if (!trade || !totalAmount) {
        console.error("Cannot update balance: Missing trade or totalAmount");
        return;
      }
      
      console.warn(`
      ========= MANUAL TRADE CLOSING =========
      Trade ID: ${trade.id}
      User ID: ${userId}
      Trade Type: ${trade.type}
      Amount: ${trade.amount} USDT
      Profit: ${profit?.toFixed(2) || '0.00'} USDT
      Total to Add: ${totalAmount?.toFixed(2) || '0.00'} USDT
      ========================================
      `);
      
      // Only call the API if there's an amount to add
      if (totalAmount > 0) {
        console.log(`Adding ${totalAmount} USDT to balance from trade ${trade.id}`);
        
        // Strong cache-busting
        const timestamp = Date.now();
        const response = await fetch(`/api/balance?t=${timestamp}`, {
          method: "POST",
          headers: { 
            "Content-Type": "application/json",
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0"
          },
          body: JSON.stringify({
            user_id: userId,
            amount: totalAmount,
            operation: "trade_close_manual"
          }),
        });
        
        if (!response.ok) {
          throw new Error(`Failed to update balance: ${response.status}`);
        }
        
        const result = await response.json();
        console.log("Balance updated successfully:", result);
      } else {
        console.log("No amount to add to balance (zero or loss)");
      }
      
      onClose();
    } catch (err) {
      console.error("Error updating balance:", err);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-md">
        <div className="flex justify-between items-center p-4 border-b">
          <div className="font-medium">Детали сделки</div>
          <button onClick={onClose} className="text-gray-500">
            <X className="h-5 w-5" />
          </button>
        </div>
        
        <div className="p-4 space-y-4">
          <div>
            <div className="text-sm text-gray-500">ID сделки</div>
            <div>{trade.id}</div>
          </div>
          
          <div>
            <div className="text-sm text-gray-500">Тип операции</div>
            <div>{trade.type === "buy" ? "Вверх" : "Вниз"}</div>
          </div>
          
          <div>
            <div className="text-sm text-gray-500">Сумма</div>
            <div>{parseFloat(trade.amount).toFixed(2)} USDT</div>
          </div>
          
          <div>
            <div className="text-sm text-gray-500">Цена открытия</div>
            <div>
              {openPrice > 100000 
                ? "Значение скорректировано на 3000" 
                : formatPrice(openPrice)}
            </div>
          </div>
          
          <div>
            <div className="text-sm text-gray-500">Результат</div>
            {isLoading ? (
              <div className="animate-pulse">Загрузка...</div>
            ) : (
              <div className={profit && profit >= 0 ? "text-green-500" : "text-red-500"}>
                {profit !== null && (profit >= 0 ? "+" : "")}{profit?.toFixed(2) || "0.00"} USDT
              </div>
            )}
          </div>
          
          <div>
            <div className="text-sm text-gray-500">Время открытия</div>
            <div>{new Date(trade.timestamp).toLocaleString()}</div>
          </div>
          
          <div>
            <div className="text-sm text-gray-500">Время закрытия</div>
            <div>
              {trade.status === "completed"
                ? new Date(trade.expiryTime).toLocaleString()
                : "Активная"}
            </div>
          </div>
        </div>
        
        {trade.status === "active" && (
          <div className="p-4 border-t">
            <button
              onClick={handleCloseAndAddToBalance}
              className="w-full py-3 rounded-xl bg-red-500 text-white font-medium"
            >
              Закрыть сделку
            </button>
          </div>
        )}
      </div>
    </div>
  );
}