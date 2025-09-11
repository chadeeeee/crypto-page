'use client'

import { useState, useEffect, useCallback } from 'react'
import { Navigation } from '@/components/navigation'
import { DepositModal } from '@/components/deposit-modal'
import { ExchangeModal } from '@/components/exchange-modal'
import { ArrowUpFromLine, ArrowDownToLine, RefreshCcw, Settings2 } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { LanguageSwitcher } from '@/components/language-switcher'
import { homeTranslations } from '@/utils/home-translations'
import { WithdrawModal } from '@/components/withdraw-modal'
import { WarningDialog } from '@/components/warning-dialog'
import type { CryptoId, Currency, Crypto, CurrencyId } from '@/app/types/app'
import type React from 'react'
import { TradeDetailsModal } from '@/components/trade-details-modal'
import { useUserState } from '@/lib/state-context'
import TradePage from '@/components/TradePage'
import { WithdrawFlow } from '@/components/withdraw-flow'
import { useRouter } from 'next/navigation'
import { translations } from '@/utils/translations'
import type { Language, CryptoCurrency, FiatCurrency } from './types/app'
import { HomeTranslations } from '@/utils/home-translations'

interface TelegramWebApp {
  ready: () => void
  expand: () => void
  close: () => void
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp
    }
  }
}

const DEFAULT_VISIBLE: CurrencyId[] = ['UAH']
const DEFAULT_VISIBLE_CRYPTO: CryptoId[] = ['BTC', 'ETH', 'USDT']

const INITIAL_CURRENCIES: Omit<Currency, 'rate' | 'balance' | 'name' | 'isVisible'>[] = [
  {
    id: 'UAH' as CurrencyId,
    symbol: '₴',
    bgColor: 'bg-[#28c281]',
    textColor: 'text-white',
    icon: '/images/uah-icon.svg',
  },
  {
    id: 'USD' as CurrencyId,
    symbol: '$',
    bgColor: 'bg-[#28c281]',
    textColor: 'text-white',
    icon: '/images/usd-icon.svg',
  },
  {
    id: 'EUR' as CurrencyId,
    symbol: '€',
    bgColor: 'bg-[#28c281]',
    textColor: 'text-white',
    icon: '/images/eur-icon.svg',
  },
]

const INITIAL_CRYPTOS: Omit<Crypto, 'balance' | 'price' | 'change' | 'name' | 'isVisible'>[] = [
  {
    id: 'BTC',
    symbol: 'BTC',
    icon: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
    bgColor: 'bg-orange-500',
    textColor: 'text-white',
  },
  {
    id: 'ETH',
    symbol: 'ETH',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1027.png',
    bgColor: 'bg-blue-500',
    textColor: 'text-white',
  },
  {
    id: 'USDT',
    symbol: 'USDT',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/825.png',
    bgColor: 'bg-green-500',
    textColor: 'text-black',
  },
  {
    id: 'NOTCOIN',
    symbol: 'NOTCOIN',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/28850.png',
    bgColor: 'bg-yellow-300',
    textColor: 'text-black',
  },
]

// Fallback rates for frontend display (should ideally match backend)
const FALLBACK_RATES_FRONTEND: { [key: string]: number } = {
  UAH: 0.025, // курс до долара
  USD: 1,
  EUR: 1.08,
  BTC: 62000,
  ETH: 3000,
  SOL: 150,
  NOT: 0.2,
  USDT: 1,
  USDC: 1,
  TON: 5.5,
  // Add others as needed
};

const getFullCurrencyData = (id: CurrencyId): Currency => {
  const base = INITIAL_CURRENCIES.find((c) => c.id === id) || {
    id: 'UAH' as CurrencyId,
    symbol: '?',
    bgColor: 'bg-gray-500',
    textColor: 'text-black',
    icon: '',
  }
  const names: Record<CurrencyId, string> = {
    UAH: 'Українська гривня',
    USD: 'Долар США',
    EUR: 'Євро',
  }
  return {
    ...base,
    name: names[id] || id,
    rate: `0.00${base.symbol}`,
    balance: '0.00',
    isVisible: DEFAULT_VISIBLE.includes(id),
  }
}

