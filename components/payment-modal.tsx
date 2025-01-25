"use client"

import { useState } from "react"
import { ArrowLeft } from "lucide-react"
import Image from "next/image"
import { createCryptoBotInvoice } from "@/utils/crypto-bot"
import type { Language } from "@/app/types/app"
// import { translations } from "@/utils/translations"
// import type { translations } from "@/utils/translations"

interface PaymentModalProps {
  isOpen: boolean
  onClose: () => void
  language: Language
}

export function PaymentModal({ isOpen, onClose, language }: PaymentModalProps) {
  const [amount, setAmount] = useState("")
  const [asset, setAsset] = useState("USDT")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

//   const getTranslation = (key: keyof Translations) => {
//     return translations[key]?.[language] || key
//   }

  const handlePayment = async () => {
    if (!amount) return

    try {
      setIsLoading(true)
      setError(null)

      const invoice = await createCryptoBotInvoice({
        asset,
        amount: Number.parseFloat(amount),
      })

      // Redirect to the payment URL
      window.location.href = invoice.pay_url
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create payment")
    } finally {
      setIsLoading(false)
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
          <h2 className="ml-4 text-xl font-medium text-gray-900">Оплата</h2>
        </div>

        <div className="flex-1 overflow-auto bg-[#ffffff] p-4">
          <div className="bg-white rounded-xl p-4">
            <div className="mb-6">
              <div className="flex items-baseline gap-2">
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="text-5xl bg-transparent text-gray-900 w-full outline-none"
                  placeholder="0"
                />
                <select
                  value={asset}
                  onChange={(e) => setAsset(e.target.value)}
                  className="text-2xl text-gray-500 bg-transparent outline-none"
                >
                  <option value="USDT">USDT</option>
                  <option value="BTC">BTC</option>
                  <option value="ETH">ETH</option>
                </select>
              </div>
            </div>

            <div className="mt-6">
              <div className="p-4 rounded-lg bg-gray-50 mb-4">
                <div className="text-sm text-gray-500">Метод оплаты</div>
                <div className="flex items-center gap-2 mt-2">
                  <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center">
                    <Image
                      src="/crypto-bot-logo.png"
                      alt="Crypto Bot"
                      width={35}
                      height={35}
                      className="rounded-full"
                    />
                  </div>
                  <div className="text-gray-900">Crypto Bot</div>
                </div>
              </div>

              {error && <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-600 text-sm">{error}</div>}

              {amount && (
                <button
                  onClick={handlePayment}
                  disabled={isLoading}
                  className="w-full py-4 bg-blue-500 text-white rounded-xl font-medium hover:bg-blue-600 transition-colors disabled:opacity-50"
                >
                  {isLoading ? "Загрузка" : "Платить"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

