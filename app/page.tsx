"use client";

import { useState, useEffect } from "react";
import { Navigation } from "@/components/navigation";
import { DepositModal } from "@/components/deposit-modal";
import { ExchangeModal } from "@/components/exchange-modal";
import { ArrowUpFromLine, ArrowDownToLine, RefreshCcw, Settings2 } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { LanguageSwitcher } from "@/components/language-switcher";
import { homeTranslations } from "@/utils/home-translations";
import { WithdrawModal } from "@/components/withdraw-modal";
import { WarningDialog } from "@/components/warning-dialog";
import type { CryptoId } from "@/app/types/app";
import type React from "react";
import { TradeDetailsModal } from "@/components/trade-details-modal";
import { useUserState } from "@/lib/state-context";

interface TelegramWebApp {
  ready: () => void;
  expand: () => void;
  close: () => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp: TelegramWebApp;
    };
  }
}

type Language = "ru" | "en";
type CurrencyId = "RUB" | "KZT" | "BYN";

interface Currency {
  id: CurrencyId;
  name: string;
  symbol: string;
  rate: string;
  balance: string;
  bgColor: string;
  textColor: string;
  icon: React.ReactNode;
  isVisible: boolean;
}

interface Crypto {
  id: string;
  name: string;
  subtitle: string;
  symbol: string;
  balance?: number;
  price?: number;
  change?: number;
  bgColor: string;
  textColor?: string;
  icon: string;
  isVisible: boolean;
}

const DEFAULT_VISIBLE: CurrencyId[] = ["RUB"];
const DEFAULT_VISIBLE_CRYPTO = ["BTC", "ETH", "USDT"];

const INITIAL_CURRENCIES: Omit<Currency, "rate" | "balance">[] = [
  {
    id: "RUB",
    name: "Российский рубль",
    symbol: "₽",
    bgColor: "bg-[#28c281]",
    textColor: "text-white",
    icon: "₽",
    isVisible: true,
  },
  {
    id: "KZT",
    name: "Казахстанский тенге",
    symbol: "₸",
    bgColor: "bg-[#28c281]",
    textColor: "text-white",
    icon: "₸",
    isVisible: false,
  },
  {
    id: "BYN",
    name: "Белорусский рубль",
    symbol: "Br",
    bgColor: "bg-[#28c281]",
    textColor: "text-white",
    icon: "Br",
    isVisible: false,
  },
];

const INITIAL_CRYPTOS: Omit<Crypto, "balance" | "price" | "change">[] = [
  {
    id: "BTC",
    name: "Bitcoin",
    subtitle: "BTC",
    symbol: "BTC",
    icon: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png",
    bgColor: "bg-orange-500",
    isVisible: true,
  },
  {
    id: "ETH",
    name: "Ethereum",
    subtitle: "ETH",
    symbol: "ETH",
    icon: "https://s2.coinmarketcap.com/static/img/coins/64x64/1027.png",
    bgColor: "bg-blue-500",
    isVisible: true,
  },
  {
    id: "USDT",
    name: "Tether",
    subtitle: "USDT",
    symbol: "USDT",
    icon: "https://s2.coinmarketcap.com/static/img/coins/64x64/825.png",
    bgColor: "bg-green-500",
    isVisible: true,
  },
];

const getBgColorClass = (color: string) => {
  switch(color) {
    case 'green': return 'bg-green-500';
    case 'red': return 'bg-red-500';
    default: return 'bg-gray-100 text-gray-800';
  }
};

