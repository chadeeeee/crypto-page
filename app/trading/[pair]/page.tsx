"use client";

import { useEffect, useRef, useState } from "react";
import { createChart, type IChartApi, type CandlestickSeriesApi } from "lightweight-charts";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { translations } from "@/utils/translations";
import type { Translations, Language } from "@/app/types/app";
import { WarningDialog } from "@/components/warning-dialog";
import { TradeDetailsModal } from '@/components/trade-details-modal';
import { calculateTradeResult } from "@/lib/trade-details-handler";

interface Transaction {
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
  timeToClose?: number; // in seconds
  profitLoss?: number;
}

const DURATION_MAP = {
  "30s": 30 * 1000,
  "1m": 60 * 1000,
  "5m": 5 * 60 * 1000,
  "15m": 15 * 60 * 1000,
  "30m": 30 * 60 * 1000,
  "1h": 60 * 60 * 1000,
};

export default function TradingPairPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const pairId = decodeURIComponent(params.pair as string);
  const utmUser = searchParams.get("utm_user") || "default";
  const tableName = `stat_${utmUser}`;
  
  // Add isClient check
  const [isClient, setIsClient] = useState(false);
  const [userId, setUserId] = useState<string>("");

  // Add useEffect for client-side initialization
  useEffect(() => {
    setIsClient(true);
  }, []);

  // Update userId initialization
  useEffect(() => {
    if (!isClient) return;

    // First try to get from searchParams
    const params = new URLSearchParams(window.location.search);
    const urlUserId = params.get('user_id');

    // Then try appParams from localStorage
    let storedUserId = '';
    try {
      const appParams = localStorage.getItem('appParams');
      if (appParams) {
        const parsed = JSON.parse(appParams);
        storedUserId = parsed.user_id;
      }
    } catch (e) {
      console.warn('Failed to parse appParams:', e);
    }

    // Finally try direct localStorage
    const localUserId = localStorage.getItem("user_id");
    
    // Use in order of priority
    const effectiveUserId = urlUserId || storedUserId || localUserId;
    
    if (effectiveUserId) {
      setUserId(effectiveUserId);
      localStorage.setItem("user_id", effectiveUserId);
      console.log("Using user_id:", effectiveUserId);
    } else {
      console.warn("No user_id found in any source");
    }
  }, [isClient, searchParams]);

  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [candleData, setCandleData] = useState<
    { time: number; open: number; high: number; low: number; close: number }[]
  >([]);
  const [tradeType, setTradeType] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("");
  const [pair, setPair] = useState<any>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [showTradeMenu, setShowTradeMenu] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState("30s");
  const [language, setLanguage] = useState<Language>("ru");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isTradingEnabled, setIsTradingEnabled] = useState(true);
  const [isWarningOpen, setIsWarningOpen] = useState(false);
  const [statusColor, setStatusColor] = useState("white");
  const [selectedTrade, setSelectedTrade] = useState<Transaction | null>(null);
  const [showActiveOnly, setShowActiveOnly] = useState(false);
  const [userBalance, setUserBalance] = useState<string>("0");
  const [balanceError, setBalanceError] = useState<string>("");
  const [showError, setShowError] = useState(false);

  useEffect(() => {
    const storedParams = localStorage.getItem("appParams");
    if (storedParams) {
      const parsedParams = JSON.parse(storedParams);
      setIsTradingEnabled(parsedParams.trading_enabled ?? true);
      console.log("Trading enabled from localStorage:", parsedParams.trading_enabled);
    }
  }, []);

  useEffect(() => {
    const savedLanguage = localStorage.getItem("preferred-language") as Language;
    setLanguage(savedLanguage || "ru");
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setTransactions((prev) =>
        prev.map((t) => {
          if (t.expiryTime <= now && t.status === "active") {
            return { ...t, status: "completed" };
          }
          return t;
        })
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const fetchPair = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch("https://api.binance.com/api/v3/ticker/24hr");
        if (!response.ok) throw new Error("Failed to fetch pair data");
        const data = await response.json();
        const binancePair = data.find((p: any) => p.symbol === pairId.split("/")[0] + "USDT");
        if (!binancePair) throw new Error(`Pair ${pairId} not found`);
        setPair({
          id: pairId,
          name: pairId.split("/")[0],
          base: pairId.split("/")[0],
          price: Number.parseFloat(binancePair.lastPrice),
          change: Number.parseFloat(binancePair.priceChangePercent),
          icon: `https://s2.coinmarketcap.com/static/img/coins/64x64/1.png`,
          bgColor: "bg-white",
        });
      } catch (error) {
        console.error("Error fetching pair data:", error);
        setError("Не вдалося завантажити дані про торгову пару.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchPair();
  }, [pairId]);

  useEffect(() => {
    const fetchCandlestickData = async () => {
      if (!pair) return;

      try {
        const symbol = pair.base + 'USDT';
        const interval = '5m'; // You can make this configurable
        const response = await fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=100`);
        
        if (!response.ok) {
          throw new Error('Failed to fetch candlestick data');
        }

        const data = await response.json();
        
        const formattedData: CandlestickData[] = data.map((candle: any) => ({
          time: candle[0] / 1000, // Convert to seconds
          open: parseFloat(candle[1]),
          high: parseFloat(candle[2]),
          low: parseFloat(candle[3]),
          close: parseFloat(candle[4])
        }));

        setCandleData(formattedData);
      } catch (error) {
        console.error('Error fetching candlestick data:', error);
      }
    };

    if (pair) {
      fetchCandlestickData();
    }
  }, [pair]);

  useEffect(() => {
    if (!chartContainerRef.current || !pair || candleData.length === 0) return;

    let chart: IChartApi | undefined;
    let candlestickSeries: CandlestickSeriesApi | undefined;
    let isDisposed = false;

    const initializeChart = () => {
      if (!chartContainerRef.current || isDisposed) return;
      
      const containerWidth = chartContainerRef.current.offsetWidth || 600;
      chart = createChart(chartContainerRef.current, {
        width: containerWidth,
        height: 300,
        layout: { background: { color: "#ffffff" }, textColor: "#333333" },
        grid: { vertLines: { color: "#f0f0f0" }, horzLines: { color: "#f0f0f0" } },
      });
      
      candlestickSeries = chart.addCandlestickSeries();
      
      // Set the candlestick data
      if (candlestickSeries && candleData.length > 0) {
        candlestickSeries.setData(candleData);
      }
    };

    initializeChart();

    const handleResize = () => {
      if (chart && chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.offsetWidth });
      }
    };
    window.addEventListener("resize", handleResize);

    return () => {
      isDisposed = true;
      window.removeEventListener("resize", handleResize);
      if (chart) {
        try {
          chart.remove();
        } catch (e) {
          console.warn("Chart cleanup warning:", e);
        }
      }
    };
  }, [pair, candleData]);

  useEffect(() => {
    async function fetchStatus() {
      try {
        console.log("Fetching status for table:", tableName);
        const res = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}`, {
          method: "GET",
          headers: {
            "Cache-Control": "no-cache",
          },
        });

        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const data = await res.json();
        console.log("Received status data:", data);

        setStatusColor(data.color || "white");
      } catch (err) {
        console.error("Error fetching status:", err);
        setStatusColor("white");
      }
    }

    if (tableName) {
      console.log("Initiating status fetch for table:", tableName);
      fetchStatus();
    }
  }, [tableName]);

  useEffect(() => {
    let timeoutId: NodeJS.Timeout;
    const updateExpiredTrades = async () => {
      if (!userId) {
        console.log("No userId, skipping trade update");
        return;
      }

      try {
        // Get user data and settings
        const userTableName = `user_${userId}`;
        console.log('🔍 Checking trades for user:', userId);
        
        // Fetch user data with sdelka_mode
        const userResponse = await fetch(`/api/user/${userId}`);
        if (!userResponse.ok) throw new Error('Failed to fetch user data');
        const userData = await userResponse.json();
        
        const sdelkaMode = userData.sdelka_mode || 'off';
        console.log('🎯 Current sdelka_mode:', sdelkaMode);

        // Fetch win percent from settings
        const settingsResponse = await fetch('/api/settings');
        const settings = await settingsResponse.json();
        const winPercent = settings.win_percent || 0.8;
        console.log('📊 Win percent:', winPercent);

        // Process each active trade
        for (const trade of transactions) {
          if (trade.expiryTime <= Date.now() && trade.status === "active" && !trade.balanceUpdated) {
            console.log('⚡ Processing trade:', trade.id);
            const tradeAmount = Number(trade.amount);
            let resultAmount = 0;
            let isWin = false;

            if (sdelkaMode === "win") {
              const profit = tradeAmount * winPercent;
              resultAmount = tradeAmount + profit;
              isWin = true;
              console.log(`WIN MODE: Amount = ${tradeAmount}, Profit = ${profit}, Total to add = ${resultAmount}`);
            } else if (sdelkaMode === "lose") {
              resultAmount = 0;
              isWin = false;
              console.log(`LOSE MODE: No amount added, user loses bet of ${tradeAmount}`);
            } else {
              isWin = Math.random() > 0.5;
              if (isWin) {
                const profit = tradeAmount * winPercent;
                resultAmount = tradeAmount + profit;
                console.log(`OFF MODE (WIN): Amount = ${tradeAmount}, Profit = ${profit}, Total to add = ${resultAmount}`);
              } else {
                resultAmount = 0;
                console.log(`OFF MODE (LOSS): No amount added`);
              }
            }

            // Update balance in database
            console.log('💰 Updating balance...');
            const updateResponse = await fetch("/api/balance", {
              method: "POST",
              headers: { 
                "Content-Type": "application/json",
                "Cache-Control": "no-cache"
              },
              body: JSON.stringify({
                user_id: userId,
                amount: resultAmount,
                operation: "trade_close",
                mode: sdelkaMode
              })
            });

            if (!updateResponse.ok) {
              throw new Error('Failed to update balance');
            }

            const updatedBalance = await updateResponse.json();
            console.log('💵 Balance updated:', updatedBalance);
            console.log(`Trade closed at ${new Date().toLocaleString()}: Added ${resultAmount} USDT to DB Table: ${userTableName}, Column: balance`);

            // Additional logging for fund replenishment:
            console.log("Balance replenishment details:", updatedBalance);
            console.log(`Trade closed at ${new Date().toLocaleString()}: Added ${resultAmount} USDT to DB Table: user_${userId}, Column: balance`);

            // Update transaction in UI
            const updatedTrade: Transaction = {
              ...trade,
              status: "completed",
              preliminaryResult: isWin ? "win" : "loss",
              profitLoss: isWin ? resultAmount - tradeAmount : -tradeAmount,
              balanceUpdated: true
            };

            setTransactions(prev => 
              prev.map(t => t.id === trade.id ? updatedTrade : t)
            );

            console.log(`
🎉 Trade completed:
------------------
User ID: ${userId}
Mode: ${sdelkaMode}
Initial amount: ${tradeAmount} USDT
Final result: ${isWin ? '+' : '-'}${isWin ? resultAmount - tradeAmount : tradeAmount} USDT
New balance: ${updatedBalance.balance} USDT
------------------`);

            await refreshBalance();
          }
        }
      } catch (err) {
        console.error("❌ Trade update error:", err);
      }
    };

    if (userId && transactions.some(t => t.status === "active" && !t.balanceUpdated)) {
      timeoutId = setTimeout(updateExpiredTrades, 5000);
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [userId, transactions]);

  const tradesToDisplay = showActiveOnly
    ? transactions.filter((trade) => trade.status === "active")
    : transactions;

  useEffect(() => {
    const fetchUserBalance = async () => {
      if (!userId) {
        console.log("No user_id available yet");
        return;
      }

      try {
        const response = await fetch(`/api/balance?user_id=${userId}`);
        const data = await response.json();

        if (data.error) {
          throw new Error(data.error);
        }

        setUserBalance(data.balance.toString());
        console.log("Balance set to:", data.balance);
      } catch (error) {
        console.error("Failed to fetch balance:", error);
        setShowError(true);
        setBalanceError("Ошибка при получении баланса");
      }
    };

    if (userId) {
      fetchUserBalance();
    }
  }, [userId]);

  const refreshBalance = async (): Promise<number> => {
    const currentUserId = userId || searchParams.get('user_id');
    
    if (!currentUserId) {
      console.warn("No userId available for balance refresh");
      return 0;
    }

    try {
      // Add cache-busting and ensure fresh data
      const response = await fetch(`/api/balance?user_id=${encodeURIComponent(currentUserId)}&t=${Date.now()}`, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache'
        }
      });
      
      if (!response.ok) {
        throw new Error("Failed to refresh balance");
      }
      
      const data = await response.json();
      const balance = data.balance?.toString() || "0";
      
      // Update local state with fresh DB value
      setUserBalance(balance);
      return Number(parseFloat(balance));
    } catch (err) {
      console.error("Failed to refresh balance:", err);
      return 0; // Return 0 instead of cached value on error
    }
  };

  const handleTrade = async () => {
    if (!userId) {
      setShowError(true);
      setBalanceError("Ошибка: не найден ID пользователя");
      return;
    }

    const tradeAmount = Number(parseFloat(amount));
    
    try {
      // Save user's balance before trade
      const oldBalance = Number(userBalance);
      
      // Додаємо лог відкриття угоди в браузерній консолі
      console.warn(`
========= TRADE OPENING - CLIENT SIDE =========
User ID: ${userId}
Trade Amount: ${tradeAmount} USDT
Trade Type: ${tradeType}
Balance Before: ${oldBalance} USDT
Timestamp: ${new Date().toISOString()}
==============================
      `);
      
      // Оновлюємо баланс через API
      const deductResponse = await fetch("/api/balance", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Cache-Control": "no-cache"
        },
        body: JSON.stringify({
          user_id: userId,
          amount: -tradeAmount,
          operation: "trade_open"
        }),
      });

      if (!deductResponse.ok) {
        throw new Error("Failed to update balance");
      }

      const deductData = await deductResponse.json();
      
      // Створюємо нову транзакцію
      const now = Date.now();
      const newTransactionId = Math.random().toString(36).substr(2, 9);
      const newTransaction = {
        id: newTransactionId,
        type: tradeType,
        amount: tradeAmount.toString(),
        timestamp: now,
        expiryTime: now + DURATION_MAP[selectedDuration as keyof typeof DURATION_MAP],
        status: "active",
        openPrice: tradeAmount,
        preliminaryResult: "pending",
        balanceUpdated: false,
        balanceBefore: oldBalance,
        balanceAfter: deductData.newBalance
      };

      // Обчислюємо результат угоди
      const { profit, totalAmount, isWin } = calculateTradeResult(tradeAmount, tradeType);

      // Логуємо відкриття угоди з результатом
      console.warn(`
========= TRADE OPENED SUCCESSFULLY - CLIENT SIDE =========
Trade ID: ${newTransactionId}
User ID: ${userId}
Trade Amount: ${tradeAmount} USDT
Expected Result: ${isWin ? "WIN" : "LOSS"}
Profit: ${profit.toFixed(2)} USDT
Total Amount: ${totalAmount.toFixed(2)} USDT
Balance Before: ${oldBalance} USDT
Balance After: ${deductData.newBalance} USDT
Change: ${(deductData.newBalance - oldBalance).toFixed(2)} USDT
==============================
      `);

      setTransactions(prev => [...prev, newTransaction]);
      setUserBalance(deductData.newBalance.toString());
      setAmount("");
      setShowError(false);
      setBalanceError("");
      setShowTradeMenu(false);

    } catch (error) {
      console.error("Trade error:", error);
      setShowError(true);
      setBalanceError("Ошибка при открытии сделки");
    }
  };

  const handleTradeButtonClick = (type: "buy" | "sell") => {
    setTradeType(type);
    setShowTradeMenu(true);
  };

  const getTranslation = (key: keyof Translations) => {
    const translation = translations[key];
    if (translation && typeof translation === "object" && language in translation) {
      return translation[language as keyof typeof translation];
    }
    return key;
  };

  if (isLoading) {
    return <div className="bg-white"></div>;
  }

  if (error || !pair) {
    return (
      <div className="min-h-screen flex items-center justify-center text-red-500">
        {error || "Торгова пара не знайдена."}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <div className="flex flex-col h-full">
        <div className="p-4 border-b flex items-center bg-white sticky top-0 z-10">
          <Link href="/trading" className="text-gray-600">
            <ArrowLeft className="h-6 w-6" />
          </Link>
          <div className="ml-4 text-[#6b7280]">
            <div className="font-medium">{pair.name}</div>
          </div>
        </div>

        <div ref={chartContainerRef} className="w-full h-[300px]" />

        <div className="flex-1 p-4 overflow-hidden">
          <div className="p-4 bg-gray-50 rounded-xl h-full overflow-y-auto">
            <div className="flex gap-4 mb-4">
              <button
                onClick={() => setShowActiveOnly(false)}
                className={`flex-1 py-2 rounded ${
                  !showActiveOnly ? "bg-blue-500 text-white" : "bg-gray-200 text-black"
                }`}
              >
                Все
              </button>
              <button
                onClick={() => setShowActiveOnly(true)}
                className={`flex-1 py-2 rounded ${
                  showActiveOnly ? "bg-blue-500 text-white" : "bg-gray-200 text-black"
                }`}
              >
                Активные
              </button>
            </div>
            {tradesToDisplay.length === 0 ? (
              <div className="text-center text-[#6b7280]">
                <div class="mb-2">
                  <svg
                    className="w-12 h-12 mx-auto text-gray-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                </div>
                <div>{getTranslation("noDeals")}</div>
              </div>
            ) : (
              <div className="space-y-2">
                {tradesToDisplay.map((transaction) => (
                  <div
                    key={transaction.id}
                    className="p-2 bg-white rounded-sm cursor-pointer hover:bg-gray-50 ml-auto text-sm"
                    onClick={() => {
                      console.log("Transaction clicked:", transaction);
                      setSelectedTrade(transaction);
                    }}
                  >
                    <div className="flex justify-between items-center">
                      <div className="text-[#6b7280]">
                        <div>
                          {transaction.type === "buy" ? getTranslation("buy") : getTranslation("sell")}
                        </div>
                        <div className="text-xs">
                          {new Date(transaction.timestamp).toLocaleTimeString()}
                        </div>
                      </div>
                      <div className="text-right text-[#6b7280]">
                        <div>{transaction.amount} USDT</div>
                        {transaction.status === "active" && (
                          <div className="text-xs">
                            {Math.max(0, Math.ceil((transaction.expiryTime - Date.now()) / 1000))}s
                          </div>
                        )}
                        {transaction.status === "completed" && transaction.profitLoss !== undefined && (
                          <div
                            className={`text-xs ${
                              transaction.profitLoss >= 0
                                ? "text-green-500"
                                : "text-red-500"
                            }`}
                          >
                            {transaction.profitLoss > 0 ? "+" : ""}{transaction.profitLoss.toFixed(2)} USDT
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <TradeDetailsModal
          isOpen={!!selectedTrade}
          trade={selectedTrade!}
          onClose={() => setSelectedTrade(null)}
        />

        <div className="p-4 bg-white border-t">
          <div className="flex gap-4">
            <button
              onClick={() => handleTradeButtonClick("buy")}
              className="flex-1 py-3 rounded-xl text-white font-medium bg-emerald-500"
            >
              {getTranslation("buy")}
            </button>
            <button
              onClick={() => handleTradeButtonClick("sell")}
              className="flex-1 py-3 rounded-xl text-white font-medium bg-[#ef4444]"
            >
              {getTranslation("sell")}
            </button>
          </div>

          {showTradeMenu && (
            <div className="fixed bottom-0 left-0 right-0 bg-white z-50">
              <div className="flex flex-col h-full">
                <div className="p-4 border-b flex items-center">
                  <button onClick={() => setShowTradeMenu(false)} className="text-gray-600">
                    <ArrowLeft className="h-6 w-6" />
                  </button>
                  <div className="ml-4 text-[#6b7280]">
                    <div className="font-medium">
                      {tradeType === "buy" ? getTranslation("buying") : getTranslation("selling")}
                    </div>
                  </div>
                </div>

                <div className="p-4 flex-1">
                  <div className="mb-4">
                    <div className="flex items-baseline gap-2">
                      <input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="text-6xl bg-transparent text-[#1c1c1c] w-full outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        placeholder="0"
                      />
                      <span className="text-3xl text-gray-400">USDT</span>
                    </div>
                    <div className="text-sm text-gray-400 mt-2">
                      {getTranslation("available")}: {parseFloat(userBalance).toFixed(2)} USDT
                      {balanceError && <div className="text-red-500 mt-1">{balanceError}</div>}
                    </div>
                  </div>

                  <div className="flex gap-2 mb-4 overflow-x-auto">
                    {Object.keys(DURATION_MAP).map((time) => (
                      <button
                        key={time}
                        onClick={() => setSelectedDuration(time)}
                        className={`px-4 py-2 rounded whitespace-nowrap ${
                          selectedDuration === time
                            ? "bg-gray-200 text-gray-800"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {time}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 border-t">
                  <button
                    onClick={() => {
                      handleTrade();
                      setShowTradeMenu(false);
                    }}
                    disabled={!amount || Number(amount) <= 0}
                    className={`w-full py-4 rounded-xl text-white font-medium ${
                      tradeType === "buy" ? "bg-emerald-500" : "bg-[#ef4444]"
                    } ${!amount || Number(amount) <= 0 ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {tradeType === "buy"
                      ? `${getTranslation("buy")} ${pair?.base}`
                      : `${getTranslation("sell")} ${pair?.base}`}
                  </button>
                  <button
                    onClick={() => setShowTradeMenu(false)}
                    className="w-full mt-2 py-4 text-gray-600 font-medium"
                  >
                    {getTranslation("back")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <WarningDialog
          isOpen={isWarningOpen}
          onClose={() => setIsWarningOpen(false)}
          title="Уведомление"
          message="На данный момент вы не можете открыть сделку"
        />
      </div>

      {showError && (
        <div className="fixed top-4 right-4 bg-red-500 text-white px-4 py-2 rounded shadow-lg z-50">
          {balanceError}
          <button onClick={() => setShowError(false)} className="ml-2 font-bold">
            ×
          </button>
        </div>
      )}
    </div>
  );
}