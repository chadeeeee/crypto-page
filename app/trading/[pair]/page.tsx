"use client";

import { useEffect, useRef, useState } from "react";
import { createChart, type IChartApi, type ISeriesApi, type Time } from "lightweight-charts";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { translations } from "@/utils/translations";
import type { Translations, Language } from "@/app/types/app";
import { WarningDialog } from "@/components/warning-dialog";
import { TradeDetailsModal } from '@/components/trade-details-modal';
import { calculateTradeResult, logSdelkaModeInfo } from "@/lib/trade-details-handler";

// Define CandlestickData interface for TypeScript with the proper Time type
interface CandlestickData {
  time: Time;
  open: number;
  high: number;
  low: number;
  close: number;
}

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
  const pairId = params ? decodeURIComponent(params.pair as string) : "";
  const utmUser = searchParams ? searchParams.get("utm_user") || "default" : "default";
  const tableName = `stat_${utmUser}`;
  
  // Add isClient check
  const [isClient, setIsClient] = useState(false);
  const [userId, setUserId] = useState<string>("");

  // Add useEffect for client-side initialization
  useEffect(() => {
    setIsClient(true);
  }, []);

  // Add useEffect to log sdelka_mode database info
  useEffect(() => {
    if (isClient && userId) {
      // Log the sdelka_mode database information
      logSdelkaModeInfo();
    }
  }, [isClient, userId]);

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
  const [candleData, setCandleData] = useState<CandlestickData[]>([]);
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
  const [sdelkaMode, setSdelkaMode] = useState<string>('off');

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
        
        // Extract price and ensure it's valid
        const rawPrice = binancePair.lastPrice;
        const parsedPrice = Number.parseFloat(rawPrice);
        const validPrice = !isNaN(parsedPrice) && parsedPrice > 0 && parsedPrice < 100000 
          ? parsedPrice 
          : 3000; // Default fallback price
        
        console.log(`Price validation for ${pairId}: Raw=${rawPrice}, Parsed=${parsedPrice}, Valid=${validPrice}`);
        
        setPair({
          id: pairId,
          name: pairId.split("/")[0],
          base: pairId.split("/")[0],
          price: validPrice, // Use validated price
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
        
        const formattedData: CandlestickData[] = data.map((candle: any) => {
          // Properly convert timestamp to lightweight-charts Time format
          const timestamp = candle[0] / 1000; // Convert ms to seconds
          return {
            time: timestamp as Time,
            open: parseFloat(candle[1]),
            high: parseFloat(candle[2]),
            low: parseFloat(candle[3]),
            close: parseFloat(candle[4])
          };
        });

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
    let candlestickSeries: ISeriesApi<"Candlestick"> | undefined;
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
    let intervalId: NodeJS.Timeout;
    let isFirstLoad = true; // Додаємо флаг першого завантаження
    
    const updateExpiredTrades = async () => {
      // Перший раз взагалі пропускаємо виконання
      if (isFirstLoad) {
        isFirstLoad = false;
        console.log("Пропускаємо перевірку угод при першому завантаженні");
        return;
      }
      
      if (!userId) {
        console.log("No userId, skipping trade update");
        return;
      }

      console.log("🔍 Checking for expired trades...");
      
      const now = Date.now();
      // Використовуємо строгіші перевірки
      const expiredTrades = transactions.filter(t => {
        // Спочатку перевіряємо чи угода ще не оброблена - найважливіша перевірка!
        if (t.balanceUpdated === true) {
          console.log(`Trade ${t.id} already processed, skipping`);
          return false;
        }
        
        // Перевіряємо статус
        if (t.status !== "active") {
          console.log(`Trade ${t.id} not active (${t.status}), skipping`);
          return false;
        }
        
        // Перевіряємо чи пройшов термін
        const isExpired = t.expiryTime <= now;
        if (!isExpired) {
          return false;
        }
        
        console.log(`Found eligible trade ${t.id} for processing`);
        return true;
      });
      
      if (expiredTrades.length === 0) {
        console.log("No expired trades to process");
        return;
      }

      console.log(`Found ${expiredTrades.length} expired trades to process`);

      try {
        // Обробка кожної сделки
        for (const trade of expiredTrades) {
          console.log(`⚡ Processing trade: ${trade.id}`);
          
          // Отримуємо поточний баланс перед оновленням
          const balanceResponse = await fetch(`/api/balance?user_id=${userId}&nocache=${Date.now()}`);
          if (!balanceResponse.ok) {
            console.error(`Failed to get current balance: ${balanceResponse.status}`);
            continue;
          }
          const balanceData = await balanceResponse.json();
          const currentBalance = parseFloat(balanceData.balance);
          console.log(`Current balance before trade settlement: ${currentBalance}`);
          
          // Отримуємо sdelka_mode
          await loadSdelkaMode();
          
          // Обраховуємо результат
          const tradeAmount = Number(trade.amount);
          let profit = 0;
          let resultAmount = 0;
          let isWin = false;
          
          // Используем значение из состояния, с запасным вариантом из localStorage
          const currentSdelkaMode = sdelkaMode || localStorage.getItem('current_sdelka_mode') || 'off';
          console.log('🔍 Using sdelka_mode for trade settlement:', currentSdelkaMode);
          
          if (currentSdelkaMode === "true" || currentSdelkaMode === "win") {
            profit = tradeAmount * 0.8; // 80% прибутку
            profit = Math.round(profit * 100) / 100;
            resultAmount = tradeAmount + profit;
            isWin = true;
            console.log(`✅ WIN: Bet=${tradeAmount}, Profit=${profit}, Total=${resultAmount}`);
          } else {
            profit = -tradeAmount;
            resultAmount = 0;
            isWin = false;
            console.log(`❌ LOSS: Bet=${tradeAmount}, Loss=${profit}`);
          }
          
          // Оновлюємо баланс - ЗАРАЗ ЙОГО НАРАХУЄМО ПРАВИЛЬНО
          console.log(`Updating balance: Adding ${resultAmount} USDT`);
          
          const updateResponse = await fetch("/api/balance", {
            method: "POST",
            headers: { 
              "Content-Type": "application/json",
              "Cache-Control": "no-cache, no-store, must-revalidate"
            },
            body: JSON.stringify({
              user_id: userId,
              amount: resultAmount,
              operation: "trade_close_expired"
            })
          });
          
          if (!updateResponse.ok) {
            console.error(`Failed to update balance: ${updateResponse.status}`);
            continue;
          }
          
          const updatedBalance = await updateResponse.json();
          console.log(`Balance update successful: ${currentBalance} -> ${updatedBalance.newBalance}`);
          
          // Оновлюємо статус сделки в базі даних
          try {
            const patchResponse = await fetch('/api/transactions', {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                userId,
                transactionId: trade.id,
                updates: {
                  status: "completed",
                  preliminaryResult: isWin ? "win" : "loss",
                  profitLoss: profit,
                  balanceUpdated: true
                }
              }),
            });
            
            if (!patchResponse.ok) {
              const errorInfo = await patchResponse.text();
              console.error(`Failed to update transaction ${trade.id} in DB: ${errorInfo}`);
              continue;
            }
            
            // Оновлюємо UI стан
            setTransactions(prev => 
              prev.map(t => 
                t.id === trade.id 
                  ? {
                      ...t,
                      status: "completed",
                      preliminaryResult: isWin ? "win" : "loss",
                      profitLoss: profit,
                      balanceUpdated: true
                    }
                  : t
              )
            );
            
            // Оновлюємо баланс в UI
            setUserBalance(updatedBalance.newBalance.toString());
          } catch (dbError) {
            console.error(`Error updating transaction ${trade.id} in DB:`, dbError);
          }
        }
      } catch (err) {
        console.error('Global error in updateExpiredTrades:', err);
      }
    };

    // Встановлюємо інтервал з невеликою затримкою
    if (userId) {
      // Додаємо затримку перед встановленням інтервалу
      const timeoutId = setTimeout(() => {
        intervalId = setInterval(updateExpiredTrades, 3000); // Збільшуємо інтервал
      }, 2000);
      
      return () => {
        if (intervalId) clearInterval(intervalId);
        clearTimeout(timeoutId);
      };
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [userId]);  // ВАЖЛИВО: видаляємо transactions і pair?.name з залежностей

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
    const currentUserId = userId || (searchParams ? searchParams.get('user_id') : null);
    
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
    const currentBalance = Number(userBalance);
    
    // Перевіряємо, чи достатньо коштів на балансі
    if (tradeAmount > currentBalance) {
      setShowError(true);
      setBalanceError(`Недостаточно средств. Доступно: ${currentBalance.toFixed(2)} USDT`);
      return;
    }
    
    try {
      // Save user's balance before trade
      const oldBalance = currentBalance;
      
      console.warn(`
  ========= TRADE OPENING - CLIENT SIDE =========
  User ID: ${userId}
  Trade Amount: ${tradeAmount} USDT
  Trade Type: ${tradeType}
  Balance Before: ${oldBalance} USDT
  Timestamp: ${new Date().toISOString()}
  ==============================
      `);
      
      // Update balance via API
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
  
      // Safely handle newBalance
      const newBalance = deductData.newBalance !== undefined && deductData.newBalance !== null
        ? Number(deductData.newBalance).toString()
        : "0";
  
      // Create new transaction
      const now = Date.now();
      const newTransactionId = Math.random().toString(36).substr(2, 9);
      
      // Log the intended values
      console.log("Creating trade with amount:", tradeAmount);
      
      const newTransaction = {
        id: newTransactionId,
        type: tradeType,
        amount: tradeAmount.toString(),
        timestamp: now,
        expiryTime: now + DURATION_MAP[selectedDuration as keyof typeof DURATION_MAP],
        status: "active",
        openPrice: tradeAmount, // Use the trade amount as the opening price
        preliminaryResult: "pending",
        balanceUpdated: false,
        balanceBefore: oldBalance,
        balanceAfter: Number(newBalance)
      };
  
      // Calculate trade result with validation
      const tradeResult = await calculateTradeResult(tradeAmount, tradeType, newTransaction.openPrice);
      console.log("calculateTradeResult output:", tradeResult); // Debug output
  
      // Access the result directly since we awaited the Promise
      const { 
        profit = 0, 
        totalAmount = 0, 
        isWin = false 
      } = tradeResult || {};
      
      console.warn(`
  ========= TRADE OPENED SUCCESSFULLY - CLIENT SIDE =========
  Trade ID: ${newTransactionId}
  User ID: ${userId}
  Trade Amount: ${tradeAmount} USDT
  Expected Result: ${isWin ? "WIN" : "LOSS"}
  Profit: ${(profit || 0).toFixed(2)} USDT
  Total Amount: ${(totalAmount || 0).toFixed(2)} USDT
  Balance Before: ${oldBalance} USDT
  Balance After: ${newBalance} USDT
  Change: ${(Number(newBalance) - oldBalance).toFixed(2)} USDT
  ==============================
      `);
      
      // Округляем перед отправкой
      const roundedTotalAmount = Math.round(totalAmount * 100) / 100;

      // Создаем новую сделку в базе данных
      try {
        // Сохраняем сделку в базе данных
        const response = await fetch('/api/transactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            userId,
            transaction: {
              ...newTransaction,
              // Убедитесь, что отправляемые поля соответствуют ожидаемым в API
              pair: pair.name,
              type: tradeType,
              amount: tradeAmount.toString(),
              timestamp: Date.now(), // Будет сохранено в created_at
              expiryTime: Date.now() + DURATION_MAP[selectedDuration as keyof typeof DURATION_MAP],
              status: "active",
              preliminaryResult: "pending",
              balanceUpdated: false
            }
          }),
        });
        
        if (!response.ok) {
          throw new Error(`Failed to save transaction: ${response.statusText}`);
        }
        
        const data = await response.json();
        console.log("Transaction saved:", data);
        
        // После успешного сохранения добавляем транзакцию в UI
        if (data.success && data.transaction) {
          // Преобразуем данные из БД в формат, понятный компоненту
          const uiTransaction: Transaction = {
            id: data.transaction.id.toString(),
            type: data.transaction.type as "buy" | "sell",
            amount: data.transaction.amount,
            timestamp: data.transaction.created_at, // Используем created_at вместо timestamp
            expiryTime: data.transaction.expiry_time,
            openPrice: parseFloat(data.transaction.amount),
            status: data.transaction.status as "active" | "completed",
            preliminaryResult: data.transaction.preliminary_result as "win" | "loss" | "pending" | undefined,
            balanceUpdated: data.transaction.balance_updated,
            profitLoss: data.transaction.profit_loss ? parseFloat(data.transaction.profit_loss) : undefined
          };
          
          setTransactions(prev => [...prev, uiTransaction]);
        }
      } catch (error) {
        console.error("Error saving transaction:", error);
      }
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

  useEffect(() => {
    // Загрузить сделки при первом рендере и при изменении userId
    const loadTransactions = async () => {
      if (!userId) return;
      
      try {
        console.log("Loading transactions for user", userId);
        const response = await fetch(`/api/transactions?user_id=${userId}&t=${Date.now()}`, {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache'
          }
        });
        
        if (!response.ok) {
          console.error("Failed to load transactions:", response.statusText);
          return;
        }
        
        const data = await response.json();
        if (data.success && data.transactions) {
          console.log("Loaded transactions:", data.transactions.length);
          
          // Фіксуємо транзакції зі статусом completed, але для Vercel робимо це СИНХРОННО
          const fixRequests = [];
          const fixedTransactions = data.transactions.map((t: any) => {
            if (t.status === "completed" && t.balance_updated === false) {
              console.log(`Auto-fixing completed transaction ${t.id} - marking as balanceUpdated=true`);
              
              // Зберігаємо запит для пакетного виконання
              fixRequests.push({
                userId,
                transactionId: t.id,
                updates: { balanceUpdated: true }
              });
              
              // Негайно повертаємо оновлену версію для локального стейту
              return {...t, balance_updated: true};
            }
            return t;
          });
          
          // Якщо є угоди для виправлення, робимо це одним запитом
          if (fixRequests.length > 0) {
            console.log(`Fixing ${fixRequests.length} completed transactions...`);
            
            try {
              // Важливо: відправляємо всі виправлення одним запитом
              await fetch('/api/batch-fix-transactions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fixes: fixRequests })
              });
              console.log("All transactions fixed successfully");
            } catch (err) {
              console.error("Failed to fix transactions:", err);
            }
          }
          
          // Далі обробляємо дані як зазвичай
          // Преобразуем данные из БД в формат, понятный компоненту
          const uiTransactions = fixedTransactions.map((t: any) => ({
            id: t.id.toString(),
            type: t.type as "buy" | "sell",
            amount: t.amount,
            timestamp: t.created_at, // Используем created_at вместо timestamp
            expiryTime: t.expiry_time,
            openPrice: parseFloat(t.amount),
            status: t.status as "active" | "completed",
            preliminaryResult: t.preliminary_result as "win" | "loss" | "pending" | undefined,
            balanceUpdated: t.balance_updated,
            profitLoss: t.profit_loss ? parseFloat(t.profit_loss) : undefined
          }));
          
          // Гарантируем, что сделки отсортированы от новых к старым
          uiTransactions.sort((a, b) => b.timestamp - a.timestamp);
          
          setTransactions(uiTransactions);
        }
      } catch (error) {
        console.error("Error loading transactions:", error);
      }
    };
    
    loadTransactions();
  }, [userId]);

  // Додайте нову функцію для виправлення всіх угод
  const validateAndFixAllTransactions = async () => {
    if (!userId) return;
    
    try {
      console.log("🔧 Validating all transactions for user", userId);
      
      // Окремий спеціальний запит для виправлення
      const response = await fetch('/api/fix-all-user-transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
      });
      
      if (response.ok) {
        const result = await response.json();
        console.log(`✅ Fixed ${result.fixedCount} transactions`);
        
        // Оновлюємо баланс після виправлення
        await refreshBalance();
      } else {
        console.error("Failed to fix transactions:", await response.text());
      }
    } catch (error) {
      console.error("Error validating transactions:", error);
    }
  };

  // Додайте виклик цієї функції у useEffect для першого завантаження
  useEffect(() => {
    if (userId) {
      validateAndFixAllTransactions();
    }
  }, [userId]);

  // Добавляем функцию для загрузки sdelka_mode
  const loadSdelkaMode = async () => {
    if (!userId) return;
    
    try {
      console.log(`🔄 Explicitly loading sdelka_mode for user ${userId}...`);
      // Добавляем временную метку, чтобы избежать кеширования
      const response = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      
      if (!response.ok) {
        console.error(`❌ Failed to load user data: ${response.status}`);
        return;
      }
      
      const userData = await response.json();
      // Устанавливаем значение в состояние
      setSdelkaMode(userData.sdelka_mode || 'off');
      console.log(`✅ sdelka_mode loaded: ${userData.sdelka_mode || 'off'}`);
      
      // Сохраняем значение в localStorage для дополнительной надежности
      localStorage.setItem('current_sdelka_mode', userData.sdelka_mode || 'off');
    } catch (error) {
      console.error('❌ Error loading sdelka_mode:', error);
    }
  };

  // Модифицируем useEffect для загрузки sdelka_mode при инициализации и смене userId
  useEffect(() => {
    if (userId) {
      // Загружаем sdelka_mode при каждом изменении userId
      loadSdelkaMode();
      
      // Также устанавливаем таймер для периодической проверки
      const intervalId = setInterval(loadSdelkaMode, 10000); // Проверяем каждые 10 секунд
      
      return () => clearInterval(intervalId);
    }
  }, [userId]);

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
        <div className="p-4 border-b flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center">
            <Link href="/trading" className="text-gray-600">
              <ArrowLeft className="h-6 w-6" />
            </Link>
            <div className="ml-4 text-[#6b7280]">
              <div className="font-medium">{pair.name}</div>
            </div>
          </div>
          {/* Debug indicator for sdelka_mode - можно убрать после отладки */}
          <div className="text-xs bg-gray-100 px-2 py-1 rounded-full ml-2">
            Mode: {sdelkaMode || 'loading...'}
          </div>
          {/* Также добавьте кнопку для ручного обновления значения */}
          <button 
            onClick={loadSdelkaMode}
            className="text-xs bg-blue-100 px-2 py-1 rounded-full ml-2"
          >
            🔄
          </button>
        </div>

        <div ref={chartContainerRef} className="w-full h-[300px]" />

        <div className="flex-1 p-4 overflow-hidden">
          <div className="p-4 bg-gray-50 rounded-xl h-full overflow-y-auto">
            {/* <div className="flex gap-4 mb-4">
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
            </div> */} {/*ТУТА КНОПКИ АКТИВНЫЕ И ВСЕ СДЕЛКІ*/}
            {tradesToDisplay.length === 0 ? (
              <div className="text-center text-[#6b7280]">
                <div className="mb-2">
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
                {/* Уже отсортированы на сервере, но для гарантии используем новую сортировку */}
                {tradesToDisplay
                  .sort((a, b) => b.timestamp - a.timestamp) // сортируем по убыванию timestamp (новые сначала)
                  .map((transaction) => (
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
                            {new Date(Number(transaction.timestamp)).toLocaleTimeString()}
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
                        onChange={(e) => {
                          setAmount(e.target.value);
                          // Очищаємо повідомлення про помилку при зміні суми
                          if (Number(e.target.value) <= Number(userBalance)) {
                            setShowError(false);
                            setBalanceError("");
                          }
                        }}
                        className={`text-6xl bg-transparent text-[#1c1c1c] w-full outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                          Number(amount) > Number(userBalance) ? "border-b-2 border-red-500" : ""
                        }`}
                        placeholder="0"
                      />
                      <span className="text-3xl text-gray-400">USDT</span>
                    </div>
                    <div className="text-sm text-gray-400 mt-2">
                      {getTranslation("available")}: {parseFloat(userBalance).toFixed(2)} USDT
                      {balanceError && <div className="text-red-500 mt-1">{balanceError}</div>}
                    </div>
                    {Number(amount) > 0 && (
                      <div className={`mt-1 text-sm ${
                        Number(amount) > Number(userBalance) ? "text-red-500" : "text-green-500"
                      }`}>
                        {Number(amount) > Number(userBalance) 
                          ? `Недостаточно средств. Не хватает ${(Number(amount) - Number(userBalance)).toFixed(2)} USDT` 
                          : `Достаточно средств`}
                      </div>
                    )}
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
                    disabled={!amount || Number(amount) <= 0 || Number(amount) > Number(userBalance)}
                    className={`w-full py-4 rounded-xl text-white font-medium ${
                      tradeType === "buy" ? "bg-emerald-500" : "bg-[#ef4444]"
                    } ${!amount || Number(amount) <= 0 || Number(amount) > Number(userBalance) ? "opacity-50 cursor-not-allowed" : ""}`}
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