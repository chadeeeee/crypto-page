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
import { logSdelkaModeInfo } from '@/lib/trade-details-handler'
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
  pair?: string
  type: 'buy' | 'sell'
  amount: string
  timestamp: number
  expiryTime: number
  openPrice: number
  closePrice?: number
  status: 'active' | 'completed'
  result?: 'win' | 'loss' | 'pending'
  balanceUpdated: boolean
  balanceBefore?: number
  balanceAfter?: number
  timeToClose?: number
  profitLoss?: number
}

const DURATION_MAP = {
  '30s': 30 * 1000,
  '1m': 60 * 1000,
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
}

// Add a custom hook to handle countdown timer for active trades
const useCountdown = (endTime: number) => {
  const [timeLeft, setTimeLeft] = useState<number>(0);
  
  useEffect(() => {
    // Calculate initial time left
    const calculateTimeLeft = () => {
      const diff = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
      setTimeLeft(diff);
      return diff > 0;
    };

    // Initialize and check if we need to start the timer
    const shouldContinue = calculateTimeLeft();
    if (!shouldContinue) return;

    // Set up the interval
    const timerId = setInterval(() => {
      const shouldContinue = calculateTimeLeft();
      if (!shouldContinue) {
        clearInterval(timerId);
      }
    }, 1000);

    // Clean up on unmount or when endTime changes
    return () => clearInterval(timerId);
  }, [endTime]);

  return timeLeft;
};

// Extract timer display into a separate component to avoid hook within loops issue
const TimerDisplay = ({expiryTime}: {expiryTime: number}) => {
  const timeLeft = useCountdown(expiryTime);
  return <div className="text-xs text-blue-500">Активна: {timeLeft}s</div>;
};

