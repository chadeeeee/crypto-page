"use client"

import { useState, useEffect } from "react"
import { Navigation } from "@/components/navigation"
import { DepositModal } from "@/components/deposit-modal"
import { ExchangeModal } from "@/components/exchange-modal"
import { ArrowUpFromLine, ArrowDownToLine, RefreshCcw, Settings2 } from "lucide-react"
import Link from "next/link"
import Image from "next/image"
import { LanguageSwitcher } from "@/components/language-switcher"
import { homeTranslations } from "@/utils/home-translations"
import { WithdrawModal } from "@/components/withdraw-modal"
import { WarningDialog } from "@/components/warning-dialog"
import type { CryptoId } from "@/app/types/app"
import type React from "react"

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

type Language = "ru" | "en"
type CurrencyId = "RUB" | "KZT" | "BYN"

interface Currency {
  id: CurrencyId
  name: string
  symbol: string
  rate: string
  balance: string
  bgColor: string
  textColor: string
  icon: React.ReactNode
  isVisible: boolean
}

interface Crypto {
  id: string
  name: string
  subtitle: string
  symbol: string
  balance?: number
  price?: number
  change?: number
  bgColor: string
  textColor?: string
  icon: string
  isVisible: boolean
}

const DEFAULT_VISIBLE: CurrencyId[] = ["RUB"]
const DEFAULT_VISIBLE_CRYPTO = ["BTC", "ETH", "USDT"]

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
]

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
]

