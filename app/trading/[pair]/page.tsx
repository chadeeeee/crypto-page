'use client'

import { useEffect, useRef, useState } from 'react'
import { createChart, type IChartApi, type ISeriesApi, type Time } from 'lightweight-charts'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { translations } from '@/utils/translations'
import type { Translations, Language } from '@/app/types/app'
import { WarningDialog } from '@/components/warning-dialog'
import { TradeDetailsModal } from '@/components/trade-details-modal'
// Removed unused imports
// import { calculateTradeResult, logSdelkaModeInfo } from '@/lib/trade-details-handler';
import { logSdelkaModeInfo } from '@/lib/trade-details-handler' // Keep if used
import { toast } from 'react-hot-toast'

// Define CandlestickData interface for TypeScript with the proper Time type
interface CandlestickData {
  time: Time
  open: number
  high: number
  low: number
  close: number
}

interface Transaction {
  id: string
  type: 'buy' | 'sell'
  amount: string // Сума ставки
  timestamp: number // Час відкриття
  expiryTime: number // Час закриття
  openPrice: number
  preliminaryResult?: 'win' | 'loss' | 'pending'
  status: 'active' | 'completed'
  balanceUpdated?: boolean
  balanceBefore?: number
  balanceAfter?: number
  timeToClose?: number // in seconds
  profitLoss?: number // Чистий прибуток або збиток
  duration?: string
}

const DURATION_MAP = {
  '30s': 30 * 1000,
  '1m': 60 * 1000,
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
}

