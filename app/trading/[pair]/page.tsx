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
  const chartRef = useRef<IChartApi>()
  const candlestickSeriesRef = useRef<ISeriesApi<'Candlestick'>>()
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
  const [rateError, setRateError] = useState<string | null>(null);
  const [isRateLoading, setIsRateLoading] = useState(false);
  const [minimalDealAmount, setMinimalDealAmount] = useState<number>(70); // Initialize with a reasonable default
  const [isLoadingMinAmount, setIsLoadingMinAmount] = useState<boolean>(true);
  const [showMinimalDealError, setShowMinimalDealError] = useState<boolean>(false);
  const isFetchingBalance = useRef(false);
  const isFetchingRate = useRef(false);

  // Add message state for notifications
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  // --- Fetch initial data (pair, candles, language, trading enabled, sdelka_mode) ---
  useEffect(() => {
    const savedLanguage = localStorage.getItem('preferred-language') as Language
    setLanguage(savedLanguage || 'ru')
  }, [])

  const fetchPairWithFallback = async () => {
    setIsLoading(true);
    setError(null);
    
    // Try local API first if available
    try {
      if (pairId) {
        const baseCurrency = pairId.split('/')[0];
        console.log(`Attempting to fetch ${baseCurrency} data from local API first...`);
        
        const localResponse = await fetch(`/api/trading-pairs/${baseCurrency}?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0"
          }
        });
        
        if (localResponse.ok) {
          const responseText = await localResponse.text();
          try {
            const localData = responseText ? JSON.parse(responseText) : null;
            if (localData && localData.success && localData.pair) {
              console.log("Using local API data:", localData.pair);
              setPair(localData.pair);
              setIsLoading(false);
              return;
            }
          } catch (jsonError) {
            console.warn("Failed to parse local API response:", jsonError);
            // Continue to external API
          }
        }
      }
      
      // If local API fails or isn't available, try Binance API
      await fetchPairFromBinance();
    } catch (error) {
      // If both fail, use hardcoded fallback data
      console.error("All pair data sources failed, using fallback data");
      
      const fallbackPair = {
        id: pairId,
        name: pairId.split('/')[0],
        base: pairId.split('/')[0],
        price: 3000, // Default price
        change: 0,
        icon: `https://s2.coinmarketcap.com/static/img/coins/64x64/1.png`,
        bgColor: 'bg-white',
      };
      
      setPair(fallbackPair);
      setError("Використовуємо резервні дані. Актуальні ціни недоступні.");
      setIsLoading(false);
    }
  };
  
  // Original Binance API call moved to separate function
  const fetchPairFromBinance = async () => {
    try {
      console.log(`Fetching pair data for ${pairId}...`);
      
      // Check if pairId has valid format
      if (!pairId || typeof pairId !== 'string') {
        throw new Error(`Invalid pair ID format: ${pairId}`);
      }
      
      const baseCurrency = pairId.split('/')[0];
      if (!baseCurrency) {
        throw new Error(`Could not parse base currency from ${pairId}`);
      }
      
      console.log(`Using base currency: ${baseCurrency}`);
      
      const response = await fetch('https://api.binance.com/api/v3/ticker/24hr', {
        cache: 'no-store',
        headers: {
          'Accept': 'application/json'
        }
      });
      
      if (!response.ok) {
        console.error(`Binance API responded with status: ${response.status}`);
        throw new Error(`Binance API error: ${response.status} ${response.statusText}`);
      }
      
      // First get response as text
      const responseText = await response.text();
      
      // Try to parse the response text as JSON
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (jsonError) {
        console.error("Failed to parse Binance API response as JSON:", jsonError);
        console.error("Response text:", responseText.substring(0, 200) + "..."); // Log first 200 chars
        throw new Error(`Invalid JSON response from Binance API`);
      }
      
      if (!Array.isArray(data)) {
        console.error("Binance API response is not an array:", typeof data);
        throw new Error("Unexpected response format from Binance API");
      }
      
      console.log(`Searching for ${baseCurrency}USDT in ${data.length} pairs...`);
      const binancePair = data.find((p: any) => p.symbol === baseCurrency + 'USDT');
      
      if (!binancePair) {
        throw new Error(`Pair ${baseCurrency}USDT not found in Binance data`);
      }
      
      console.log("Found pair data:", binancePair);
      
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
    } catch (error: any) {
      console.error('Error fetching pair data:', error);
      // Set more specific error message based on the error type
      setError(`Не вдалося завантажити дані про торгову пару: ${error.message || 'Невідома помилка'}`);
    } finally {
      setIsLoading(false)
    }
  };

  useEffect(() => {
    fetchPairWithFallback();
  }, [pairId]);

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
    
    if (pair) {
      // Загрузить данные сразу при монтировании компонента
      fetchCandlestickData()
      
      // Установить интервал для обновления данных каждую секунду для эффекта реального времени
      const intervalId = setInterval(fetchCandlestickData, 1000)
      
      // Очистить интервал при размонтировании компонента
      return () => clearInterval(intervalId)
    }
  }, [pair])

  // --- Chart Initialization ---
  useEffect(() => {
    if (!chartContainerRef.current || !pair) return
    
    // Создаем график только при первом рендере
    if (!chartRef.current) {
      console.log('Initializing chart...')
      chartRef.current = createChart(chartContainerRef.current, {
        width: chartContainerRef.current.offsetWidth || 600,
        height: 300,
        layout: { 
          background: { color: '#ffffff' }, 
          textColor: '#333333' 
        },
        grid: { 
          vertLines: { color: '#f0f0f0' }, 
          horzLines: { color: '#f0f0f0' } 
        },
        timeScale: { 
          timeVisible: true, 
          secondsVisible: false,
          rightOffset: 5,  // Оставляем место справа для новых свечей
          barSpacing: 10,  // Регулируем расстояние между свечами
          fixLeftEdge: true, // Фиксируем левый край
          lockVisibleTimeRangeOnResize: true, // Сохраняем видимый диапазон при изменении размера
        },
        crosshair: {
          // Настройка перекрестия для лучшего опыта
          mode: 1,
          vertLine: {
            color: 'rgba(55, 65, 81, 0.5)',
            width: 1,
            style: 3,
          },
          horzLine: {
            color: 'rgba(55, 65, 81, 0.5)',
            width: 1,
            style: 3,
          },
        },
      })
      
      candlestickSeriesRef.current = chartRef.current.addCandlestickSeries({
        upColor: '#26a69a',    // Цвет для свечей когда цена растет
        downColor: '#ef5350',  // Цвет для свечей когда цена падает
        borderVisible: false,
        wickUpColor: '#26a69a',
        wickDownColor: '#ef5350',
        priceLineVisible: true,  // Показываем линию текущей цены
        lastValueVisible: true,  // Показываем последнее значение
      })
      
      // Автоматически подстраиваем масштаб графика под данные
      chartRef.current.timeScale().fitContent();
      
      const handleResize = () => {
        if (chartRef.current) {
          chartRef.current.applyOptions({ width: chartContainerRef.current?.offsetWidth })
          chartRef.current.timeScale().fitContent();
        }
      }
      window.addEventListener('resize', handleResize)
      
      return () => {
        window.removeEventListener('resize', handleResize)
        if (candlestickSeriesRef.current) {
          candlestickSeriesRef.current = undefined
        }
        if (chartRef.current) {
          chartRef.current.remove()
          chartRef.current = undefined
        }
      }
    }
  }, [pair])
  
  // Отдельный useEffect для обновления данных
  useEffect(() => {
    if (candleData.length > 0 && candlestickSeriesRef.current) {
      try {
        candlestickSeriesRef.current.setData(candleData)
        
        // После установки новых данных подстраиваем видимую область графика
        if (chartRef.current) {
          // Устанавливаем видимый диапазон на последние 50 свечей
          const visibleLogicalRange = chartRef.current.timeScale().getVisibleLogicalRange();
          
          if (!visibleLogicalRange || 
              visibleLogicalRange.to >= candleData.length - 10) {
            // Если пользователь смотрит последние свечи или масштаб не установлен,
            // автоматически прокручиваем к последним данным
            chartRef.current.timeScale().scrollToRealTime();
          }
        }
      } catch (err) {
        console.error('Error updating chart data:', err)
      }
    }
  }, [candleData])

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

  // --- Balance Handling ---
  const refreshBalance = async (): Promise<number> => {
    if (!userId) {
      console.warn('[refreshBalance] No user ID found, cannot refresh balance.')
      setBalanceError('Идентификатор пользователя не найден.')
      setUserBalance('0') // Set balance to 0 if no userId
      return 0
    }
    console.log(`[refreshBalance] Refreshing balance for user: ${userId}...`)
    setBalanceError('') // Clear previous errors
    setShowError(false)

    try {
      const response = await fetch(`/api/crypto-balances?user_id=${encodeURIComponent(userId)}`)
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({})) // Graceful handling if JSON parsing fails
        const errorMessage = errorData.error || `HTTP error! status: ${response.status}`
        console.error(`[refreshBalance] Failed to fetch balance: ${errorMessage}`, errorData)
        setBalanceError(`Ошибка загрузки баланса: ${errorMessage}`)
        setShowError(true)
        setUserBalance('0') // Set balance to 0 on error
        return 0
      }

      const data = await response.json()
      console.log('[refreshBalance] Balance data received:', data)

      if (data.success && data.rawData) {
        // Get USDT balance specifically from rawData
        const usdtBalanceStr = data.rawData.usdt || '0';
        const usdtBalanceNum = parseFloat(usdtBalanceStr);

        if (!isNaN(usdtBalanceNum)) {
          const formattedBalance = usdtBalanceNum.toFixed(2) // Format to 2 decimal places
          setUserBalance(formattedBalance)
          console.log(`[refreshBalance] ✅ USDT Balance updated for user ${userId}: ${formattedBalance}`)
          // Return the numeric USDT balance for internal use (like in handleTrade)
          return usdtBalanceNum;
        } else {
          console.warn(`[refreshBalance] Invalid USDT balance value received in rawData: ${data.rawData.usdt}`)
          setUserBalance('0.00');
          setBalanceError('Неверное значение баланса USDT.');
          setShowError(true)
          return 0;
        }
      } else if (data.success && data.totalUsdtBalance !== undefined) {
        // Fallback logic if rawData is missing but totalUsdtBalance is present (should not happen ideally)
        const totalBalance = parseFloat(data.totalUsdtBalance);
        if (!isNaN(totalBalance)) {
            const formattedBalance = totalBalance.toFixed(2);
            console.warn(`[refreshBalance] ⚠️ Using totalUsdtBalance as fallback because rawData or rawData.usdt was missing. Balance: ${formattedBalance}`);
            setUserBalance(formattedBalance);
            return totalBalance; // Return the total balance as a fallback
        } else {
             console.error('[refreshBalance] Invalid totalUsdtBalance received:', data.totalUsdtBalance);
             setUserBalance('0.00');
             setBalanceError('Неверное значение общего баланса.');
             setShowError(true);
             return 0;
        }
      } else {
        const errorMessage = data.error || 'Неизвестная ошибка при получении баланса'
        console.error(`[refreshBalance] Failed to get balance from API response: ${errorMessage}`, data)
        setBalanceError(`Ошибка: ${errorMessage}`)
        setShowError(true)
        setUserBalance('0.00') // Set balance to 0 on failure
        return 0
      }
    } catch (error: any) {
      console.error('[refreshBalance] Network or parsing error fetching balance:', error)
      setBalanceError(`Ошибка сети: ${error.message || 'Не удалось подключиться к серверу'}`)
      setShowError(true)
      setUserBalance('0.00') // Set balance to 0 on network/parsing error
      return 0
    }
  }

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

  // Загружает минимальную сумму сделки из БД
  const loadMinimalDealAmount = async () => {
    try {
      console.log(`🔄 Загрузка минимальной суммы сделки из БД...`);
      const timestamp = Date.now(); // Добавляем уникальный timestamp для предотвращения кэширования
      const minDealResponse = await fetch(`/api/minimal-deal?t=${timestamp}`, {
        cache: 'no-store',  // Ensure fresh data
        headers: { 
          "Cache-Control": "no-cache, no-store, must-revalidate", 
          "Pragma": "no-cache", 
          "Expires": "0"
        }
      });
      
      if (!minDealResponse.ok) {
        throw new Error('Не удалось получить минимальную сумму сделки');
      }
      
      const minDealData = await minDealResponse.json();
      
      if (!minDealData.success || typeof minDealData.minimalDeal !== 'number') {
        throw new Error('Не удалось получить минимальную сумму сделки');
      }
      
      const minimalDeal = minDealData.minimalDeal;
      setMinimalDealAmount(minimalDeal);
      console.log(`✅ Минимальная сумма сделки загружена: ${minimalDeal} USDT (${timestamp})`);
      return minimalDeal;
    } catch (error) {
      console.error('Ошибка при получении минимальной суммы сделки:', error);
      return null;
    }
  };
  
  // Загружает процент выигрыша из БД
  const loadWinPercent = async (): Promise<number> => {
    try {
      console.log(`🔄 Загрузка процента выигрыша из БД...`);
      const timestamp = Date.now(); // Добавляем уникальный timestamp для предотвращения кэширования
      const response = await fetch(`/api/win-percent?t=${timestamp}`, {
        cache: 'no-store',  // Ensure fresh data
        headers: { 
          "Cache-Control": "no-cache, no-store, must-revalidate", 
          "Pragma": "no-cache", 
          "Expires": "0"
        }
      });
      
      if (!response.ok) {
        console.error('Не удалось получить процент выигрыша из БД, используя значение по умолчанию 0.8');
        return 0.8; // Значение по умолчанию, если запрос не удался
      }
      
      const data = await response.json();
      
      if (!data.success || typeof data.winPercent !== 'number') {
        console.error('Неверный формат ответа при получении процента выигрыша, используя значение по умолчанию 0.8');
        return 0.8; // Значение по умолчанию, если формат ответа неверный
      }
      
      const winPercent = data.winPercent / 100; // Преобразуем процент в десятичное число (например, 80% -> 0.8)
      console.log(`✅ Процент выигрыша загружен: ${winPercent * 100}% (${timestamp})`);
      return winPercent;
    } catch (error) {
      console.error('Ошибка при получении процента выигрыша:', error);
      return 0.8; // Значение по умолчанию в случае ошибки
    }
  };

  useEffect(() => {
    if (userId) {
      loadSdelkaMode();
      loadMinimalDealAmount();
      // Также загружаем процент выигрыша
      loadWinPercent().then(percent => {
        console.log(`Инициализация: загружен процент выигрыша ${percent * 100}%`);
      });
    }
  }, [userId])

  // Эффект для периодического обновления минимальной суммы сделки
  useEffect(() => {
    if (!userId) return;
    
    // Первичная загрузка 
    loadMinimalDealAmount();
    
    // Устанавливаем интервал обновления каждые 15 секунд
    const intervalId = setInterval(() => {
      loadMinimalDealAmount();
    }, 15000); // 15 секунд
    
    return () => clearInterval(intervalId);
  }, [userId]);
  
  // Дебаг-информация о минимальной сумме в компоненте
  const renderDebugInfo = () => {
    if (!isClient) return null;
    
    return (
      <div className="hidden">
        <p>Debug: MinDeal={minimalDealAmount} USDT (Timestamp: {Date.now()})</p>
      </div>
    );
  };

  // --- Trade Handling ---
  const handleTrade = async () => {
    // --- Prevent trading if disabled ---
    if (!isTradingEnabled) {
      toast.error(getTranslation('trading_temporarily_disabled'))
      return
    }

    toast.dismiss(); // Close any existing loading toasts

    // --- Basic Validation ---
    if (!amount) {
      toast.error(getTranslation('enter_amount'))
      return
    }
    const tradeAmount = parseFloat(amount)
    if (isNaN(tradeAmount) || tradeAmount <= 0) {
      toast.error(getTranslation('invalid_amount'))
      return
    }

    // --- Minimum Amount Validation ---
    try {
      const timestamp = Date.now(); // Добавляем уникальный timestamp для предотвращения кэширования
      const minDealResponse = await fetch(`/api/minimal-deal?t=${timestamp}`, {
        cache: 'no-store',  // Ensure fresh data
        headers: { 
          "Cache-Control": "no-cache, no-store, must-revalidate", 
          "Pragma": "no-cache", 
          "Expires": "0"
        }
      });
      
      if (!minDealResponse.ok) {
        throw new Error('Не удалось получить минимальную сумму сделки');
      }
      
      const minDealData = await minDealResponse.json();
      
      if (!minDealData.success || typeof minDealData.minimalDeal !== 'number') {
        throw new Error('Не удалось получить минимальную сумму сделки');
      }
      
      const minimalDeal = minDealData.minimalDeal;
      setMinimalDealAmount(minimalDeal);
      console.log(`✅ Проверка минимальной суммы сделки: ${minimalDeal} USDT (${timestamp})`);
      
      // Используем точное сравнение с учетом округления до 2 знаков
      if (Math.floor(tradeAmount * 100) / 100 < minimalDeal) {
        setShowMinimalDealError(true);
        toast.error(`Минимальная сумма ставки ${minimalDeal} USDT`);
        return;
      } else {
        setShowMinimalDealError(false);
      }
    } catch (error) {
      console.error('Ошибка при проверке минимальной суммы сделки:', error);
      toast.error('Не удалось проверить минимальную сумму сделки');
      return;
    }

    if (!pair) {
      toast.error(getTranslation('pair_not_loaded'))
      return
    }

    const currentBalance = await refreshBalance(); // Refresh and get current numeric USDT balance

    // --- Balance Check ---
    if (tradeAmount > currentBalance) {
      setIsWarningOpen(true) // Show insufficient funds warning dialog
      console.warn('[handleTrade] Insufficient balance. Trade blocked.')
      return // Stop trade execution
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
      
      // Загружаем процент выигрыша из БД
      const winPercentage = await loadWinPercent();
      console.log(`🔄 Используем процент выигрыша: ${winPercentage * 100}%`);

      for (const trade of expiredAndPendingTrades) {
        console.log(`Processing expired trade ID: ${trade.id}`);
        const initialAmount = parseFloat(trade.amount);
        const isWin = currentSdelkaMode === 'win';
        
        // Используем значение из БД вместо хардкода
        const profitLoss = isWin ? initialAmount * winPercentage : -initialAmount;
        const resultStatus: 'win' | 'loss' = isWin ? 'win' : 'loss';

        const amountToAdd = isWin ? initialAmount + profitLoss : 0;

        console.log(`
========= TRADE CLOSING =========
Trade ID: ${trade.id}
User ID: ${userId}
Initial Amount: ${initialAmount.toFixed(2)} USDT
Mode: ${currentSdelkaMode} (${isWin ? 'WIN' : 'LOSS'})
Win Percentage: ${(winPercentage * 100).toFixed(2)}%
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
    
    // Принудительно обновляем минимальную сумму сделки
    loadMinimalDealAmount().then((minDeal) => {
      if (minDeal !== null) {
        console.log(`🔄 Обновлена минимальная сумма сделки при открытии меню: ${minDeal} USDT`);
        
        // Проверяем введенную сумму, если она уже указана
        if (amount && Number(amount) > 0) {
          if (Number(amount) < minDeal) {
            setShowMinimalDealError(true);
          } else {
            setShowMinimalDealError(false);
          }
        }
      }
    });
  };

  const LoadingAnimation = ({ text }: { text: string }) => (
    <div className="fixed inset-0 bg-white z-[60] flex flex-col items-center justify-center">
      <div className="w-10 h-10 border-4 border-gray-200 border-t-blue-500 rounded-full animate-spin mb-4"></div>
      <p className="text-gray-600 text-lg">{text}</p>
    </div>
  );

  if (isLoading) {
    return <LoadingAnimation text="Загрузка..." />;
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
                            const inputValue = e.target.value;

                            // Validate the input to ensure it matches the expected pattern
                            if (!/^\d*\.?\d{0,2}$/.test(inputValue)) {
                              toast.error('The amount must be a valid number with up to 2 decimal places.');
                              return;
                            }

                            setAmount(inputValue);

                            // Check for errors when the amount changes
                            const inputAmount = Number(inputValue);

                            // Balance validation
                            if (inputAmount <= Number(userBalance)) {
                              setShowError(false);
                              setBalanceError('');
                            }

                            // Minimum deal amount validation
                            if (inputAmount >= minimalDealAmount) {
                              setShowMinimalDealError(false);
                            } else {
                              setShowMinimalDealError(true);
                            }
                          }}
                          className={`text-6xl bg-transparent text-[#1c1c1c] w-full outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                            Number(amount) > Number(userBalance) || showMinimalDealError ? 'border-b-2 border-red-500' : ''
                          }`}
                          placeholder="0"
                        />
                        <span className="text-3xl text-gray-400">USDT</span>
                      </div>
                      <div className="text-sm text-gray-400 mt-2">
                        {getTranslation('available')}: {parseFloat(userBalance).toFixed(2)} USDT
                        {balanceError && <div className="text-red-500 mt-1">{balanceError}</div>}
                        {/* <div className="text-gray-500 mt-1">Минимальная сумма ставки: 100 USDT</div> */}
                      </div>
                      {Number(amount) > 0 && (
                        <div
                          className={`mt-1 text-sm ${
                            Number(amount) > Number(userBalance) ? 'text-red-500' : 
                            showMinimalDealError ? 'text-red-500' :
                            'text-green-500'
                          }`}
                        >
                          {Number(amount) > Number(userBalance)
                            ? `Недостаточно средств. Не хватает ${(
                                Number(amount) - Number(userBalance)
                              ).toFixed(2)} USDT`
                            : showMinimalDealError
                            ? `Минимальная сумма ставки ${minimalDealAmount} USDT. Не хватает ${(
                                minimalDealAmount - Number(amount)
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
                          className={`px-4 py-2 rounded-xl whitespace-nowrap ${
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
                        !amount || 
                        Number(amount) <= 0 || 
                        Number(amount) > Number(userBalance) ||
                        Number(amount) < minimalDealAmount
                      }
                      className={`w-full py-4 rounded-xl text-white font-medium ${
                        tradeType === 'buy' ? 'bg-emerald-500' : 'bg-[#ef4444]'
                      } ${
                        !amount || 
                        Number(amount) <= 0 || 
                        Number(amount) > Number(userBalance) ||
                        Number(amount) < minimalDealAmount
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
                      className="p-2 bg-white rounded-xl cursor-pointer hover:bg-gray-50 ml-auto text-sm"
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

      {renderDebugInfo()}
    </div>
  );
}