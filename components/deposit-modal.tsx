"use client"

import { useState, useEffect } from "react"
import { ArrowLeft, ChevronRight, QrCode  } from "lucide-react"
import Image from "next/image"
import type { Language, DepositCurrency, CurrencyId } from "@/app/types/app"
import { translations } from "@/utils/translations"

interface DepositModalProps {
  isOpen: boolean
  onClose: () => void
  language: Language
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

type DepositMethod = "cryptobot" | "external"

function isFiatCurrency(id: string): id is CurrencyId {
  return ["RUB", "KZT", "BYN"].includes(id)
}

export function DepositModal({ isOpen, onClose, language }: DepositModalProps) {
  const [step, setStep] = useState<"method" | "currency" | "amount">("method")
  const [depositMethod, setDepositMethod] = useState<DepositMethod | null>(null)
  const [selectedCurrency, setSelectedCurrency] = useState<DepositCurrency | null>(null)
  const [amount, setAmount] = useState<string>("")
  const [isExpanded, setIsExpanded] = useState(false)
  const [convertedAmount, setConvertedAmount] = useState<string>("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Add conversion rate (this would typically come from an API)
  const USDT_RUB_RATE = 90 // 1 USDT = 90 RUB (example rate)

  useEffect(() => {
    if (selectedCurrency?.id === "RUB" && amount) {
      const numAmount = Number.parseFloat(amount);
      if (!isNaN(numAmount)) {
        const usdtAmount = (numAmount / USDT_RUB_RATE).toFixed(2)
        setConvertedAmount(usdtAmount)
      } else {
        setConvertedAmount("")
      }
    } else {
      setConvertedAmount(amount)
    }
  }, [amount, selectedCurrency])

  const handleBack = () => {
    setError(null)
    if (step === "amount") {
      setStep("currency")
      setAmount("")
    } else if (step === "currency") {
      setStep("method")
      setSelectedCurrency(null)
    } else {
      if (depositMethod) {
        setDepositMethod(null)
      } else {
        onClose()
      }
    }
  }

  const handleMethodSelect = (method: DepositMethod) => {
    setDepositMethod(method)
    setStep("currency")
    setError(null)
  }

  const handleCurrencySelect = (currency: DepositCurrency) => {
    setSelectedCurrency(currency)
    setStep("amount")
    setError(null)
  }

  const handleContinue = async () => {
    if (!selectedCurrency || !amount || !depositMethod) {
      setError(translations.errorMissingFields?.[language] || "Please select a method, currency, and enter an amount")
      return
    }

    const numericAmount = Number.parseFloat(amount)
    if (isNaN(numericAmount) || numericAmount <= 0) {
      setError(translations.errorInvalidAmount?.[language] || "Please enter a valid amount")
      return
    }

    try {
      setIsLoading(true)
      setError(null)

      const usdtAmount = 
        selectedCurrency.id === "RUB" 
          ? (numericAmount / USDT_RUB_RATE).toFixed(2) 
          : amount

      if (depositMethod === "cryptobot") {
        const response = await fetch("/api/create-invoice", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            amount: usdtAmount,
            asset: "USDT",
          }),
        })

        if (!response.ok) {
          throw new Error("Failed to create invoice")
        }

        const invoice = await response.json()
        if (invoice.botPayUrl) {
          window.location.href = invoice.botPayUrl
        } else {
          throw new Error("No payment URL in response")
        }
      } else {
        // Handle external wallet deposit
        console.log("External wallet deposit:", { 
          currency: selectedCurrency.id, 
          amount: usdtAmount 
        })
        // Here you could add logic to show wallet address or redirect to external payment
      }
    } catch (error) {
      console.error("Error processing deposit:", error)
      setError(
        error instanceof Error 
          ? error.message 
          : (translations.errorGeneric?.[language] || "An error occurred")
      )
    } finally {
      setIsLoading(false)
    }
  }

  const renderMethodSelection = () => (
    <div className="space-y-4">
      <button
        className="w-full flex items-center justify-between p-4 rounded-xl bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
        onClick={() => handleMethodSelect("cryptobot")}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center">
            <Image src="https://img.cryptorank.io/coins/crypto_bot1718025192953.png" alt="CryptoBot" width={40} height={40} />
          </div>
          <div className="text-left">
            <div className="font-medium text-gray-900">CryptoBot</div>
            <div className="text-sm text-gray-600">
              {language === "ru" ? "Пополнение через CryptoBot" : "Deposit via CryptoBot"}
            </div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-gray-600" />
      </button>
      <button
        className="w-full flex items-center justify-between p-4 rounded-xl bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
        onClick={() => handleMethodSelect("external")}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gray-500 flex items-center justify-center">
            <QrCode  className="w-6 h-6 text-white-600" />
          </div>
          <div className="text-left">
            <div className="font-medium text-gray-900">
              {language === "ru" ? "Внешние кошельки" : "External Wallets"}
            </div>
            <div className="text-sm text-gray-600">
              {language === "ru" ? "Пополнение через внешние кошельки" : "Deposit via external wallets"}
            </div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-gray-600" />
      </button>
    </div>
  )

  const renderCurrencySelection = () => (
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
                <div className="text-sm text-gray-600">
                  {translations.currencyNames?.[currency.id as CurrencyId]?.[language] || currency.name}
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-gray-600" />
          </button>
        ))}

        {isExpanded && (
          <button onClick={() => setIsExpanded(false)} className="w-full text-center py-2 text-blue-500">
            {translations.collapse?.[language] || "Свернуть"}
          </button>
        )}
        {!isExpanded && FIAT_CURRENCIES.length > 1 && (
          <button onClick={() => setIsExpanded(true)} className="w-full text-center py-2 text-blue-500">
            {language === "ru" ? "Показать все" : "Show all"}
          </button>
        )}
      </div>

      <div className="space-y-2">
        {CRYPTO_CURRENCIES.map((currency) => (
          <button
            key={currency.id}
            className="w-full flex items-center justify-between p-4 rounded-lg bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
            onClick={() => handleCurrencySelect(currency)}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full overflow-hidden bg-white flex items-center justify-center">
                <Image
                  src={currency.icon || "/placeholder.svg"}
                  alt={currency.name}
                  width={32}
                  height={32}
                  className="object-contain"
                />
              </div>
              <div className="text-left">
                <div className="font-medium text-gray-900">{currency.id}</div>
                <div className="text-sm text-gray-600">{currency.name}</div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-gray-600" />
          </button>
        ))}
      </div>
    </div>
  )

  const renderAmountInput = () => (
    <div className="bg-white rounded-xl p-4">
      {error && (
        <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-lg text-center">
          {error}
        </div>
      )}
      <div className="mb-6">
        <div className="flex items-baseline gap-2">
          <input
            type="number"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value)
              setError(null)
            }}
            className="text-5xl bg-transparent text-gray-900 w-full outline-none"
            placeholder="0"
            min="0"
            step="0.01"
          />
          <span className="text-2xl text-gray-500">{selectedCurrency?.symbol}</span>
        </div>
        <div className="text-sm text-gray-500 mt-2">
          {translations.balance?.[language] || "Balance"}: 0.00 {selectedCurrency?.symbol}
        </div>
        {selectedCurrency?.id === "RUB" && amount && !isNaN(Number(amount)) && (
          <div className="text-sm text-blue-500 mt-2">≈ {convertedAmount} USDT</div>
        )}
      </div>

      {selectedCurrency && isFiatCurrency(selectedCurrency.id) && (
        <div className="grid grid-cols-4 gap-2 mb-6">
          {[5000, 10000, 15000, 25000].map((value) => (
            <button
              key={value}
              onClick={() => {
                setAmount(value.toString())
                setError(null)
              }}
              className="p-2 rounded-lg bg-gray-50 text-gray-900 hover:bg-gray-100 transition-colors"
            >
              {value} {selectedCurrency.symbol}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6">
        <div className="p-4 rounded-lg bg-gray-50 mb-4">
          <div className="text-sm text-gray-500">{translations.paymentMethod?.[language] || "Payment Method"}</div>
          <div className="flex items-center gap-2 mt-2">
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center">
              {depositMethod === "cryptobot" ? (
                <Image src="/placeholder.svg" alt="Crypto Bot" width={35} height={35} className="rounded-full" />
              ) : (
                <Wallet className="w-5 h-5 text-green-600" />
              )}
            </div>
            <div className="text-gray-900">
              {depositMethod === "cryptobot"
                ? "Crypto Bot"
                : language === "ru"
                  ? "Внешние кошельки"
                  : "External Wallets"}
            </div>
          </div>
        </div>

        <button
          onClick={handleContinue}
          disabled={isLoading || !amount || !selectedCurrency || !depositMethod}
          className="w-full py-4 bg-blue-500 text-white rounded-xl font-medium hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <span className="flex items-center justify-center">
              <svg
                className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              {translations.processing?.[language] || "Processing..."}
            </span>
          ) : (
            translations.continue?.[language] || "Continue"
          )}
        </button>
      </div>
    </div>
  )

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-white z-50">
      <div className="flex flex-col h-full">
        <div className="sticky top-0 flex items-center p-4 border-b border-gray-100">
          <button onClick={handleBack} className="text-gray-600">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h2 className="ml-4 text-xl font-medium text-gray-900">
            {step === "method"
              ? translations.whatToDeposit?.[language] || "What to deposit"
              : step === "currency"
                ? depositMethod === "cryptobot"
                  ? "CryptoBot"
                  : language === "ru"
                    ? "Внешние кошельки"
                    : "External Wallets"
                : `${translations.youAreDepositing?.[language] || "You are depositing"} ${selectedCurrency?.id}`}
          </h2>
        </div>

        <div className="flex-1 overflow-auto bg-[#ffffff] p-4">
          {step === "method" && renderMethodSelection()}
          {step === "currency" && renderCurrencySelection()}
          {step === "amount" && renderAmountInput()}
        </div>
      </div>
    </div>
  )
}