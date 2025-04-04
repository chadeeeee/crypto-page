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
  const [statusColor, setStatusColor] = useState('white')
  const [selectedTrade, setSelectedTrade] = useState<Transaction | null>(null)
  const [showActiveOnly, setShowActiveOnly] = useState(false)
  const [userBalance, setUserBalance] = useState<string>('0')
  const [balanceError, setBalanceError] = useState<string>('')
  const [showError, setShowError] = useState(false)
  const [statistics, setStatistics] = useState<any>(null)
  const [sdelkaMode, setSdelkaMode] = useState<string>('off')
  const [rubBalance, setRubBalance] = useState(0)

  useEffect(() => {
    const storedParams = localStorage.getItem('appParams')
    if (storedParams) {
      const parsedParams = JSON.parse(storedParams)
      setIsTradingEnabled(parsedParams.trading_enabled ?? true)
      console.log('Trading enabled from localStorage:', parsedParams.trading_enabled)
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

  useEffect(() => {
    let intervalId: NodeJS.Timeout
    let isFirstLoad = true // Додаємо флаг першого завантаження

    const updateExpiredTrades = async () => {
      if (!userId) return;

      const now = Date.now();
      const expiredTrades = transactions.filter(
        (trade) => trade.status === 'active' && now >= trade.expiryTime,
      );

      if (expiredTrades.length === 0) return;

      let currentSdelkaMode = 'win'; // Default
      try {
        const userRes = await fetch(`/api/user/${userId}?t=${Date.now()}`);
        if (userRes.ok) {
          const userData = await userRes.json();
          currentSdelkaMode = userData.sdelka_mode || 'win';
          console.log(`[updateExpiredTrades] Fetched sdelka_mode for ${userId}: ${currentSdelkaMode}`);
        }
      } catch (err) {
        console.error(`[updateExpiredTrades] Error fetching sdelka_mode for ${userId}:`, err);
      }

      console.log(`[Trade Closing] Checking ${expiredTrades.length} expired trades at ${new Date().toISOString()}`);

      for (const trade of expiredTrades) {
        const amount = parseFloat(trade.amount);
        const isWin = currentSdelkaMode === 'win';
        const profitPercent = 0.8;

        // Розраховуємо прибуток
        const profit = isWin ? amount * profitPercent : -amount;
        
        // При виграші додаємо початкову ставку + прибуток
        // При програші нічого не додаємо, тому що ставка вже була списана
        const amountToAdd = isWin ? (amount + profit) : 0;
        
        console.log(`
========= TRADE CLOSING CHECK =========
Trade ID: ${trade.id}
User ID: ${userId}
Timestamp: ${new Date().toISOString()}
Current Sdelka Mode: ${currentSdelkaMode}
Is Win? ${isWin}
Initial Amount: ${amount}
Profit Percent: ${profitPercent}
Calculated Profit/Loss: ${profit}
Amount To Add Back: ${amountToAdd}  <<<<<<< CHECK THIS VALUE
=====================================
        `);

        // Перевірка перед викликом API балансу
        if (amountToAdd > 0) {
          console.log(`[Trade Closing] Trade ${trade.id} is a WIN. Attempting to add ${amountToAdd} to balance...`);
          // ... існуючий код fetch('/api/user-balance', ...) ...
        } else {
          console.log(`[Trade Closing] Trade ${trade.id} is a LOSS. No balance update needed (amountToAdd is 0).`);
          // Переконуємось, що оновлення статусу угоди відбувається навіть при програші
          try {
             const patchResponse = await fetch('/api/transactions', {
               method: 'PATCH',
               headers: { 'Content-Type': 'application/json' },
               body: JSON.stringify({
                 userId,
                 transactionId: trade.id,
                 updates: {
                   status: 'completed',
                   preliminaryResult: 'loss', // Встановлюємо loss напряму
                   profitLoss: profit, // Записуємо від'ємний profit
                   balanceUpdated: false // Встановлюємо false, бо API балансу не викликалось
                 }
               })
             });
             if (!patchResponse.ok) {
                console.error(`[Trade Closing] Failed to update LOSS trade ${trade.id} status: ${await patchResponse.text()}`);
             } else {
                console.log(`[Trade Closing] Successfully updated LOSS trade ${trade.id} status.`);
             }
             // Оновлюємо локальний стан для програшної угоди
              setTransactions(prev => prev.map(t =>
                t.id === trade.id
                  ? {
                      ...t,
                      status: 'completed',
                      preliminaryResult: 'loss',
                      profitLoss: profit,
                      balanceUpdated: false // Оновлюємо і тут
                    }
                  : t
              ));

              // Можливо, варто викликати refreshBalance навіть при програші,
              // щоб UI точно відповідав стану БД, хоча сам баланс не мав змінитися
              await refreshBalance();


          } catch (error) {
             console.error(`[Trade Closing] Error updating LOSS trade ${trade.id} status:`, error);
          }
        } // Кінець блоку else (для програшної угоди)
      }
    };

    // Встановлюємо інтервал з невеликою затримкою
    if (userId) {
      // Додаємо затримку перед встановленням інтервалу
      const timeoutId = setTimeout(() => {
        intervalId = setInterval(updateExpiredTrades, 3000) // Збільшуємо інтервал
      }, 2000)

      return () => {
        if (intervalId) clearInterval(intervalId)
        clearTimeout(timeoutId)
      }
    }

    return () => {
      if (intervalId) clearInterval(intervalId)
    }
  }, [userId]) // ВАЖЛИВО: видаляємо transactions і pair?.name з залежностей

  const tradesToDisplay = showActiveOnly
    ? transactions.filter((trade) => trade.status === 'active')
    : transactions

  useEffect(() => {
    const fetchUserBalance = async () => {
      if (!userId) {
        console.log('No user_id available yet for balance fetch');
        return;
      }

      console.log(`[TradingPage] Fetching comprehensive balance for ${userId} using /api/crypto-balances`);
      try {
        // Викликаємо /api/crypto-balances замість /api/balance
        const response = await fetch(`/api/crypto-balances?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
            Expires: '0',
          },
        });
        const data = await response.json();

        if (!response.ok || data.error) {
          throw new Error(data.error || `Failed to fetch crypto balances: ${response.statusText}`);
        }

        // Використовуємо totalUsdtBalance з відповіді
        const totalBalance = data.totalUsdtBalance?.toString() || '0';
        setUserBalance(totalBalance);
        console.log('[TradingPage] Total USDT equivalent balance set to:', totalBalance);

      } catch (error) {
        console.error('[TradingPage] Failed to fetch comprehensive balance:', error);
        setShowError(true);
        // Встановлюємо помилку АБО можна встановити баланс 0
        setBalanceError('Ошибка при получении общего баланса');
         setUserBalance('0'); // Встановлюємо 0 при помилці
      }
    };

    if (userId) {
      fetchUserBalance();
    }
  }, [userId]); // Залежність тільки від userId

  const refreshBalance = async (): Promise<number> => {
    const currentUserId = userId || localStorage.getItem('user_id'); // Додаємо резервне отримання ID

    if (!currentUserId) {
      console.warn('[TradingPage] No userId available for balance refresh');
      return 0;
    }

    console.log(`[TradingPage] Refreshing comprehensive balance for ${currentUserId} using /api/crypto-balances`);
    try {
      // Викликаємо /api/crypto-balances
      const response = await fetch(
        `/api/crypto-balances?user_id=${encodeURIComponent(currentUserId)}&t=${Date.now()}`,
        {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
            Expires: '0', // Додаємо Expires для надійності
          },
        },
      );

      if (!response.ok) {
         const errorText = await response.text();
         console.error(`[TradingPage] Failed to refresh balance - Status ${response.status}: ${errorText}`);
        throw new Error('Failed to refresh balance');
      }

      const data = await response.json();

       if (data.error) {
           console.error('[TradingPage] Failed to refresh balance - API Error:', data.error, data.details);
           throw new Error(data.error);
       }

      // Використовуємо totalUsdtBalance
      const balance = data.totalUsdtBalance?.toString() || '0';
      const numericBalance = parseFloat(balance) || 0;

      // Оновлюємо стан
      setUserBalance(balance);
      console.log('[TradingPage] Balance refreshed. Total USDT equivalent:', balance);
      return numericBalance; // Повертаємо числове значення

    } catch (err) {
      console.error('[TradingPage] Failed to refresh balance:', err);
      // Можна встановити стан помилки тут або просто повернути 0
       setUserBalance('0'); // Встановлюємо 0 при помилці
      return 0;
    }
  };

  const handleTrade = async () => {
    if (!userId) {
      setShowError(true);
      setBalanceError('Ошибка: не найден ID пользователя');
      return;
    }

    const tradeAmount = Number(parseFloat(amount));
    const currentBalance = Number(userBalance);

    if (tradeAmount > currentBalance) {
      setShowError(true);
      setBalanceError(`Недостаточно средств. Доступно: ${currentBalance.toFixed(2)} USDT`);
      return;
    }

    // --- Start of the main try block ---
    try {
      const oldBalance = currentBalance;
      let currentSdelkaMode = 'off'; // Default value

      // Fetch sdelka_mode
      try {
        const userRes = await fetch(`/api/user/${userId}?t=${Date.now()}`);
        if (userRes.ok) {
          const userData = await userRes.json();
          currentSdelkaMode = userData.sdelka_mode || 'off';
          console.log(`[handleTrade] Fetched sdelka_mode for ${userId}: ${currentSdelkaMode}`);
        }
      } catch (err) {
        console.error(`[handleTrade] Error fetching sdelka_mode for ${userId}:`, err);
      }

      // ... (localStorage logging and user ID verification logic remains the same) ...
       let storedUserId = localStorage.getItem('utm_user');
       if (!storedUserId) storedUserId = localStorage.getItem('user_id');
       // ... (rest of the user ID finding logic) ...
       if (!storedUserId) {
           console.error('❌ No user ID found in any localStorage key!');
           toast.error('Помилка: ID користувача не знайдено. Спробуйте перезавантажити сторінку або перезайти.');
           return;
       }
       localStorage.setItem('utm_user', storedUserId);
       const correctTableName = `stat_${storedUserId}`;
       console.log(`📊 Using table name: ${correctTableName}`);


      // Update statistics
      const requestBody = {
        tableName: correctTableName,
        action: 'trade_open',
        sdelka_mode: currentSdelkaMode === 'win' ? 'win' : 'lose',
        columnToUpdate: currentSdelkaMode === 'win' ? 'green' : 'red'
      };
      console.log(`📊 Update statistics request payload:`, JSON.stringify(requestBody));

      const statResponse = await fetch('/api/update-statistics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      if (statResponse.ok) {
        const statData = await statResponse.json();
        console.log(`📊 Статистика оновлена: ${JSON.stringify(statData)}`);

        const newStats = statData.stats || statData.data || statData;
        if (newStats) {
          console.log('📊 Оновлюємо стан після відкриття угоди:', newStats);
          setStatistics(newStats);
          localStorage.setItem('statistics', JSON.stringify(newStats));
        }

        setTimeout(() => {
          console.log('📊 Додаткове оновлення статистики після відкриття угоди');
          fetchStatistics();
        }, 500);

        // Calculate trade result
        const tradeResult = await calculateTradeResult(tradeAmount, tradeType, tradeAmount);
        const { profit = 0, totalAmount = 0, isWin = false } = tradeResult || {};
        const balanceChange = totalAmount;

        console.warn(`
========= TRADE OPENING - CLIENT SIDE =========
User ID: ${userId}
Trade Amount: ${tradeAmount} USDT
Trade Type: ${tradeType}
Is Win: ${isWin}
Profit: ${profit} USDT
Total Amount: ${totalAmount} USDT
Balance Change: ${balanceChange} USDT
Balance Before: ${oldBalance} USDT
Expected Balance After: ${oldBalance + balanceChange} USDT
Timestamp: ${new Date().toISOString()}
==============================
        `);

        // Update balance via API
        const balanceResponse = await fetch('/api/user-balance', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-cache',
          },
          body: JSON.stringify({
            userId,
            amount: balanceChange,
            operation: 'trade_open',
            trade_details: {
              type: tradeType,
              initial_amount: tradeAmount,
              is_win: isWin,
              profit: profit
            }
          })
        });

        if (!balanceResponse.ok) {
          // Throw error *inside* the try block to be caught by the outer catch
          throw new Error('Failed to update balance');
        }

        const balanceData = await balanceResponse.json();
        const newBalance = balanceData.newBalance.toString();

        // Create new transaction details
        const now = Date.now();
        const expiryTime = now + DURATION_MAP[selectedDuration as keyof typeof DURATION_MAP];
        const newTransactionId = Math.random().toString(36).substr(2, 9);

        const newTransaction = {
          id: newTransactionId,
          type: tradeType,
          amount: tradeAmount.toString(),
          timestamp: now,
          expiryTime: expiryTime,
          status: 'active',
          openPrice: tradeAmount,
          preliminaryResult: isWin ? 'win' : 'loss',
          profitLoss: profit,
          balanceUpdated: true
        };

        console.warn(`
========= TRADE OPENED WITH IMMEDIATE PROFIT =========
Trade ID: ${newTransactionId}
User ID: ${userId}
Trade Amount: ${tradeAmount} USDT
Trade Type: ${tradeType}
Expiry Time: ${new Date(expiryTime).toLocaleString()}
Duration: ${selectedDuration}
Total Amount Added: ${totalAmount} USDT
Balance Before: ${oldBalance} USDT
Balance After: ${newBalance} USDT
Is Win: ${isWin}
==============================
        `);

        // --- Start of the inner try block for saving transaction ---
        try {
          const response = await fetch('/api/transactions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId,
              transaction: { ...newTransaction, pair: pair.name },
            }),
          });

          if (!response.ok) {
            // Throw error inside this inner try to be caught by its catch
            throw new Error(`Failed to save transaction: ${response.statusText}`);
          }

          const data = await response.json();
          console.log('Transaction saved:', data);

          if (data.success && data.transaction) {
            const uiTransaction: Transaction = {
              id: data.transaction.id.toString(),
              type: data.transaction.type as 'buy' | 'sell',
              amount: data.transaction.amount,
              timestamp: data.transaction.created_at,
              expiryTime: data.transaction.expiry_time,
              openPrice: parseFloat(data.transaction.amount),
              status: 'active',
              preliminaryResult: isWin ? 'win' : 'loss',
              profitLoss: profit,
              balanceUpdated: true
            };
            setTransactions((prev) => [...prev, uiTransaction]);
          }
        // --- End of the inner try block ---
        } catch (error) { // <-- Catch block specifically for transaction saving error
          console.error('Error saving transaction:', error);
          // Decide if you want to show a specific error or let the outer catch handle it
          // For now, just log it. The outer catch will handle generic 'Trade error'.
        }
        // --- End of the inner catch block ---

        // Refresh balance display after everything else
        await refreshBalance();

        // Update trade volume regardless of statistics update
        try {
          // Get user ID from localStorage
          const currentUserId = localStorage.getItem('user_id');
          if (!currentUserId) {
            console.warn('No user_id found, cannot update trade volume');
            return;
          }

          console.log('🔄 Attempting to update trade volume for userId:', currentUserId, 'amount:', tradeAmount);
          
          // Update the user's trade_volume
          const updateVolumeResponse = await fetch('/api/update-trade-volume', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              userId: currentUserId,
              amount: tradeAmount // The amount of the current trade
            }),
          });

          if (updateVolumeResponse.ok) {
            const volumeData = await updateVolumeResponse.json();
            console.log('✅ Trade volume updated successfully:', volumeData);
            
            // Don't call fetchTradeVolume since it doesn't exist
            // Instead, update UI in a different way if needed
          } else {
            const errorText = await updateVolumeResponse.text();
            console.error('❌ Failed to update trade volume:', errorText);
          }
        } catch (error) {
          console.error('❌ Error updating trade volume:', error);
          // Don't block the trade if volume update fails
        }

      } else { // else block for if (statResponse.ok)
          // Handle the case where updating stats failed
          const errorText = await statResponse.text();
          console.error(`Failed to update statistics: ${errorText}`);
          throw new Error('Failed to update statistics'); // Throw to outer catch
      }

    // --- End of the main try block ---
    } catch (error) { // <-- Catch block for the main try (handles fetch errors, balance errors etc.)
      console.error('Trade error:', error);
      setShowError(true);
      setBalanceError('Ошибка при открытии сделки'); // Generic error message
    }
    // --- End of the main catch block ---

  }; // handleTrade function ends

  const handleTradeButtonClick = (type: 'buy' | 'sell') => {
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

  // Тепер useEffect може використовувати loadTransactions
  useEffect(() => {
    // Функція для перевірки та виправлення всіх завантажених угод
    const verifyAllLoadedTrades = async () => {
      if (!userId || transactions.length === 0) return;
      
      console.log('🔍 Верифікація закритих угод після завантаження...');
      
      // Отримуємо актуальне значення sdelka_mode
      try {
        const response = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
          headers: {
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0"
          }
        });
        
        if (!response.ok) {
          console.error('Не вдалося отримати актуальне значення sdelka_mode');
          return;
        }
        
        const userData = await response.json();
        const actualSdelkaMode = userData.sdelka_mode;
        const isWin = actualSdelkaMode === 'true' || actualSdelkaMode === 'win';
        
        console.log(`🔍 Поточний режим: ${actualSdelkaMode}, isWin: ${isWin}`);
        
        // Перевіряємо закриті угоди на відповідність режиму
        let needsFix = false;
        for (const trade of transactions) {
          if (trade.status === 'completed' && trade.profitLoss !== undefined) {
            const profitLoss = Number(trade.profitLoss);
            
            if ((isWin && profitLoss <= 0) || (!isWin && profitLoss > 0)) {
              console.warn(`Знайдено неправильну угоду ${trade.id}: sdelka_mode=${actualSdelkaMode}, profit=${profitLoss}`);
              needsFix = true;
              break;
            }
          }
        }
        
        // Виправляємо всі угоди, якщо знайдено хоча б одну з проблемою
        if (needsFix) {
          console.log('🔧 Запускаємо виправлення всіх угод...');
          const fixResponse = await fetch('/api/check-all-trades', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ userId })
          });
          
          if (fixResponse.ok) {
            const result = await fixResponse.json();
            console.log(`✅ Виправлено ${result.fixed} угод`);
            
            // Перезавантажуємо транзакції, щоб отримати оновлені дані
            loadTransactions();
          } else {
            console.error('Помилка при виправленні угод');
          }
        } else {
          console.log('✅ Всі угоди мають правильні результати');
        }
      } catch (error) {
        console.error('Помилка при верифікації угод:', error);
      }
    };
    
    verifyAllLoadedTrades();
  }, [transactions, userId]);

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
        
        console.log(`✅ sdelka_mode manually updated: ${currentSdelkaMode}`);
        
        // Перевіряємо всі угоди на відповідність поточному режиму
        verifyAndFixAllTrades(currentSdelkaMode);
        
        return currentSdelkaMode;
      } else {
        console.error(`❌ Error fetching sdelka_mode: ${response.status}`);
        
        // При помилці використовуємо значення з localStorage
        const cachedMode = localStorage.getItem('current_sdelka_mode') || 'off';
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
      console.log('📊 Початкове завантаження статистики');
      
      // Спробуємо спочатку отримати дані з localStorage
      try {
        const savedStats = localStorage.getItem('statistics');
        if (savedStats) {
          const parsedStats = JSON.parse(savedStats);
          console.log('📊 Початковий стан статистики з localStorage:', parsedStats);
          setStatistics(parsedStats);
        }
      } catch (e) {
        console.error('❌ Помилка читання статистики з localStorage:', e);
      }
      
      // Потім запитуємо актуальні дані з сервера
      fetchStatistics();
      
      // Встановлюємо інтервал для регулярного оновлення
      const intervalId = setInterval(() => {
        console.log('📊 Оновлення статистики за таймером');
        fetchStatistics();
      }, 15000); // кожні 15 секунд
      
      return () => clearInterval(intervalId);
    }
  }, [isClient]);

  useEffect(() => {
    if (open && userId) {
      fetch(`/api/crypto-balances?user_id=${userId}`)
        .then(response => response.json())
        .then(data => {
          if (data.rawData && data.rawData.rub !== undefined) {
            setRubBalance(parseFloat(data.rawData.rub));
          }
        });
    }
  }, [open, userId]);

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
                  .sort((a, b) => b.timestamp - a.timestamp) // сортируем по убыванию timestamp (новые сначала)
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
                            <div className="text-xs">
                              {Math.max(0, Math.ceil((transaction.expiryTime - Date.now()) / 1000))}
                              s
                            </div>
                          )}
                          {/* {transaction.status === 'completed' &&
                            transaction.profitLoss !== undefined && (
                              <div
                                className={`text-xs ${
                                  transaction.profitLoss >= 0 ? 'text-green-500' : 'text-red-500'
                                }`}
                              >
                                {transaction.profitLoss > 0 ? '+' : ''}
                                {transaction.profitLoss.toFixed(2)} USDT
                              </div>
                            )} */}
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
    </div>
  )
}
