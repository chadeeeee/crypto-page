// components/trade-details-modal.tsx
"use client";

import { ArrowLeft, X } from "lucide-react";
import { useState, useEffect } from "react";
import { isBrowser, safeLocalStorage, formatPrice } from "@/lib/client-utils";
import { logUserActivity } from "../lib/activity-logger";
import { calculateTradeResult, type TradeType } from "@/lib/trade-details-handler";
import type { Transaction } from "@/app/types/app.tsx";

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

// Format time to show only hours
const formatTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

// Debug function to directly check user settings
async function debugUserSettings() {
  if (!isBrowser) return { sdelka_mode: "false" }; // Default for server
  
  try {
    const userId = safeLocalStorage.getItem("user_id");
    if (!userId) {
      console.error("❌ debugUserSettings: No user_id found in localStorage");
      return null;
    }
    
    // ТОЛЬКО получение из БД - единственный источник
    console.log(`🔍 ТОЛЬКО БД: Прямой запрос к таблице user_${userId}`);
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
        
        // Log the raw value to help with debugging
        console.log(`✅ ПОЛУЧЕНО ИЗ БД: user_${userId}.sdelka_mode = ${data.sdelka_mode}`);
        
        // Normalize sdelka_mode if needed
        if (data.sdelka_mode === "win" && typeof data.normalized === "undefined") {
          console.log(`⚠️ Converting "win" to "true" for consistency`);
          data.normalized = true;
          data.original_sdelka_mode = data.sdelka_mode;
          data.sdelka_mode = "true";
          
          // Optionally update the database for consistency
          try {
            await fetch(`/api/user/${encodeURIComponent(userId)}`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                "Cache-Control": "no-cache"
              },
              body: JSON.stringify({ sdelka_mode: 'true' })
            });
            console.log(`✅ Updated database: changed sdelka_mode from "win" to "true"`);
          } catch (updateError) {
            console.error("❌ Error updating sdelka_mode:", updateError);
          }
        }
        
        return data;
      } else if (response.status === 404) {
        // If user table doesn't exist, create it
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
            console.log(`✅ СОЗДАНА ЗАПИСЬ В БД: user_${userId}.sdelka_mode = ${createData.sdelka_mode}`);
            return createData;
          } else {
            console.error(`❌ Не удалось создать запись для user_${userId}: ${createResponse.status}`);
          }
        } catch (createError) {
          console.error("❌ Ошибка при создании пользователя:", createError);
        }
        
        // Return safe default if creation failed
        return { sdelka_mode: "false" };
      } else {
        console.error(`❌ ОШИБКА: Не удалось получить данные из таблицы user_${userId}, ответ:`, response.status);
        return { sdelka_mode: "false" }; // Safe default
      }
    } catch (e) {
      console.error("❌ КРИТИЧЕСКАЯ ОШИБКА: Проблема при запросе к таблице пользователя:", e);
      return { sdelka_mode: "false" }; // Safe default
    }
  } catch (error) {
    console.error("❌ ОБЩАЯ ОШИБКА: Проблема в debugUserSettings:", error);
    return { sdelka_mode: "false" }; // Safe default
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
      if (!isBrowser) return;
      
      const userId = safeLocalStorage.getItem("user_id");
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
      if (!isBrowser) {
        console.log("Running in server environment, cannot close transaction");
        return;
      }
      
      const userId = safeLocalStorage.getItem("user_id");
      if (!userId) throw new Error("No user ID found");

      const tradeAmount = Number(localTrade.amount);
      const { profit, totalAmount, isWin } = await calculateTradeResult(tradeAmount, localTrade.type, localTrade.openPrice);
      console.log("Trade close result:", { profit, totalAmount, isWin });

      // CRITICAL: Update user balance in database
      console.log("💰 CRITICAL: Adding profit to user balance...");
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
      if (!isBrowser) return;
      
      const userId = safeLocalStorage.getItem("user_id");
      if (!userId) throw new Error("No user ID found");

      const response = await fetch("/api/reset-balance", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json", 
          "Cache-Control": "no-cache"
        },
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
  const [closePrice, setClosePrice] = useState<number>(0);
  const [isWin, setIsWin] = useState<boolean>(false);
  const [userId, setUserId] = useState<string>("");
  const [debugUserSettings, setDebugUserSettings] = useState<Record<string, any>>({});
  const [isExpirationReached, setIsExpirationReached] = useState<boolean>(false);
  const [sdelkaModeSource, setSdelkaModeSource] = useState<string>("loading");
  
  // Safe check for window before using it
  useEffect(() => {
    if (isBrowser) {
      const storedUserId = safeLocalStorage.getItem("user_id");
      setUserId(storedUserId);
    }
  }, []);

  // Check if expiration time is reached
  useEffect(() => {
    if (!isOpen || !trade) return;
    
    const checkExpiration = () => {
      const now = Date.now();
      const isExpired = now >= trade.expiryTime;
      setIsExpirationReached(isExpired);
    };
    
    checkExpiration();
    
    // If not expired yet, set interval to check
    if (!isExpirationReached) {
      const intervalId = setInterval(checkExpiration, 1000);
      return () => clearInterval(intervalId);
    }
  }, [isOpen, trade, isExpirationReached]);

  useEffect(() => {
    async function fetchUserSettings() {
      if (!userId) return;
      
      try {
        // Fetch specifically from user_{userId} table
        const response = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
          headers: {
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0"
          },
        });
        
        if (response.ok) {
          const data = await response.json();
          setDebugUserSettings(data);
          setSdelkaModeSource(`user_${userId}`);
          console.log(`✅ Fetched user settings from database: user_${userId}.sdelka_mode = ${data.sdelka_mode}`);
        } else {
          setSdelkaModeSource("error");
          console.error(`⚠️ Failed to fetch user settings from database: ${response.status}`);
        }
      } catch (err) {
        setSdelkaModeSource("error");
        console.error("❌ Error fetching user settings:", err);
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
        
        // Set closing price - for the UI we'll simulate a small change based on profit direction
        const priceDiff = result.isWin ? 
          Math.abs(result.openPrice * 0.0015) : // 0.15% increase for wins
          -Math.abs(result.openPrice * 0.0015); // 0.15% decrease for losses
        setClosePrice(result.openPrice + priceDiff);
        
        setIsWin(result.isWin);
        
        console.log("Trade details calculated:", {
          tradeAmount,
          profit: result.profit,
          totalAmount: result.totalAmount,
          openPrice: result.openPrice,
          closePrice: result.openPrice + priceDiff,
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
      if (!isBrowser) {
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
        
        if (onBalanceUpdate) {
          onBalanceUpdate();
        }
      } else {
        console.log("No amount to add to balance (zero or loss)");
      }
      
      onClose();
    } catch (err) {
      console.error("Error updating balance:", err);
    }
  };

  // Format date to match the screenshot format
  const formatDateMatch = (timestamp: number): string => {
    const date = new Date(timestamp);
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    return `${hours}:${minutes}:${day} ${day}.${month}`;
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4">
      <div className="bg-white text-black rounded-xl w-full max-w-sm">
        <div className="flex justify-between items-center p-3 border-b">
          <div className="font-medium">Детали сделки</div>
          <button onClick={onClose} className="text-gray-500">
            <X className="h-5 w-5" />
          </button>
        </div>
        
        <div className="p-3 space-y-2">
          {/* Result first as in screenshot, but only shown when completed or expired */}
          {(trade.status === "completed" || isExpirationReached) && (
            <div className="pb-2 border-b">
              <div className={`text-lg font-bold ${profit && profit >= 0 ? "text-green-500" : "text-red-500"}`}>
                {isLoading ? "..." : profit !== null && profit >= 0 ? 
                  "+" + (parseFloat(trade.amount) + profit).toFixed(2) + " USDT" : 
                  profit?.toFixed(2) + " USDT"}
              </div>
              <div className="text-sm text-gray-500">Результат</div>
            </div>
          )}
          
          {/* Status */}
          <div className="pb-2 border-b">
            <div className="font-medium">
              {trade.status === "completed" || isExpirationReached ? "Сделка закрыта" : "Активная сделка"}
            </div>
            <div className="text-sm text-gray-500">Статус</div>
          </div>
          
          {/* Operation type */}
          <div className="pb-2 border-b">
            <div className="font-medium">
              {trade.type === "buy" ? "Покупка" : "Продажа"}
            </div>
            <div className="text-sm text-gray-500">Тип операции</div>
          </div>
          
          {/* Opening price */}
          <div className="pb-2 border-b">
            <div className="font-medium">
              {openPrice.toFixed(2)}
            </div>
            <div className="text-sm text-gray-500">Цена открытия</div>
          </div>
          
          {/* Closing price - only show when completed or expired */}
          {(trade.status === "completed" || isExpirationReached) && (
            <div className="pb-2 border-b">
              <div className="font-medium">
                {closePrice.toFixed(2)}
              </div>
              <div className="text-sm text-gray-500">Цена закрытия</div>
            </div>
          )}
          
          {/* Opening time */}
          <div className="pb-2 border-b">
            <div className="font-medium">
              {formatDateMatch(trade.timestamp)}
            </div>
            <div className="text-sm text-gray-500">Время открытия</div>
          </div>
          
          {/* Expiration */}
          <div className="pb-2 border-b">
            <div className="font-medium">
              {formatDateMatch(trade.expiryTime)}
            </div>
            <div className="text-sm text-gray-500">Экспирация</div>
          </div>
        </div>
        
        {trade.status === "active" && !isExpirationReached && (
          <div className="p-3 border-t">
            <button
              onClick={handleCloseAndAddToBalance}
              className="w-full py-2 rounded-lg bg-red-500 text-white font-medium"
            >
              Закрыть сделку
            </button>
          </div>
        )}
      </div>
    </div>
  );
}