export default function TradingPairPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const pairId = params ? decodeURIComponent(params.pair as string) : ''
  const utmUser = searchParams ? searchParams.get('utm_user') || 'default' : 'default'
  const tableName = `stat_${utmUser}`

  const [isClient, setIsClient] = useState(false)
  const [userId, setUserId] = useState<string>('')

  useEffect(() => {
    setIsClient(true)
  }, [])

  // Add useEffect to log sdelka_mode database info
  useEffect(() => {
    if (isClient && userId) {
      logSdelkaModeInfo()
    }
  }, [isClient, userId])

  // Update userId initialization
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
    } catch (e) { console.warn('Failed to parse appParams:', e) }
    const localUserId = localStorage.getItem('user_id')
    const effectiveUserId = urlUserId || storedUserId || localUserId
    if (effectiveUserId) {
      setUserId(effectiveUserId)
      localStorage.setItem('user_id', effectiveUserId)
      console.log('Using user_id:', effectiveUserId)
    } else {
      console.warn('No user_id found in any source')
    }
  }, [isClient, searchParams])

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
  const [isTradingEnabled, setIsTradingEnabled] = useState(true)
  const [isWarningOpen, setIsWarningOpen] = useState(false)
  const [selectedTrade, setSelectedTrade] = useState<Transaction | null>(null)
  const [showActiveOnly, setShowActiveOnly] = useState(false)
  const [userBalance, setUserBalance] = useState<string>('0')
  const [balanceError, setBalanceError] = useState<string>('')
  const [showError, setShowError] = useState(false)
  const [statistics, setStatistics] = useState<any>(null)
  const [sdelkaMode, setSdelkaMode] = useState<string>('off')

  // Add message state for notifications
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  // --- Fetch initial data (pair, candles, language, trading enabled, sdelka_mode) ---
  useEffect(() => {
    const savedLanguage = localStorage.getItem('preferred-language') as Language
    setLanguage(savedLanguage || 'ru')
  }, [])

  useEffect(() => {
    const fetchPair = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await fetch('https://api.binance.com/api/v3/ticker/24hr')
        if (!response.ok) throw new Error('Failed to fetch pair data')
        const data = await response.json()
        const binancePair = data.find((p: any) => p.symbol === pairId.split('/')[0] + 'USDT')
        if (!binancePair) throw new Error(`Pair ${pairId} not found`)
        const rawPrice = binancePair.lastPrice
        const parsedPrice = Number.parseFloat(rawPrice)
        const validPrice = !isNaN(parsedPrice) && parsedPrice > 0 && parsedPrice < 100000 ? parsedPrice : 3000
        setPair({
          id: pairId,
          name: pairId.split('/')[0],
          base: pairId.split('/')[0],
          price: validPrice,
          change: Number.parseFloat(binancePair.priceChangePercent),
          icon: `https://s2.coinmarketcap.com/static/img/coins/64x64/1.png`,
          bgColor: 'bg-white',
        })
      } catch (error) {
        console.error('Error fetching pair data:', error)
        setError('Не вдалося завантажити дані про торгову пару.')
      } finally {
        setIsLoading(false)
      }
    }
    fetchPair()
  }, [pairId])

  useEffect(() => {
    const fetchCandlestickData = async () => {
      if (!pair) return
      try {
        const symbol = pair.base + 'USDT'
        const interval = '1m'
        const response = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=100`,
        )
        if (!response.ok) throw new Error('Failed to fetch candlestick data')
        const data = await response.json()
        const formattedData: CandlestickData[] = data.map((candle: any) => ({
          time: (candle[0] / 1000) as Time,
            open: parseFloat(candle[1]),
            high: parseFloat(candle[2]),
            low: parseFloat(candle[3]),
            close: parseFloat(candle[4]),
        }))
        setCandleData(formattedData)
      } catch (error) {
        console.error('Error fetching candlestick data:', error)
      }
    }
    if (pair) fetchCandlestickData()
  }, [pair])

  // --- Chart Initialization ---
  useEffect(() => {
    if (!chartContainerRef.current || !pair || candleData.length === 0) return
    let chart: IChartApi | undefined
    let candlestickSeries: ISeriesApi<'Candlestick'> | undefined
    const initializeChart = () => {
       if (!chartContainerRef.current) return;
      chart = createChart(chartContainerRef.current, {
         width: chartContainerRef.current.offsetWidth || 600,
        height: 300,
        layout: { background: { color: '#ffffff' }, textColor: '#333333' },
        grid: { vertLines: { color: '#f0f0f0' }, horzLines: { color: '#f0f0f0' } },
         timeScale: { timeVisible: true, secondsVisible: false },
      })
      candlestickSeries = chart.addCandlestickSeries()
        candlestickSeries.setData(candleData)
      }
    initializeChart()
    const handleResize = () => chart?.applyOptions({ width: chartContainerRef.current?.offsetWidth })
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      chart?.remove()
    }
  }, [pair, candleData])

  // --- Statistics Fetching ---
  useEffect(() => {
    if (isClient) {
      try {
        const savedStats = localStorage.getItem('statistics');
         if (savedStats) setStatistics(JSON.parse(savedStats));
       } catch (e) { console.error('❌ Помилка при отриманні статистики з localStorage:', e); }
       fetchStatistics();
       const intervalId = setInterval(fetchStatistics, 15000);
       return () => clearInterval(intervalId);
     }
   }, [isClient, userId]);

  const fetchStatistics = async () => {
     const actualUserId = (utmUser !== 'default') ? utmUser : (userId || 'default');
     if (actualUserId === 'default') {
         console.warn("📊 Cannot fetch statistics: No valid user ID available.");
         return null;
     }
    const actualTableName = `stat_${actualUserId}`;
    console.log('📊 Запит статистики для таблиці:', actualTableName);
    try {
      const res = await fetch(`/api/stat?table=${encodeURIComponent(actualTableName)}&t=${Date.now()}`, {
        method: 'GET',
        headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' },
      });
       if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data = await res.json();
      const newStats = data.stats || data.data || data;
      console.log('📊 Оновлюємо локальний стан статистики:', newStats);
      setStatistics(newStats);
      localStorage.setItem('statistics', JSON.stringify(newStats));
      return newStats;
    } catch (err) {
      console.error('❌ Помилка отримання статистики:', err);
      return null;
    }
  };

  // --- Balance Management ---
  const refreshBalance = async (): Promise<number> => {
    if (!userId) {
      console.warn('[refreshBalance] No userId available');
      return parseFloat(userBalance || '0');
    }
    try {
      // Fetch from /api/crypto-balances, but parse rawData for specific USDT value
      console.log(`[refreshBalance] Requesting from /api/crypto-balances (parsing rawData) for user ${userId}`);
      const response = await fetch(`/api/crypto-balances?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
        headers: { 
          'Cache-Control': 'no-cache, no-store, must-revalidate', 
          'Pragma': 'no-cache',
          'Expires': '0' 
        }
      });
      
      if (!response.ok) {
          const errorText = await response.text();
          console.error(`[refreshBalance] Failed fetch (${response.status}): ${errorText}`);
          throw new Error(`Failed to fetch crypto balances: ${response.status}`); 
      }
      
      const data = await response.json(); 
      console.log('[refreshBalance] Received response:', JSON.stringify(data));

      // Attempt to extract USDT value specifically from rawData.usdt
      if (data && data.success && data.rawData && data.rawData.usdt !== undefined) { 
          const usdtBalance = parseFloat(data.rawData.usdt.toString()); 
          if (isNaN(usdtBalance)) {
              console.error('[refreshBalance] Found rawData.usdt but value is NaN:', data.rawData.usdt);
              throw new Error('Invalid USDT balance value in rawData');
          }
          const balanceStr = usdtBalance.toFixed(2); // Format to 2 decimal places
          setUserBalance(balanceStr);
          console.log(`[refreshBalance] ✅ USDT balance extracted from rawData.usdt and set: ${balanceStr}`); 
          return usdtBalance;
      } else {
        // Log the error clearly if rawData.usdt is missing
        console.error('[refreshBalance] Invalid response format - rawData or rawData.usdt is missing. Backend needs fix! Data received:', data);
        // Optionally, use totalUsdtBalance as a fallback, but log a warning
        if (data && data.totalUsdtBalance !== undefined) {
          console.warn('[refreshBalance] WARNING: Falling back to totalUsdtBalance as rawData.usdt is missing. Display may be incorrect.');
          const fallbackBalance = parseFloat(data.totalUsdtBalance.toString());
          if (!isNaN(fallbackBalance)) {
            setUserBalance(fallbackBalance.toFixed(2));
            return fallbackBalance;
          } else {
             throw new Error('Invalid balance data format from API (rawData.usdt missing, totalUsdtBalance is NaN)'); 
          }
        } else {
           throw new Error('Invalid balance data format from API (rawData.usdt and totalUsdtBalance missing)'); 
        }
      }
    } catch (err) {
      console.error('[refreshBalance] ❌ Error during balance refresh:', err);
      setShowError(true);
      const errorMessage = err instanceof Error ? err.message : 'Ошибка при обновлении баланса USDT';
      setBalanceError(errorMessage);
      return parseFloat(userBalance || '0');
    }
  };

  useEffect(() => {
    if (userId) {
      refreshBalance();
    }
  }, [userId]);

  // --- Load Sdelka Mode ---
  const loadSdelkaMode = async (): Promise<string> => {
      if (!userId) {
      console.log('No userId, cannot load sdelka_mode or trading_enabled');
      // Optionally read from cache/localStorage as fallback if needed, but API is preferred
      const cachedMode = localStorage.getItem('current_sdelka_mode') || 'off';
      // const cachedTradingEnabled = localStorage.getItem('trading_enabled_cache') === 'true'; // Example cache read
      setSdelkaMode(cachedMode);
      // setIsTradingEnabled(cachedTradingEnabled); // Example cache set
      return cachedMode;
    }
    try {
      console.log(`🔄 Fetching user data for ${userId} to get sdelka_mode and trading_enabled`);
      const response = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
        headers: { "Cache-Control": "no-cache, no-store, must-revalidate", "Pragma": "no-cache", "Expires": "0" }
      });
      if (response.ok) {
        const userData = await response.json();
        const currentSdelkaMode = userData.sdelka_mode || 'off';
        const currentTradingEnabled = userData.trading_enabled ?? true; // Default to true if missing

        setSdelkaMode(currentSdelkaMode);
        setIsTradingEnabled(currentTradingEnabled); // Set trading enabled status from API

        localStorage.setItem('current_sdelka_mode', currentSdelkaMode); // Cache sdelka_mode
        // localStorage.setItem('trading_enabled_cache', String(currentTradingEnabled)); // Example cache write

        console.log(`✅ User data loaded: sdelka_mode=${currentSdelkaMode}, trading_enabled=${currentTradingEnabled}`);
        return currentSdelkaMode;
      } else {
          console.error(`Failed to fetch user data: ${response.status}`);
          // Keep existing/default state on error? Or set to a safe default?
          // For now, we keep the existing state.
          const cachedMode = localStorage.getItem('current_sdelka_mode') || 'off'; // Fallback to cache on error
          setSdelkaMode(cachedMode);
          // Optionally fallback isTradingEnabled too
          return cachedMode;
      }
    } catch (error) {
        console.error('Error loading user data:', error);
        // Keep existing/default state on error
        const cachedMode = localStorage.getItem('current_sdelka_mode') || 'off'; // Fallback to cache on error
        setSdelkaMode(cachedMode);
        // Optionally fallback isTradingEnabled too
        return cachedMode;
    }
  };

  useEffect(() => {
    if (userId) {
      loadSdelkaMode();
    }
  }, [userId])


  // --- Trade Handling ---
  const handleTrade = async () => {
    if (!userId) {
      setShowError(true);
      setBalanceError('Ошибка: не найден ID пользователя');
      toast.error('ID користувача не знайдено.');
      return;
    }
    if (!pair) {
        toast.error('Помилка: Дані пари не завантажені.');
        return;
    }

    // Multiple checks for trading being disabled:
    // 1. Check local state
    if (!isTradingEnabled) {
        setIsWarningOpen(true);
        toast.error('Торгівля тимчасово вимкнена.');
        return;
    }
    
    // 2. Also check localStorage directly (in case state wasn't updated)
    const tradingEnabledInStorage = localStorage.getItem('trading_enabled') !== 'false';
    if (!tradingEnabledInStorage) {
        setIsWarningOpen(true);
        toast.error('Торгівля тимчасово вимкнена (перевірка localStorage).');
        return;
    }
    
    // 3. Check URL parameters if they exist
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('trading_enabled') === 'false') {
        setIsWarningOpen(true);
        toast.error('Торгівля тимчасово вимкнена (перевірка URL параметрів).');
        return;
    }

    const tradeAmount = Number(parseFloat(amount));
    const currentBalance = await refreshBalance();

    if (isNaN(tradeAmount) || tradeAmount <= 0) {
      setShowError(true);
      setBalanceError('Введите корректную сумму сделки');
      toast.error('Невірна сума угоди.');
      return;
    }

    if (tradeAmount > currentBalance) {
      setShowError(true);
      setBalanceError(`Недостаточно средств. Доступно: ${currentBalance.toFixed(2)} USDT`);
      toast.error('Недостатньо коштів.');
           return;
       }

    try {
      console.log(`💸 Отправка запроса на списание ${tradeAmount} USDT для открытия сделки...`);
        const balanceResponse = await fetch('/api/user-balance', {
          method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
          body: JSON.stringify({
            userId,
          amount: -tradeAmount,
            operation: 'trade_open',
            trade_details: {
              type: tradeType,
              initial_amount: tradeAmount,
            pair: pair.name,
            }
          })
        });

        if (!balanceResponse.ok) {
        const errorText = await balanceResponse.text();
        console.error(`Failed to deduct balance: ${errorText} (Status: ${balanceResponse.status})`);
        throw new Error('Не удалось списать средства для открытия сделки');
        }

        const balanceData = await balanceResponse.json();
      const newBalanceAfterDeduction = balanceData.newBalance;
      console.log(`✅ Средства списаны. Новый баланс: ${newBalanceAfterDeduction} USDT`);

      setUserBalance(newBalanceAfterDeduction.toString());

      let currentSdelkaMode = sdelkaMode
      const actualUserIdForStats = (utmUser !== 'default') ? utmUser : (userId || 'default');
      const correctTableName = `stat_${actualUserIdForStats}`;

      if (actualUserIdForStats !== 'default') {
          const statResponse = await fetch('/api/update-statistics', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tableName: correctTableName,
              action: 'trade_open',
              sdelka_mode: currentSdelkaMode === 'win' ? 'win' : 'lose',
              columnToUpdate: currentSdelkaMode === 'win' ? 'green' : 'red'
            })
          });

          if (statResponse.ok) {
              const statData = await statResponse.json();
              console.log(`📊 Статистика открытия обновлена: ${JSON.stringify(statData.stats || statData.data || statData)}`);
          } else {
              console.warn(`📊 Failed to update open statistics: ${await statResponse.text()}`);
          }
      } else {
          console.warn("📊 Cannot update statistics: No valid user ID available.");
      }

        const now = Date.now();
        const expiryTime = now + DURATION_MAP[selectedDuration as keyof typeof DURATION_MAP];
      const newTransactionId = `trade_${userId}_${now}`;

      const newTransactionData = {
          pair: pair.name,
          type: tradeType,
          amount: tradeAmount.toString(),
          timestamp: now,
          expiryTime: expiryTime,
          status: 'active',
          openPrice: tradeAmount,
          result: 'pending',
          balanceUpdated: false,
          profitLoss: undefined,
      };

      console.log("💾 Отправка данных транзакции на сервер:", newTransactionData);

      const saveResponse = await fetch('/api/transactions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId,
              transaction: newTransactionData,
            }),
          });

      if (!saveResponse.ok) {
          const errorText = await saveResponse.text();
          console.error(`Failed to save transaction: ${errorText} (Status: ${saveResponse.status})`);
          throw new Error('Не удалось сохранить сделку');
      }

      const savedData = await saveResponse.json();
      console.log('✅ Транзакция сохранена:', savedData);

      if (savedData.success && savedData.transaction) {
            const uiTransaction: Transaction = {
            id: savedData.transaction.id.toString(),
            pair: savedData.transaction.pair,
            type: savedData.transaction.type as 'buy' | 'sell',
            amount: savedData.transaction.amount,
            timestamp: savedData.transaction.timestamp || savedData.transaction.created_at || now,
            expiryTime: savedData.transaction.expiryTime || savedData.transaction.expiry_time || expiryTime,
            openPrice: savedData.transaction.openPrice || savedData.transaction.open_price || parseFloat(savedData.transaction.amount),
              status: 'active',
            result: 'pending',
            balanceUpdated: false,
            profitLoss: undefined,
          };
          setTransactions((prev) => [uiTransaction, ...prev]);
          setShowTradeMenu(false);
          setAmount('');
          toast.success('Угода відкрита!');

          try {
              console.log('🔄 Attempting to update trade volume for userId:', userId, 'amount:', tradeAmount);
          const updateVolumeResponse = await fetch('/api/update-trade-volume', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: userId, amount: tradeAmount }),
              });
              if (updateVolumeResponse.ok) console.log('✅ Trade volume updated successfully');
              else console.error('❌ Failed to update trade volume:', await updateVolumeResponse.text());
        } catch (error) {
          console.error('❌ Error updating trade volume:', error);
          }

      } else {
          console.error("Failed to save transaction, API response indicates failure:", savedData);
          throw new Error('Ошибка при сохранении данных сделки на сервере');
      }

    } catch (error: any) {
      console.error('Trade opening error:', error);
      setShowError(true);
      setBalanceError(error.message || 'Ошибка при открытии сделки');
      toast.error(error.message || 'Помилка відкриття угоди');
    }
  };

  // --- Transaction Loading and Expiry Check ---
  const loadTransactions = async () => {
    if (!userId) return;
    try {
      const response = await fetch(`/api/transactions?user_id=${userId}&t=${Date.now()}`, {
        headers: { "Cache-Control": "no-cache, no-store, must-revalidate", "Pragma": "no-cache", "Expires": "0" }
      });
      if (!response.ok) throw new Error(`Failed to load transactions: ${response.status}`);
      const data = await response.json();
      if (data.success) {
        const formattedTransactions = data.transactions.map((t: any): Transaction => ({
          id: t.id.toString(),
          pair: t.pair,
          type: t.type as 'buy' | 'sell',
          amount: t.amount,
          timestamp: t.timestamp || t.created_at,
          expiryTime: t.expiryTime || t.expiry_time,
          openPrice: t.openPrice || t.open_price || parseFloat(t.amount),
          status: t.status as 'active' | 'completed',
          result: t.result || t.preliminaryResult || t.preliminary_result,
          balanceUpdated: t.balanceUpdated ?? t.balance_updated ?? false,
          profitLoss: t.profitLoss !== undefined ? t.profitLoss : (t.profit_loss ? parseFloat(t.profit_loss) : undefined),
          closePrice: t.closePrice || t.close_price,
        })).sort((a: Transaction, b: Transaction) => b.timestamp - a.timestamp);
        
        setTransactions(formattedTransactions);
        console.log(`🔄 Transactions loaded for ${userId}:`, formattedTransactions.length);
      } else {
        console.error("Failed to load transactions, API success=false");
      }
    } catch (error) {
      console.error("Error loading transactions:", error);
    }
  };

   // Run loadTransactions when userId is available
  useEffect(() => {
     if (userId) {
       loadTransactions();
     }
   }, [userId]);


  // NEW: useEffect for checking expired trades and updating balance
  useEffect(() => {
    if (!userId) return;

    const checkAndProcessExpiredTrades = async () => {
      const now = Date.now();
      const expiredAndPendingTrades = transactions.filter(
        (trade) => trade.status === 'active' && now >= trade.expiryTime && !trade.balanceUpdated
      );

      if (expiredAndPendingTrades.length === 0) {
          return;
        }
        
      console.log(`⏳ Found ${expiredAndPendingTrades.length} expired trades to process.`);

      let currentSdelkaMode = await loadSdelkaMode();

      for (const trade of expiredAndPendingTrades) {
        console.log(`Processing expired trade ID: ${trade.id}`);
        const initialAmount = parseFloat(trade.amount);
        const isWin = currentSdelkaMode === 'win';
        const profitPercent = 0.8;

        const profitLoss = isWin ? initialAmount * profitPercent : -initialAmount;
        const resultStatus: 'win' | 'loss' = isWin ? 'win' : 'loss';

        const amountToAdd = isWin ? initialAmount + profitLoss : 0;

        console.log(`
========= TRADE CLOSING =========
Trade ID: ${trade.id}
User ID: ${userId}
Initial Amount: ${initialAmount.toFixed(2)} USDT
Mode: ${currentSdelkaMode} (${isWin ? 'WIN' : 'LOSS'})
Profit/Loss: ${profitLoss.toFixed(2)} USDT
Amount to Add Back: ${amountToAdd.toFixed(2)} USDT
=================================
        `);

        try {
          console.log(`PATCHing transaction ${trade.id} with status=completed, profitLoss=${profitLoss}, result=${resultStatus}`);
          const patchResponse = await fetch('/api/transactions', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId,
              transactionId: trade.id,
              updates: {
                status: 'completed',
                result: resultStatus,
                profitLoss: profitLoss,
                balanceUpdated: true,
                closeTime: now,
              }
            })
          });

          if (!patchResponse.ok) {
              console.error(`Failed to PATCH trade ${trade.id}: ${await patchResponse.text()}`);
              continue;
          }
          console.log(`✅ Trade ${trade.id} status updated in DB.`);

          if (amountToAdd > 0) {
            console.log(`💰 Adding ${amountToAdd.toFixed(2)} USDT back to balance for trade ${trade.id}...`);
            const balanceResponse = await fetch('/api/user-balance', {
            method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId,
                amount: amountToAdd,
                operation: 'trade_close',
                trade_details: {
                  trade_id: trade.id,
                  type: trade.type,
                  initial_amount: initialAmount,
                  is_win: isWin,
                  profit: profitLoss
                }
              })
            });

            if (!balanceResponse.ok) {
              console.error(`Failed to update balance for trade ${trade.id}: ${await balanceResponse.text()}`);
          } else {
              const balanceData = await balanceResponse.json();
              console.log(`✅ Balance updated for trade ${trade.id}. New balance: ${balanceData.newBalance}`);
          }
        } else {
            console.log(`🔻 Trade ${trade.id} was a loss. No amount added back to balance.`);
          }

          setTransactions(prev => prev.map(t =>
            t.id === trade.id
              ? {
                  ...t,
                  status: 'completed',
                  result: resultStatus,
                  profitLoss: profitLoss,
                  balanceUpdated: true
                }
              : t
          ));

        } catch (error) {
          console.error(`Error processing trade ${trade.id}:`, error);
        }
      }

      if (expiredAndPendingTrades.length > 0) {
        console.log("Refreshing balance after processing trades...");
        await refreshBalance();
        await fetchStatistics();
      }
    };

    const intervalId = setInterval(checkAndProcessExpiredTrades, 2000);

    return () => clearInterval(intervalId);

  }, [userId, transactions]);

  // --- Trade Verification (Optional, based on previous code) ---
  const verifyAndFixAllTrades = async (currentSdelkaMode: string) => {
      if (!userId) return;
      console.log(`🔧 Verifying trades against mode: ${currentSdelkaMode}`);
    try {
      const response = await fetch('/api/check-all-trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, sdelkaMode: currentSdelkaMode })
      });
      if (response.ok) {
        const result = await response.json();
          console.log(`✅ Verification complete: Fixed ${result.fixed || 0} trades.`);
        if (result.fixed > 0) {
          loadTransactions();
        }
        } else {
            console.error("Error during trade verification API call:", await response.text());
      }
    } catch (error) {
        console.error('❌ Error calling verifyAndFixAllTrades API:', error);
    }
  };

  useEffect(() => {
      if (userId && sdelkaMode !== 'off') {
      }
  }, [userId, sdelkaMode, transactions]);


  // --- Rendering Logic ---
  const tradesToDisplay = showActiveOnly
    ? transactions.filter((t) => t.status === 'active')
    : transactions;

  const getTranslation = (key: keyof Translations) => {
    const translation = translations[key];
    return translation?.[language as keyof typeof translation] ?? key;
  };

  const handleTradeButtonClick = (type: 'buy' | 'sell') => {
    setTradeType(type);
    setShowTradeMenu(true);
  };

  if (isLoading) {
    return <div className="min-h-screen bg-white flex items-center justify-center">Loading...</div>;
  }

  if (error || !pair) {
    return (
      <div className="min-h-screen flex items-center justify-center text-red-500 p-4 text-center">
        {error || 'Торгова пара не знайдена.'}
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
        </div>

        <div ref={chartContainerRef} className="w-full h-[300px]" />

        <div className="flex-1 p-4 overflow-hidden">
          <div className="p-4 bg-white border-t">
            <div className="flex gap-4">
              <button
                onClick={() => handleTradeButtonClick('buy')}
                className="flex-1 py-3 rounded-xl text-white font-medium bg-emerald-500"
                disabled={!isTradingEnabled}
              >
                {getTranslation('buy')}
              </button>
              <button
                onClick={() => handleTradeButtonClick('sell')}
                className="flex-1 py-3 rounded-xl text-white font-medium bg-[#ef4444]"
                disabled={!isTradingEnabled}
              >
                {getTranslation('sell')}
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
                        {tradeType === 'buy' ? getTranslation('buying') : getTranslation('selling')}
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
                            setAmount(e.target.value)
                            // Очищаємо повідомлення про помилку при зміні суми
                            if (Number(e.target.value) <= Number(userBalance)) {
                              setShowError(false)
                              setBalanceError('')
                            }
                          }}
                          className={`text-6xl bg-transparent text-[#1c1c1c] w-full outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                            Number(amount) > Number(userBalance) ? 'border-b-2 border-red-500' : ''
                          }`}
                          placeholder="0"
                        />
                        <span className="text-3xl text-gray-400">USDT</span>
                      </div>
                      <div className="text-sm text-gray-400 mt-2">
                        {getTranslation('available')}: {parseFloat(userBalance).toFixed(2)} USDT
                        {balanceError && <div className="text-red-500 mt-1">{balanceError}</div>}
                      </div>
                      {Number(amount) > 0 && (
                        <div
                          className={`mt-1 text-sm ${
                            Number(amount) > Number(userBalance) ? 'text-red-500' : 'text-green-500'
                          }`}
                        >
                          {Number(amount) > Number(userBalance)
                            ? `Недостаточно средств. Не хватает ${(
                                Number(amount) - Number(userBalance)
                              ).toFixed(2)} USDT`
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
                              ? 'bg-gray-200 text-gray-800'
                              : 'bg-gray-100 text-gray-600'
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
                        handleTrade()
                        setShowTradeMenu(false)
                      }}
                      disabled={
                        !amount || Number(amount) <= 0 || Number(amount) > Number(userBalance)
                      }
                      className={`w-full py-4 rounded-xl text-white font-medium ${
                        tradeType === 'buy' ? 'bg-emerald-500' : 'bg-[#ef4444]'
                      } ${
                        !amount || Number(amount) <= 0 || Number(amount) > Number(userBalance)
                          ? 'opacity-50 cursor-not-allowed'
                          : ''
                      }`}
                    >
                      {tradeType === 'buy'
                        ? `${getTranslation('buy')} ${pair?.base}`
                        : `${getTranslation('sell')} ${pair?.base}`}
                    </button>
                    <button
                      onClick={() => setShowTradeMenu(false)}
                      className="w-full mt-2 py-4 text-gray-600 font-medium"
                    >
                      {getTranslation('back')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="p-4 bg-gray-50 rounded-xl h-full overflow-y-auto">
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
                <div>{getTranslation('noDeals')}</div>
              </div>
            ) : (
              <div className="space-y-2">
                {tradesToDisplay
                  .sort((a, b) => b.timestamp - a.timestamp)
                  .map((transaction) => (
                    <div
                      key={transaction.id}
                      className="p-2 bg-white rounded-sm cursor-pointer hover:bg-gray-50 ml-auto text-sm"
                      onClick={() => {
                        console.log('Transaction clicked:', transaction)
                        setSelectedTrade(transaction)
                      }}
                    >
                      <div className="flex justify-between items-center">
                        <div className="text-[#6b7280]">
                          <div>
                            {transaction.type === 'buy'
                              ? getTranslation('buy')
                              : getTranslation('sell')}
                          </div>
                          <div className="text-xs">
                            {new Date(Number(transaction.timestamp)).toLocaleTimeString()}
                          </div>
                        </div>
                        <div className="text-right text-[#6b7280]">
                          <div>{transaction.amount} USDT</div>
                          {transaction.status === 'active' && (
                            <TimerDisplay expiryTime={transaction.expiryTime} />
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

      {message && (
        <div className={`fixed top-4 right-4 ${message.type === 'success' ? 'bg-green-500' : 'bg-red-500'} text-white px-4 py-2 rounded shadow-lg z-50`}>
          {message.text}
          <button onClick={() => setMessage(null)} className="ml-2 font-bold">
            ×
          </button>
        </div>
      )}
    </div>
  );
}