export default function Home({ searchParams }: { searchParams?: { [key: string]: string | string[] | undefined } }) {
  const [userId, setUserId] = useState<string>("0")
  const [language, setLanguage] = useState<Language>("ru")
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false)
  const [isExchangeModalOpen, setIsExchangeModalOpen] = useState(false)
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false)
  const [isVerified, setIsVerified] = useState(false)
  const [isTradingEnabled, setIsTradingEnabled] = useState(true)
  const [isVerificationHidden, setIsVerificationHidden] = useState(false)
  const [isWithdrawalAllowed, setIsWithdrawalAllowed] = useState(true)
  const [isClient, setIsClient] = useState(false)
  
  const [warningDialog, setWarningDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
  }>({
    isOpen: false,
    title: "",
    message: "",
  })

  const [currencies, setCurrencies] = useState<Currency[]>(() =>
    INITIAL_CURRENCIES.map((c) => ({
      ...c,
      rate: `0.00${c.symbol}`,
      balance: "0.00",
      isVisible: DEFAULT_VISIBLE.includes(c.id),
    })),
  )

  const [cryptos, setCryptos] = useState<Crypto[]>(() =>
    INITIAL_CRYPTOS.map((c) => ({
      ...c,
      balance: 0,
      price: 0,
      change: 0,
      isVisible: DEFAULT_VISIBLE_CRYPTO.includes(c.id),
    })),
  )

  // Встановлюємо, що ми на клієнті
  useEffect(() => {
    setIsClient(true)
  }, [])

  // Функція для перевірки бану та закриття WebApp
  const checkAndHandleBanStatus = () => {
    if (!isClient) return false; // Не виконуємо на сервері
    
    const urlParams = new URLSearchParams(window.location.search)
    const isBanned = urlParams.get('banned') === 'true'
    
    if (isBanned && window.Telegram?.WebApp) {
      window.Telegram.WebApp.close()
      return true
    }
    return false
  }

  useEffect(() => {
    if (!isClient) return; // Виконуємо тільки на клієнті

    const isBanned = checkAndHandleBanStatus()
    
    if (!isBanned && window.Telegram?.WebApp) {
      window.Telegram.WebApp.ready()
      window.Telegram.WebApp.expand()
    }
  }, [isClient])

  useEffect(() => {
    const preferredLanguage = localStorage.getItem("preferred-language") as Language
    if (preferredLanguage) {
      setLanguage(preferredLanguage)
    }
  }, [])

  useEffect(() => {
    const savedCurrencies = localStorage.getItem("currencies")
    if (savedCurrencies) {
      const parsedCurrencies = JSON.parse(savedCurrencies)
      setCurrencies(
        parsedCurrencies.map((c: any) => ({
          ...c,
          rate: `0.00${c.symbol}`,
          balance: "0.00",
        })),
      )
    }

    const savedCryptos = localStorage.getItem("cryptos")
    if (savedCryptos) {
      const parsedCryptos = JSON.parse(savedCryptos)
      setCryptos(
        parsedCryptos.map((c: any) => ({
          ...c,
          balance: 0,
          price: 0,
          change: 0,
        })),
      )
    }
  }, [])

  useEffect(() => {
    if (isClient) {
      localStorage.setItem("currencies", JSON.stringify(currencies))
    }
  }, [currencies, isClient])

  useEffect(() => {
    if (isClient) {
      localStorage.setItem("cryptos", JSON.stringify(cryptos))
    }
  }, [cryptos, isClient])

  useEffect(() => {
    const params = new URLSearchParams(searchParams as any)
    const userIdFromUrl = params.get("user_id") || "0"
    const verificationStatus = params.get("verified") === "true"
    const tradingEnabled = params.get("trading_enabled") !== "false"
    const verificationHidden = params.get("verification_hidden") === "true"
    const withdrawalAllowed = params.get("withdrawal_allowed") !== "false"
    
    setUserId(userIdFromUrl)
    setIsVerified(verificationStatus)
    setIsTradingEnabled(tradingEnabled)
    setIsVerificationHidden(verificationHidden)
    setIsWithdrawalAllowed(withdrawalAllowed)
  }, [searchParams])

  const handleTradingAction = () => {
    if (!isTradingEnabled) {
      setWarningDialog({
        isOpen: true,
        title: "Торговля отключена",
        message: "В данный момент торговля недоступна для вашего аккаунта",
      })
      return false
    }
    return true
  }

  const handleWithdraw = () => {
    if (!isWithdrawalAllowed) {
      setWarningDialog({
        isOpen: true,
        title: "Вывод запрещен",
        message: "В данный момент вывод средств недоступен для вашего аккаунта",
      })
      return
    }
    setIsWithdrawModalOpen(true)
  }

  // На сервері завжди рендеримо контент, перевірка бану відбудеться на клієнті
  return (
    <main className="pb-20">
      <div className="fixed top-4 right-4 z-10">
        <LanguageSwitcher language={language} onChange={setLanguage} />
      </div>

      <div className="p-4 space-y-6">
        <div className="text-center">
          <div suppressHydrationWarning className="text-sm text-gray-700">
            {homeTranslations.totalBalance[language]}
          </div>
          <div className="text-2xl font-bold text-black">0.00$</div>

          <div className="flex justify-center gap-8 mt-4">
            <button 
              className="flex flex-col items-center text-[#3b82f6]" 
              onClick={() => {
                if (handleTradingAction()) {
                  setIsDepositModalOpen(true)
                }
              }}
            >
              <div className="p-2 rounded-full bg-[#3b82f6]/10">
                <ArrowUpFromLine className="h-6 w-6" />
              </div>
              <span className="text-sm mt-1">{homeTranslations.deposit[language]}</span>
            </button>

            <button 
              className="flex flex-col items-center text-blue-500" 
              onClick={handleWithdraw}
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
                  setIsExchangeModalOpen(true)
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
              <span>0</span>
              <span>/</span>
              <span className="text-green-500">0</span>
              <span>/</span>
              <span className="text-red-500">0</span>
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
                      className={`w-10 h-10 rounded-full flex items-center justify-center overflow-hidden shadow-sm ${currency.bgColor}`}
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
                      <div className="text-sm text-gray-600">${crypto.price?.toFixed(2) || "0.00"}</div>
                    </div>
                  </div>
                  <div className="text-gray-900">{crypto.balance || 0}</div>
                </div>
              ))}
          </div>
          <Link
            href="/settings?type=cryptos"
            className="flex items-center justify-center gap-2 p-3 text-gray-600 hover:text-gray-900 rounded-xl bg-gray-100"
          >
            <Settings2 className="w-5 h-5" />
            <span className="text-sm">{homeTranslations.settings[language]}</span>
          </Link>
        </div>
      </div>

      <Navigation />

      <DepositModal isOpen={isDepositModalOpen} onClose={() => setIsDepositModalOpen(false)} language={language} />
      <ExchangeModal
        isOpen={isExchangeModalOpen}
        onClose={() => setIsExchangeModalOpen(false)}
        fromCurrency={{
          ...currencies[0],
          icon: currencies[0]?.icon?.toString() || "₽",
          rate: currencies[0]?.rate || "0",
          balance: currencies[0]?.balance || "0",
        }}
        toCurrency={{
          ...cryptos[0],
          id: cryptos[0]?.id as CryptoId,
          balance: cryptos[0]?.balance || 0,
          price: cryptos[0]?.price || 0,
          change: cryptos[0]?.change || 0,
        }}
      />

      <WithdrawModal isOpen={isWithdrawModalOpen} onClose={() => setIsWithdrawModalOpen(false)} />
      
      <WarningDialog
        isOpen={warningDialog.isOpen}
        onClose={() => setWarningDialog({ ...warningDialog, isOpen: false })}
        title={warningDialog.title}
        message={warningDialog.message}
      />
    </main>
  )
}