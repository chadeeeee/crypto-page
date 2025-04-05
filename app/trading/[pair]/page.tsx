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
import { calculateTradeResult, logSdelkaModeInfo } from '@/lib/trade-details-handler'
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
  amount: string
  timestamp: number
  expiryTime: number
  openPrice: number
  preliminaryResult?: 'win' | 'loss' | 'pending'
  status: 'active' | 'completed'
  balanceUpdated?: boolean
  balanceBefore?: number
  balanceAfter?: number
  timeToClose?: number // in seconds
  profitLoss?: number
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
  const tableName = `stat_${utmUser}`

  // Add isClient check
  const [isClient, setIsClient] = useState(false)
  const [userId, setUserId] = useState<string>('')

  // Add useEffect for client-side initialization
  useEffect(() => {
    setIsClient(true)
  }, [])

  // Add useEffect to log sdelka_mode database info
  useEffect(() => {
    if (isClient && userId) {
      // Log the sdelka_mode database information
      logSdelkaModeInfo()
    }
  }, [isClient, userId])

  // Update userId initialization
  useEffect(() => {
    if (!isClient) return

    // First try to get from searchParams
    const params = new URLSearchParams(window.location.search)
    const urlUserId = params.get('user_id')

    // Then try appParams from localStorage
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

    // Finally try direct localStorage
    const localUserId = localStorage.getItem('user_id')

    // Use in order of priority
    const effectiveUserId = urlUserId || storedUserId || localUserId

    if (effectiveUserId) {
      setUserId(effectiveUserId)
      localStorage.setItem('user_id', effectiveUserId)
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
  const [statusColor, setStatusColor] = useState('white')
  const [selectedTrade, setSelectedTrade] = useState<Transaction | null>(null)
  const [showActiveOnly, setShowActiveOnly] = useState(false)
  const [userBalance, setUserBalance] = useState<string>('0')
  const [balanceError, setBalanceError] = useState<string>('')
  const [showError, setShowError] = useState(false)
  const [statistics, setStatistics] = useState<any>(null)
  const [sdelkaMode, setSdelkaMode] = useState<string>('off')
  const [rubBalance, setRubBalance] = useState(0)
  const [remainingTimes, setRemainingTimes] = useState<Record<string, number>>({})
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    const storedParams = localStorage.getItem('appParams')
    if (storedParams) {
      const parsedParams = JSON.parse(storedParams)
      setIsTradingEnabled(parsedParams.trading_enabled ?? true)
    }
  }, [])

  useEffect(() => {
    const savedLanguage = localStorage.getItem('preferred-language') as Language
    setLanguage(savedLanguage || 'ru')
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now()
      setTransactions((prev) =>
        prev.map((t) => {
          if (t.expiryTime <= now && t.status === 'active') {
            return { ...t, status: 'completed' }
          }
          return t
        }),
      )
    }, 1000)
    return () => clearInterval(interval)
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

        // Extract price and ensure it's valid
        const rawPrice = binancePair.lastPrice
        const parsedPrice = Number.parseFloat(rawPrice)
        const validPrice =
          !isNaN(parsedPrice) && parsedPrice > 0 && parsedPrice < 100000 ? parsedPrice : 3000 // Default fallback price

        console.log(
          `Price validation for ${pairId}: Raw=${rawPrice}, Parsed=${parsedPrice}, Valid=${validPrice}`,
        )

        setPair({
          id: pairId,
          name: pairId.split('/')[0],
          base: pairId.split('/')[0],
          price: validPrice, // Use validated price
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
        const interval = '5m' // You can make this configurable
        const response = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=100`,
        )

        if (!response.ok) {
          throw new Error('Failed to fetch candlestick data')
        }

        const data = await response.json()

        const formattedData: CandlestickData[] = data.map((candle: any) => {
          // Properly convert timestamp to lightweight-charts Time format
          const timestamp = candle[0] / 1000 // Convert ms to seconds
          return {
            time: timestamp as Time,
            open: parseFloat(candle[1]),
            high: parseFloat(candle[2]),
            low: parseFloat(candle[3]),
            close: parseFloat(candle[4]),
          }
        })

        setCandleData(formattedData)
      } catch (error) {
        console.error('Error fetching candlestick data:', error)
      }
    }

    if (pair) {
      fetchCandlestickData()
    }
  }, [pair])

  useEffect(() => {
    if (!chartContainerRef.current || !pair || candleData.length === 0) return

    let chart: IChartApi | undefined
    let candlestickSeries: ISeriesApi<'Candlestick'> | undefined
    let isDisposed = false

    const initializeChart = () => {
      if (!chartContainerRef.current || isDisposed) return

      const containerWidth = chartContainerRef.current.offsetWidth || 600
      chart = createChart(chartContainerRef.current, {
        width: containerWidth,
        height: 300,
        layout: { background: { color: '#ffffff' }, textColor: '#333333' },
        grid: { vertLines: { color: '#f0f0f0' }, horzLines: { color: '#f0f0f0' } },
      })

      candlestickSeries = chart.addCandlestickSeries()

      // Set the candlestick data
      if (candlestickSeries && candleData.length > 0) {
        candlestickSeries.setData(candleData)
      }
    }

    initializeChart()

    const handleResize = () => {
      if (chart && chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.offsetWidth })
      }
    }
    window.addEventListener('resize', handleResize)

    return () => {
      isDisposed = true
      window.removeEventListener('resize', handleResize)
      if (chart) {
        try {
          chart.remove()
        } catch (e) {
          console.warn('Chart cleanup warning:', e)
        }
      }
    }
  }, [pair, candleData])

  // Додаємо в useEffect на початку компонента
  useEffect(() => {
    if (isClient) {
      // Спробуємо отримати дані з localStorage при ініціалізації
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
    }
  }, [isClient]);

  // Модифікуємо функцію fetchStatistics для гарантованого оновлення стану
  const fetchStatistics = async () => {
    // Спочатку перевіряємо значення в localStorage
    let storedUserId = userId;
    
    if (!storedUserId) {
      // Якщо userId не встановлено, спробуємо знайти його в localStorage
      storedUserId = localStorage.getItem('user_id') || localStorage.getItem('utm_user') || '';
    }
    
    // Якщо параметр utmUser = 'default', намагаємось отримати правильне значення 
    const actualUserId = (utmUser !== 'default') ? utmUser : (storedUserId || 'default');
    const actualTableName = `stat_${actualUserId}`;
    
    console.log('📊 Запит статистики для таблиці:', actualTableName);
    
    try {
      const res = await fetch(`/api/stat?table=${encodeURIComponent(actualTableName)}&t=${Date.now()}`, {
        method: 'GET',
        headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' },
      });
      
      if (!res.ok) {
        console.error(`❌ HTTP error! status: ${res.status}`);
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      
      const data = await res.json();
      console.log('📊 Отримано дані статистики:', data);
      
      // Отримуємо статистику з різних можливих місць у відповіді API
      const newStats = data.stats || data.data || data;
      
      console.log('📊 Оновлюємо локальний стан статистики:', newStats);
      
      // Оновлюємо локальний стан компонента
      setStatistics(newStats);
      
      // Зберігаємо в localStorage для інших компонентів
      localStorage.setItem('statistics', JSON.stringify(newStats));
      
      return newStats;
    } catch (err) {
      console.error('❌ Помилка отримання статистики:', err);
      return null;
    }
  };

  // --- useEffect для таймера зворотного відліку ---
  useEffect(() => {
    const updateRemainingTimes = () => {
      setRemainingTimes(prevTimes => {
        const newTimes: Record<string, number> = {};
        let hasActiveTrades = false;

        transactions.forEach(trade => {
          if (trade.status === 'active' && trade.expiryTime) {
            const remaining = Math.max(0, Math.ceil((trade.expiryTime - Date.now()) / 1000));
            newTimes[trade.id] = remaining;
            if (remaining > 0) {
              hasActiveTrades = true;
              // !!! ДОДАНО ЛОГ КАПСОМ !!!
              console.log(`%%% TRADE ${trade.id}: ${remaining}s REMAINING %%%`);
            }
          }
        });

        if (!hasActiveTrades && timerIntervalRef.current) {
          console.log('[Countdown Timer] No active trades left. Clearing interval.');
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        return newTimes;
      });
    };

    const activeTradesExist = transactions.some(trade => trade.status === 'active' && trade.expiryTime);

    if (activeTradesExist && !timerIntervalRef.current) {
      console.log('[Countdown Timer] Active trades found. Starting interval.');
      updateRemainingTimes();
      timerIntervalRef.current = setInterval(updateRemainingTimes, 1000);
    } else if (!activeTradesExist && timerIntervalRef.current) {
      console.log('[Countdown Timer] No active trades found, but interval exists. Clearing interval.');
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
      setRemainingTimes({});
    }

    return () => {
      if (timerIntervalRef.current) {
        console.log('[Countdown Timer] Component unmounting. Clearing interval.');
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  }, [transactions]);

  // --- useEffect for Updating Expired Trades ---
  useEffect(() => {
    let intervalId: NodeJS.Timeout | undefined;

    const updateExpiredTrades = async () => {
      const now = Date.now();
      const activeTrades = transactions.filter(t => t.status === 'active');

      if (activeTrades.length === 0) {
        return;
      }

      for (const trade of activeTrades) {
        const timeRemaining = trade.expiryTime - now;

        if (timeRemaining <= 0 && !trade.balanceUpdated) {
          try {
            // 1. Определяем режим текущей сделки
            const currentSdelkaMode = sdelkaMode;
            const currentBalanceBeforeClose = userBalance; // Баланс перед обробкою *цієї* угоди
            const amount = parseFloat(trade.amount);
            const isWin = currentSdelkaMode === 'win';
            const profitPercent = 0.8;
            const profit = isWin ? amount * profitPercent : -amount;
            const amountToAddOnWin = isWin ? amount + profit : 0;
            
            // Додаємо логування деталей угоди:
            const secondsElapsed = Math.round((now - trade.timestamp) / 1000);
            const secondsTotal = Math.round((trade.expiryTime - trade.timestamp) / 1000);
            const tradeStartTime = new Date(trade.timestamp).toLocaleTimeString();
            const tradeExpiryTime = new Date(trade.expiryTime).toLocaleTimeString();
            const finalAmount = isWin ? amount + profit : 0;
            
            console.log(`
=== TRADE DETAILS ===
Trade ID: ${trade.id}
Amount bet on trade: ${amount.toFixed(2)} USDT
Trade type: ${trade.type}
Trade placed at: ${tradeStartTime}
Expiry time: ${tradeExpiryTime}
Time elapsed: ${secondsElapsed} seconds (${secondsTotal} seconds total duration)
Sdelka mode: ${currentSdelkaMode}
Potential profit: ${profit.toFixed(2)} USDT
Final amount to add: ${finalAmount.toFixed(2)} USDT
User balance before: ${currentBalanceBeforeClose} USDT
User balance after (expected): ${(parseFloat(currentBalanceBeforeClose) + finalAmount).toFixed(2)} USDT
=== END TRADE DETAILS ===
            `);

            // !!! ЛОГ ПЕРЕД ОБРОБКОЮ КАПСОМ !!!
            console.log(`>>> PROCESSING CLOSURE FOR TRADE ID: ${trade.id} <<<`);

            try {
                // 1. Оновлюємо статус транзакції в БД
                console.log(`[Trade Closing] Updating transaction ${trade.id} status API...`);
                const patchResponse = await fetch('/api/transactions', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userId,
                        transactionId: trade.id,
                        updates: {
                            status: 'completed',
                            preliminaryResult: isWin ? 'win' : 'loss',
                            profitLoss: profit,
                            balanceUpdated: isWin // true тільки якщо виграш
                        }
                    })
                });
                if (!patchResponse.ok) {
                    console.error(`[Trade Closing] Failed to update trade ${trade.id} status API: ${await patchResponse.text()}`);
                    // Можна продовжити, щоб хоча б оновити локальний стан, або return;
                } else {
                    console.log(`[Trade Closing] Successfully updated trade ${trade.id} status via API.`);
                }

                // 2. Оновлюємо баланс в БД (тільки якщо виграш)
                if (isWin) {
                    console.log(`[Trade Closing] WIN: Attempting to add ${amountToAddOnWin} to balance API for trade ${trade.id}...`);
                    try {
                        const balanceWinResponse = await fetch('/api/user-balance', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                userId,
                                amount: amountToAddOnWin, // Додаємо ставку + прибуток
                                operation: 'trade_close_win',
                                trade_details: { type: trade.type, initial_amount: amount, is_win: true, profit: profit }
                            })
                        });
                        if (!balanceWinResponse.ok) {
                            console.error(`[Trade Closing] WIN: Failed to update balance API for trade ${trade.id}: ${await balanceWinResponse.text()}`);
                        } else {
                            const balanceWinData = await balanceWinResponse.json();
                            console.log(`[Trade Closing] WIN: Balance update API call successful for trade ${trade.id}. API Response New Balance: ${balanceWinData.newBalance}`);
                            // НЕ оновлюємо setUserBalance тут, чекаємо фінального refreshBalance
                        }
                    } catch (balanceError) {
                        console.error(`[Trade Closing] WIN: Error calling balance API for trade ${trade.id}:`, balanceError);
                    }
                } else {
                    console.log(`[Trade Closing] LOSS: No balance API call needed for trade ${trade.id}.`);
                }

                // 3. Оновлюємо ЛОКАЛЬНИЙ стан транзакції + ЛОГ КАПСОМ ПІСЛЯ ОБРОБКИ
                setTransactions(prevTransactions => prevTransactions.map(t =>
                    t.id === trade.id ? {
                        ...t,
                        status: 'completed',
                        preliminaryResult: isWin ? 'win' : 'loss',
                        profitLoss: profit,
                        balanceUpdated: isWin
                    } : t
                ));
                // !!! ОСЬ ЦЕЙ ЛОГ ВІДПОВІДАЄ ЗА ПОВІДОМЛЕННЯ ПРО ЗАКРИТТЯ !!!
                console.log(`*** TRADE ${trade.id} CLOSED! RESULT: ${isWin ? 'WIN' : 'LOSS'} (${profit.toFixed(2)} USDT) ***`);

            } catch (updateError) {
                console.error(`[Trade Closing] Error during update process for trade ${trade.id}:`, updateError);
                // !!! ДОДАНО ЛОГ ПРО ПОМИЛКУ ЗАКРИТТЯ !!!
                console.error(`!!! FAILED TO FULLY PROCESS CLOSURE FOR TRADE ID: ${trade.id} !!!`);
            }
          } catch (error) {
            console.error(`[Trade Closing] Error processing trade ${trade.id}:`, error);
          }
        }
      }

      // Оновлюємо баланс після обробки всіх угод
      await refreshBalance();
    }; // Кінець updateExpiredTrades

    // --- Налаштування та очищення інтервалу ---
    if (userId) {
      console.log(`[useEffect] Setting up trade closing interval for userId: ${userId}`);
      // Запускаємо одразу, а потім за інтервалом
      updateExpiredTrades();
      intervalId = setInterval(updateExpiredTrades, 3000); // Перевіряємо кожні 3 секунди

      // Функція очищення при розмонтуванні або зміні userId
      return () => {
        console.log(`[useEffect] Clearing trade closing interval for userId: ${userId}`);
        if (intervalId) clearInterval(intervalId);
      };
    }
    // Немає else, бо якщо немає userId, інтервал не створюється

  // Залежність ТІЛЬКИ від userId. Функція updateExpiredTrades використовує стан transactions всередині себе.
  }, [userId]);

  const tradesToDisplay = showActiveOnly
    ? transactions.filter((trade) => trade.status === 'active')
    : transactions

  useEffect(() => {
    const fetchUserBalance = async () => {
      if (!userId) {
        console.log('No user_id available yet for balance fetch');
        return;
      }

      // ЗМІНЕНО ЕНДПОІНТ
      console.log(`[TradingPage] Fetching primary trading balance for ${userId} using /api/user-trading-balance`);
      try {
        // ВИКЛИКАЄМО НОВИЙ ЕНДПОІНТ
        const response = await fetch(`/api/user-trading-balance?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
            Expires: '0',
          },
        });
        const data = await response.json();

        // ОНОВЛЕНО ЛОГУВАННЯ ВІДПОВІДІ
        console.log('[TradingPage Fetch Balance] API Response (/api/user-trading-balance):', JSON.stringify(data, null, 2));

        if (!response.ok || data.error || !data.success) {
          throw new Error(data.error || `Failed to fetch primary trading balance: ${response.statusText}`);
        }

        // ВИКОРИСТОВУЄМО ПОЛЕ 'balance' З ВІДПОВІДІ
        const tradingBalance = data.balance?.toString() || '0';
        console.log('[TradingPage Fetch Balance] Extracted primary balance for state:', tradingBalance);

        setUserBalance(tradingBalance);
        console.log('[TradingPage Fetch Balance] State `userBalance` (for trading) set to:', tradingBalance);

      } catch (error) {
        console.error('[TradingPage] Failed to fetch primary trading balance:', error);
        setShowError(true);
        setBalanceError('Ошибка при получении торгового баланса');
         setUserBalance('0');
      }
    };

    if (userId) {
      fetchUserBalance();
    }
  }, [userId]);

  const refreshBalance = async (): Promise<number> => {
    const currentUserId = userId || localStorage.getItem('user_id');

    if (!currentUserId) {
      console.warn('[TradingPage] No userId available for balance refresh');
      return 0;
    }

    // ЗМІНЕНО ЕНДПОІНТ
    console.log(`[TradingPage] Refreshing primary trading balance for ${currentUserId} using /api/user-trading-balance`);
    try {
      // ВИКЛИКАЄМО НОВИЙ ЕНДПОІНТ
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
         console.error(`[TradingPage] Failed to refresh primary balance - Status ${response.status}: ${errorText}`);
        throw new Error('Failed to refresh balance');
      }

      const data = await response.json();

      // ОНОВЛЕНО ЛОГУВАННЯ ВІДПОВІДІ
      console.log('[TradingPage Refresh Balance] API Response (/api/user-trading-balance):', JSON.stringify(data, null, 2));


       if (data.error || !data.success) {
           console.error('[TradingPage] Failed to refresh primary balance - API Error:', data.error, data.details);
           throw new Error(data.error || 'API call for primary balance failed');
       }

      // ВИКОРИСТОВУЄМО ПОЛЕ 'balance' З ВІДПОВІДІ
      const tradingBalance = data.balance?.toString() || '0';
      const numericBalance = parseFloat(tradingBalance) || 0;

      setUserBalance(tradingBalance);
      console.log('[TradingPage Refresh Balance] Balance refreshed. State `userBalance` (for trading) set to:', tradingBalance);
      return numericBalance;

    } catch (err) {
      console.error('[TradingPage] Failed to refresh primary balance:', err);
       setUserBalance('0');
      return 0;
    }
  };

  const handleTrade = async () => {
    if (!amount || !userId) return;

    try {
      setIsLoading(true);
      // 1) Сначала нам нужно получить текущий баланс пользователя
      const currentBalance = await refreshBalance();
      const tradeAmount = parseFloat(amount);

      if (isNaN(tradeAmount) || tradeAmount <= 0) {
        toast.error('Введите корректную сумму');
        setIsLoading(false);
        return;
      }

      if (tradeAmount > parseFloat(currentBalance.toString())) {
        toast.error('Недостаточно средств');
        setIsLoading(false);
        return;
      }

      // === БАЛАНСОВЫЕ ОПЕРАЦИИ: ВЫЧИТАЕМ СУММУ СДЕЛКИ ===
      // 2) Списуємо кошти з балансу при відкритті угоди
      console.log(`[handleTrade] Deducting ${tradeAmount} USDT from user balance (${currentBalance} USDT)`);
      const balanceDeductResponse = await fetch('/api/balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          amount: -tradeAmount, // Негативне значення для списання
          operation: 'trade_open',
        }),
      });

      if (!balanceDeductResponse.ok) {
        const errorText = await balanceDeductResponse.text();
        console.error(`[handleTrade] Failed to deduct balance: ${errorText}`);
        // Якщо списання не вдалося, не продовжуємо
        throw new Error('Failed to update balance on trade open');
      }

      const balanceDeductData = await balanceDeductResponse.json();
      const balanceAfterDeduct = balanceDeductData.newBalance;
      console.log(`[handleTrade] Balance deducted successfully. New balance: ${balanceAfterDeduct} USDT`);
      // Оновлюємо стан балансу в UI ВІДРАЗУ після списання
      setUserBalance(balanceAfterDeduct.toString());

      // --- ДОДАНО ЛОГУВАННЯ ВІДКРИТТЯ ---
      const isWinPotentially = sdelkaMode === 'win';
      const potentialProfit = isWinPotentially ? tradeAmount * 0.8 : -tradeAmount;
      const potentialAmountToAdd = isWinPotentially ? tradeAmount + potentialProfit : 0;
      
      // === СТВОРЕННЯ ТА ЗБЕРЕЖЕННЯ ТРАНЗАКЦІЇ (без результату) ===
      const now = Date.now();
      const expiryTime = now + DURATION_MAP[selectedDuration as keyof typeof DURATION_MAP];
      const newTransactionId = Math.random().toString(36).substr(2, 9);
      
      // Розширений лог з деталями відкриття угоди
      const expirySeconds = DURATION_MAP[selectedDuration as keyof typeof DURATION_MAP] / 1000;
      const expiryTimeFormatted = new Date(expiryTime).toLocaleTimeString();
      const startTimeFormatted = new Date(now).toLocaleTimeString();
      
      console.log(`
=============== TRADE OPENED ===============
Trade ID: ${newTransactionId}
Type: ${tradeType}
Amount bet: ${tradeAmount.toFixed(2)} USDT
Open time: ${startTimeFormatted}
Expiry time: ${expiryTimeFormatted}
Duration: ${expirySeconds} seconds
Sdelka mode: ${sdelkaMode}
Potential profit: ${potentialProfit.toFixed(2)} USDT
${isWinPotentially ? 'Potential amount to add on win: ' + potentialAmountToAdd.toFixed(2) + ' USDT' : 'No balance will be added on loss'}
Balance before: ${currentBalance.toFixed(2)} USDT
Balance after deduction: ${balanceAfterDeduct.toFixed(2)} USDT
=============================================
      `);

      // Створюємо угоду через API
      const createTradeResponse = await fetch('/api/record-trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userId,
          cryptoName: pair?.base || 'BTC',
          amount: tradeAmount.toString(),
          tradeType: tradeType,
          openPrice: pair?.price || 0,
        }),
      });

      if (!createTradeResponse.ok) {
        const errorText = await createTradeResponse.text();
        console.error(`[handleTrade] Failed to record trade API: ${errorText}`);
        throw new Error('Ошибка создания сделки. API вернул ошибку.');
      }

      // Парсимо відповідь
      const tradeData = await createTradeResponse.json();
      console.log(`[handleTrade] Trade created successfully via API. Response:`, tradeData);

      // Локальне оновлення списку угод
      // Оскільки ця функція може бути викликана перед завантаженням угод з БД,
      // ми додаємо нову угоду до поточного стану
      const newTransaction: Transaction = {
        id: tradeData.tradeId || newTransactionId,
        type: tradeType,
        amount: tradeAmount.toString(),
        timestamp: now,
        expiryTime: expiryTime,
        openPrice: pair?.price || 0,
        status: 'active',
        preliminaryResult: tradeData.preliminaryResult || (sdelkaMode === 'win' ? 'win' : 'loss'),
      };

      // Додаємо нову угоду до списку та перезавантажуємо баланс
      setTransactions((prev) => [newTransaction, ...prev]);
      toast.success(tradeType === 'buy' ? 'Покупка успешна' : 'Продажа успешна');

      // Также обновляем статистику
      fetchStatistics();

      // Очистка полей и закрытие меню
      setAmount('');
      setShowTradeMenu(false);
    } catch (error) {
      console.error('[handleTrade] Error creating trade:', error);
      toast.error(`Ошибка: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTradeButtonClick = (type: 'buy' | 'sell') => {
    console.log('[handleTradeButtonClick] Opening trade menu. Current userBalance state:', userBalance);
    setTradeType(type)
    setShowTradeMenu(true)
  }

  const getTranslation = (key: keyof Translations) => {
    const translation = translations[key]
    if (translation && typeof translation === 'object' && language in translation) {
      return translation[language as keyof typeof translation]
    }
    return key
  }

  // У функції loadTransactions додайте автоматичну перевірку результатів угод
  const loadTransactions = async () => {
    if (!userId) return;
    
    try {
      const response = await fetch(`/api/transactions?user_id=${userId}&t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        }
      });
      
      if (!response.ok) {
        console.error(`Failed to load transactions: ${response.status}`);
        return;
      }
      
      const data = await response.json();
      
      if (data.success) {
        // Спочатку встановлюємо транзакції у стан
        const formattedTransactions = data.transactions.map((t: any) => ({
          id: t.id.toString(),
          type: t.type as 'buy' | 'sell',
          amount: t.amount,
          timestamp: t.timestamp || t.created_at,
          expiryTime: t.expiryTime || t.expiry_time,
          openPrice: t.openPrice || t.open_price || parseFloat(t.amount),
          status: t.status as 'active' | 'completed',
          preliminaryResult: t.preliminaryResult || t.preliminary_result,
          balanceUpdated: t.balanceUpdated || t.balance_updated,
          profitLoss: t.profitLoss !== undefined ? t.profitLoss : (t.profit_loss ? parseFloat(t.profit_loss) : undefined),
          duration: t.duration,
        }));
        
        setTransactions(formattedTransactions);
        
        // Перевіряємо закриті угоди на несумісність результату з режимом
        const completedTrades = formattedTransactions.filter((t: Transaction) => t.status === 'completed');
        if (completedTrades.length > 0) {
          console.log(`Перевіряємо ${completedTrades.length} закритих угод на відповідність режиму...`);
          
          // Отримуємо поточний режим
          const modeResponse = await fetch(`/api/user/${userId}?t=${Date.now()}`);
          if (modeResponse.ok) {
            const userData = await modeResponse.json();
            const currentMode = userData.sdelka_mode;
            const isWin = currentMode === 'win';
            
            // Перевіряємо кожну закриту угоду
            let needsFix = false;
            for (const trade of completedTrades) {
              if ((isWin && trade.profitLoss < 0) || (!isWin && trade.profitLoss > 0)) {
                console.warn(`Знайдено невідповідність: угода ${trade.id}, режим ${currentMode}, результат ${trade.profitLoss}`);
                needsFix = true;
                break;
              }
            }
            
            // Якщо знайдено невідповідності, запускаємо виправлення всіх угод
            if (needsFix) {
              console.log(`Запускаємо виправлення всіх угод...`);
              const fixResponse = await fetch('/api/check-all-trades', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId, sdelkaMode: currentMode })
              });
              
              if (fixResponse.ok) {
                const fixResult = await fixResponse.json();
                console.log(`Виправлено ${fixResult.fixed} угод`);
                
                // Перезавантажуємо угоди після виправлення
                if (fixResult.fixed > 0) {
                  loadTransactions();
                }
              }
            }
          }
        }
      }
    } catch (error) {
      console.error("Error loading transactions:", error);
    }
  };

  const loadSdelkaMode = async () => {
    if (!userId) {
      console.log('No userId, cannot load sdelka_mode');
      return;
    }
    
    try {
      console.log(`🔄 Manually loading sdelka_mode for user ${userId}`);
      
      // Отримуємо актуальне значення з API з запобіганням кешування
      const response = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        }
      });
      
      if (response.ok) {
        const userData = await response.json();
        const currentSdelkaMode = userData.sdelka_mode;
        
        // Оновлюємо стан
        setSdelkaMode(currentSdelkaMode || 'off');
        
        // Зберігаємо в localStorage для використання в інших частинах додатку
        localStorage.setItem('current_sdelka_mode', currentSdelkaMode || 'off');
        
        // Перевіряємо всі угоди на відповідність поточному режиму
        verifyAndFixAllTrades(currentSdelkaMode);
        
        return currentSdelkaMode;
      } else {
        console.error(`❌ Error fetching sdelka_mode: ${response.status}`);
        const cachedMode = localStorage.getItem('current_sdelka_mode') || 'off';
        // Залишимо лог про використання кешованого значення на випадок помилки API
        console.log(`🔍 Using cached sdelka_mode: ${cachedMode}`);
        setSdelkaMode(cachedMode);
        return cachedMode;
      }
    } catch (error) {
      console.error('❌ Error loading sdelka_mode:', error);
      
      // При помилці використовуємо значення з localStorage
      const cachedMode = localStorage.getItem('current_sdelka_mode') || 'off';
      setSdelkaMode(cachedMode);
      
      return cachedMode;
    }
  };

  // Додайте цю функцію для перевірки та виправлення всіх угод
  const verifyAndFixAllTrades = async (currentSdelkaMode: string) => {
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
        console.log(`✅ Перевірено угоди: виправлено ${result.fixed || 0}`);
        
        // Якщо були виправлення, оновлюємо список угод
        if (result.fixed > 0) {
          loadTransactions();
        }
      }
    } catch (error) {
      console.error('❌ Помилка при перевірці угод:', error);
    }
  };

  // Додайте цей useEffect після визначення loadTransactions
  useEffect(() => {
    if (userId) {
      loadTransactions();
      loadSdelkaMode(); // Також завантажуємо актуальний режим
    }
  }, [userId]);

  // Додамо useEffect для завантаження статистики при монтуванні компонента
  useEffect(() => {
    if (isClient) {
      try {
        const savedStats = localStorage.getItem('statistics');
        if (savedStats) {
          const parsedStats = JSON.parse(savedStats);
          setStatistics(parsedStats);
        }
      } catch (e) {
        console.error('❌ Помилка читання статистики з localStorage:', e);
      }

      fetchStatistics();
      
      // Встановлюємо інтервал для регулярного оновлення
      const intervalId = setInterval(() => {
        console.log('📊 Оновлення статистики за таймером');
        fetchStatistics();
      }, 15000); // кожні 15 секунд
      
      return () => clearInterval(intervalId);
    }
  }, [isClient]);

  if (isLoading) {
    return <div className="bg-white"></div>
  }

  if (error || !pair) {
    return (
      <div className="min-h-screen flex items-center justify-center text-red-500">
        {error || 'Торгова пара не знайдена.'}
      </div>
    )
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
              >
                {getTranslation('buy')}
              </button>
              <button
                onClick={() => handleTradeButtonClick('sell')}
                className="flex-1 py-3 rounded-xl text-white font-medium bg-[#ef4444]"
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
                            const newAmount = e.target.value;
                            console.log('[Amount Input] Amount changed. Current userBalance state:', userBalance, 'New input value:', newAmount);
                            setAmount(newAmount)
                            // Очищаємо повідомлення про помилку при зміні суми
                            if (Number(newAmount) <= Number(userBalance)) {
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
                        console.log(`[Submit Button] Clicked. Comparing Amount: ${Number(amount)} vs UserBalance: ${Number(userBalance)}`);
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
            </div> */}{' '}
            {/*ТУТА КНОПКИ АКТИВНЫЕ И ВСЕ СДЕЛКІ*/}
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
                {/* Уже отсортированы на сервере, но для гарантии используем новую сортировку */}
                {tradesToDisplay
                  .sort((a, b) => b.timestamp - a.timestamp)
                  .map((transaction) => {
                    // Форматуємо час
                    const openTimeStr = transaction.timestamp ? new Date(transaction.timestamp).toLocaleTimeString() : 'N/A';
                    const expiryTimeStr = transaction.expiryTime ? new Date(transaction.expiryTime).toLocaleTimeString() : 'N/A';
                    const durationStr = transaction.duration || 'N/A'; // Беремо збережену тривалість
                    const remaining = remainingTimes[transaction.id]; // Час, що залишився, зі стану
                    const isCompleted = transaction.status === 'completed';
                    const profitLossColor = transaction.profitLoss !== undefined
                                              ? (transaction.profitLoss >= 0 ? 'text-green-500' : 'text-red-500')
                                              : 'text-gray-500'; // Сірий, якщо результат невідомий

                    return (
                      <div
                        key={transaction.id}
                        className="p-3 bg-white rounded-lg shadow-sm border border-gray-100 cursor-pointer hover:bg-gray-50 text-sm" // Збільшено padding та додано тінь/бордер
                        onClick={() => setSelectedTrade(transaction)}
                      >
                        <div className="flex justify-between items-center mb-1">
                          {/* Тип угоди та ID */}
                          <div className={`font-medium ${transaction.type === 'buy' ? 'text-emerald-600' : 'text-red-600'}`}>
                            {transaction.type === 'buy' ? getTranslation('buy') : getTranslation('sell')} #{transaction.id.substring(0, 5)} {/* Скорочений ID */}
                          </div>
                          {/* Статус та час, що залишився (для активних) */}
                          {transaction.status === 'active' && (
                            <div className="text-xs text-blue-600 font-medium">
                              {remaining !== undefined ? `${remaining}s` : '...'}
                            </div>
                          )}
                          {/* Результат (для завершених) */}
                          {isCompleted && transaction.profitLoss !== undefined && (
                            <div className={`font-medium ${profitLossColor}`}>
                               {transaction.profitLoss >= 0 ? '+' : ''}
                               {transaction.profitLoss.toFixed(2)} USDT
                            </div>
                          )}
                        </div>

                        {/* Деталі угоди */}
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-600">
                          <div>Сума:</div>
                          <div className="text-right font-mono">{transaction.amount} USDT</div>

                          <div>Тривалість:</div>
                          <div className="text-right">{durationStr}</div>

                          <div>Відкриття:</div>
                          <div className="text-right">{openTimeStr}</div>

                          <div>Закриття:</div>
                          <div className="text-right">{expiryTimeStr}</div>
                        </div>
                      </div>
                    );
                  })}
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
    </div>
  )
}
