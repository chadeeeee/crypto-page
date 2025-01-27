"use client"

import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import Image from "next/image"
import type { Language } from "@/app/types/app"
import { translations } from "@/utils/translations"
import { createCryptoBotInvoice } from "@/utils/crypto-bot"

interface DepositModalProps {
  isOpen: boolean
  onClose: () => void
  language: Language
  selectedCurrency?: string // Made optional
}

export function DepositModal({ isOpen, onClose, language, selectedCurrency = "RUB" }: DepositModalProps) {
  const [amount, setAmount] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null)

  const handleContinue = async () => {
    if (!amount) return

    try {
      setIsLoading(true)
      setError(null)
      setPaymentUrl(null)

      const invoice = await createCryptoBotInvoice({
        amount: Number(amount),
        fiat: selectedCurrency,
      })

      if (invoice.webAppPayUrl) {
        setPaymentUrl(invoice.webAppPayUrl)
      } else {
        throw new Error("Failed to fetch")
      }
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