export default function Home({ searchParams }: { searchParams: { [key: string]: string | string[] | undefined } }) {
  const [userId, setUserId] = useState<string>("0");
  const [isExchangeOpen, setIsExchangeOpen] = useState(false);
  const fromCurrency: Currency = {
    id: "RUB",
    name: "Российский рубль",
    symbol: "₽",
    rate: "0.00₽",
    balance: "0.00",
    bgColor: "bg-[#28c281]",
    textColor: "text-white",
    icon: "₽",
    isVisible: true
  };
  const toCurrency: Crypto = {
    id: "BTC",
    name: "Биткоин",
    subtitle: "BTC",
    symbol: "BTC",
    balance: 0,
    price: 0,
    change: 0,
    bgColor: "bg-orange-500",
    textColor: "text-white",
    icon: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png",
    isVisible: true
  };
  const [language, setLanguage] = useState<Language>("ru");
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [isTradingEnabled, setIsTradingEnabled] = useState(true);
  const [isVerificationHidden, setIsVerificationHidden] = useState(false);
  const [isWithdrawalAllowed, setIsWithdrawalAllowed] = useState(true);
  const [isClient, setIsClient] = useState(false);
  const [utmParams, setUtmParams] = useState<{ [key: string]: string }>({});

  const [warningDialog, setWarningDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
  }>({
    isOpen: false,
    title: "",
    message: "",
  });

  const [currencies, setCurrencies] = useState<Currency[]>(() =>
    INITIAL_CURRENCIES.map((c) => ({
      ...c,
      rate: `0.00${c.symbol}`,
      balance: "0.00",
      isVisible: DEFAULT_VISIBLE.includes(c.id),
    }))
  );

  const [cryptos, setCryptos] = useState<Crypto[]>(() =>
    INITIAL_CRYPTOS.map((c) => ({
      ...c,
      balance: 0,
      price: 0,
      change: 0,
      isVisible: DEFAULT_VISIBLE_CRYPTO.includes(c.id),
    }))
  );

  const [statusColor, setStatusColor] = useState("white");
  const utmUser = searchParams.user_id || searchParams.utm_user || userId || localStorage.getItem('user_id') || "default";
  const tableName = `stat_${utmUser}`; // table name

  const [stats, setStats] = useState({
    white: 0,
    green: 0,
    red: 0
  });

  const [totalBalance, setTotalBalance] = useState("0.00");

  // Add these new state variables
  const [isTradeDetailsModalOpen, setIsTradeDetailsModalOpen] = useState(false);
  const [selectedTrade, setSelectedTrade] = useState<{
    id: string;
    type: "buy" | "sell";
    amount: string;
    timestamp: number;
    expiryTime: number;
    openPrice: number;
    preliminaryResult?: "win" | "loss" | "pending";
    status: "active" | "completed";
    currentPrice?: number;
  }>({
    id: "",
    type: "buy",
    amount: "0",
    timestamp: Date.now(),
    expiryTime: Date.now() + 60 * 1000, // 1 minute expiry by default
    openPrice: 0,
    status: "active"
  });

  const { userState, setUserState } = useUserState();

  // Перенести функцію fetchAllStats з useEffect на рівень компонента
  const fetchAllStats = async () => {
    // Отримуємо актуальний userId з localStorage, якщо він не вказаний у state
    const currentUserId = userId || localStorage.getItem('user_id') || "default";
    const currentTableName = `stat_${currentUserId}`;
    
    console.log("📊 Fetching statistics for userId:", currentUserId);
    console.log("📊 Table name for stats:", currentTableName);
    
    try {
      // Використовуємо актуальний currentTableName замість tableName
      const url = `/api/stat?table=${encodeURIComponent(currentTableName)}&user_id=${currentUserId}&t=${Date.now()}`;
      console.log("📊 Statistics request URL:", url);
      
      const res = await fetch(url, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      
      if (!res.ok) {
        const errorText = await res.text();
        console.error(`📊 HTTP error! status: ${res.status}, response:`, errorText);
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      
      const data = await res.json();
      console.log("📊 Raw statistics response:", data);
      
      // Перевіряємо структуру даних і встановлюємо значення
      if (data.stats) {
        const statsData = {
          white: data.stats.white || 0,
          green: data.stats.green || 0,
          red: data.stats.red || 0
        };
        
        console.log("📊 Statistics data received:", statsData);
        setStats(statsData);
        
        // Також оновлюємо в глобальному стані
        setUserState(prev => ({
          ...prev,
          statistics: statsData
        }));
        
        console.log("📊 Statistics updated in state:", statsData);
        console.log("📊 UserState updated with statistics:", statsData);
      } else {
        console.warn("⚠️ No stats data in response, received:", data);
      }
    } catch (err) {
      console.error("❌ Error updating statistics:", err);
    }
  };

  // Remove interval and make a single fetch
  useEffect(() => {
    async function fetchStatus() {
      try {
        console.log("Fetching initial status for table:", tableName);
        const res = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}`, {
          method: 'GET',
          headers: {
            'Cache-Control': 'no-cache'
          }
        });
        
        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }
        
        const data = await res.json();
        console.log("Received initial status data:", data);
        
        setStatusColor(data.color || "white");
      } catch (err) {
        console.error("Error fetching initial status:", err);
        setStatusColor("white");
      }
    }

    if (tableName) {
      fetchStatus(); // Fetch only once when component mounts
    }
  }, [tableName]);

  useEffect(() => {
    async function fetchStatus() {
      try {
        console.log("Fetching initial status for table:", tableName);
        const res = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}`, {
          method: 'GET',
          headers: {
            'Cache-Control': 'no-cache'
          }
        });
        
        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }
        
        const data = await res.json();
        console.log("Status color distribution in database:", data.stats);
        console.log(`White: ${data.stats.white}, Red: ${data.stats.red}, Green: ${data.stats.green}`);
        
        setStatusColor(data.color || "white");
      } catch (err) {
        console.error("Error fetching status:", err);
        setStatusColor("white");
      }
    }

    if (tableName) {
      fetchStatus();
    }
  }, [tableName]);

  useEffect(() => {
    const fetchStats = async () => {
      if (!tableName) return;
      
      try {
        console.log("📊 Fetching statistics for table:", tableName);
        const res = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}&t=${Date.now()}`, {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          }
        });
        
        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }
        
        const data = await res.json();
        setStats(data.stats);
        console.log("📊 Statistics from DB:", data.stats);
      } catch (err) {
        console.error("❌ Error fetching stats:", err);
      }
    };

    fetchStats();
    
    // Додаємо інтервал для регулярного оновлення статистики
    const statsInterval = setInterval(fetchStats, 30000); // кожні 30 секунд
    
    return () => clearInterval(statsInterval);
  }, [tableName, userId]);

  const fetchBalance = async () => {
    try {
      const currentUserId = userId || localStorage.getItem('user_id');
      if (!currentUserId) {
        console.log("❌ No user_id found, can't fetch balance");
        return;
      }

      // Зменшуємо логування балансу
      const response = await fetch(`/api/balance?user_id=${currentUserId}`);
      const data = await response.json();

      if (response.ok) {
        const newBalance = data.balance ? parseFloat(data.balance).toFixed(2) : "0.00";
        // Лише одне повідомлення про баланс
        console.log("💰 Balance updated:", newBalance, "USDT");
        setTotalBalance(newBalance);
      } else {
        console.error("❌ Error fetching balance:", data.error);
      }
    } catch (error) {
      console.error("❌ Failed to fetch balance:", error);
    }
  };

  useEffect(() => {
    if (!isClient) return;
    
    // Ініціалізуємо баланс при першому завантаженні
    fetchBalance();
    
    // Встановлюємо інтервал для регулярної перевірки балансу
    const balanceCheckInterval = setInterval(() => {
      console.log("💰 Checking balance on interval");
      fetchBalance();
    }, 10000); // Перевіряти кожні 10 секунд
    
    return () => clearInterval(balanceCheckInterval);
  }, [isClient, userId]);

  // Перевірка бану на сервері та клієнті
  const isBanned = () => {
    const urlParams = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
    for (const [key, value] of Object.entries(searchParams)) {
      if (value) {
        if (Array.isArray(value)) {
          value.forEach((v) => v && urlParams.append(key, v));
        } else {
          value && urlParams.append(key, value);
        }
      }
    }
    return urlParams.get("banned") === "true";
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsClient(true);
      
      // Загрузка сохраненных данных, если они есть
      const storedParams = localStorage.getItem("appParams");
      if (storedParams) {
        const parsedParams = JSON.parse(storedParams);
        setUtmParams(parsedParams.utmParams || {});
        setIsTradingEnabled(parsedParams.trading_enabled ?? true);
        setUserId(parsedParams.user_id || "0");
        setIsVerified(parsedParams.verified ?? false);
        setIsVerificationHidden(parsedParams.verification_hidden ?? false);
        setIsWithdrawalAllowed(parsedParams.withdrawal_allowed ?? true);
      }
    }
  }, []);

  // Функция для получения всех параметров из URL
  const getUrlParameters = () => {
    if (!isClient) return {};
    
    const urlParams = new URLSearchParams(window.location.search);
    const params: { [key: string]: string } = {};
    
    for (const [key, value] of urlParams.entries()) {
      if (value) {
        params[key] = value;
      }
    }
    
    return params;
  };

  // Используем эту функцию в useEffect
  useEffect(() => {
    if (!isClient) return;

    const urlParams = getUrlParameters();
    setUtmParams((prev) => ({ ...prev, ...urlParams }));
    
    const userIdFromClient = urlParams["user_id"] || localStorage.getItem("user_id") || "0";
    const verificationStatusFromClient = urlParams["verification"] === "true" || localStorage.getItem("verification") === "true";
    const tradingEnabledFromClient = urlParams["trading_enabled"] !== "false" && localStorage.getItem("trading_enabled") !== "false";
    const verificationHiddenFromClient = urlParams["verification_hidden"] === "true" || localStorage.getItem("verification_hidden") === "true";
    const withdrawalAllowedFromClient = urlParams["withdrawal_allowed"] !== "false" && localStorage.getItem("withdrawal_allowed") !== "false";
    
    setUserId(userIdFromClient);
    setIsVerified(verificationStatusFromClient);
    setIsTradingEnabled(tradingEnabledFromClient);
    setIsVerificationHidden(verificationHiddenFromClient);
    setIsWithdrawalAllowed(withdrawalAllowedFromClient);

    // Сохраняем все параметры в localStorage
    const paramsToSave = {
      utmParams: { ...utmParams, ...urlParams },
      user_id: userIdFromClient,
      verified: verificationStatusFromClient,
      trading_enabled: tradingEnabledFromClient,
      verification_hidden: verificationHiddenFromClient,
      withdrawal_allowed: withdrawalAllowedFromClient,
    };
    
    localStorage.setItem("appParams", JSON.stringify(paramsToSave));
    localStorage.setItem("user_id", userIdFromClient);
    localStorage.setItem("verification", verificationStatusFromClient.toString());
    localStorage.setItem("trading_enabled", tradingEnabledFromClient.toString());
    localStorage.setItem("verification_hidden", verificationHiddenFromClient.toString());
    localStorage.setItem("withdrawal_allowed", withdrawalAllowedFromClient.toString());
  }, [isClient]);

  useEffect(() => {
    if (!isClient) return;

    const preferredLanguage = localStorage.getItem("preferred-language") as Language;
    if (preferredLanguage) {
      console.log("Setting preferred language from localStorage:", preferredLanguage);
      setLanguage(preferredLanguage);
    }
  }, [isClient]);

  useEffect(() => {
    if (!isClient) return;

    const savedCurrencies = localStorage.getItem("currencies");
    if (savedCurrencies) {
      console.log("Loading currencies from localStorage");
      const parsedCurrencies = JSON.parse(savedCurrencies);
      setCurrencies(
        parsedCurrencies.map((c: any) => ({
          ...c,
          rate: `0.00${c.symbol}`,
          balance: "0.00",
        }))
      );
      console.log("Currencies loaded:", parsedCurrencies);
    }

    const savedCryptos = localStorage.getItem("cryptos");
    if (savedCryptos) {
      console.log("Loading cryptos from localStorage");
      const parsedCryptos = JSON.parse(savedCryptos);
      setCryptos(
        parsedCryptos.map((c: any) => ({
          ...c,
          balance: 0,
          price: 0,
          change: 0,
        }))
      );
      console.log("Cryptos loaded:", parsedCryptos);
    }
  }, [isClient]);

  useEffect(() => {
    if (isClient) {
      console.log("Saving currencies to localStorage:", currencies);
      localStorage.setItem("currencies", JSON.stringify(currencies));
    }
  }, [currencies, isClient]);

  useEffect(() => {
    if (isClient) {
      console.log("Saving cryptos to localStorage:", cryptos);
      localStorage.setItem("cryptos", JSON.stringify(cryptos));
    }
  }, [cryptos, isClient]);

  const handleTradingAction = () => {
    if (!isTradingEnabled) {
      setWarningDialog({
        isOpen: true,
        title: "Торговля отключена",
        message: "В данный момент торговля недоступна для вашего аккаунта",
      });
      return false;
    }
    return true;
  };

  const handleWithdraw = () => {
    if (!isWithdrawalAllowed) {
      setWarningDialog({
        isOpen: true,
        title: "Внимание",
        message: "Для совершения операции, пожалуйста, пройдите верификацию",
      });
      return;
    }
    setIsWithdrawModalOpen(true);
  };

  // Додаємо функцію для виклику оновлення балансу
  const handleBalanceUpdate = () => {
    fetchBalance();
  };

  // Function to open trade details modal with a specific trade
  const handleOpenTradeDetails = (trade: typeof selectedTrade) => {
    setSelectedTrade(trade);
    setIsTradeDetailsModalOpen(true);
  };

  // Тепер модифікуємо useEffect, який оновлює статистику при зміні видимості
  useEffect(() => {
    if (!isClient) return;

    // Виклик при монтуванні
    fetchAllStats();
    
    // Додаємо обробник події фокусу вікна
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        console.log("🔄 Page is now visible, updating statistics");
        fetchAllStats();
      }
    };

    // Додаємо обробник для фокусу/видимості сторінки
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    // Додаємо інтервал для регулярного оновлення
    const statsInterval = setInterval(() => {
      console.log("🔄 Periodic stats update triggered");
      fetchAllStats();
    }, 15000); // кожні 15 секунд
    
    // Видаляємо обробники при демонтуванні
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(statsInterval);
    };
  }, [isClient, tableName, userId]); // userId тут важливий

  // І тепер fetchAllStats буде доступний у цьому useEffect
  useEffect(() => {
    if (isClient && userId) {
      console.log("📊 Component mounted with userId:", userId);
      console.log("📊 Current statistics in state:", stats);
      console.log("📊 Current statistics in userState:", userState.statistics);
      
      // Явне оновлення при завантаженні
      setTimeout(() => {
        console.log("📊 Triggering initial statistics update after delay");
        fetchAllStats(); // Тепер це працюватиме
      }, 1000);
    }
  }, [isClient, userId]);

  // Функція для ручного оновлення всіх даних
  const refreshAllData = async () => {
    console.log("🔄 Manual refresh of all data requested");
    
    try {
      // Оновлюємо баланс
      await fetchBalance();
      
      // Оновлюємо статистику
      const res = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}&t=${Date.now()}`, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      
      const data = await res.json();
      setStats(data.stats);
      console.log("📊 Statistics updated manually:", data.stats);
      
    } catch (err) {
      console.error("❌ Error in manual data refresh:", err);
    }
  };

  // Додайте функцію для ручного оновлення тільки статистики
  const refreshStatisticsOnly = async () => {
    console.log("🔄 Manual refresh of statistics requested");
    try {
      const res = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}&user_id=${userId}&t=${Date.now()}`, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      
      const data = await res.json();
      console.log("📊 Statistics updated manually:", data.stats);
      
      // Оновлюємо локальний стан
      setStats(data.stats || { white: 0, green: 0, red: 0 });
      
      // Також оновлюємо контекст
      setUserState(prev => ({
        ...prev,
        statistics: data.stats || { white: 0, green: 0, red: 0 }
      }));
    } catch (err) {
      console.error("❌ Error in manual statistics refresh:", err);
    }
  };

  // Додатково, додамо рядок для оновлення tableName, коли userId змінюється
  useEffect(() => {
    if (userId) {
      // Оновлюємо назву таблиці та запускаємо оновлення статистики
      console.log(`📊 Updating tableName to stat_${userId}`);
      const newTableName = `stat_${userId}`;
      if (newTableName !== tableName) {
        console.log("📊 Table name changed, fetching new statistics");
        fetchAllStats();
      }
    }
  }, [userId]);

  if (isBanned()) {
    return <div></div>;
  }

  return (
    <main className="pb-20 bg-white">
      <div className="pt-1 bg-white">
        <div className="fixed top-4 right-4 z-10">
          <LanguageSwitcher
            language={language}
            onChange={(newLang) => {
              setLanguage(newLang);
              localStorage.setItem("preferred-language", newLang);
            }}
          />
        </div>

        <div className="p-4 space-y-6">
          <div className="text-center">
            <div suppressHydrationWarning className="text-sm text-gray-700">
              {homeTranslations.totalBalance[language]}
            </div>
            <div className="text-2xl font-bold text-black">{totalBalance}$</div>

            {/* <button 
              onClick={refreshAllData}
              className="mt-2 p-2 rounded-full bg-blue-100 hover:bg-blue-200"
            >
              <RefreshCcw className="h-4 w-4 text-blue-500" />
            </button> */}

            <div className="flex justify-center gap-8 mt-4">
              <button
                className="flex flex-col items-center text-[#3b82f6]"
                onClick={() => {
                  setIsDepositModalOpen(true);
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
                  handleWithdraw();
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
                  if (handleTradingAction()) {
                    setIsExchangeOpen(true);
                  }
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
              <div className="text-gray-900">{userId}</div>
              <div className="text-gray-600 text-sm">{homeTranslations.accountId[language]}</div>
            </div>
            <div className="p-3 rounded bg-ededed">
              <div className="flex items-center gap-2 text-gray-900">
                <span className="text-black">{userState.statistics?.white || stats.white || 0}</span>
                <span>/</span>
                <span className="text-green-500">{userState.statistics?.green || stats.green || 0}</span>
                <span>/</span>
                <span className="text-red-500">{userState.statistics?.red || stats.red || 0}</span>
              </div>
              <div className="text-gray-600 text-sm">{homeTranslations.statistics[language]}</div>
            </div>
            <div className="p-3 rounded bg-ededed">
              <div className="text-gray-900">0,00 $</div>
              <div className="text-gray-600 text-sm">{homeTranslations.tradingVolume[language]}</div>
            </div>

            {!isVerificationHidden && (
              <div className="p-3 rounded bg-ededed">
                {isVerified ? (
                  <>
                    <div className="text-gray-900">Верификация пройдена</div>
                    <div className="text-gray-500 text-sm">Аккаунт подтвержден</div>
                  </>
                ) : (
                  <>
                    <div className="text-gray-900">Верификация не пройдена</div>
                    <div className="text-gray-500 text-sm">Аккаунт не подтвержден</div>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="text-sm text-blue-500/80">{homeTranslations.fiatAccounts[language]}</div>
            <div className="space-y-2">
              {currencies
                .filter((currency) => currency.isVisible)
                .map((currency) => (
                  <div key={currency.id} className="flex items-center justify-between p-3 rounded bg-ededed">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center overflow-hidden shadow-sm text-white ${currency.bgColor}`}
                      >
                        {currency.icon}
                      </div>
                      <div>
                        <div className="text-gray-900">
                          {homeTranslations.currencyNames[currency.id as CurrencyId]?.[language] || currency.name}
                        </div>
                        <div className="text-sm text-gray-600">{currency.rate}</div>
                      </div>
                    </div>
                    <div className="text-gray-900">{`${currency.balance}${currency.symbol}`}</div>
                  </div>
                ))}
            </div>
            <Link
              href="/settings?type=currencies"
              className="flex items-center justify-center gap-2 p-3 text-gray-600 hover:text-gray-900 rounded-xl bg-gray-100"
              onClick={() => console.log("Navigating to currency settings")}
            >
              <Settings2 className="w-5 h-5" />
              <span className="text-sm">{homeTranslations.settings[language]}</span>
            </Link>
          </div>

          <div className="space-y-3">
            <div className="text-sm text-blue-500/80">{homeTranslations.cryptocurrencies[language]}</div>
            <div className="space-y-2">
              {cryptos
                .filter((crypto) => crypto.isVisible)
                .map((crypto) => (
                  <div key={crypto.id} className="flex items-center justify-between p-3 rounded bg-ededed">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center overflow-hidden shadow-sm bg-white">
                        <Image
                          src={crypto.icon || "/placeholder.svg"}
                          alt={crypto.name}
                          width={32}
                          height={32}
                          className="object-cover"
                        />
                      </div>
                      <div>
                        <div className="text-gray-900">{crypto.name}</div>
                        <div className="text-sm text-gray-600">${crypto.price?.toFixed(2) || "0"}</div>
                      </div>
                    </div>
                    <div className="text-gray-900">{crypto.balance || 0}</div>
                  </div>
                ))}
            </div>
            <Link
              href="/settings?type=cryptos"
              className="flex items-center justify-center gap-2 p-3 text-gray-600 hover:text-gray-900 rounded-xl bg-gray-100"
              onClick={() => console.log("Navigating to crypto settings")}
            >
              <Settings2 className="w-5 h-5" />
              <span className="text-sm">{homeTranslations.settings[language]}</span>
            </Link>
          </div>
        </div>

        <Navigation />

        <DepositModal
          isOpen={isDepositModalOpen}
          onClose={() => {
            console.log("Closing deposit modal");
            setIsDepositModalOpen(false);
          }}
          language={language}
        />
        <ExchangeModal
          isOpen={isExchangeOpen}
          onClose={() => setIsExchangeOpen(false)}
          fromCurrency={fromCurrency}
          toCurrency={toCurrency}
          userId={userId}
        />

        <WithdrawModal
          isOpen={isWithdrawModalOpen}
          onClose={() => {
            console.log("Closing withdraw modal");
            setIsWithdrawModalOpen(false);
          }}
        />

        <WarningDialog
          isOpen={warningDialog.isOpen}
          onClose={() => {
            console.log("Closing warning dialog");
            setWarningDialog({ ...warningDialog, isOpen: false });
          }}
          title={warningDialog.title}
          message={warningDialog.message}
        />

        <TradeDetailsModal 
          isOpen={isTradeDetailsModalOpen}
          onClose={() => setIsTradeDetailsModalOpen(false)}
          trade={selectedTrade}
          onBalanceUpdate={handleBalanceUpdate}
        />
      </div>
    </main>
  );
}