const getFullCryptoData = (id: CryptoId): Crypto => {
  const names: Record<string, string> = {
    BTC: 'Bitcoin',
    ETH: 'Ethereum',
    USDT: 'Tether',
    USDC: 'USD Coin',
    TON: 'Toncoin',
    BNB: 'BNB',
    SOL: 'Solana',
    DOGE: 'Dogecoin',
    ADA: 'Cardano',
    TRX: 'TRON',
    DOT: 'Polkadot',
    LINK: 'Chainlink',
    LTC: 'Litecoin',
    UNI: 'Uniswap',
    ETC: 'Ethereum Classic',
    APT: 'Aptos',
    FIL: 'Filecoin',
    SHIB: 'Shiba Inu',
    AVAX: 'Avalanche',
    MATIC: 'Polygon',
    XRP: 'XRP',
    BCH: 'Bitcoin Cash',
    XLM: 'Stellar',
    ATOM: 'Cosmos',
    NOTCOIN: 'Notcoin',
    UNKNOWN: 'Unknown',
  }
  const baseInitial = INITIAL_CRYPTOS.find((c) => c.id === id)
  const defaultBase: Crypto = {
    id: 'UNKNOWN' as CryptoId,
    name: 'Unknown',
    symbol: '?',
    bgColor: 'bg-gray-500',
    icon: '',
    textColor: 'text-black',
    balance: 0,
    price: 0,
    change: 0,
    isVisible: false,
  }
  const base = baseInitial ? { ...defaultBase, ...baseInitial } : defaultBase

  return {
    ...base,
    id: id,
    name: names[id] || names['UNKNOWN'],
    balance: 0,
    price: 0,
    change: 0,
    isVisible: DEFAULT_VISIBLE_CRYPTO.includes(id),
    textColor: base.textColor,
  }
}

const getBgColorClass = (color: string) => {
  switch (color) {
    case 'green':
      return 'bg-green-500'
    case 'red':
      return 'bg-red-500'
    default:
      return 'bg-gray-100 text-gray-800'
  }
}

