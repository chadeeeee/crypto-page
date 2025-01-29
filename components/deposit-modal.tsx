"use client"

import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import Image from "next/image"
import type { Language } from "@/app/types/app"
import { translations } from "@/utils/translations"
import { createCryptoBotInvoice } from "@/utils/crypto-bot"
<<<<<<< HEAD
import CryptoBotIcon from "@/public/cb.webp"
=======
>>>>>>> 941e9d02897de1958946cdf7f10b850c54b4911f

interface DepositModalProps {
  isOpen: boolean
  onClose: () => void
  language: Language
<<<<<<< HEAD
}

const FIAT_CURRENCIES: DepositCurrency[] = [
  {
    id: "RUB" as const,
    name: "Российский рубль",
    symbol: "₽",
    icon: "/rub-icon.svg",
    shortName: "RUB",
  },
  {
    id: "KZT" as const,
    name: "Казахстанский тенге",
    symbol: "₸",
    icon: "/kzt-icon.svg",
    shortName: "KZT",
  },
  {
    id: "BYN" as const,
    name: "Белорусский рубль",
    symbol: "Br",
    icon: "/byn-icon.svg",
    shortName: "BYN",
  },
]

const CRYPTO_CURRENCIES: DepositCurrency[] = [
  {
    id: "BTC",
    name: "Bitcoin",
    symbol: "BTC",
    icon: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png",
  },
  {
    id: "ETH",
    name: "Ethereum",
    symbol: "ETH",
    icon: "https://s2.coinmarketcap.com/static/img/coins/64x64/1027.png",
  },
  {
    id: "USDT",
    name: "Tether",
    symbol: "USDT",
    icon: "https://s2.coinmarketcap.com/static/img/coins/64x64/825.png",
  },
]

function isFiatCurrency(id: string): id is CurrencyId {
  return ["RUB", "KZT", "BYN"].includes(id)
}

export function DepositModal({ isOpen, onClose, language }: DepositModalProps) {
  const [selectedCurrency, setSelectedCurrency] = useState<DepositCurrency | null>(null)
  const [amount, setAmount] = useState<string>("")
  const [isExpanded, setIsExpanded] = useState(false)
=======
  selectedCurrency?: string // Made optional
}

export function DepositModal({ isOpen, onClose, language, selectedCurrency = "RUB" }: DepositModalProps) {
  const [amount, setAmount] = useState("")
>>>>>>> 941e9d02897de1958946cdf7f10b850c54b4911f
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null)

<<<<<<< HEAD
  const getCurrencyName = (currency: DepositCurrency) => {
    if (isFiatCurrency(currency.id)) {
      return translations.currencyNames?.[currency.id]?.[language] || currency.name
    }
    return currency.name
  }

  const handleCurrencySelect = (currency: DepositCurrency) => {
    setSelectedCurrency(currency)
    setError(null)
  }

  const handleBack = () => {
    if (selectedCurrency) {
      setSelectedCurrency(null)
      setAmount("")
      setError(null)
    } else if (isExpanded) {
      setIsExpanded(false)
    } else {
      onClose()
    }
  }

  const handleContinue = async () => {
    if (!selectedCurrency || !amount) return
=======
  const handleContinue = async () => {
    if (!amount) return
>>>>>>> 941e9d02897de1958946cdf7f10b850c54b4911f

    try {
      setIsLoading(true)
      setError(null)
      setPaymentUrl(null)

      const invoice = await createCryptoBotInvoice({
<<<<<<< HEAD
        asset: selectedCurrency.symbol,
        amount: Number.parseFloat(amount),
      })

      // Redirect to the payment URL
      window.location.href = invoice.pay_url
=======
        amount: Number(amount),
        fiat: selectedCurrency,
      })

      if (invoice.webAppPayUrl) {
        setPaymentUrl(invoice.webAppPayUrl)
      } else {
        throw new Error("Failed to fetch")
      }
>>>>>>> 941e9d02897de1958946cdf7f10b850c54b4911f
    } catch (err) {
      setError("Failed to fetch")
    } finally {
      setIsLoading(false)
    }
  }

  const handlePayment = () => {
    if (paymentUrl) {
      window.location.href = paymentUrl
    } else {
      handleContinue()
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-white z-50">
      <div className="flex flex-col h-full">
        <div className="sticky top-0 flex items-center p-4 border-b border-gray-100">
          <button onClick={onClose} className="text-gray-600">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h2 className="ml-4 text-xl font-medium text-gray-900">{`Вы вносите ${selectedCurrency}`}</h2>
        </div>

<<<<<<< HEAD
        <div className="flex-1 overflow-auto bg-[#fffff] p-4">
          {!selectedCurrency ? (
            <div className="space-y-4">
              <div className="space-y-2">
                {FIAT_CURRENCIES.slice(0, isExpanded ? undefined : 1).map((currency) => (
                  <button
                    key={currency.id}
                    className="w-full flex items-center justify-between p-4 rounded-lg bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
                    onClick={() => handleCurrencySelect(currency)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gray-300 flex items-center justify-center text-xl">
                        {currency.symbol}
                      </div>
                      <div className="text-left">
                        <div className="font-medium text-gray-900">{currency.id}</div>
                        <div className="text-sm text-gray-600">{getCurrencyName(currency)}</div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-600" />
                  </button>
                ))}
=======
        <div className="flex-1 p-4">
          <div className="mb-6">
            <div className="flex items-baseline gap-2">
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="text-6xl bg-transparent text-gray-900 w-full outline-none"
                placeholder="0"
              />
              <span className="text-2xl text-gray-500">₽</span>
            </div>
            <div className="text-sm text-gray-500 mt-2">Баланс: 0.00 ₽</div>
          </div>
>>>>>>> 941e9d02897de1958946cdf7f10b850c54b4911f

          <div className="grid grid-cols-4 gap-2 mb-6">
            {[5000, 10000, 15000, 25000].map((value) => (
              <button
                key={value}
                onClick={() => setAmount(value.toString())}
                className="p-2 rounded-lg bg-gray-50 text-gray-900 hover:bg-gray-100 transition-colors"
              >
                {value} ₽
              </button>
            ))}
          </div>

          <div className="mt-6">
            <div className="p-4 rounded-lg bg-gray-50 mb-4">
              <div className="text-sm text-gray-500">Способ оплаты</div>
              <div className="flex items-center gap-2 mt-2">
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center">
                  <Image src="/crypto-bot-logo.png" alt="Crypto Bot" width={35} height={35} className="rounded-full" />
                </div>
                <div className="text-gray-900">Crypto Bot</div>
              </div>
            </div>

            {error && <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-500 text-sm">{error}</div>}

            <button
              onClick={handleContinue}
              disabled={!amount || isLoading}
              className="w-full py-4 bg-blue-500 text-white rounded-xl font-medium hover:bg-blue-600 transition-colors disabled:opacity-50"
            >
              {isLoading ? translations.loading[language] : translations.continue[language]}
            </button>

            {paymentUrl && <div className="mt-4 text-sm text-gray-500 break-all">{paymentUrl}</div>}
          </div>
        </div>
      </div>
    </div>
  )
}

