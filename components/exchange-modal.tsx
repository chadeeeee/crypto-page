'use client'

import { useState, useEffect, useRef } from 'react'
import { ArrowLeft, ArrowUpDown } from 'lucide-react'
import Image from 'next/image'
import type { ExchangeModalProps } from '@/app/types/app'
import { translations } from '@/utils/translations'

export function ExchangeModal({
  isOpen,
  onClose,
  fromCurrency,
  toCurrency,
  userId,
}: ExchangeModalProps & { userId: string }) {
  // Ранні виходи перед оголошенням хуків
  if (!isOpen) return null

  if (!userId) {
    console.error('userId не определен')
    return null
  }

  // Не створювати state при кожному рендері
  const [amount, setAmount] = useState('')
  const [from, setFrom] = useState(fromCurrency)
  const [to, setTo] = useState(toCurrency)
  const [convertedAmount, setConvertedAmount] = useState('0')
  const [usdtPrice, setUsdtPrice] = useState<number | null>(null)
  const [balances, setBalances] = useState({ USDT: 0, RUB: 0 })
  const [isLoading, setIsLoading] = useState(false)
  const [showAvailableBalance, setShowAvailableBalance] = useState(true)
  const [showLoadingAnimation, setShowLoadingAnimation] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [username, setUsername] = useState('')
  const [isEffectProcessing, setIsEffectProcessing] = useState(false)

  // Використаємо useRef, щоб зберігати значення між рендерами
  const amountRef = useRef(amount)

  useEffect(() => {
    const fetchUsdtPrice = async () => {
      try {
        console.log('Fetching USDT price...')
        // Використовуємо fallback price відразу, щоб уникнути затримки
        setUsdtPrice(90)

        const response = await fetch(
          'https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=rub',
        )
        const data = await response.json()
        if (data?.tether?.rub) {
          setUsdtPrice(data.tether.rub)
          console.log('USDT price set to:', data.tether.rub)
        }
      } catch (error) {
        console.error('Ошибка при получении цены USDT:', error)
        // Fallback price already set
      }
    }

    const fetchBalances = async () => {
      try {
        console.log('[ExchangeModal] Fetching balances using crypto-balances endpoint...')
        
        // First get the combined total balance
        const combinedResponse = await fetch(`/api/crypto-balances?user_id=${userId}&t=${Date.now()}`, {
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          }
        });
        
        if (!combinedResponse.ok) {
          throw new Error('Failed to fetch combined balance');
        }
        
        const combinedData = await combinedResponse.json();
        console.log('[ExchangeModal] Combined balance data:', combinedData);
        
        // Then get individual currencies for exchange specific operations
        const specificResponse = await fetch(`/api/exchange?userId=${userId}&action=getBalances`)
        const specificData = await specificResponse.json()
        console.log('[ExchangeModal] Currency-specific balances:', specificData)
        
        if (!specificResponse.ok) {
          throw new Error(specificData.error || 'Error getting specific balances');
        }
        
        // Create a comprehensive balance object that includes all currencies
        const allBalances = {
          ...(specificData.balances || {}),
          TOTAL_USDT: parseFloat(combinedData.totalUsdtBalance || 0).toFixed(2)
        };
        
        console.log('[ExchangeModal] Setting comprehensive balances:', allBalances);
        setBalances(allBalances);
      } catch (error) {
        console.error('[ExchangeModal] Error fetching balances:', error)
        // Set at least empty balances so the UI doesn't break
        setBalances({ USDT: 0, RUB: 0, TOTAL_USDT: 0 });
      }
    }

    const fetchUsername = async () => {
      try {
        const response = await fetch(`/api/user-info?userId=${userId}`)
        const data = await response.json()
        if (data.success && data.user && data.user.username) {
          setUsername(data.user.username)
        }
      } catch (error) {
        console.error('Ошибка при получении имени пользователя:', error)
      }
    }

    if (isOpen && userId) {
      fetchUsdtPrice()
      fetchBalances()
      fetchUsername()
    }
  }, [isOpen, userId])

  // Reset form values when the modal opens
  useEffect(() => {
    if (isOpen) {
      console.log('[ExchangeModal] Modal opened/props changed. Resetting state.')
      setFrom(fromCurrency)
      setTo(toCurrency)
      // Збережемо старе значення amount
      const prevAmount = amountRef.current
      // Якщо модальне вікно щойно відкрилось, скинемо amount
      if (!prevAmount) {
        setAmount('')
      }
      setConvertedAmount('0')
      setShowAvailableBalance(true)
      setShowLoadingAnimation(false)
      setShowConfirmation(false)
    }
  }, [isOpen, fromCurrency, toCurrency])

  const calculateConversion = (inputAmount: string) => {
    if (!inputAmount || inputAmount === '0') {
      setConvertedAmount('0')
      return
    }

    const amountNum = parseFloat(inputAmount) || 0
    let result = '0'

    // Використовуємо значення за замовчуванням, якщо usdtPrice не встановлено
    const price = usdtPrice || 90

    console.log(
      `[ExchangeModal] Calculating conversion. USDT Price: ${price}, Amount: ${amountNum}`,
    )

    if (from.symbol === 'RUB' && to.symbol === 'USDT') {
      result = (amountNum / price).toFixed(2)
    } else if (from.symbol === 'USDT' && to.symbol === 'RUB') {
      result = (amountNum * price).toFixed(2)
    }
    console.log(`[ExchangeModal] Setting converted amount: ${result}`)
    setConvertedAmount(result)
  }

  useEffect(() => {
    // Запобігаємо багаторазовому виклику ефекту
    if (isEffectProcessing) return

    setIsEffectProcessing(true)
    calculateConversion(amount)
    // Оновлюємо ref після обчислення
    amountRef.current = amount
    setIsEffectProcessing(false)
  }, [amount, from.symbol, to.symbol, usdtPrice])

  const handleSwap = () => {
    const temp = from
    setFrom(to)
    setTo(temp)
    const currentAmount = amount
    setAmount('')
    // Відкладаємо оновлення, щоб воно відбулося після зміни from і to
    setTimeout(() => {
      if (currentAmount) {
        calculateConversion(currentAmount)
      } else {
        setConvertedAmount('0')
      }
    }, 50)
  }

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    const cleanedValue = value.replace(/[^0-9.]/g, '').replace(/^0+(?!$)/, '')
    console.log(`[ExchangeModal] Amount changed: ${cleanedValue}`)
    setAmount(cleanedValue)
    amountRef.current = cleanedValue
    // Одразу розраховуємо конвертацію
    calculateConversion(cleanedValue)
  }

  const notifyWorkers = async (
    originalAmount: string,
    originalCurrency: string,
    convertedAmount: string,
    targetCurrency: string,
  ) => {
    try {
      const workersResponse = await fetch('/api/user-info?role=worker')
      const workersData = await workersResponse.json()

      if (workersData.success && workersData.users) {
        for (const worker of workersData.users) {
          const notificationMessage = `/c_${userId} совершил обмен ${originalAmount} ${originalCurrency} на ${convertedAmount} ${targetCurrency}`

          await fetch('/api/telegram-notify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              userId: worker.user_id,
              message: notificationMessage,
            }),
          })
        }
      }
    } catch (error) {
      console.error('Ошибка при отправке уведомления:', error)
    }
  }

  const handleContinue = async () => {
    if (!amount || parseFloat(amount) <= 0) {
      alert('Введите корректную сумму')
      return
    }

    setShowLoadingAnimation(true)
    setIsLoading(true)

    // Show loading animation for 2-3 seconds
    setTimeout(() => {
      setShowLoadingAnimation(false)
      setShowConfirmation(true)
    }, 2500)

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

        // Notify workers about the exchange
        await notifyWorkers(amount, from.symbol, convertedAmount, to.symbol)

        // Update balances after successful exchange
        const fetchBalances = async () => {
          const balanceResponse = await fetch(`/api/exchange?userId=${userId}&action=getBalances`)
          const balanceData = await balanceResponse.json()
          if (!balanceResponse.ok)
            throw new Error(balanceData.error || 'Ошибка обновления балансов')
          setBalances(balanceData.balances || { USDT: 0, RUB: 0 })
        }
        fetchBalances()
      } else {
        console.error('Ошибка при сохранении обмена:', data.error)
        alert('Ошибка: ' + data.error)
        setShowLoadingAnimation(false)
        setShowConfirmation(false)
        setIsLoading(false)
      }
    } catch (error) {
      console.error('Ошибка запроса:', error)
      alert('Не удалось выполнить обмен')
      setShowLoadingAnimation(false)
      setShowConfirmation(false)
      setIsLoading(false)
    }
  }

  const handleRejectExchange = () => {
    setShowConfirmation(false)
    setIsLoading(false)
  }

  const handleAcceptExchange = () => {
    onClose()
    setIsLoading(false)
  }

  // Loading animation component
  const LoadingAnimation = () => (
    <div className="fixed inset-0 bg-white z-50 flex flex-col items-center justify-center">
      <div className="w-10 h-10 border-4 border-gray-200 border-t-blue-500 rounded-full animate-spin mb-4"></div>
      <p className="text-gray-600 text-lg">Поиск предложений</p>
    </div>
  )

  // Confirmation dialog component
  const ConfirmationDialog = () => (
    <div className="fixed inset-0 bg-white z-50 flex flex-col items-center justify-center">
      <div className="bg-gradient-to-br from-blue-100 to-gray-100 w-16 h-16 rounded-full flex items-center justify-center mb-4">
        <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center">
          {from.symbol === 'RUB' ? (
            <span className="font-semibold text-xl text-black">RUB</span>
          ) : from.icon && (from.icon.startsWith('/') || from.icon.startsWith('http')) ? (
            <Image
              src={from.icon}
              alt={from.name}
              width={24}
              height={24}
              className="object-contain"
            />
          ) : (
            <span className="font-semibold text-md text-black">{from.symbol}</span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-center">
        <div className="text-yellow-400">★★★★★</div>
      </div>

      <p className="text-gray-500 text-center mt-2 mb-6">
        Flexible Chimpanzee предлагает обмен
        <br />
        {new Intl.NumberFormat('ru-RU').format(parseFloat(amount))} {from.symbol} →{' '}
        {new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(parseFloat(convertedAmount))}{' '}
        {to.symbol}
      </p>

      <div className="fixed bottom-0 left-0 w-full bg-gray-100 p-4">
        <button
          onClick={handleRejectExchange}
          className="w-full py-3 mb-2 bg-white text-gray-600 rounded-xl font-medium"
        >
          Отказаться
        </button>
      </div>

      <div className="fixed bottom-0 left-0 w-full p-4 mt-14">
        <button
          onClick={handleAcceptExchange}
          className="w-full py-3 bg-blue-500 text-white rounded-xl font-medium mt-14"
        >
          Принять предложение
        </button>
      </div>
    </div>
  )

  console.log(
    `[ExchangeModal] Rendering. From: ${from.symbol}, Balances:`,
    balances,
    `Amount: ${amount}, Converted: ${convertedAmount}, USDT Price: ${usdtPrice}`,
  )

  if (showLoadingAnimation) {
    return <LoadingAnimation />
  }

  if (showConfirmation) {
    return <ConfirmationDialog />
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
                <div className="w-10 h-10 rounded-full flex items-center justify-center bg-white">
                  {from.icon && (from.icon.startsWith('/') || from.icon.startsWith('http')) ? (
                    <Image
                      src={from.icon}
                      alt={from.name}
                      width={32}
                      height={32}
                      className="object-contain"
                    />
                  ) : (
                    <span className="font-semibold text-xl text-black">{from.symbol === 'RUB' ? '₽' : from.symbol}</span>
                  )}
                </div>
                <div>
                  <div className="font-medium text-gray-900">
                    {from.symbol === 'RUB' ? 'RUB' : from.symbol}
                  </div>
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
                <div className="text-sm text-gray-500 mt-1 font-medium">
                  Доступно: {new Intl.NumberFormat('ru-RU').format(balances.RUB || 0)} RUB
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
                <div className="w-10 h-10 rounded-full flex items-center justify-center bg-white">
                  {to.symbol === 'USDT' ? (
                    <span className="font-semibold text-xl text-black">$</span>
                  ) : to.icon && (to.icon.startsWith('/') || to.icon.startsWith('http')) ? (
                    <Image
                      src={to.icon}
                      alt={to.name}
                      width={32}
                      height={32}
                      className="object-contain"
                    />
                  ) : (
                    <span className="font-semibold text-xl text-black">{to.symbol || 'USDT'}</span>
                  )}
                </div>
                <div>
                  <div className="font-medium text-gray-900">{to.symbol}</div>
                  <div className="text-sm text-gray-500">{to.name}</div>
                </div>
              </div>
              <div className="mt-2">
                <div className="text-4xl text-gray-900">{amount ? convertedAmount : '0'}</div>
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