export default function Home({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const router = useRouter()
  const [userId, setUserId] = useState<string>('0')
  const [isExchangeOpen, setIsExchangeOpen] = useState(false)

  const fromCurrency: Currency = getFullCurrencyData('UAH')
  const toCurrency: Crypto = getFullCryptoData('USDT')

  const [language, setLanguage] = useState<Language>('ru')
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false)
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false)
  const [isVerified, setIsVerified] = useState(false)
  const [isTradingEnabled, setIsTradingEnabled] = useState(true)
  const [isVerificationHidden, setIsVerificationHidden] = useState(false)
  const [isWithdrawalAllowed, setIsWithdrawalAllowed] = useState(true)
  const [isClient, setIsClient] = useState(false)
  const [utmParams, setUtmParams] = useState<{ [key: string]: string }>({})
  const [isPremium, setIsPremium] = useState<boolean>(false)

  const [warningDialog, setWarningDialog] = useState<{
    isOpen: boolean
    title: string
    message: string
  }>({
    isOpen: false,
    title: '',
    message: '',
  })

  const [currencies, setCurrencies] = useState<Currency[]>(() =>
    INITIAL_CURRENCIES.map((base) => getFullCurrencyData(base.id as CurrencyId)),
  )

  const [cryptos, setCryptos] = useState<Crypto[]>(() =>
    INITIAL_CRYPTOS.map((base) => getFullCryptoData(base.id)),
  )

  const [statusColor, setStatusColor] = useState('white')
  const utmUser =
    searchParams.user_id ||
    searchParams.utm_user ||
    userId ||
    localStorage.getItem('user_id') ||
    'default'
  const tableName = `stat_${utmUser}`

  const [stats, setStats] = useState({ white: 0, red: 0, green: 0 })
  const [totalBalance, setTotalBalance] = useState('0.00')

  const [isTradeDetailsModalOpen, setIsTradeDetailsModalOpen] = useState(false)
  const [selectedTrade, setSelectedTrade] = useState<{
    id: string
    type: 'buy' | 'sell'
    amount: string
    timestamp: number
    expiryTime: number
    openPrice: number
    preliminaryResult?: 'win' | 'loss' | 'pending'
    status: 'active' | 'completed'
    currentPrice?: number
  }>({
    id: '',
    type: 'buy',
    amount: '0',
    timestamp: Date.now(),
    expiryTime: Date.now() + 60 * 1000,
    openPrice: 0,
    status: 'active',
  })

  const [tradeVolume, setTradeVolume] = useState<string>('0.00')

  const { userState, setUserState } = useUserState()

  const [rawBalanceData, setRawBalanceData] = useState<Record<string, string>>({})

  const [cryptoExchangeRates, setCryptoExchangeRates] = useState<Record<string, number>>({})

  const [transactions, setTransactions] = useState<{
    id: string
    type: 'buy' | 'sell'
    amount: string
    timestamp: number
    expiry_time: string
    open_price: number
    status: 'active' | 'completed'
  }[]>([])

  const fetchAllStats = async () => {
    const currentUserId = userId || localStorage.getItem('user_id') || 'default'
    const currentTableName = `stat_${currentUserId}`
    try {
      const url = `/api/stat?table=${encodeURIComponent(
        currentTableName,
      )}&user_id=${currentUserId}&t=${Date.now()}`
      const res = await fetch(url, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
          Expires: '0',
        },
      })
      if (!res.ok) {
        const errorText = await res.text()
        throw new Error(`HTTP error! status: ${res.status}`)
      }
      const data = await res.json()
      if (data.stats) {
        const statsData = {
          white: data.stats.white || 0,
          green: data.stats.green || 0,
          red: data.stats.red || 0,
        }
        setStats(statsData)
        setUserState((prev) => ({ ...prev, statistics: statsData }))
      }
    } catch (err) {
      console.error('Error updating statistics:', err)
    }
  }

  useEffect(() => {
    async function fetchStatus() {
      try {
        const res = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}`, {
          method: 'GET',
          headers: { 'Cache-Control': 'no-cache' },
        })
        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`)
        }
        const data = await res.json()
        setStatusColor(data.color || 'white')
      } catch (err) {
        console.error('Error fetching initial status:', err)
        setStatusColor('white')
      }
    }
    if (tableName) {
      fetchStatus()
    }
  }, [tableName])

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const url = `/api/stat?table=${encodeURIComponent(tableName)}&t=${Date.now()}`
        const res = await fetch(url, {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
            Expires: '0',
          },
        })
        if (!res.ok) {
          const errorText = await res.text()
          throw new Error(`API Error: ${res.status} - ${errorText}`)
        }
        const responseText = await res.text()
        const data = JSON.parse(responseText)
        if (data.stats) {
          setStats(data.stats)
        } else if (data.data) {
          setStats(data.data)
        } else {
          setStats({ white: 0, red: 0, green: 0 })
        }
      } catch (err) {
        console.error(`Error fetching stats:`, err)
      }
    }
    fetchStats()
    const statsInterval = setInterval(fetchStats, 30000)
    return () => clearInterval(statsInterval)
  }, [tableName, userId])

  const fetchCryptoBalances = async () => {
    if (!userId || userId === '0') {
      console.log('[fetchCryptoBalances] Skipping fetch: Invalid userId', userId);
      setTotalBalance('0.00');
      setRawBalanceData({});
      setCryptoExchangeRates({}); // Clear rates if no user
      return;
    }
    try {
      console.log(`[fetchCryptoBalances] Fetching for userId: ${userId}...`);
      // Fetch balances and the calculated total from the backend
      const response = await fetch(`/api/crypto-balances?user_id=${userId}&t=${Date.now()}`, {
        cache: 'no-store',
      });
      const responseText = await response.text();
      console.log('[fetchCryptoBalances] API Response Text:', responseText);
      if (!response.ok) {
        console.error(`[fetchCryptoBalances] API Error Status: ${response.status}`);
        throw new Error(`Failed to fetch balances: ${response.status} - ${responseText}`);
      }
      
      const data = JSON.parse(responseText);
      console.log('[fetchCryptoBalances] Parsed API Data:', data);

      if (data.success && data.rawData && data.totalUsdtBalance !== undefined) {
        console.log('[fetchCryptoBalances] Setting state. RawData:', data.rawData, 'TotalUSDT:', data.totalUsdtBalance);
        setRawBalanceData(data.rawData);
        setTotalBalance(data.totalUsdtBalance.toString());

        // --- Fetch or use known rates for display --- 
        const displayRates: Record<string, number> = { ...FALLBACK_RATES_FRONTEND }; // Use frontend fallbacks

        // If backend provided rates (optional, not implemented here), merge them:
        // if (data.rates) { 
        //   Object.assign(displayRates, data.rates); 
        // }

        // Ensure all currencies in rawData have a rate (use fallback if needed)
        Object.keys(data.rawData).forEach(currencyKey => {
            const upperKey = currencyKey.toUpperCase();
            if (displayRates[upperKey] === undefined) {
                 console.warn(`[fetchCryptoBalances] No rate found for ${upperKey}, using fallback 0`);
                 displayRates[upperKey] = FALLBACK_RATES_FRONTEND[upperKey] || 0; // Add missing rate using fallback
            }
        });

        console.log('[fetchCryptoBalances] Using display rates:', displayRates);
        setCryptoExchangeRates(displayRates); // Store the rates for rendering

      } else {
        console.warn('[fetchCryptoBalances] API response missing expected data or success=false', data);
        setRawBalanceData({});
        setTotalBalance('0.00');
        setCryptoExchangeRates({});
      }
    } catch (error) {
      console.error('[fetchCryptoBalances] Error:', error);
      setRawBalanceData({});
      setTotalBalance('0.00');
      setCryptoExchangeRates({});
    }
  };

  useEffect(() => {
    if (userId && userId !== '0') {
      fetchCryptoBalances()
      const intervalId = setInterval(fetchCryptoBalances, 30000)
      return () => clearInterval(intervalId)
    } else {
      setTotalBalance('0.00')
      setRawBalanceData({})
      setCryptoExchangeRates({})
    }
  }, [userId])

  const isBanned = () => {
    const urlParams = new URLSearchParams(
      typeof window !== 'undefined' ? window.location.search : '',
    )
    for (const [key, value] of Object.entries(searchParams)) {
      if (value) {
        if (Array.isArray(value)) {
          value.forEach((v) => v && urlParams.append(key, v))
        } else {
          value && urlParams.append(key, value)
        }
      }
    }
    // Check both URL parameter and localStorage
    return urlParams.get('banned') === 'true' || localStorage.getItem('banned') === 'true'
  }

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsClient(true)
      const storedParams = localStorage.getItem('appParams')
      if (storedParams) {
        const parsedParams = JSON.parse(storedParams)
        setUtmParams(parsedParams.utmParams || {})
        setIsTradingEnabled(parsedParams.trading_enabled ?? true)
        setUserId(parsedParams.user_id || '0')
        setIsVerified(parsedParams.verified ?? false)
        setIsVerificationHidden(parsedParams.verification_hidden ?? false)
        setIsWithdrawalAllowed(parsedParams.withdrawal_allowed ?? true)
      }

      const localUserId = localStorage.getItem('user_id')
      if (localUserId && userId === '0') {
        setUserId(localUserId)
      }

      const premiumFromStorage = localStorage.getItem('premium')
      if (premiumFromStorage === 'true') setIsPremium(true)
      else setIsPremium(false)
    }
  }, [])

  useEffect(() => {
    if (!isClient || !userId || userId === '0') return
    fetch(`/api/user/${userId}?t=${Date.now()}`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && typeof data.premium !== 'undefined') {
          setIsPremium(!!data.premium)
          localStorage.setItem('premium', data.premium ? 'true' : 'false')
        }
      })
      .catch(() => {
      })
  }, [isClient, userId])

  const getUrlParameters = () => {
    if (!isClient) return {}
    const urlParams = new URLSearchParams(window.location.search)
    const params: { [key: string]: string } = {}
    for (const [key, value] of urlParams.entries()) {
      if (value) {
        params[key] = value
      }
    }
    return params
  }

  useEffect(() => {
    if (!isClient) return
    const urlParams = getUrlParameters()
    setUtmParams((prev) => ({ ...prev, ...urlParams }))
    
    const userIdFromClient = urlParams['user_id'] || localStorage.getItem('user_id') || '0'
    
    const verificationFromURL = urlParams['verification']
    const verificationFromStorage = localStorage.getItem('verification')
    const verificationStatusFromClient = 
      verificationFromURL === 'true' || 
      (verificationFromURL === undefined && verificationFromStorage === 'true')
    
    const verificationHiddenFromURL = urlParams['verification_hidden']
    const verificationHiddenFromStorage = localStorage.getItem('verification_hidden')
    const verificationHiddenFromClient = 
      verificationHiddenFromURL === 'true' || 
      (verificationHiddenFromURL === undefined && verificationHiddenFromStorage === 'true')
    
    const withdrawalAllowedFromURL = urlParams['withdrawal_allowed']
    const withdrawalAllowedFromStorage = localStorage.getItem('withdrawal_allowed')
    const withdrawalAllowedFromClient = 
      withdrawalAllowedFromURL === 'true' || 
      (withdrawalAllowedFromURL === undefined && withdrawalAllowedFromStorage === 'true')
    
    const tradingEnabledFromClient =
      urlParams['trading_enabled'] !== 'false' &&
      localStorage.getItem('trading_enabled') !== 'false'
    
    if (urlParams['banned']) {
      localStorage.setItem('banned', urlParams['banned'])
    }

    if (urlParams['user_id'] || userId === '0') setUserId(userIdFromClient)
    setIsVerified(verificationStatusFromClient)
    setIsVerificationHidden(verificationHiddenFromClient)
    setIsWithdrawalAllowed(withdrawalAllowedFromClient)
    if (urlParams['trading_enabled']) setIsTradingEnabled(tradingEnabledFromClient)

    const paramsToSave = {
      utmParams: { ...utmParams, ...urlParams },
      user_id: userIdFromClient,
      verified: verificationStatusFromClient,
      trading_enabled: tradingEnabledFromClient,
      verification_hidden: verificationHiddenFromClient,
      withdrawal_allowed: withdrawalAllowedFromClient,
    }
    localStorage.setItem('appParams', JSON.stringify(paramsToSave))
    localStorage.setItem('user_id', userIdFromClient)
    localStorage.setItem('verification', verificationStatusFromClient.toString())
    localStorage.setItem('trading_enabled', tradingEnabledFromClient.toString())
    localStorage.setItem('verification_hidden', verificationHiddenFromClient.toString())
    localStorage.setItem('withdrawal_allowed', withdrawalAllowedFromClient.toString())
    
    if (urlParams['first_name']) {
      localStorage.setItem('first_name', urlParams['first_name'])
    }
  }, [isClient])

  useEffect(() => {
    if (!isClient) return
    const preferredLanguage = localStorage.getItem('preferred-language') as Language
    if (preferredLanguage) {
      setLanguage(preferredLanguage)
    }
  }, [isClient])

  useEffect(() => {
    if (!isClient) return

    const savedCurrencies = localStorage.getItem('currencies')
    if (savedCurrencies) {
      try {
        const parsedCurrencies: Partial<Currency>[] = JSON.parse(savedCurrencies)

        const currencies = parsedCurrencies
          .filter((c) => c.id && c.isVisible)
          .map((saved) => {
            if (INITIAL_CURRENCIES.some((ic) => ic.id === saved.id)) {
              const full = getFullCurrencyData(saved.id as CurrencyId)
              return { ...full, ...saved }
            }
            return saved as Currency
          })

        // Виправлення додавання дефолтних валют
        DEFAULT_VISIBLE.forEach((id) => {
          if (!currencies.some((c) => c.id === id)) {
            currencies.push(getFullCurrencyData(id as CurrencyId))
          }
        })

        setCurrencies(currencies)
      } catch (e) {
        console.error('Error parsing saved currencies from localStorage', e)
        setCurrencies(INITIAL_CURRENCIES.map((base) => getFullCurrencyData(base.id as CurrencyId)))
      }
    } else {
      setCurrencies(INITIAL_CURRENCIES.map((base) => getFullCurrencyData(base.id as CurrencyId)))
    }

    const savedCryptos = localStorage.getItem('cryptos')
    if (savedCryptos) {
      try {
        const parsedCryptos: Partial<Crypto>[] = JSON.parse(savedCryptos)

        const cryptos = parsedCryptos
          .filter((c) => c.id && c.isVisible)
          .map((saved) => {
            if (INITIAL_CRYPTOS.some((ic) => ic.id === saved.id)) {
              const full = getFullCryptoData(saved.id as CryptoId)
              return { ...full, ...saved, balance: 0 }
            }
            return { ...saved, balance: 0 } as Crypto
          })

        DEFAULT_VISIBLE_CRYPTO.forEach((id) => {
          if (!cryptos.some((c) => c.id === id)) {
            cryptos.push(getFullCryptoData(id))
          }
        })

        setCryptos(cryptos)
      } catch (e) {
        console.error('Error parsing saved cryptos from localStorage', e)
        setCryptos(INITIAL_CRYPTOS.map((base) => getFullCryptoData(base.id)))
      }
    } else {
      setCryptos(INITIAL_CRYPTOS.map((base) => getFullCryptoData(base.id)))
    }
  }, [isClient])

  useEffect(() => {
    if (isClient) {
      localStorage.setItem('currencies', JSON.stringify(currencies))
    }
  }, [currencies, isClient])

  useEffect(() => {
    if (isClient) {
      localStorage.setItem('cryptos', JSON.stringify(cryptos))
    }
  }, [cryptos, isClient])

  const handleTradingAction = () => {
    if (!isTradingEnabled) {
      setWarningDialog({
        isOpen: true,
        title: 'Торговля отключена',
        message: 'В данный момент торговля недоступна для вашего аккаунта',
      })
      return false
    }
    return true
  }

  const handleWithdraw = () => {
    const withdrawalAllowed = 
      utmParams['withdrawal_allowed'] === 'true' || 
      localStorage.getItem('withdrawal_allowed') === 'true';
      
    if (!withdrawalAllowed) {
      setWarningDialog({
        isOpen: true,
        title: 'Внимание',
        message: 'Для совершения операции, пожалуйста, пройдите верификацию',
      })
      return
    }
    
    setIsWithdrawModalOpen(true)
  }

  const handleBalanceUpdate = () => {
    fetchCryptoBalances()
  }

  const handleOpenTradeDetails = (trade: typeof selectedTrade) => {
    setSelectedTrade(trade)
    setIsTradeDetailsModalOpen(true)
  }

  useEffect(() => {
    if (!isClient) return
    fetchAllStats()

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchAllStats()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    const statsInterval = setInterval(() => {
      fetchAllStats()
    }, 15000)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      clearInterval(statsInterval)
    }
  }, [isClient, tableName, userId])

  useEffect(() => {
    if (isClient && userId) {
      setTimeout(() => {
        fetchAllStats()
      }, 1000)
    }
  }, [isClient, userId])

  useEffect(() => {
    if (transactions && userId) {
      const now = Date.now();
      
      const expiredTrades = transactions.filter(t => 
        t.status === 'active' && parseInt(t.expiry_time) < now
      );
      
      if (expiredTrades.length > 0) {
        console.log(`Знайдено ${expiredTrades.length} прострочених трейдів - запускаємо force check`);
        
        fetch(`/api/check-trades?userId=${userId}&forceCheck=true`)
          .then(response => response.json())
          .then(data => {
            if (data.processedCount > 0) {
              console.log(`Оброблено ${data.processedCount} прострочених трейдів`);
              window.location.reload();
            }
          });
      }
    }
  }, [transactions, userId]);

  const refreshAllData = async () => {
    try {
      await fetchCryptoBalances()

      const res = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}&t=${Date.now()}`, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
          Expires: '0',
        },
      })

      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`)
      }

      const data = await res.json()
      setStats(data.stats)
    } catch (err) {
      console.error('Error in manual data refresh:', err)
    }
  }

  const getStatValue = (key: 'white' | 'red' | 'green') => {
    if (stats && typeof stats[key] === 'number') {
      return stats[key]
    }

    try {
      const savedStats = localStorage.getItem('statistics')
      if (savedStats) {
        const parsed = JSON.parse(savedStats)
        if (parsed && typeof parsed[key] === 'number') {
          return parsed[key]
        }
      }
    } catch (e) {
      console.error('Error reading stats from localStorage', e)
    }

    if (userState.statistics && typeof userState.statistics[key] === 'number') {
      return userState.statistics[key]
    }

    return 0
  }

  const fetchTradeVolume = async () => {
    const currentUserId = localStorage.getItem('user_id')
    if (!currentUserId) {
      setTradeVolume('0.00')
      return
    }

    try {
      const response = await fetch(`/api/trade-volume?user_id=${currentUserId}`)
      if (!response.ok) {
        const errorText = await response.text()
        setTradeVolume('0.00')
        return
      }

      const data = await response.json()
      if (data.trade_volume !== undefined && data.trade_volume !== null) {
        const volume = parseFloat(data.trade_volume).toFixed(2)
        setTradeVolume(volume)
      } else {
        setTradeVolume('0.00')
      }
    } catch (error) {
      setTradeVolume('0.00')
    }
  }

  useEffect(() => {
    if (isClient) {
      fetchTradeVolume()
    }
  }, [isClient])

  if (!isClient) {
    return <div className="min-h-screen bg-white flex items-center justify-center"></div>
  }
  
  if (isBanned()) {
    return <div className="min-h-screen bg-white"></div>
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="pt-1 bg-white">
        <div className="fixed top-4 right-4 z-10">
          <LanguageSwitcher
            language={language}
            onChange={(newLang) => {
              setLanguage(newLang)
              localStorage.setItem('preferred-language', newLang)
            }}
          />
        </div>

        <div className="p-4 space-y-6">
          <div className="text-center">
            <div suppressHydrationWarning className="text-sm text-gray-700">
              {homeTranslations.totalBalance[language]}
            </div>
            <div className="text-2xl font-bold text-black">
              $
              {typeof totalBalance === 'string' && !isNaN(parseFloat(totalBalance))
                ? parseFloat(totalBalance).toFixed(2)
                : '0.00'}
            </div>

            <div className="flex justify-center gap-8 mt-4">
              <button
                className="flex flex-col items-center text-[#3b82f6]"
                onClick={() => {
                  setIsDepositModalOpen(true)
                }}
              >
                <div className="p-2 rounded-full bg-[#3b82f6]/10">
                  <ArrowUpFromLine className="h-6 w-6" />
                </div>
                <span className="text-sm mt-1">{homeTranslations.deposit[language]}</span>
              </button>

              <button
                className="flex flex-col items-center text-blue-500"
                onClick={() => {
                  handleWithdraw()
                }}
              >
                <div className="p-2 rounded-full bg-blue-500/10">
                  <ArrowDownToLine className="h-6 w-6" />
                </div>
                <span className="text-sm mt-1">{homeTranslations.withdraw[language]}</span>
              </button>

              <button
                className="flex flex-col items-center text-blue-500"
                onClick={() => {
                  setIsExchangeOpen(true)
                }}
              >
                <div className="p-2 rounded-full bg-blue-500/10">
                  <RefreshCcw className="h-6 w-6" />
                </div>
                <span className="text-sm mt-1">{homeTranslations.exchange[language]}</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-sm text-blue-500/80">{homeTranslations.profile[language]}</div>
            <div className="p-3 rounded bg-ededed">
              <div className="text-gray-900">{userId === '0' ? 'N/A' : userId}</div>
              <div className="text-gray-600 text-sm">{homeTranslations.accountId[language]}</div>
            </div>
            <div className="p-3 rounded bg-ededed">
              <div className="flex items-center gap-2 text-gray-900">
                <span className="text-black">{getStatValue('white')}</span>
                <span>/</span>
                <span className="text-green-500">{getStatValue('green')}</span>
                <span>/</span>
                <span className="text-red-500">{getStatValue('red')}</span>
              </div>
              <div className="text-gray-600 text-sm">{homeTranslations.statistics[language]}</div>
            </div>
            <div className="p-3 rounded bg-ededed">
              <div className="text-gray-900">{tradeVolume} $</div>
              <div className="text-gray-600 text-sm">
                {homeTranslations.tradingVolume[language]}
              </div>
            </div>
            {/* {!isVerificationHidden && (
              <div className="p-3 rounded bg-ededed">
                {isVerified ? (
                  <>
                    <div className="text-gray-900">{translations.verificationCompleted?.[language] || 'Верификация пройдена'}</div>
                    <div className="text-gray-500 text-sm">{translations.accountConfirmed?.[language] || 'Аккаунт подтвержден'}</div>
                  </>
                ) : (
                  <>
                    <div className="text-gray-900">Верификация не пройдена</div>
                    <div className="text-gray-500 text-sm">Аккаунт не подтвержден</div>
                  </>
                )}
              </div>
            )}
            <div className="p-3 rounded bg-ededed">
              <div className="text-gray-900">
                  {isPremium ? 'Премиум есть' : 'Премиума нет'}
              </div>
              <div className="text-gray-600 text-sm">
                Статус премиума
              </div>
            </div> */}
          </div>

          <div className="space-y-3">
            <div className="text-sm text-blue-500/80">
              {homeTranslations.fiatAccounts[language]}
            </div>
            <div className="space-y-2">
            {currencies
                .filter((fiat) => fiat.isVisible)
                .map((fiat) => {
                  const fiatKey = fiat.id.toLowerCase();
                  const balanceStr = rawBalanceData[fiatKey] || '0';
                  const balanceNum = parseFloat(balanceStr) || 0;
                  const rate = cryptoExchangeRates[fiat.id.toUpperCase()] || 0;

                  return (
                    <div
                      key={fiat.id}
                      className="flex items-center justify-between p-3 rounded bg-white"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center overflow-hidden ${fiat.bgColor}`}
                        >
                          <span className={`text-xl ${fiat.textColor}`}>
                            {fiat.symbol}
                          </span>
                        </div>
                        <div>
                          <div className="text-gray-900">{fiat.name}</div>
                          <div className="text-sm text-gray-600">{fiat.id}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium text-gray-800">
                          {balanceNum.toFixed(2)} {fiat.id}
                        </div>
                        <div className="text-sm text-gray-600">
                          ≈ ${(balanceNum * rate).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  )
                })}
            </div>
            <Link
              href="/settings?type=currencies"
              className="flex items-center justify-center gap-2 p-3 text-gray-600 hover:text-gray-900 rounded-xl bg-gray-100"
            >
              <Settings2 className="w-5 h-5" />
              <span className="text-sm">{homeTranslations.settings[language]}</span>
            </Link>
          </div>

          <div className="space-y-3">
            <div className="text-sm text-blue-500/80">
              {homeTranslations.cryptocurrencies[language]}
            </div>
            <div className="space-y-2">
              {cryptos
                .filter((crypto) => crypto.isVisible)
                .map((crypto) => {
                  const cryptoKey = crypto.id.toLowerCase();
                  const balanceStr = rawBalanceData[cryptoKey] || '0';
                  const balanceNum = parseFloat(balanceStr) || 0;
                  const cryptoRate = cryptoExchangeRates[crypto.id.toUpperCase()] || 0;
                  const usdEquivalent = balanceNum * cryptoRate;

                  return (
                    <div
                      key={crypto.id}
                      className="flex items-center justify-between p-3 rounded bg-ededed"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center overflow-hidden shadow-sm bg-white">
                          <Image
                            src={crypto.icon || '/placeholder.svg'}
                            alt={crypto.name}
                            width={32}
                            height={32}
                            className="object-cover"
                          />
                        </div>
                        <div>
                          <div className="text-gray-900">{crypto.name}</div>
                          <div className="text-sm text-gray-600">{crypto.symbol}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">
                          {balanceNum.toFixed(2)} {crypto.symbol}
                        </div>
                        <div className="text-sm text-gray-600">≈ ${usdEquivalent.toFixed(2)}</div>
                      </div>
                    </div>
                  )
                })}
            </div>
            <Link
              href="/settings?type=cryptos"
              className="flex items-center justify-center gap-2 p-3 text-gray-600 hover:text-gray-900 rounded-xl bg-gray-100"
            >
              <Settings2 className="w-5 h-5" />
              <span className="text-sm">{homeTranslations.settings[language]}</span>
            </Link>
          </div>

          <div className="space-y-3 mt-6">
            <div className="text-sm text-blue-500/80">
                <h1>ㅤㅤㅤㅤㅤㅤㅤㅤㅤㅤㅤㅤ</h1>
            </div>
          </div>
        </div>

        <Navigation />

        <DepositModal
          isOpen={isDepositModalOpen}
          onClose={() => {
            setIsDepositModalOpen(false)
          }}
          language={language}
        />

        <ExchangeModal
          isOpen={isExchangeOpen}
          onClose={() => setIsExchangeOpen(false)}
          fromCurrency={fromCurrency}
          toCurrency={toCurrency}
          userId={userId}
          language={language}
        />

        <WithdrawFlow
          open={isWithdrawModalOpen}
          onClose={() => setIsWithdrawModalOpen(false)}
          userId={userId}
          availableBalance={{
            UAH: parseFloat(rawBalanceData['uah'] || '0') || 0,
            USDT: parseFloat(rawBalanceData['usdt'] || '0') || 0,
          } as any}
          language={language}
        />

        <WarningDialog
          isOpen={warningDialog.isOpen}
          onClose={() => {
            setWarningDialog({ ...warningDialog, isOpen: false })
          }}
          title={warningDialog.title}
          message={warningDialog.message}
        />

        <TradeDetailsModal
          isOpen={isTradeDetailsModalOpen}
          onClose={() => setIsTradeDetailsModalOpen(false)}
          trade={selectedTrade}
          onBalanceUpdate={handleBalanceUpdate}
          language={language}
        />

        <div className="mt-6"></div>
      </div>
    </div>
  )
}
