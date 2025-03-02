'use client'

import { useState, useEffect } from 'react'
import { ArrowLeft, ArrowUpDown } from 'lucide-react'
import Image from 'next/image'
import type { ExchangeModalProps } from '@/app/types/app'
import { translations } from '@/utils/translations'

export function ExchangeModal({ isOpen, onClose, fromCurrency, toCurrency, userId }: ExchangeModalProps & { userId: string }) {
  console.log('isOpen в ExchangeModal:', isOpen, 'userId:', userId)

  if (!isOpen) return null

  if (!userId) {
    console.error('userId не определен')
    return null
  }

  const [amount, setAmount] = useState('')
  const [from, setFrom] = useState(fromCurrency)
  const [to, setTo] = useState(toCurrency)
  const [convertedAmount, setConvertedAmount] = useState('0')
  const [btcPrice, setBtcPrice] = useState<number | null>(null)
  const [balances, setBalances] = useState({ BTC: 0, '₽': 0 })
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    const fetchBtcPrice = async () => {
      try {
        const response = await fetch(
          'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=rub'
        )
        const data = await response.json()
        setBtcPrice(data.bitcoin.rub)
      } catch (error) {
        console.error('Ошибка при получении цены BTC:', error)
      }
    }

    const fetchBalances = async () => {
      try {
        const response = await fetch(`/api/exchange?userId=${userId}&action=getBalances`)
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Ошибка получения балансов')
        setBalances(data.balances || { BTC: 0, '₽': 0 })
      } catch (error) {
        console.error('Ошибка при получении балансов:', error)
      }
    }

    fetchBtcPrice()
    fetchBalances()
  }, [userId])

  // Reset form values when the modal opens
  useEffect(() => {
    if (isOpen) {
      setFrom(fromCurrency)
      setTo(toCurrency)
      setAmount('')
      setConvertedAmount('0')
    }
  }, [isOpen, fromCurrency, toCurrency])

  const calculateConversion = (inputAmount: string) => {
    const amountNum = parseFloat(inputAmount) || 0
    let result = '0'

    if (!btcPrice) return

    if (from.symbol === '₽' && to.symbol === 'BTC') {
      result = (amountNum / btcPrice).toFixed(8)
    } else if (from.symbol === 'BTC' && to.symbol === '₽') {
      result = (amountNum * btcPrice).toFixed(2)
    }
    setConvertedAmount(result)
  }

  useEffect(() => {
    calculateConversion(amount)
  }, [amount, from, to, btcPrice])

  const handleSwap = () => {
    const temp = from
    setFrom(to)
    setTo(temp)
    // Reset amount and recalculate when swapping
    setAmount('')
    setConvertedAmount('0')
  }

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    const cleanedValue = value.replace(/[^0-9.]/g, '').replace(/^0+(?!$)/, '')
    setAmount(cleanedValue)
  }

  const handleContinue = async () => {
    if (!amount) {
      alert('Введите сумму')
      return
    }

    // Check if user has sufficient balance
    const amountNum = parseFloat(amount)
    if (amountNum > (balances[from.symbol] || 0)) {
      alert(`Недостаточно средств. Ваш баланс: ${balances[from.symbol] || 0} ${from.symbol}`)
      return
    }

    setIsLoading(true)

    const requestData = {
      userId,
      currency: from.symbol,
      amount_usdt: amount,
      direction: `${from.symbol}_to_${to.symbol}`,
    }

    try {
      const response = await fetch('/api/exchange', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestData),
      })

      const data = await response.json()
      if (response.ok) {
        console.log('Обмен успешно сохранен:', data)
        onClose()
        // Update balances after successful exchange
        const fetchBalances = async () => {
          const balanceResponse = await fetch(`/api/exchange?userId=${userId}&action=getBalances`)
          const balanceData = await balanceResponse.json()
          if (!balanceResponse.ok) throw new Error(balanceData.error || 'Ошибка обновления балансов')
          setBalances(balanceData.balances || { BTC: 0, '₽': 0 })
        }
        fetchBalances()
      } else {
        console.error('Ошибка при сохранении обмена:', data.error)
        alert('Ошибка: ' + data.error)
      }
    } catch (error) {
      console.error('Ошибка запроса:', error)
      alert('Не удалось выполнить обмен')
    } finally {
      setIsLoading(false)
    }
  }

  // Handle dynamic currency balances
  const getBalance = (symbol) => {
    return typeof balances[symbol] !== 'undefined' ? balances[symbol] : 0
  }

  return (
    <div className="fixed inset-0 bg-white z-50">
      <div className="flex flex-col h-full">
        <div className="sticky top-0 flex items-center p-4 border-b border-gray-100">
          <button onClick={onClose} className="text-gray-600">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h2 className="ml-4 text-xl font-medium text-gray-900">
            {translations.exchangeTitle.ru} {from.symbol} на {to.symbol}
          </h2>
        </div>

        <div className="p-4 flex-1">
          <div className="space-y-4">
            <div className="p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    from.icon ? 'bg-white-500' : 'bg-emerald-500'
                  }`}
                >
                  {from.icon && (from.icon.startsWith('/') || from.icon.startsWith('http')) ? (
                    <Image
                      src={from.icon}
                      alt={from.name}
                      width={32}
                      height={32}
                      className="object-contain"
                    />
                  ) : (
                    <span className="font-semibold text-xl text-black">{from.symbol || '₽'}</span>
                  )}
                </div>
                <div>
                  <div className="font-medium text-gray-900">{from.symbol}</div>
                  <div className="text-sm text-gray-500">{from.name}</div>
                </div>
              </div>
              <div className="mt-2">
                <input
                  type="text"
                  value={amount}
                  onChange={handleAmountChange}
                  className="w-full text-4xl bg-transparent text-gray-900 outline-none"
                  placeholder="0"
                />
                <div className="text-sm text-gray-500">
                  Balance: {getBalance(from.symbol)} {from.symbol}
                </div>
              </div>
            </div>

            <button
              onClick={handleSwap}
              className="mx-auto flex items-center justify-center w-10 h-10 rounded-full bg-gray-100"
            >
              <ArrowUpDown className="h-5 w-5 text-gray-600" />
            </button>

            <div className="p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    to.icon ? 'bg-white' : 'bg-emerald-500'
                  }`}
                >
                  {to.icon && (to.icon.startsWith('/') || to.icon.startsWith('http')) ? (
                    <Image
                      src={to.icon}
                      alt={to.name}
                      width={32}
                      height={32}
                      className="object-contain"
                    />
                  ) : (
                    <span className="font-semibold text-xl text-black">{to.symbol || 'BTC'}</span>
                  )}
                </div>
                <div>
                  <div className="font-medium text-gray-900">{to.symbol}</div>
                  <div className="text-sm text-gray-500">{to.name}</div>
                </div>
              </div>
              <div className="mt-2">
                <div className="text-4xl text-gray-900">
                  {btcPrice ? convertedAmount : 'Загрузка...'}
                </div>
                <div className="text-sm text-gray-500">
                  Balance: {getBalance(to.symbol)} {to.symbol}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t">
          <button
            onClick={handleContinue}
            disabled={isLoading}
            className={`w-full py-4 ${
              isLoading ? 'bg-blue-300' : 'bg-blue-500'
            } text-white rounded-xl font-medium`}
          >
            {isLoading ? 'Выполняется...' : translations.continue.ru}
          </button>
        </div>
      </div>
    </div>
  )
}