export default function TradingPairPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const pairId = params ? decodeURIComponent(params.pair as string) : ''
  const utmUser = searchParams ? searchParams.get('utm_user') || 'default' : 'default'
  // const tableName = `stat_${utmUser}`; // Not used directly in this component, handled by API

  const [isClient, setIsClient] = useState(false)
  const [userId, setUserId] = useState<string>('')

  useEffect(() => {
    setIsClient(true)
  }, [])

  useEffect(() => {
    if (isClient && userId) {
      logSdelkaModeInfo()
    }
  }, [isClient, userId])

  useEffect(() => {
    if (!isClient) return

    const params = new URLSearchParams(window.location.search)
    const urlUserId = params.get('user_id')

    let storedUserId = ''
    try {
      const appParams = localStorage.getItem('appParams')
      if (appParams) {
        const parsed = JSON.parse(appParams)
        storedUserId = parsed.user_id
      }
    } catch (e) {
      console.warn('Failed to parse appParams:', e)
    }

    const localUserId = localStorage.getItem('user_id')
    const effectiveUserId = urlUserId || storedUserId || localUserId

    if (effectiveUserId) {
      setUserId(effectiveUserId)
      if (!localStorage.getItem('user_id')) {
         localStorage.setItem('user_id', effectiveUserId); // Set only if not already present
      }
    } else {
      console.warn('No user_id found in any source')
    }
  }, [isClient]) // Removed searchParams dependency as it's read directly

  const chartContainerRef = useRef<HTMLDivElement>(null)
  const [candleData, setCandleData] = useState<CandlestickData[]>([])
  const [tradeType, setTradeType] = useState<'buy' | 'sell'>('buy')
  const [amount, setAmount] = useState('')
  const [pair, setPair] = useState<any>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [showTradeMenu, setShowTradeMenu] = useState(false)
  const [selectedDuration, setSelectedDuration] = useState('30s')
  const [language, setLanguage] = useState<Language>('ru')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isTradingEnabled, setIsTradingEnabled] = useState(true) // Assume enabled by default
  const [isWarningOpen, setIsWarningOpen] = useState(false)
  // const [statusColor, setStatusColor] = useState('white'); // Not used
  const [selectedTrade, setSelectedTrade] = useState<Transaction | null>(null)
  const [showActiveOnly, setShowActiveOnly] = useState(false) // Currently commented out UI
  const [userBalance, setUserBalance] = useState<string>('0')
  const [balanceError, setBalanceError] = useState<string>('')
  const [showError, setShowError] = useState(false)
  const [statistics, setStatistics] = useState<any>(null)
  const [sdelkaMode, setSdelkaMode] = useState<string>('off')
  // const [rubBalance, setRubBalance] = useState(0); // Not used
  const [remainingTimes, setRemainingTimes] = useState<Record<string, number>>({})
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const checkTradesTimeoutRef = useRef<NodeJS.Timeout | null>(null); // Ref for checkTrades timeout
  const isCheckingTradesRef = useRef<boolean>(false); // Ref to prevent concurrent checks


  useEffect(() => {
    if(isClient) {
        const storedParams = localStorage.getItem('appParams');
        if (storedParams) {
            try {
                const parsedParams = JSON.parse(storedParams);
                setIsTradingEnabled(parsedParams.trading_enabled ?? true);
            } catch (e) {
                console.error("Failed to parse appParams from localStorage:", e);
                setIsTradingEnabled(true); // Fallback if parsing fails
            }
        }
    }
  }, [isClient])

  useEffect(() => {
    if(isClient) {
        const savedLanguage = localStorage.getItem('preferred-language') as Language;
        setLanguage(savedLanguage || 'ru');
    }
  }, [isClient])

  // --- Fetch Pair Data ---
  useEffect(() => {
    const fetchPair = async () => {
      if (!pairId) return;
      setIsLoading(true);
      setError(null);
      try {
        // Assuming pairId is like "BTC/USDT"
        const baseAsset = pairId.split('/')[0];
        const quoteAsset = 'USDT'; // Assuming USDT pair
        const binanceSymbol = `${baseAsset}${quoteAsset}`;

        const response = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${binanceSymbol}`);
        if (!response.ok) {
           // Try fetching general tickers if specific symbol fails
           const allTickersResponse = await fetch('https://api.binance.com/api/v3/ticker/24hr');
           if (!allTickersResponse.ok) throw new Error('Failed to fetch any pair data from Binance');
           const allData = await allTickersResponse.json();
           const foundPair = allData.find((p: any) => p.symbol === binanceSymbol);
           if (!foundPair) throw new Error(`Pair ${pairId} (${binanceSymbol}) not found on Binance`);
           processPairData(foundPair);

        } else {
            const data = await response.json();
            processPairData(data);
        }

      } catch (error: any) {
        console.error('Error fetching pair data:', error);
        setError(`Не вдалося завантажити дані для ${pairId}. ${error.message}`);
         // Fallback data to allow chart rendering attempt
         setPair({
            id: pairId,
            name: pairId.split('/')[0],
            base: pairId.split('/')[0],
            price: 3000, // Default fallback price
            change: 0,
            icon: `https://s2.coinmarketcap.com/static/img/coins/64x64/1.png`, // Default icon
            bgColor: 'bg-white',
        });
      } finally {
        setIsLoading(false);
      }
    };

    const processPairData = (binancePair: any) => {
         const rawPrice = binancePair.lastPrice;
         const parsedPrice = Number.parseFloat(rawPrice);
         // Increased upper bound for price validation
         const validPrice = !isNaN(parsedPrice) && parsedPrice > 0 && parsedPrice < 1000000 ? parsedPrice : 3000;

         console.log(
            `Price validation for ${pairId}: Raw=${rawPrice}, Parsed=${parsedPrice}, Valid=${validPrice}`,
         );

         setPair({
            id: pairId,
            name: pairId.split('/')[0],
            base: pairId.split('/')[0],
            price: validPrice,
            change: Number.parseFloat(binancePair.priceChangePercent),
            // Simple icon logic (replace with better source if available)
            icon: `https://s2.coinmarketcap.com/static/img/coins/64x64/1.png`, // Placeholder icon
            bgColor: 'bg-white', // Default background
         });
    }

    fetchPair();
  }, [pairId]); // Dependency: only refetch if pairId changes

  // --- Fetch Candlestick Data ---
  useEffect(() => {
    const fetchCandlestickData = async () => {
      if (!pair || !pair.base) return; // Ensure pair and base asset are available

      try {
        const symbol = pair.base + 'USDT';
        const interval = '1m'; // Using 1m for more granularity, adjust if needed
        const limit = 100;
        const response = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
        );

        if (!response.ok) {
          // Handle specific errors like 404 (Symbol not found) gracefully
          if(response.status === 404) {
             console.warn(`Candlestick data not found for symbol ${symbol} on Binance.`);
             setCandleData([]); // Set empty data if symbol not found
             return;
          }
          throw new Error(`Failed to fetch candlestick data (${response.status})`);
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error('Invalid candlestick data format received');
        }

        const formattedData: CandlestickData[] = data.map((candle: any) => {
          // Add validation for candle structure
          if (!Array.isArray(candle) || candle.length < 5) {
             console.warn('Skipping invalid candle format:', candle);
             return null; // Skip invalid candles
          }
          const timestamp = candle[0] / 1000; // Convert ms to seconds
          return {
            time: timestamp as Time,
            open: parseFloat(candle[1]),
            high: parseFloat(candle[2]),
            low: parseFloat(candle[3]),
            close: parseFloat(candle[4]),
          };
        }).filter(Boolean) as CandlestickData[]; // Filter out nulls

        // Sort data just in case Binance API doesn't guarantee order
        formattedData.sort((a, b) => (a.time as number) - (b.time as number));

        setCandleData(formattedData);
      } catch (error) {
        console.error('Error fetching candlestick data:', error);
        setCandleData([]); // Set empty data on error
      }
    };

    if (pair) {
      fetchCandlestickData();
      // Optional: set an interval to fetch new candles periodically
      // const intervalId = setInterval(fetchCandlestickData, 60000); // Fetch every minute
      // return () => clearInterval(intervalId);
    }
  }, [pair]); // Dependency: refetch if pair changes

 // --- Chart Initialization and Updates ---
  useEffect(() => {
    if (!chartContainerRef.current || !isClient || !pair ) return;

    let chart: IChartApi | undefined;
    let candlestickSeries: ISeriesApi<'Candlestick'> | undefined;

    const initializeChart = () => {
      if (!chartContainerRef.current) return;

      // Clear previous chart if exists
      chartContainerRef.current.innerHTML = '';

      const containerWidth = chartContainerRef.current.offsetWidth || 600;
      chart = createChart(chartContainerRef.current, {
        width: containerWidth,
        height: 300,
        layout: { background: { color: '#ffffff' }, textColor: '#333333' },
        grid: { vertLines: { color: '#f0f0f0' }, horzLines: { color: '#f0f0f0' } },
        timeScale: {
          timeVisible: true,
          secondsVisible: false, // Adjust as needed
        },
      });

      candlestickSeries = chart.addCandlestickSeries({
         upColor: '#26a69a', // Green
         downColor: '#ef5350', // Red
         borderVisible: false,
         wickUpColor: '#26a69a',
         wickDownColor: '#ef5350',
      });

      if (candleData.length > 0) {
         console.log(`[Chart] Setting initial data with ${candleData.length} candles.`);
         candlestickSeries.setData(candleData);
         // Auto-scroll to the latest candle
         chart.timeScale().scrollToRealTime();
      } else {
         console.log("[Chart] No candlestick data to display.");
      }
    };

    initializeChart();

    // Update chart with new data if candlestickSeries exists
    if (candlestickSeries && candleData.length > 0) {
       console.log("[Chart] Updating chart data.");
       candlestickSeries.setData(candleData);
    }


    const handleResize = () => {
      if (chart && chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.offsetWidth });
      }
    };
    window.addEventListener('resize', handleResize);

    // Cleanup function
    return () => {
      window.removeEventListener('resize', handleResize);
      if (chart) {
        try {
          chart.remove();
          console.log("[Chart] Chart removed on cleanup.");
        } catch (e) {
          console.warn('[Chart] Chart cleanup warning:', e);
        }
      }
    };
  // Dependencies: Re-initialize if pair changes or if initial candleData becomes available
  // Update data if candleData array itself changes reference
  }, [pair, isClient, candleData]);


  // --- Load Initial Statistics ---
  useEffect(() => {
    if (isClient) {
      try {
        const savedStats = localStorage.getItem('statistics');
        if (savedStats) {
          const parsedStats = JSON.parse(savedStats);
          console.log('📊 Ініціалізуємо статистику з localStorage:', parsedStats);
          setStatistics(parsedStats);
        }
      } catch (e) {
        console.error('❌ Помилка при отриманні статистики з localStorage:', e);
      }
      // Fetch fresh stats on initial load as well
      fetchStatistics();
    }
  }, [isClient]);

  // --- Fetch Statistics Function ---
  const fetchStatistics = async () => {
    let currentUserId = userId;
    if (!currentUserId) {
       currentUserId = localStorage.getItem('user_id') || 'default';
    }
    const actualUserId = (utmUser !== 'default') ? utmUser : currentUserId;
    const actualTableName = `stat_${actualUserId}`;

    console.log('📊 Запит статистики для таблиці:', actualTableName);

    try {
      // Added timestamp to prevent caching issues
      const res = await fetch(`/api/stat?table=${encodeURIComponent(actualTableName)}&t=${Date.now()}`, {
        method: 'GET',
        headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
        },
      });

      if (!res.ok) {
        console.error(`❌ HTTP error fetching stats! status: ${res.status}`);
        // Don't throw here, just log and return null
        return null;
      }

      const data = await res.json();
      console.log('📊 Отримано дані статистики:', data);

      const newStats = data.stats || data.data || data;

      // Only update if data is valid
      if (newStats && typeof newStats === 'object') {
          console.log('📊 Оновлюємо локальний стан статистики:', newStats);
          setStatistics(newStats);
          localStorage.setItem('statistics', JSON.stringify(newStats));
          return newStats;
      } else {
          console.warn("📊 Отримано недійсні дані статистики, стан не оновлено.");
          return null;
      }

    } catch (err) {
      console.error('❌ Помилка отримання статистики:', err);
      return null;
    }
  };

  // --- Countdown Timer and Auto-Close Logic ---
  useEffect(() => {
    const updateRemainingTimesAndCheckExpiry = () => {
      if (!transactions || transactions.length === 0) {
         // If no transactions, clear interval if it exists
         if (timerIntervalRef.current) {
            console.log('[Countdown Timer] No transactions. Clearing interval.');
            clearInterval(timerIntervalRef.current);
            timerIntervalRef.current = null;
            setRemainingTimes({});
         }
         return;
      }

      const now = Date.now();
      let hasActiveTrades = false;
      const newTimes: Record<string, number> = {};
      let needsBackendCheck = false; // Flag to trigger backend check if expired trades are found

      transactions.forEach(trade => {
        if (trade.status === 'active' && trade.expiryTime) {
          const expiryTime = trade.expiryTime;
          if (expiryTime <= now) {
             // Trade *should* have expired based on local clock
             newTimes[trade.id] = 0; // Show 0 time remaining
             hasActiveTrades = true; // Still considered active until backend confirms
             needsBackendCheck = true; // Mark that we need to check with backend
             console.log(`[Countdown] Trade ${trade.id} locally detected as expired.`);
          } else {
            // Trade is still active and time remains
            const remaining = Math.max(0, Math.ceil((expiryTime - now) / 1000));
            newTimes[trade.id] = remaining;
            if (remaining > 0) {
              hasActiveTrades = true;
            }
          }
        }
      });

      setRemainingTimes(newTimes);

      // If locally expired trades were detected, trigger a check immediately
      if (needsBackendCheck && userId) {
         console.log('[Countdown] Triggering backend check due to locally expired trades...');
         // Call the function that handles backend checks (modified checkExpiredTrades)
         // Use forceCheck=true to ensure it runs even if interval hasn't elapsed
         triggerForceCheckTrades();
      }

      // Manage the interval itself
      if (hasActiveTrades && !timerIntervalRef.current) {
         console.log('[Countdown Timer] Active trades found. Starting interval.');
         timerIntervalRef.current = setInterval(updateRemainingTimesAndCheckExpiry, 1000);
      } else if (!hasActiveTrades && timerIntervalRef.current) {
         console.log('[Countdown Timer] No active trades remain. Clearing interval.');
         clearInterval(timerIntervalRef.current);
         timerIntervalRef.current = null;
         setRemainingTimes({}); // Clear remaining times display
      }
    };

    // Initial call to set times and start interval if needed
    updateRemainingTimesAndCheckExpiry();

    // Cleanup interval on component unmount or when dependencies change
    return () => {
      if (timerIntervalRef.current) {
        console.log('[Countdown Timer] Cleanup: Clearing interval.');
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  // Dependencies: Run when transactions list changes or userId becomes available
  }, [transactions, userId]);


   // Function to trigger an immediate backend check
   const triggerForceCheckTrades = async () => {
      if (isCheckingTradesRef.current || !userId) return; // Prevent concurrent runs

      isCheckingTradesRef.current = true;
      console.log(`[ForceCheck] Manually triggering check for user ${userId}...`);

      try {
          // Optionally check/fix balance issues first
          // const balanceFixed = await checkAndFixBalanceIssues();
          // if (balanceFixed) {
          //    console.log('[ForceCheck] Balance issues fixed, skipping regular check.');
          //    isCheckingTradesRef.current = false;
          //    return;
          // }

          // Call force-close first as it might be more direct
          console.log(`[ForceCheck] -> Calling /api/force-close-trades`);
          const forceCloseRes = await fetch(`/api/force-close-trades?userId=${userId}&t=${Date.now()}`, {
             headers: { 'Cache-Control': 'no-cache' }
          });
          const forceCloseData = await forceCloseRes.json();
          console.log(`[ForceCheck] <- /api/force-close-trades response:`, forceCloseData);

          if (forceCloseRes.ok && (forceCloseData.tradesUpdated > 0 || forceCloseData.balanceUpdates > 0)) {
             console.log(`[ForceCheck] Force close processed ${forceCloseData.tradesUpdated} trades / ${forceCloseData.balanceUpdates} balance updates. Refreshing data.`);
             await loadTransactions(); // Reload transactions list
             await refreshBalance();   // Reload balance
          } else {
             // If force-close didn't do anything, try the regular check-trades
             console.log(`[ForceCheck] Force close didn't update. -> Calling /api/check-trades`);
             const checkRes = await fetch(`/api/check-trades?userId=${userId}&forceCheck=true&t=${Date.now()}`, {
                headers: { 'Cache-Control': 'no-cache' }
             });
             const checkData = await checkRes.json();
             console.log(`[ForceCheck] <- /api/check-trades response:`, checkData);

             if (checkRes.ok && checkData.processedCount > 0) {
                console.log(`[ForceCheck] Check trades processed ${checkData.processedCount} trades. Refreshing data.`);
                await loadTransactions(); // Reload transactions list
                await refreshBalance();   // Reload balance
             } else {
                 console.log(`[ForceCheck] No trades processed by either endpoint.`);
             }
          }

      } catch (error) {
          console.error('[ForceCheck] Error during forced trade check:', error);
      } finally {
          isCheckingTradesRef.current = false;
          console.log('[ForceCheck] Finished.');
      }
   };


  // --- Regular Background Check for Expired Trades (using timeout loop) ---
  useEffect(() => {
    const scheduleNextCheck = (delay = 10000) => { // Check every 10 seconds by default
      if (checkTradesTimeoutRef.current) {
        clearTimeout(checkTradesTimeoutRef.current);
      }
      checkTradesTimeoutRef.current = setTimeout(() => {
        // Wrap the async call in a self-executing function
        (async () => {
          await checkExpiredTrades();
        })();
      }, delay);
    };

    const checkExpiredTrades = async () => {
      if (isCheckingTradesRef.current || !userId) {
         if (!userId) console.log('[TradeCheck] Skipping check, no userId.');
         scheduleNextCheck(); // Reschedule even if skipped
         return;
      }

      isCheckingTradesRef.current = true;
      console.log(`[TradeCheck] Starting scheduled check (${new Date().toLocaleTimeString()})`);

      try {
         // **MODIFICATION:** Prioritize `force-close-trades` as it might handle stuck balances better
         console.log(`[TradeCheck] -> Calling /api/force-close-trades`);
         const forceCloseRes = await fetch(`/api/force-close-trades?userId=${userId}&t=${Date.now()}`, {
             headers: { 'Cache-Control': 'no-cache' }
         });
         const forceCloseData = await forceCloseRes.json();
         console.log(`[TradeCheck] <- /api/force-close-trades response:`, forceCloseData);

         let processed = false;
         if (forceCloseRes.ok && (forceCloseData.tradesUpdated > 0 || forceCloseData.balanceUpdates > 0)) {
             console.log(`[TradeCheck] Force close processed ${forceCloseData.tradesUpdated} trades / ${forceCloseData.balanceUpdates} balance updates.`);
             processed = true;
         } else {
             // Fallback to check-trades if force-close didn't process anything relevant
             console.log(`[TradeCheck] Force close inactive. -> Calling /api/check-trades`);
             const checkRes = await fetch(`/api/check-trades?userId=${userId}&t=${Date.now()}`, {
                 headers: { 'Cache-Control': 'no-cache' }
             });
             const checkData = await checkRes.json();
             console.log(`[TradeCheck] <- /api/check-trades response:`, checkData);

             if (checkRes.ok && checkData.processedCount > 0) {
                 console.log(`[TradeCheck] Check trades processed ${checkData.processedCount} trades.`);
                 processed = true;
             }
         }

         // If any endpoint reported processing, refresh data
         if (processed) {
             console.log(`[TradeCheck] Refreshing data after processing.`);
             await loadTransactions(); // Reload transactions list *first*
             await refreshBalance();   // Then reload balance
             // Consider also reloading statistics if trades affect them
             // await fetchStatistics();
         } else {
             console.log(`[TradeCheck] No trades needed processing.`);
         }

      } catch (error) {
        console.error('[TradeCheck] Error during scheduled check:', error);
      } finally {
        isCheckingTradesRef.current = false;
        console.log(`[TradeCheck] Finished. Scheduling next check.`);
        scheduleNextCheck(); // Schedule the *next* check after completion/error
      }
    };

    // Start the first check immediately if userId is available
    if (userId && isClient) {
      console.log('[TradeCheck] Initializing first check.');
      // Use a small delay for the very first check to allow initial load
      scheduleNextCheck(1000);
    }

    // Cleanup timeout on unmount or if userId changes
    return () => {
      if (checkTradesTimeoutRef.current) {
        console.log('[TradeCheck] Cleanup: Clearing scheduled check timeout.');
        clearTimeout(checkTradesTimeoutRef.current);
      }
       isCheckingTradesRef.current = false; // Reset lock on cleanup
    };
  }, [userId, isClient]); // Rerun setup if userId changes


  // --- Fetch User Balance ---
  useEffect(() => {
    const fetchUserBalance = async () => {
      if (!userId || !isClient) {
        console.log('[Fetch Balance] Skipping: No userId or not client-side yet.');
        return;
      }

      console.log(`[Fetch Balance] Fetching primary trading balance for ${userId}...`);
      try {
        const response = await fetch(`/api/user-trading-balance?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
            Expires: '0',
          },
        });
        const data = await response.json();

        console.log('[Fetch Balance] API Response:', JSON.stringify(data, null, 2));

        if (!response.ok || data.error || !data.success) {
          throw new Error(data.error || `Failed to fetch primary trading balance: ${response.statusText}`);
        }

        const tradingBalance = data.balance?.toString() || '0';
        console.log('[Fetch Balance] Extracted balance:', tradingBalance);
        setUserBalance(tradingBalance);

      } catch (error) {
        console.error('[Fetch Balance] Failed:', error);
        setShowError(true);
        setBalanceError('Ошибка при получении торгового баланса');
        setUserBalance('0'); // Reset balance on error
      }
    };

    fetchUserBalance();
    // Consider adding a refresh interval for balance if needed, but rely on refreshBalance() for now
  }, [userId, isClient]); // Fetch when userId is set and component is client-side

  // --- Refresh Balance Function ---
  const refreshBalance = async (): Promise<number> => {
    // Use the state userId first, fallback to localStorage only if state isn't set yet
    const currentUserId = userId || (isClient ? localStorage.getItem('user_id') : null);

    if (!currentUserId) {
      console.warn('[Refresh Balance] No userId available.');
      return 0;
    }

    console.log(`[Refresh Balance] Refreshing balance for ${currentUserId}...`);
    try {
      const response = await fetch(
        `/api/user-trading-balance?user_id=${encodeURIComponent(currentUserId)}&t=${Date.now()}`,
        {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
            Expires: '0',
          },
        },
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`[Refresh Balance] Failed - Status ${response.status}: ${errorText}`);
        throw new Error('Failed to refresh balance');
      }

      const data = await response.json();
      console.log('[Refresh Balance] API Response:', JSON.stringify(data, null, 2));

      if (data.error || !data.success) {
        console.error('[Refresh Balance] Failed - API Error:', data.error, data.details);
        throw new Error(data.error || 'API call for primary balance failed');
      }

      const tradingBalance = data.balance?.toString() || '0';
      const numericBalance = parseFloat(tradingBalance) || 0;

      setUserBalance(tradingBalance); // Update state
      console.log('[Refresh Balance] Success. State `userBalance` set to:', tradingBalance);
      return numericBalance;

    } catch (err) {
      console.error('[Refresh Balance] Failed:', err);
      setUserBalance('0'); // Reset balance on error
      return 0;
    }
  };

 // --- Handle Trade Execution ---
 const handleTrade = async () => {
    if (!amount || !userId || !pair || pair.price <= 0) {
        toast.error('Недостатньо даних для відкриття угоди (сума, ID користувача, ціна пари).');
        console.error("Trade prerequisites failed:", { amount, userId, pair });
        return;
    }

    setIsLoading(true); // Indicate processing starts
    let currentBalance = 0;

    try {
        // 1) Get the LATEST balance right before the trade
        console.log("[handleTrade] Fetching current balance before deduction...");
        currentBalance = await refreshBalance();
        const tradeAmount = parseFloat(amount);

        // Basic Validations
        if (isNaN(tradeAmount) || tradeAmount <= 0) {
            toast.error('Введите корректную сумму сделки.');
            throw new Error("Invalid trade amount");
        }
        if (tradeAmount > currentBalance) {
            toast.error('Недостаточно средств на балансе.');
            console.error(`[handleTrade] Insufficient funds: ${tradeAmount} > ${currentBalance}`);
            throw new Error("Insufficient funds");
        }

        // 2) Deduct trade amount from balance via API
        console.log(`[handleTrade] Deducting ${tradeAmount} USDT from balance (${currentBalance} USDT)...`);
        const balanceDeductResponse = await fetch('/api/balance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: userId,
                amount: -tradeAmount, // Negative value for deduction
                operation: 'trade_open', // Indicate reason
                details: `Trade open ${pairId} ${tradeType} ${tradeAmount}` // Add context
            }),
        });

        if (!balanceDeductResponse.ok) {
            const errorData = await balanceDeductResponse.json().catch(() => ({ error: 'Failed to parse error response' }));
            console.error(`[handleTrade] Failed to deduct balance: ${balanceDeductResponse.status}`, errorData);
            toast.error(`Ошибка списания баланса: ${errorData.error || 'Серверная ошибка'}`);
            throw new Error('Failed to update balance on trade open');
        }

        const balanceDeductData = await balanceDeductResponse.json();
        const balanceAfterDeduct = balanceDeductData.newBalance;
        console.log(`[handleTrade] Balance deducted. New balance from API: ${balanceAfterDeduct} USDT`);
        // Optimistically update UI balance state IMMEDIATELY after successful deduction
        setUserBalance(balanceAfterDeduct.toString());

        // 3) Record the trade opening via API
        const now = Date.now();
        const durationMillis = DURATION_MAP[selectedDuration as keyof typeof DURATION_MAP];
        const expiryTime = now + durationMillis;
        const openPrice = pair.price; // Use the current valid price

        console.log(`[handleTrade] Recording trade: ${tradeType} ${tradeAmount} USDT on ${pair.base}, Open: ${openPrice}, Duration: ${selectedDuration}`);
        const createTradeResponse = await fetch('/api/record-trade', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: userId,
                cryptoName: pair.base || 'UNKNOWN', // Use pair base name
                amount: tradeAmount.toString(),
                tradeType: tradeType,
                openPrice: openPrice,
                duration: selectedDuration, // Send duration string
                expiryTime: expiryTime, // Send calculated expiry time
                timestamp: now, // Send open time
                // Send sdelkaMode if needed by backend for preliminary result?
                // sdelkaMode: sdelkaMode
            }),
        });

        if (!createTradeResponse.ok) {
            const errorData = await createTradeResponse.json().catch(() => ({ error: 'Failed to parse error response' }));
            console.error(`[handleTrade] Failed to record trade API: ${createTradeResponse.status}`, errorData);
            toast.error(`Ошибка создания сделки: ${errorData.message || 'Серверная ошибка'}`);
             // *** IMPORTANT: Attempt to REVERT the balance deduction if trade recording fails ***
             console.warn(`[handleTrade] Attempting to revert balance deduction for user ${userId}, amount ${tradeAmount}`);
             try {
                 await fetch('/api/balance', {
                     method: 'POST',
                     headers: { 'Content-Type': 'application/json' },
                     body: JSON.stringify({
                         user_id: userId,
                         amount: tradeAmount, // Positive value to add back
                         operation: 'trade_revert_failed_open',
                         details: `Revert failed trade open ${pairId} ${tradeType} ${tradeAmount}`
                     }),
                 });
                 // Re-fetch balance after revert attempt
                 await refreshBalance();
             } catch (revertError) {
                 console.error("[handleTrade] CRITICAL ERROR: Failed to revert balance after failed trade record!", revertError);
                 toast.error("Критическая ошибка! Не удалось вернуть средства после ошибки сделки.");
             }
            throw new Error('Failed to record trade');
        }

        const tradeData = await createTradeResponse.json();
        console.log(`[handleTrade] Trade recorded successfully via API. Response:`, tradeData);

        // 4) Update LOCAL transaction list OPTIMISTICALLY
        // Use data from API response if available, otherwise construct locally
        const newTransaction: Transaction = {
            id: tradeData.tradeId || `local_${Math.random().toString(16).slice(2)}`, // Use API ID or generate local temporary
            type: tradeType,
            amount: tradeAmount.toString(),
            timestamp: now,
            expiryTime: expiryTime,
            openPrice: openPrice,
            status: 'active', // Trade starts as active
            preliminaryResult: tradeData.preliminaryResult, // Use if provided by API
            duration: selectedDuration, // Store duration string
            // Other fields (profitLoss, balanceUpdated) will be populated later
        };

        // Add to the START of the local list for immediate visibility
        setTransactions((prev) => [newTransaction, ...prev]);

        toast.success(tradeType === 'buy' ? 'Покупка открыта' : 'Продажа открыта');

        // 5) Optionally refresh statistics
        fetchStatistics();

        // 6) Clear input and close menu
        setAmount('');
        setShowTradeMenu(false);

    } catch (error: any) {
        console.error('[handleTrade] Error during trade process:', error);
        // Toast errors are shown within the try block where they occur
        // If error happened after balance deduction but before trade record, balance *should* be reverted
        // If error happened before deduction, balance wasn't touched
        // Ensure balance state reflects reality by refreshing one last time in case of failure
        await refreshBalance();
    } finally {
        setIsLoading(false); // Indicate processing finished
    }
};


  const handleTradeButtonClick = (type: 'buy' | 'sell') => {
    console.log('[handleTradeButtonClick] Opening trade menu. Current userBalance state:', userBalance);
    // Check if trading is allowed based on appParams
    if (!isTradingEnabled) {
       console.warn("[handleTradeButtonClick] Trading is disabled via appParams.");
       // Optionally show a specific message instead of the generic warning
       // toast.error("Торговля временно отключена.");
       setIsWarningOpen(true); // Show generic warning dialog
       return;
    }
    setTradeType(type);
    setShowTradeMenu(true);
  }

  const getTranslation = (key: keyof Translations) => {
    const translation = translations[key]
    if (translation && typeof translation === 'object' && language in translation) {
      // Explicitly cast language to keyof typeof translation
      return translation[language as keyof typeof translation]
    }
    // Fallback for missing translations
    return key.replace(/([A-Z])/g, ' $1').replace(/^./, (str) => str.toUpperCase());
  }

 // --- Load Transactions ---
const loadTransactions = async () => {
    if (!userId || !isClient) {
        console.log('[loadTransactions] Skipping: No userId or not client-side yet.');
        return;
    }

    console.log(`[loadTransactions] Loading transactions for user ${userId}...`);
    try {
        const response = await fetch(`/api/transactions?user_id=${userId}&t=${Date.now()}`, {
            headers: {
                "Cache-Control": "no-cache, no-store, must-revalidate",
                "Pragma": "no-cache",
                "Expires": "0"
            }
        });

        if (!response.ok) {
            console.error(`[loadTransactions] Failed: ${response.status}`);
            // Avoid setting transactions to empty on temporary server error
            // Consider showing a toast or error message
            return;
        }

        const data = await response.json();
        console.log(`[loadTransactions] Received API response (first 5):`, data?.transactions?.slice(0,5));

        if (data.success && Array.isArray(data.transactions)) {
            const formattedTransactions = data.transactions.map((t: any) => {
                // --- Data Cleaning and Type Conversion ---
                const id = t.id?.toString() || `missing_${Math.random()}`;
                const timestamp = parseInt(t.created_at || t.timestamp || '0', 10); // Ensure number
                const expiryTime = parseInt(t.expiry_time || '0', 10); // Ensure number
                const amount = t.amount?.toString() || '0'; // Ensure string
                const openPrice = parseFloat(t.openPrice || t.open_price || '0'); // Ensure number
                const profitLoss = (t.profitLoss !== undefined && t.profitLoss !== null)
                    ? parseFloat(t.profitLoss)
                    : ((t.profit_loss !== undefined && t.profit_loss !== null) ? parseFloat(t.profit_loss) : undefined); // Ensure number or undefined

                return {
                    id: id,
                    type: t.type === 'buy' || t.type === 'sell' ? t.type : 'unknown',
                    amount: amount,
                    timestamp: timestamp,
                    expiryTime: expiryTime,
                    openPrice: openPrice,
                    status: t.status === 'active' || t.status === 'completed' ? t.status : 'unknown',
                    preliminaryResult: t.preliminaryResult || t.preliminary_result, // Keep as is
                    balanceUpdated: !!(t.balanceUpdated || t.balance_updated), // Ensure boolean
                    profitLoss: profitLoss,
                    duration: t.duration?.toString(), // Ensure string or undefined
                };
            }).filter((t: Transaction | null): t is Transaction => {
                return t !== null && 
                       typeof t.id === 'string' && 
                       t.id.length > 0 && 
                       typeof t.timestamp === 'number' && 
                       t.timestamp > 0;
            });

            // Sort by timestamp descending (newest first) locally just in case API doesn't guarantee order
            formattedTransactions.sort((a: Transaction, b: Transaction) => b.timestamp - a.timestamp);

            console.log(`[loadTransactions] Setting ${formattedTransactions.length} formatted transactions.`);
            setTransactions(formattedTransactions);

            // --- Post-Load Checks (Optional but Recommended) ---
            // Check for locally expired but still 'active' trades from API data
            const now = Date.now();
            const expiredButActive = formattedTransactions.filter(
                (trade: Transaction) => trade.status === 'active' && trade.expiryTime && trade.expiryTime < now
            );

            if (expiredButActive.length > 0) {
                console.warn(`[loadTransactions] Found ${expiredButActive.length} trades reported as 'active' by API but past expiry time. Triggering force check.`);
                expiredButActive.forEach((t: Transaction) => console.log(` - ID: ${t.id}, Expiry: ${new Date(t.expiryTime).toISOString()}`));
                // Trigger the check function immediately if discrepancies found
                triggerForceCheckTrades();
            }

        } else {
            console.warn('[loadTransactions] API request failed or returned invalid data format.', data);
            // Maybe set transactions to empty array if API confirms no transactions?
            // setTransactions([]);
        }
    } catch (error) {
        console.error("[loadTransactions] Error loading transactions:", error);
        // Avoid clearing transactions on network error
    }
};


  // --- Load Sdelka Mode ---
  const loadSdelkaMode = async () => {
    if (!userId || !isClient) {
      console.log('[loadSdelkaMode] Skipping: No userId or not client-side yet.');
      return 'off'; // Default
    }

    try {
      console.log(`🔄 Loading sdelka_mode for user ${userId}...`);
      const response = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        }
      });

      if (response.ok) {
        const userData = await response.json();
        const currentSdelkaMode = userData.sdelka_mode || 'off';
        console.log(`✅ sdelka_mode loaded: ${currentSdelkaMode}`);
        setSdelkaMode(currentSdelkaMode);
        localStorage.setItem('current_sdelka_mode', currentSdelkaMode);
        // Optional: Trigger verification *after* mode is confirmed
        // verifyAndFixAllTrades(currentSdelkaMode);
        return currentSdelkaMode;
      } else {
        console.error(`❌ Error fetching sdelka_mode: ${response.status}`);
        const cachedMode = localStorage.getItem('current_sdelka_mode') || 'off';
        console.log(`⚠️ Using cached sdelka_mode due to API error: ${cachedMode}`);
        setSdelkaMode(cachedMode);
        return cachedMode;
      }
    } catch (error) {
      console.error('❌ Error loading sdelka_mode:', error);
      const cachedMode = localStorage.getItem('current_sdelka_mode') || 'off';
      console.log(`⚠️ Using cached sdelka_mode due to exception: ${cachedMode}`);
      setSdelkaMode(cachedMode);
      return cachedMode;
    }
  };

  // --- Verify and Fix All Trades (Optional, called by other functions if needed) ---
  const verifyAndFixAllTrades = async (currentSdelkaMode: string) => {
     if (!userId) return;
     console.log(`🛡️ Verifying all trades against sdelka_mode: ${currentSdelkaMode}`);
     try {
        const response = await fetch('/api/check-all-trades', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId,
                sdelkaMode: currentSdelkaMode
            })
        });
        if (response.ok) {
            const result = await response.json();
            console.log(`🛡️ Verification result: ${result.fixed || 0} trades fixed.`);
            if (result.fixed > 0) {
                console.log("🔄 Reloading transactions after fix...");
                await loadTransactions(); // Reload if fixes were made
            }
        } else {
             console.error(`🛡️ Verification API call failed: ${response.status}`)
        }
     } catch (error) {
        console.error('❌ Error during trade verification:', error);
     }
  };

  // --- Initial Data Loading Sequence ---
  useEffect(() => {
    if (userId && isClient) {
      console.log("🚀 Initializing data load for user:", userId);
      Promise.all([
         loadSdelkaMode(),   // Load mode first
         refreshBalance(),   // Load initial balance
         loadTransactions() // Load initial transactions
         // fetchStatistics() // Statistics load is handled by its own useEffect
      ]).then(() => {
         console.log("✅ Initial data loading sequence complete.");
         // After initial load, start the background checker
         // The checkExpiredTrades useEffect already handles this start logic
      }).catch(error => {
         console.error("💥 Error during initial data loading:", error);
      });
    }
  }, [userId, isClient]); // Trigger when userId is confirmed and client is ready

 // --- Statistics Update Interval ---
 useEffect(() => {
    if (isClient && userId) { // Only run if client and user ID known
      // Fetch initially on setup
      fetchStatistics();

      console.log('📊 Setting up statistics update interval (15s)');
      const intervalId = setInterval(() => {
        console.log('📊 Updating statistics via interval...');
        fetchStatistics();
      }, 15000); // every 15 seconds

      return () => {
         console.log('📊 Clearing statistics update interval.');
         clearInterval(intervalId);
      }
    }
  }, [isClient, userId]); // Re-setup if userId changes


  // Filter transactions for display (consider moving filter logic inside return if simple)
  const tradesToDisplay = showActiveOnly
    ? transactions.filter((trade) => trade.status === 'active')
    : transactions;

  // --- Render Logic ---
  if (!isClient) {
     // Render minimal placeholder or loading state during SSR or initial client mount
     return <div className="min-h-screen bg-white animate-pulse"></div>;
  }

  if (isLoading && !pair) {
    // Show loading only if pair data hasn't arrived yet
    return <div className="min-h-screen bg-white flex items-center justify-center">Завантаження даних пари...</div>;
  }

  if (error || !pair) {
    return (
      <div className="min-h-screen flex items-center justify-center text-red-500 p-4 text-center">
        Помилка: {error || 'Торгова пара не знайдена або не вдалося завантажити дані.'}
        <Link href="/trading" className="block mt-4 text-blue-500 underline">Повернутися до списку</Link>
      </div>
    );
  }

  // Main Render
  return (
    <div className="min-h-screen bg-white">
      <div className="flex flex-col h-screen"> {/* Use h-screen for full height */}
        {/* Header */}
        <div className="p-4 border-b flex items-center justify-between bg-white sticky top-0 z-20">
          <div className="flex items-center">
            <Link href="/trading" className="text-gray-600 hover:text-gray-900">
              <ArrowLeft className="h-6 w-6" />
            </Link>
            <div className="ml-4 text-[#6b7280]">
              <div className="font-medium">{pair.name || pairId}</div>
              {/* Optionally display current price */}
              {/* <div className="text-xs">{pair.price ? `$${pair.price.toFixed(4)}` : 'N/A'}</div> */}
            </div>
          </div>
           {/* Display Balance in Header */}
           <div className="text-right">
                <div className="text-sm text-gray-500">Баланс</div>
                <div className="font-medium text-lg text-gray-800">
                    {parseFloat(userBalance).toFixed(2)} USDT
                </div>
            </div>
        </div>

        {/* Chart */}
        <div ref={chartContainerRef} className="w-full h-[300px] bg-gray-100 flex items-center justify-center text-gray-400">
           {/* Placeholder if chart fails to render */}
           {!candleData.length && <span>Завантаження даних графіка...</span>}
        </div>

        {/* Trading Panel and History */}
        <div className="flex-1 flex flex-col overflow-hidden"> {/* Allow this section to grow and handle overflow */}
          {/* Trade Buttons */}
          <div className="p-4 bg-white border-t">
            <div className="flex gap-4">
              <button
                onClick={() => handleTradeButtonClick('buy')}
                disabled={isLoading || !isTradingEnabled} // Disable if loading or trading disabled
                className={`flex-1 py-3 rounded-xl text-white font-medium ${
                  isLoading || !isTradingEnabled ? 'bg-gray-400 cursor-not-allowed' : 'bg-emerald-500 hover:bg-emerald-600'
                }`}
              >
                {getTranslation('buy')}
              </button>
              <button
                onClick={() => handleTradeButtonClick('sell')}
                disabled={isLoading || !isTradingEnabled} // Disable if loading or trading disabled
                className={`flex-1 py-3 rounded-xl text-white font-medium ${
                   isLoading || !isTradingEnabled ? 'bg-gray-400 cursor-not-allowed' : 'bg-[#ef4444] hover:bg-red-600'
                }`}
              >
                {getTranslation('sell')}
              </button>
            </div>
          </div>

          {/* Trade History (Scrollable) */}
          <div className="flex-1 p-4 bg-gray-50 rounded-t-xl overflow-y-auto"> {/* Added rounded top */}
             <h2 className="text-lg font-semibold mb-3 text-gray-700">Історія угод</h2>
            {/* Filtering Buttons (Currently Commented Out) */}
            {/* <div className="flex gap-4 mb-4"> ... </div> */}

            {transactions.length === 0 ? (
              <div className="text-center text-[#6b7280] mt-10">
                <div className="mb-2">
                   {/* Icon */}
                </div>
                <div>{getTranslation('noDeals')}</div>
              </div>
            ) : (
              <div className="space-y-2">
                {/* Map over transactions */}
                {transactions
                  // .sort((a, b) => b.timestamp - a.timestamp) // Already sorted in loadTransactions
                  .map((transaction) => {
                    const openTimeStr = transaction.timestamp ? new Date(transaction.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'N/A';
                    const expiryTimeStr = transaction.expiryTime ? new Date(transaction.expiryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'N/A';
                    const durationStr = transaction.duration || 'N/A';
                    const remaining = remainingTimes[transaction.id];
                    const isActive = transaction.status === 'active';
                    const isCompleted = transaction.status === 'completed';

                    // --- *** PROFIT CALCULATION UPDATE *** ---
                    let resultDisplay = <span className="text-xs text-gray-400">Очікується</span>; // Default for pending/unknown
                    let resultColor = 'text-gray-500';

                    if (isCompleted && transaction.profitLoss !== undefined && transaction.profitLoss !== null) {
                        const profitLoss = transaction.profitLoss;
                        const originalAmount = parseFloat(transaction.amount);

                        if (profitLoss >= 0) { // Win or Break-even
                            const totalReturn = originalAmount + profitLoss;
                            resultDisplay = <span>+{totalReturn.toFixed(2)} USDT</span>;
                            resultColor = 'text-green-500';
                        } else { // Loss
                            // Display only the loss amount (which is negative)
                             // resultDisplay = <span>{profitLoss.toFixed(2)} USDT</span>;
                             // OR display total return which would be original - loss
                             const totalReturn = originalAmount + profitLoss; // e.g. 10 + (-10) = 0
                             resultDisplay = <span>{totalReturn.toFixed(2)} USDT</span>;
                             resultColor = 'text-red-500';
                        }
                    } else if (isActive) {
                         // Display remaining time for active trades
                         resultDisplay = (
                             <span className="text-xs text-blue-600 font-medium">
                                {remaining !== undefined ? `~${remaining}s` : 'Активна'}
                             </span>
                         );
                         resultColor = 'text-blue-600';
                    }

                    return (
                      <div
                        key={transaction.id}
                        className="p-3 bg-white rounded-lg shadow-sm border border-gray-100 cursor-pointer hover:bg-gray-50 text-sm transition-colors duration-150"
                        onClick={() => setSelectedTrade(transaction)}
                      >
                        <div className="flex justify-between items-center mb-1">
                          {/* Type and Pair */}
                          <div className={`font-medium ${transaction.type === 'buy' ? 'text-emerald-600' : 'text-red-600'}`}>
                             {transaction.type === 'buy' ? getTranslation('buy') : getTranslation('sell')} {pair.base}
                             {/* Optional: Show short ID */}
                             {/* <span className="text-xs text-gray-400 ml-1">#{transaction.id.substring(0, 4)}</span> */}
                          </div>
                          {/* Result or Remaining Time */}
                          <div className={`font-medium text-right ${resultColor}`}>
                             {resultDisplay}
                          </div>
                        </div>

                        {/* Details Grid */}
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-600 mt-2 border-t border-gray-100 pt-2">
                          <div>Сума ставки:</div>
                          <div className="text-right font-mono">{parseFloat(transaction.amount).toFixed(2)} USDT</div>

                          <div>Тривалість:</div>
                          <div className="text-right">{durationStr}</div>

                          <div>Час відкриття:</div>
                          <div className="text-right">{openTimeStr}</div>

                          {/* Show Expiry time only */}
                          <div>Час закриття:</div>
                           <div className="text-right">{expiryTimeStr}</div>
                          {/* Optional: Show P/L separately if needed */}
                           {/* {isCompleted && transaction.profitLoss !== undefined && (
                             <>
                                <div>Profit/Loss:</div>
                                <div className={`text-right font-mono ${transaction.profitLoss >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                   {transaction.profitLoss >= 0 ? '+' : ''}{transaction.profitLoss.toFixed(2)}
                                </div>
                             </>
                           )} */}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>


        {/* Trade Menu Modal (Appears from bottom) */}
        {showTradeMenu && (
            // Use a fixed position div as a modal container
            <div className="fixed inset-0 bg-black bg-opacity-50 z-40 flex flex-col justify-end" onClick={() => setShowTradeMenu(false)}>
                <div className="bg-white rounded-t-lg shadow-xl w-full" onClick={(e) => e.stopPropagation()}> {/* Prevent closing when clicking inside */}
                    {/* Header */}
                    <div className="p-4 border-b flex items-center">
                        <button onClick={() => setShowTradeMenu(false)} className="text-gray-600 p-1 rounded hover:bg-gray-100">
                        <ArrowLeft className="h-5 w-5" />
                        </button>
                        <div className="ml-4 text-gray-700 font-medium">
                            {tradeType === 'buy' ? getTranslation('buying') : getTranslation('selling')} {pair.base}
                        </div>
                    </div>

                    {/* Content */}
                    <div className="p-4">
                        {/* Amount Input */}
                        <div className="mb-4">
                        <label htmlFor="trade-amount" className="block text-sm font-medium text-gray-500 mb-1">Сума угоди</label>
                        <div className="flex items-baseline gap-2 relative">
                            <input
                            id="trade-amount"
                            type="number"
                            value={amount}
                            onChange={(e) => {
                                const newAmount = e.target.value;
                                setAmount(newAmount);
                                // Basic validation visualization (optional)
                                const numericAmount = parseFloat(newAmount);
                                const numericBalance = parseFloat(userBalance);
                                if (!isNaN(numericAmount) && !isNaN(numericBalance) && numericAmount > numericBalance) {
                                    setBalanceError('Недостатньо коштів'); // Set error message
                                } else {
                                    setBalanceError(''); // Clear error message
                                }
                            }}
                            // Style suggestion for cursor visibility: ensure sufficient padding/height
                            className={`text-4xl font-medium bg-gray-100 border ${balanceError ? 'border-red-400' : 'border-gray-200'} rounded-lg p-3 w-full outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                            placeholder="0.00"
                            step="0.01" // Optional step for number input
                            min="0" // Optional min value
                            />
                            <span className="absolute right-4 top-1/2 transform -translate-y-1/2 text-xl text-gray-400">USDT</span>
                        </div>
                        <div className="text-sm text-gray-500 mt-2 flex justify-between">
                            <span>{getTranslation('available')}: {parseFloat(userBalance).toFixed(2)} USDT</span>
                            {/* Display balance error inline */}
                            {balanceError && <span className="text-red-500">{balanceError}</span>}
                        </div>

                        </div>

                        {/* Duration Selection */}
                        <div className="mb-4">
                             <label className="block text-sm font-medium text-gray-500 mb-1">Тривалість</label>
                             <div className="flex gap-2 flex-wrap"> {/* Use flex-wrap for smaller screens */}
                            {Object.keys(DURATION_MAP).map((time) => (
                                <button
                                key={time}
                                onClick={() => setSelectedDuration(time)}
                                className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                                    selectedDuration === time
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}
                                >
                                {time}
                                </button>
                            ))}
                            </div>
                        </div>
                    </div>

                    {/* Footer / Action Buttons */}
                    <div className="p-4 border-t bg-gray-50 rounded-b-lg">
                        <button
                            onClick={() => {
                                // Double check conditions before calling handleTrade
                                const numericAmount = parseFloat(amount);
                                const numericBalance = parseFloat(userBalance);
                                if (amount && !isNaN(numericAmount) && numericAmount > 0 && numericAmount <= numericBalance) {
                                    handleTrade();
                                    // setShowTradeMenu(false); // handleTrade now closes the menu on success/finally
                                } else {
                                     if (isNaN(numericAmount) || numericAmount <= 0) toast.error("Введіть коректну суму більше нуля.");
                                     else if (numericAmount > numericBalance) toast.error("Недостатньо коштів.");
                                     else toast.error("Перевірте суму угоди."); // Generic fallback
                                }
                            }}
                            disabled={isLoading || !amount || parseFloat(amount) <= 0 || parseFloat(amount) > parseFloat(userBalance)}
                            className={`w-full py-3 rounded-lg text-white font-semibold text-lg transition-opacity ${
                                tradeType === 'buy' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-[#ef4444] hover:bg-red-600'
                            } ${
                                isLoading || !amount || parseFloat(amount) <= 0 || parseFloat(amount) > parseFloat(userBalance)
                                ? 'opacity-50 cursor-not-allowed'
                                : ''
                            }`}
                            >
                            {isLoading ? 'Обробка...' : (tradeType === 'buy' ? getTranslation('buy') : getTranslation('sell'))}
                        </button>
                        {/* Optional Cancel Button */}
                         {/* <button
                            onClick={() => setShowTradeMenu(false)}
                            className="w-full mt-2 py-3 text-gray-600 font-medium hover:bg-gray-100 rounded-lg"
                            >
                            {getTranslation('back')}
                         </button> */}
                    </div>
                </div>
            </div>
        )}

        {/* Modals */}
        <TradeDetailsModal
          isOpen={!!selectedTrade}
          trade={selectedTrade!} // Pass selected trade
          onClose={() => setSelectedTrade(null)}
        />

        <WarningDialog
          isOpen={isWarningOpen}
          onClose={() => setIsWarningOpen(false)}
          title="Повідомлення"
          message="На даний момент ви не можете відкрити угоду. Торгівля може бути вимкнена."
        />
      </div>

      {/* Global Toast Error Display */}
      {showError && balanceError && (
        <div className="fixed top-4 right-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded shadow-lg z-50 flex items-center gap-2">
          <span>{balanceError}</span>
          <button onClick={() => { setShowError(false); setBalanceError(''); }} className="font-bold text-red-700 hover:text-red-900">
            ×
          </button>
        </div>
      )}
    </div>
  )
}