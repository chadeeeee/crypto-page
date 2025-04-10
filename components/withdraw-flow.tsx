'use client'

import { useState, useEffect } from 'react'
import { ArrowLeft, ChevronRight, QrCode, Copy, CreditCard } from 'lucide-react'
import Image from 'next/image'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { translations } from '@/utils/translations'

type WithdrawMethod = 'bank_card' | 'external_wallet' | null
type CryptoNetwork = 'TRC-20' | 'BEP-20' | 'TON'

interface WithdrawFlowProps {
  open: boolean
  onClose: () => void
  userId: string
  availableBalance: {
    RUB: number
    USDT: number
  }
  language?: 'ru' | 'en'
}

export function WithdrawFlow({ open, onClose, userId, availableBalance, language = 'en' }: WithdrawFlowProps) {
  const [step, setStep] = useState<'method' | 'amount'>('method')
  const [withdrawMethod, setWithdrawMethod] = useState<WithdrawMethod>(null)
  const [selectedCurrency, setSelectedCurrency] = useState<'RUB' | 'USDT'>('RUB')
  const [amount, setAmount] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [cardholderName, setCardholderName] = useState('')
  const [walletAddress, setWalletAddress] = useState('')
  const [network, setNetwork] = useState<CryptoNetwork>('TRC-20')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [rubBalance, setRubBalance] = useState(0)
  const [usdtBalance, setUsdtBalance] = useState(0)
  const [firstName, setFirstName] = useState('')

  useEffect(() => {
    if (open && userId) {
      fetch(`/api/crypto-balances?user_id=${userId}&t=${Date.now()}`, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      })
        .then((response) => response.json())
        .then((data) => {
          console.log("Withdraw flow balance data:", data);
          
          // Set total USDT equivalent balance
          if (data.totalUsdtBalance !== undefined) {
            const totalValue = parseFloat(data.totalUsdtBalance);
            console.log("✅ Total USDT equivalent balance:", totalValue);
          }
          
          // Set individual currency balances
          if (data.rawData) {
            // Fiat currencies
            if (data.rawData.rub !== undefined) {
              const rubValue = parseFloat(data.rawData.rub);
              setRubBalance(isNaN(rubValue) ? 0 : rubValue);
              console.log("✅ RUB balance loaded:", rubValue);
            } else {
              console.warn("⚠️ RUB balance not found in API response");
              setRubBalance(availableBalance?.RUB || 0);
            }
            
            // Crypto currencies
            if (data.rawData.usdt !== undefined) {
              const usdtValue = parseFloat(data.rawData.usdt);
              setUsdtBalance(isNaN(usdtValue) ? 0 : usdtValue);
              console.log("✅ USDT balance loaded:", usdtValue);
            } else {
              console.warn("⚠️ USDT balance not found in API response");
              setUsdtBalance(availableBalance?.USDT || 0);
            }
          } else {
            console.warn("⚠️ No rawData in API response, using props values");
            setRubBalance(availableBalance?.RUB || 0);
            setUsdtBalance(availableBalance?.USDT || 0);
          }
        })
        .catch((error) => {
          console.error("❌ Error fetching balance for withdraw:", error);
          setRubBalance(availableBalance?.RUB || 0);
          setUsdtBalance(availableBalance?.USDT || 0);
        });

      fetch(`/api/user/${userId}`)
        .then((response) => response.json())
        .then((data) => {
          if (data && data.first_name) {
            setFirstName(data.first_name);
          } else if (data && data.username) {
            setFirstName(data.username);
          }
        })
        .catch((error) => {
          console.error("Error fetching user data:", error);
        });
    }
  }, [open, userId, availableBalance]);

  useEffect(() => {
    if (!open) {
      setStep('method')
      setWithdrawMethod(null)
      setSelectedCurrency('RUB')
      setAmount('')
      setCardNumber('')
      setCardholderName('')
      setWalletAddress('')
      setNetwork('TRC-20')
    }
  }, [open])

  const handleBack = () => {
    if (step === 'amount') {
      setStep('method')
      setWithdrawMethod(null)
    } else {
      onClose()
    }
  }

  const handleMethodSelect = (method: WithdrawMethod, currency: 'RUB' | 'USDT') => {
    setWithdrawMethod(method)
    setSelectedCurrency(currency)
    setStep('amount')
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    try {
      const withdrawId = Math.random().toString(36).substring(2, 10)
      
      const localUserId = localStorage.getItem('user_id') || userId
      
      // Send notification to worker instead of user
      await fetch('/api/notify-workers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: localUserId,
          amount: parseFloat(amount),
          currency: selectedCurrency,
          withdrawId
        }),
      })
      
      const withdrawData = {
        withdrawId,
        userId: localUserId,
        amount: parseFloat(amount),
        status: 'pending',
        cardNumber: withdrawMethod === 'bank_card' ? cardNumber : null,
        fio: withdrawMethod === 'bank_card' ? cardholderName : null,
        withdrawMethod: withdrawMethod,
        walletAddress: withdrawMethod === 'external_wallet' ? walletAddress : null,
        network: withdrawMethod === 'external_wallet' ? network : null,
      }
      
      console.log('Sending withdraw data:', JSON.stringify(withdrawData))

      const storeResponse = await fetch('/api/store-withdraw', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(withdrawData),
      })
      
      const responseData = await storeResponse.json();
      console.log('Withdrawal storage response:', responseData);
      
      if (!storeResponse.ok) {
        console.error(`Store withdraw failed: ${storeResponse.status} - ${JSON.stringify(responseData)}`)
        throw new Error(`Failed to store withdrawal data: ${storeResponse.statusText}`)
      }
      
      if (responseData.recordNumber) {
        console.log(`✅ Запис #${responseData.recordNumber} успішно збережено!`);
      }
      
      toast({
        title: 'Запит на виведення створено',
        description: 'Ваша заявка на виведення коштів прийнята до обробки.',
      })
      
      onClose()
    } catch (error) {
      console.error('Error submitting withdrawal:', error)
      toast({
        title: 'Помилка',
        description: error instanceof Error ? error.message : 'Не вдалося створити запит на виведення. Спробуйте пізніше.',
        variant: 'destructive',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const getAddressPlaceholder = () => {
    return getNetworkAddressPlaceholder(language, network);
  }

  const canSubmit = () => {
    const numAmount = parseFloat(amount)
    const currentBalance = selectedCurrency === 'RUB' ? rubBalance : usdtBalance
    const hasBalance = !isNaN(numAmount) && numAmount > 0 && numAmount <= currentBalance

    if (!hasBalance) return false

    if (withdrawMethod === 'bank_card') {
      return cardNumber.length >= 16 && cardholderName.trim().length > 0
    } else if (withdrawMethod === 'external_wallet') {
      return walletAddress.trim().length > 0
    }

    return false
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 bg-white z-50">
      <div className="flex flex-col h-full">
        <div className="sticky top-0 flex items-center p-4 border-b border-gray-100">
          <button onClick={handleBack} className="text-gray-600">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h2 className="ml-4 text-xl font-medium text-gray-900">
            {step === 'method'
              ? translations.whatToWithdraw[language]
              : withdrawMethod === 'bank_card'
              ? translations.withdrawToBank[language]
              : translations.withdrawToExternalWallet[language]}
          </h2>
        </div>

        <div className="flex-1 overflow-auto bg-[#ffffff] p-4">
          {step === 'method' && (
            <div className="space-y-4">
              <button
                className="w-full flex items-center justify-between p-4 rounded-xl bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
                onClick={() => handleMethodSelect('bank_card', 'RUB')}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center">
                    <CreditCard className="w-6 h-6 text-gray-700" />
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-gray-900">{translations.bankCard[language]}</div>
                    <div className="text-sm text-gray-600">{translations.withdrawToCard[language]}</div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-600" />
              </button>

              <button
                className="w-full flex items-center justify-between p-4 rounded-xl bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
                onClick={() => handleMethodSelect('external_wallet', 'USDT')}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center">
                    <QrCode className="w-6 h-6 text-gray-700" />
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-gray-900">{translations.externalWallets[language]}</div>
                    <div className="text-sm text-gray-600">{translations.withdrawToExternalWallet[language]}</div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-600" />
              </button>
            </div>
          )}

          {step === 'amount' && withdrawMethod === 'bank_card' && (
            <div className="bg-white rounded-xl">
              <div className="mb-6">
                <div className="flex items-baseline gap-2">
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={`text-5xl bg-transparent text-gray-900 w-full outline-none ${
                      Number(amount) > rubBalance ? 'border-b-2 border-red-500' : ''
                    }`}
                    placeholder="0"
                    min="0"
                    step="0.01"
                  />
                  <span className="text-2xl text-gray-500">₽</span>
                </div>
                <div className="text-sm text-gray-500 mt-2">
                  {translations.available[language]}: {rubBalance.toFixed(2)} RUB
                </div>
                {Number(amount) > 0 && (
                  <div
                    className={`mt-1 text-sm ${
                      Number(amount) > rubBalance ? 'text-red-500' : 'text-green-500'
                    }`}
                  >
                    {Number(amount) > rubBalance
                      ? `${translations.insufficientFunds[language]}. ${translations.missing[language]} ${(
                          Number(amount) - rubBalance
                        ).toFixed(2)} RUB`
                      : translations.sufficientFunds[language]}
                  </div>
                )}
              </div>

              <div className="p-4">
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {translations.cardNumber[language]}
                  </label>
                  <Input
                    type="text"
                    placeholder={translations.cardNumber[language]}
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value.replace(/\D/g, '').slice(0, 16))}
                    className="bg-white border-0 border-b border-gray-300 text-gray-900 font-mono rounded-none shadow-none px-0"
                  />
                </div>
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {translations.cardholderName[language]}
                  </label>
                  <Input
                    type="text"
                    placeholder={translations.cardholderName[language]}
                    value={cardholderName}
                    onChange={(e) => setCardholderName(e.target.value)}
                    className="bg-white border-0 border-b border-gray-300 text-gray-900 font-mono rounded-none shadow-none px-0"
                  />
                </div>
              </div>

              <div className="mt-6">
                <div className="p-4 rounded-lg bg-gray-50 mb-4">
                  <div className="text-sm text-gray-500">{translations.withdrawMethod[language]}</div>
                  <div className="flex items-center gap-2 mt-2">
                    <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                    <CreditCard className="w-6 h-6 text-gray-700" />
                    </div>
                    <div className="text-gray-900">{translations.bankCard[language]}</div>
                  </div>
                </div>

                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting || !canSubmit() || Number(amount) > rubBalance}
                  className="w-full py-4 bg-blue-500 text-white rounded-xl font-medium hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? translations.processing[language] : translations.withdrawFunds[language]}
                </button>
              </div>
            </div>
          )}

          {step === 'amount' && withdrawMethod === 'external_wallet' && (
            <div className="bg-white rounded-xl">
              <div className="mb-6">
                <div className="flex items-baseline gap-2">
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={`text-5xl bg-transparent text-gray-900 w-full outline-none ${
                      Number(amount) > usdtBalance ? 'border-b-2 border-red-500' : ''
                    }`}
                    placeholder="0"
                    min="0"
                    step="0.01"
                  />
                  <span className="text-2xl text-gray-500">USDT</span>
                </div>
                <div className="text-sm text-gray-500 mt-2">
                  {translations.available[language]}: {usdtBalance.toFixed(2)} USDT
                </div>
                {Number(amount) > 0 && (
                  <div
                    className={`mt-1 text-sm ${
                      Number(amount) > usdtBalance ? 'text-red-500' : 'text-green-500'
                    }`}
                  >
                    {Number(amount) > usdtBalance
                      ? `${translations.insufficientFunds[language]}. ${translations.missing[language]} ${(
                          Number(amount) - usdtBalance
                        ).toFixed(2)} USDT`
                      : translations.sufficientFunds[language]}
                  </div>
                )}
              </div>

              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {translations.selectNetwork[language]}
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setNetwork('TRC-20')}
                    className={`px-3 py-2 rounded-full flex items-center gap-2 ${
                      network === 'TRC-20'
                        ? 'bg-red-100 text-red-700 border border-red-300'
                        : 'bg-gray-100 text-gray-600 border border-gray-200'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-red-500"></span>
                    <span>TRC-20</span>
                  </button>
                  <button
                    onClick={() => setNetwork('BEP-20')}
                    className={`px-3 py-2 rounded-full flex items-center gap-2 ${
                      network === 'BEP-20'
                        ? 'bg-yellow-100 text-yellow-700 border border-yellow-300'
                        : 'bg-gray-100 text-gray-600 border border-gray-200'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-yellow-500"></span>
                    <span>BEP-20</span>
                  </button>
                  <button
                    onClick={() => setNetwork('TON')}
                    className={`px-3 py-2 rounded-full flex items-center gap-2 ${
                      network === 'TON'
                        ? 'bg-blue-100 text-blue-700 border border-blue-300'
                        : 'bg-gray-100 text-gray-600 border border-gray-200'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                    <span>TON</span>
                  </button>
                </div>
              </div>

              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {translations.walletAddress[language]}
                </label>
                <Input
                  type="text"
                  placeholder={getAddressPlaceholder()}
                  value={walletAddress}
                  onChange={(e) => setWalletAddress(e.target.value)}
                  className="bg-white border-0 border-b border-gray-300 text-gray-900 font-mono rounded-none shadow-none px-0"
                />
              </div>

              <div className="mt-6">
                <div className="p-4 rounded-lg bg-gray-50 mb-4">
                  <div className="text-sm text-gray-500">{translations.withdrawMethod[language]}</div>
                  <div className="flex items-center gap-2 mt-2">
                    <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                      <QrCode className="w-5 h-5 text-gray-700" />
                    </div>
                    <div className="text-gray-900">{translations.externalWallet[language]}</div>
                  </div>
                </div>

                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting || !canSubmit() || Number(amount) > usdtBalance}
                  className="w-full py-4 bg-blue-500 text-white rounded-xl font-medium hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? translations.processing[language] : translations.withdrawFunds[language]}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// Функция для получения плейсхолдера в зависимости от выбранной сети и языка
function getNetworkAddressPlaceholder(language: 'ru' | 'en' = 'en', network?: CryptoNetwork): string {
  switch (network) {
    case 'TRC-20':
      return translations.yourTrc20Address[language];
    case 'BEP-20':
      return language === 'ru' ? 'Ваш BEP-20 адрес' : 'Your BEP-20 address';
    case 'TON':
      return language === 'ru' ? 'Ваш TON адрес' : 'Your TON address';
    default:
      return language === 'ru' ? 'Ваш криптовалютный адрес' : 'Your cryptocurrency address';
  }
}