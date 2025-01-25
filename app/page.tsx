"use client"

import { useState, useEffect } from "react"
import { Navigation } from "@/components/navigation"
import { DepositModal } from "@/components/deposit-modal"
import { ExchangeModal } from "@/components/exchange-modal"
import { PaymentModal } from "@/components/payment-modal"
import { ArrowUpFromLine, ArrowDownToLine, RefreshCcw, Settings2, CreditCard } from "lucide-react"
import Link from "next/link"
import Image from "next/image"
import { LanguageSwitcher } from "@/components/language-switcher"
import { translations as homeTranslations } from "@/utils/home-translations"
import type { Translations } from "@/utils/home-translations"
import { WithdrawModal } from "@/components/withdraw-modal"
import type { CryptoId } from "@/app/types/app"
import { getWalletBalance } from './utils';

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

export default function Home() {
  const [balance, setBalance] = useState("0.00$")
  const [userId, setUserId] = useState<string>("0")
  const [language, setLanguage] = useState<Language>("ru")
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false)
  const [isExchangeModalOpen, setIsExchangeModalOpen] = useState(false)
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)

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

  useEffect(() => {
    const preferredLanguage = localStorage.getItem("preferred-language") as Language
    if (preferredLanguage) {
      setLanguage(preferredLanguage)
    }
  }, [])

  useEffect(() => {
    const savedCurrencies = localStorage.getItem("currencies")
    if (savedCurrencies) {
      setCurrencies(JSON.parse(savedCurrencies))
    }
  }, [])

  useEffect(() => {
    const savedCryptos = localStorage.getItem("cryptos")
    if (savedCryptos) {
      setCryptos(JSON.parse(savedCryptos))
    }
  }, [])

  useEffect(() => {
    localStorage.setItem("currencies", JSON.stringify(currencies))
  }, [currencies])

  useEffect(() => {
    localStorage.setItem("cryptos", JSON.stringify(cryptos))
  }, [cryptos])

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search)
    const userIdFromUrl = searchParams.get("user_id") || "0"
    setUserId(userIdFromUrl)
  }, [])

  useEffect(() => {
    async function fetchBalance() {
      try {
        const balanceData = await getWalletBalance()
        // Sum up all currency balances and convert to USD
        const totalBalance = balanceData.reduce((total: number, curr: any) => {
          return total + curr.available_balance * (curr.usd_rate || 1)
        }, 0)
        setBalance(`${totalBalance.toFixed(2)}$`)
      } catch (error) {
        console.error("Failed to fetch balance:", error)
        setBalance("Error")
      }
    }

    fetchBalance()
    // Fetch balance every minute
    const interval = setInterval(fetchBalance, 60000)
    return () => clearInterval(interval)
  }, [])

  const getTranslation = (key: keyof Translations): string => {
    const translation = homeTranslations[key]
    if (typeof translation === 'object' && translation !== null && language in translation) {
      return translation[language as keyof typeof translation] || key
    }
    return key
  }
  
  const getCurrencyNameTranslation = (currencyId: CurrencyId, language: Language): string => {
    return homeTranslations.currencyNames[currencyId][language] || currencyId
  }

  return (
    <main className="pb-20">
      <div className="fixed top-4 right-4 z-10">
        <LanguageSwitcher language={language} onChange={setLanguage} />
      </div>

      <div className="p-4 space-y-6">
        <div className="text-center">
          <div suppressHydrationWarning className="text-sm text-gray-700">
            {getTranslation("totalBalance")}
          </div>
          <div className="text-2xl font-bold text-black">{balance}</div>

          <div className="flex justify-center gap-6 mt-4">
            <button className="flex flex-col items-center text-blue-500" onClick={() => setIsDepositModalOpen(true)}>
              <div className="p-2 rounded-full bg-blue-500/10">
                <ArrowUpFromLine className="h-6 w-6" />
              </div>
              <span className="text-sm mt-1">{getTranslation("deposit")}</span>
            </button>

            <button className="flex flex-col items-center text-blue-500" onClick={() => setIsWithdrawModalOpen(true)}>
              <div className="p-2 rounded-full bg-blue-500/10">
                <ArrowDownToLine className="h-6 w-6" />
              </div>
              <span className="text-sm mt-1">{getTranslation("withdraw")}</span>
            </button>

            <button className="flex flex-col items-center text-blue-500" onClick={() => setIsExchangeModalOpen(true)}>
              <div className="p-2 rounded-full bg-blue-500/10">
                <RefreshCcw className="h-6 w-6" />
              </div>
              <span className="text-sm mt-1">{getTranslation("exchange")}</span>
            </button>

            <button className="flex flex-col items-center text-blue-500" onClick={() => setIsPaymentModalOpen(true)}>
              <div className="p-2 rounded-full bg-blue-500/10">
                <CreditCard className="h-6 w-6" />
              </div>
              <span className="text-sm mt-1">{getTranslation("pay")}</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <div className="text-sm text-blue-500/80">{getTranslation("profile")}</div>
          <div className="p-3 rounded bg-ededed">
            <div className="text-gray-900">{userId}</div>
            <div className="text-gray-600 text-sm">{getTranslation("accountId")}</div>
          </div>
          <div className="p-3 rounded bg-ededed">
            <div className="flex items-center gap-2 text-gray-900">
              <span>0</span>
              <span>/</span>
              <span className="text-green-500">0</span>
              <span>/</span>
              <span className="text-red-500">0</span>
            </div>
            <div className="text-gray-600 text-sm">{getTranslation("statistics")}</div>
          </div>
          <div className="p-3 rounded bg-ededed">
            <div className="text-gray-900">0,00 USDT</div>
            <div className="text-gray-600 text-sm">{getTranslation("tradingVolume")}</div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="text-sm text-blue-500/80">{getTranslation("fiatAccounts")}</div>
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
                      <div className="text-gray-900">{getCurrencyNameTranslation(currency.id, language)}</div>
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
            <span className="text-sm">{getTranslation("settings")}</span>
          </Link>
        </div>

        <div className="space-y-3">
          <div className="text-sm text-blue-500/80">{getTranslation("cryptocurrencies")}</div>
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
            <span className="text-sm">{getTranslation("settings")}</span>
          </Link>
        </div>
      </div>

      <Navigation />

      <DepositModal isOpen={isDepositModalOpen} onClose={() => setIsDepositModalOpen(false)} language={language} />
      {/* <ExchangeModal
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
      /> */}
      <WithdrawModal isOpen={isWithdrawModalOpen} onClose={() => setIsWithdrawModalOpen(false)} />
      <PaymentModal isOpen={isPaymentModalOpen} onClose={() => setIsPaymentModalOpen(false)} language={language} />
    </main>
  )
}

        }}

      /> */}
      <WithdrawModal isOpen={isWithdrawModalOpen} onClose={() => setIsWithdrawModalOpen(false)} />
      <PaymentModal isOpen={isPaymentModalOpen} onClose={() => setIsPaymentModalOpen(false)} language={language} />
    </main>
  )
}

