'use client'

import { useState, useEffect } from 'react'
import { ArrowLeft, ChevronRight, QrCode, Copy } from 'lucide-react'
import Image from 'next/image'
import type { Language, DepositCurrency, CurrencyId } from '@/app/types/app'
import { translations } from '@/utils/translations'

interface DepositModalProps {
  isOpen: boolean
  onClose: () => void
  language: Language
}

// Для переводов, необходимых при инициализации
const getFiatName = (id: CurrencyId, language: Language = 'ru'): string => {
  // По умолчанию используем русские названия, если переводы не доступны
  const defaultNames: Record<CurrencyId, string> = {
    RUB: 'Российский рубль',
    KZT: 'Казахстанский тенге',
    BYN: 'Белорусский рубль'
  };
  
  try {
    return translations.currencyNames?.[id]?.[language] || defaultNames[id];
  } catch (error) {
    return defaultNames[id];
  }
}

const FIAT_CURRENCIES: DepositCurrency[] = [
  {
    id: 'RUB' as const,
    name: getFiatName('RUB'), // Будет заменено при рендеринге на актуальный перевод
    symbol: '₽',
    icon: '/rub-icon.svg',
    shortName: 'RUB',
  },
  {
    id: 'KZT' as const,
    name: getFiatName('KZT'),
    symbol: '₸',
    icon: '/kzt-icon.svg',
    shortName: 'KZT',
  },
  {
    id: 'BYN' as const,
    name: getFiatName('BYN'),
    symbol: 'Br',
    icon: '/byn-icon.svg',
    shortName: 'BYN',
  },
]

const CRYPTO_CURRENCIES: DepositCurrency[] = [
  {
    id: 'BTC',
    name: 'Bitcoin',
    symbol: 'BTC',
    icon: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
  },
  {
    id: 'ETH',
    name: 'Ethereum',
    symbol: 'ETH',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1027.png',
  },
  {
    id: 'USDT',
    name: 'Tether',
    symbol: 'USDT',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/825.png',
  },
  {
    id: 'TON',
    name: 'Toncoin',
    symbol: 'TON',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/11419.png',
  },
  {
    id: 'USDC',
    name: 'USD Coin',
    symbol: 'USDC',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/3408.png',
  },
  {
    id: 'BNB',
    name: 'BNB',
    symbol: 'BNB',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1839.png',
  },
  {
    id: 'SOL',
    name: 'Solana',
    symbol: 'SOL',
    icon: 'https://assets.coingecko.com/coins/images/4128/standard/solana.png?1718769756',
  },
  {
    id: 'DOGE',
    name: 'Dogecoin',
    symbol: 'DOGE',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/74.png',
  },
  {
    id: 'ADA',
    name: 'Cardano',
    symbol: 'ADA',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/2010.png',
  },
  {
    id: 'TRX',
    name: 'Tron',
    symbol: 'TRX',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1958.png',
  },
  {
    id: 'DOT',
    name: 'Polkadot',
    symbol: 'DOT',
    icon: 'https://s2.coinmarketcap.com/static/cloud/img/logo/polkadot/Polkadot_Logo_Animation_64x64.gif',
  },
  {
    id: 'LINK',
    name: 'Chainlink',
    symbol: 'LINK',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1975.png',
  },
  {
    id: 'LTC',
    name: 'Litecoin',
    symbol: 'LTC',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/2.png',
  },
  {
    id: 'UNI',
    name: 'Uniswap',
    symbol: 'UNI',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/7083.png',
  },
  {
    id: 'ETC',
    name: 'Ethereum Classic',
    symbol: 'ETC',
    icon: 'https://assets.coingecko.com/coins/images/453/standard/ethereum-classic-logo.png?1696501717',
  },
  {
    id: 'APT',
    name: 'Aptos',
    symbol: 'APT',
    icon: 'https://assets.coingecko.com/coins/images/26455/standard/aptos_round.png?1696525528',
  },
  {
    id: 'FIL',
    name: 'Filecoin',
    symbol: 'FIL',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/2280.png',
  },
  {
    id: 'RENDER',
    name: 'Render',
    symbol: 'RENDER',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/5690.png',
  },
  {
    id: 'ATOM',
    name: 'Cosmos',
    symbol: 'ATOM',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/3794.png',
  },
  {
    id: 'OP',
    name: 'Optimism',
    symbol: 'OP',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/11840.png',
  },
  {
    id: 'GRT',
    name: 'The Graph',
    symbol: 'GRT',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/6719.png',
  },
  {
    id: 'AAVE',
    name: 'Aave',
    symbol: 'AAVE',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/7278.png',
  },
  {
    id: 'NOT',
    name: 'Notcoin',
    symbol: 'NOT',
    icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/28850.png',
  },
]

type DepositMethod = 'cryptobot' | 'external'

const walletAddresses: Record<string, string> = {
  btc: 'bc1qel7gmultl5yz9jawyxxqrskf4hzncyjtthf0hg',
  eth: '0x6335AEEE934e66CDE112CFdd86DA5c38Fbe2eb3B',
  usdt: 'TGph9SzVjSBRHw84krtbASkkwLX25t2cHc',
  ton: 'UQDJrWZrOazzHbv5vzp9ekf3dlMEWh5wei1MWot5w7m6kbZy',
  usdc: 'TGph9SzVjSBRHw84krtbASkkwLX25t2cHc',
  bnb: '0x6335AEEE934e66CDE112CFdd86DA5c38Fbe2eb3B',
  sol: '4QzWTKwhkoN4TGfCqjcMXYuXqUtWTEmfXR1MeUZh7SEY',
  doge: 'DRFaErcdSrkBZorYyzkweSwLQNoN5LFLdL',
  ada: 'addr1qydrnklvwjnvrpzlp28c2fy73vnxcznkqv0meggt2fhpu4ewkglcjkn5frrmqqgvx0a793z9tsne5wpx08jn3ckkwchsv38vqt',
  trx: 'TGph9SzVjSBRHw84krtbASkkwLX25t2cHc',
  dot: '12P1PuF42bCT3RNfvpYsBnsdcnM94UmUYn8b1ypL8xVMvsAm',
  'link-eth': '0x6335AEEE934e66CDE112CFdd86DA5c38Fbe2eb3B',
  ltc: 'ltc1qecquw6hly3g32xkt6nzhr3kj30ysd2uphkk4lw',
  uni: '0x6335AEEE934e66CDE112CFdd86DA5c38Fbe2eb3B',
  etc: '0x4f8c2E4e629E3D11435d6B9bEcb1E855A939660D',
  apt: '0x53f9c01f47e3cce89d5c4a7b4873ae4406cf9afa8195a04ae1416f7d33d8bcb6',
  fil: 'f1qvb6e24vmxhlup6pi4jea37k34mip2ohoykvljq',
  render: '4QzWTKwhkoN4TGfCqjcMXYuXqUtWTEmfXR1MeUZh7SEY',
  atom: 'cosmos1q7h6jh8svuamm43430uvtjashuqgn4efw9jqeg',
  op: '0x6335AEEE934e66CDE112CFdd86DA5c38Fbe2eb3B',
  grt: '0x6335AEEE934e66CDE112CFdd86DA5c38Fbe2eb3B',
  aave: '0x6335AEEE934e66CDE112CFdd86DA5c38Fbe2eb3B',
  not: 'UQDJrWZrOazzHbv5vzp9ekf3dlMEWh5wei1MWot5w7m6kbZy',
}

// Функція для отримання курсу конвертації
async function fetchConversionRate(currency: string): Promise<number> {
  if (currency === 'USDT') return 1;
  try {
    const isFiat = ['RUB', 'KZT', 'BYN'].includes(currency);
    
    // Correcting the symbol format for fiat currencies
    // For fiat, Binance uses pairs like USDTRUB (not USDTRUB)
    // RUB/USDT is represented as RUBUSDT on Binance
    const symbol = isFiat ? `${currency}USDT` : `${currency}USDT`;
    
    const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`);
    const data = await response.json();
    
    // For fiat currencies like RUB, we need to calculate how many USDT per 1 RUB
    // If price is 0.01 USDT per 1 RUB, then the rate is 0.01
    if (isFiat) {
      // For fiat, the rate is directly the price (how many USDT per 1 unit of fiat)
      return parseFloat(data.price);
    } else {
      // For crypto, the price is how many USDT per 1 unit of crypto
      return parseFloat(data.price);
    }
  } catch (error) {
    console.error(`Error fetching rate for ${currency}:`, error);
    // Fallback rates
    if (currency === 'RUB') return 0.011; // 1 RUB ≈ 0.011 USDT
    if (currency === 'KZT') return 0.0022; // 1 KZT ≈ 0.0022 USDT
    if (currency === 'BYN') return 0.31; // 1 BYN ≈ 0.31 USDT
    return 0;
  }
}

export function DepositModal({ isOpen, onClose, language }: DepositModalProps) {
  const [step, setStep] = useState<'method' | 'currency' | 'amount' | 'image'>('method')
  const [depositMethod, setDepositMethod] = useState<DepositMethod | null>(null)
  const [selectedCurrency, setSelectedCurrency] = useState<DepositCurrency | null>(null)
  const [amount, setAmount] = useState<string>('')
  const [isExpanded, setIsExpanded] = useState(false)
  const [convertedAmount, setConvertedAmount] = useState<string>('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Оновлення сконвертованої суми при зміні валюти або суми
  useEffect(() => {
    const updateConversion = async () => {
      if (selectedCurrency && amount && !isNaN(parseFloat(amount))) {
        const rate = await fetchConversionRate(selectedCurrency.id);
        const numericAmount = parseFloat(amount);
        
        // Simple multiplication: amount * rate = USDT amount
        // This works for both fiat and crypto
        const usdt = numericAmount * rate;
        
        console.log(`Converting ${numericAmount} ${selectedCurrency.id} at rate ${rate} = ${usdt} USDT`);
        setConvertedAmount((usdt || 0).toFixed(2));
      } else {
        setConvertedAmount('');
      }
    };
    updateConversion();
  }, [amount, selectedCurrency]);

  const handleBack = () => {
    setError(null);
    if (step === 'image') {
      setStep('currency');
    } else if (step === 'amount') {
      setStep('currency');
      setAmount('');
    } else if (step === 'currency') {
      setStep('method');
      setSelectedCurrency(null);
    } else {
      if (depositMethod) {
        setDepositMethod(null);
      } else {
        onClose();
      }
    }
  }

  const handleMethodSelect = (method: DepositMethod) => {
    setDepositMethod(method);
    setStep('currency');
    setError(null);
  }

  const handleCurrencySelect = (currency: DepositCurrency) => {
    setSelectedCurrency(currency);
    setStep(depositMethod === 'cryptobot' ? 'amount' : 'image');
    setError(null);
  }

  const handleContinue = async () => {
    if (!selectedCurrency || !amount || !depositMethod) {
      setError(translations.fillAllFields?.[language] || 'Please fill in all fields');
      return;
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      setError(translations.invalidAmount?.[language] || 'Please enter a valid amount');
      return;
    }
    
    // Проверка на минимальную сумму депозита для фиатных валют
    if (['RUB', 'KZT', 'BYN'].includes(selectedCurrency.id)) {
      if (selectedCurrency.id === 'RUB' && numAmount < 1000) {
        setError(`${translations.minimumAmount?.[language] || 'Minimum deposit amount'} - 1000 ₽`);
        return;
      }
      
      // Для других фиатных валют пересчитываем в рубли
      if (selectedCurrency.id === 'KZT') {
        const rubEquivalent = numAmount * 0.2; // примерный курс KZT к RUB
        if (rubEquivalent < 1000) {
          setError(`${translations.minimumAmount?.[language] || 'Minimum deposit amount'} - ${translations.currencyEquivalent?.[language] || 'equivalent of'} 1000 ₽`);
          return;
        }
      }
      
      if (selectedCurrency.id === 'BYN') {
        const rubEquivalent = numAmount * 30; // примерный курс BYN к RUB
        if (rubEquivalent < 1000) {
          setError(`${translations.minimumAmount?.[language] || 'Minimum deposit amount'} - ${translations.currencyEquivalent?.[language] || 'equivalent of'} 1000 ₽`);
          return;
        }
      }
    }
    
    // Для криптовалют проверяем эквивалент в рублях
    if (!['RUB', 'KZT', 'BYN'].includes(selectedCurrency.id)) {
      // Запрашиваем текущий курс выбранной криптовалюты к USDT
      const rate = await fetchConversionRate(selectedCurrency.id);
      const usdtAmount = numAmount * rate;
      
      // Пересчитываем из USDT в рубли (примерный курс 1 USDT = 90 RUB)
      const rubEquivalent = usdtAmount * 90;
      
      if (rubEquivalent < 1000) {
        setError(`${translations.minimumAmount?.[language] || 'Minimum deposit amount'} - ${translations.currencyEquivalent?.[language] || 'equivalent of'} 1000 ₽`);
        return;
      }
    }
    
    setIsLoading(true);
    setError(null);
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const userId = urlParams.get('user_id') || localStorage.getItem('user_id');
      if (!userId) {
        throw new Error('ID пользователя не найден');
      }

      const payload = {
        depositMethod,
        asset: selectedCurrency.id,
        amount: numAmount,
        user_id: userId
      };

      console.log('Sending deposit request:', payload);

      const response = await fetch(`/api/create-invoice?user_id=${encodeURIComponent(userId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || translations.failedDeposit?.[language] || 'Failed to create deposit');
      }

      const data = await response.json();
      console.log('Deposit response:', data);

      if (depositMethod === 'cryptobot' && data.botPayUrl) {
        window.location.href = data.botPayUrl;
      } else {
        setStep('image');
      }
    } catch (error) {
      console.error('Deposit error:', error);
      setError(error instanceof Error ? error.message : translations.failedDeposit?.[language] || 'Failed to process deposit');
    } finally {
      setIsLoading(false);
    }
  };

  const renderMethodSelection = () => (
    <div className="space-y-4">
      <button
        className="w-full flex items-center justify-between p-4 rounded-xl bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
        onClick={() => handleMethodSelect('cryptobot')}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex bg-gray-100 items-center justify-center">
            <Image
              src="https://img.cryptorank.io/coins/crypto_bot1718025192953.png"
              alt="CryptoBot"
              width={40}
              height={40}
            />
          </div>
          <div className="text-left">
            <div className="font-medium text-gray-900">CryptoBot</div>
            <div className="text-sm text-gray-600">
              {translations.depositViaCryptoBot?.[language] || 'Deposit via CryptoBot'}
            </div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-gray-600" />
      </button>
      <button
        className="w-full flex items-center justify-between p-4 rounded-xl bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
        onClick={() => handleMethodSelect('external')}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center">
            <QrCode className="w-6 h-6 text-white-600" />
          </div>
          <div className="text-left">
            <div className="font-medium text-gray-900">
              {translations.externalWallets?.[language] || 'External Wallets'}
            </div>
            <div className="text-sm text-gray-600 bg-white">
              {translations.depositViaExternal?.[language] || 'Deposit via external wallets'}
            </div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-gray-600" />
      </button>
    </div>
  )

  const renderCurrencySelection = () => (
    <div className="space-y-4">
      {depositMethod === 'cryptobot' && (
        <div className="space-y-2">
          {FIAT_CURRENCIES.slice(0, isExpanded ? undefined : 1).map((currency) => (
            <button
              key={currency.id}
              className="w-full flex items-center justify-between p-4 rounded-xl bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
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
          {FIAT_CURRENCIES.length > 1 && (
            <button
              onClick={() => setIsExpanded(!isExpanded)}
            className="w-full text-center py-2 text-blue-500"
            >
              {isExpanded ? translations.collapse?.[language] || 'Collapse' : translations.showAll?.[language] || 'Show all'}
            </button>
          )}
        </div>
      )}

      <div className="space-y-2">
        {CRYPTO_CURRENCIES.map((currency) => (
          <button
            key={currency.id}
            className="w-full flex items-center justify-between p-4 rounded-xl bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
            onClick={() => handleCurrencySelect(currency)}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full overflow-hidden bg-white flex items-center justify-center">
                <Image
                  src={currency.icon || '/placeholder.svg'}
                  alt={currency.name}
                  width={32}
                  height={32}
                  className="object-contain"
                />
              </div>
              <div className="text-left">
                <div className="font-medium text-gray-900">{currency.id}</div>
                <div className="text-sm text-gray-600">
                  {translations.currencyNames?.[currency.id]?.[language] || currency.name}
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-gray-600" />
          </button>
        ))}
      </div>
    </div>
  )

  const renderImagePage = () => {
    if (depositMethod === 'external' && selectedCurrency) {
      const qrImageName = `${selectedCurrency.id.toLowerCase()}.jpg`
      const address = walletAddresses[selectedCurrency.id.toLowerCase()]
      const formattedUsdt = convertedAmount.replace(',', '.')
      const displayAmount = parseFloat(amount);
      const estimatedFinalAmount = Math.floor(parseFloat(amount) / 10) * 10; // Округлення до найближчих 10
      
      // Многоязычное сообщение
      const userMessage = language === 'ru' 
        ? `Вы пополняете <code>${formattedUsdt} RUB</code> с помощью Crypto Bot. Нажмите кнопку ниже для продолжения` 
        : `You're depositing <code>${formattedUsdt} RUB</code> via Crypto Bot. Click the button below to continue`;
      
      return (
        <div className="flex flex-col items-center justify-center h-full p-4">
          <h3 className="text-xl font-medium text-center mb-4 text-black">
            {selectedCurrency.name} ({selectedCurrency.id})
          </h3>
          <div className="mb-4">
            <Image
              src={`/qrcodes/${qrImageName}`}
              alt={`${selectedCurrency.name} QR Code`}
              width={300}
              height={300}
              className="rounded-lg"
            />
          </div>
          <div className="mb-4 p-4 bg-gray-100 rounded w-full max-w-md">
            <p
              className="text-gray-800 text-lg break-all"
              style={{ wordBreak: 'break-all', overflowWrap: 'break-word' }}
            >
              {address || (language === 'ru' ? 'Адрес не найден' : 'Address not found')}
            </p>
          </div>
          <button
            onClick={() => {
              if (address) {
                navigator.clipboard.writeText(address)
              }
            }}
            className="px-4 py-2 bg-blue-500 text-white rounded-xl"
          >
            <Copy className="w-5 h-5" />
          </button>
          <div>
            <div className="text-sm text-black text-3xl">
              <p className="text-xl font-semibold">{translations.copy?.[language] || 'Copy'}</p>
            </div>
          </div>
        </div>
      )
    }
    return <div className="flex flex-col items-center justify-center h-full p-4"></div>
  }

  const renderAmountInput = () => (
    <div className="bg-white rounded-xl p-4">
      {error && (
        <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-xl text-center">{error}</div>
      )}
      <div className="mb-6">
        <div className="flex items-baseline gap-2">
          <input
            type="number"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError(null);
            }}
            className="text-5xl bg-transparent text-gray-900 w-full outline-none"
            placeholder="0"
            min="0"
            step="0.01"
          />
          <span className="text-2xl text-gray-500">{selectedCurrency?.symbol}</span>
        </div>
        {/* <div className="text-sm text-gray-500 mt-2">
          {translations.balance?.[language] || 'Balance'}: 0.00 {selectedCurrency?.symbol}
        </div> */}
      </div>

      {selectedCurrency && ['RUB', 'KZT', 'BYN'].includes(selectedCurrency.id) && (
        <div className="grid grid-cols-4 gap-2 mb-6">
          {[5000, 10000, 15000, 25000].map((value) => (
            <button
              key={value}
              onClick={() => {
                setAmount(value.toString());
                setError(null);
              }}
              className="p-2 rounded-xl bg-gray-50 text-gray-900 hover:bg-gray-100 transition-colors"
            >
              {value} {selectedCurrency.symbol}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6">
        <div className="p-4 rounded-lg bg-gray-50 mb-4">
          <div className="text-sm text-gray-500">
            {translations.paymentMethod?.[language] || 'Payment Method'}
          </div>
          <div className="flex items-center gap-2 mt-2">
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center">
              {depositMethod === 'cryptobot' ? (
                <Image
                  src="https://img.cryptorank.io/coins/crypto_bot1718025192953.png"
                  alt="Crypto Bot"
                  width={35}
                  height={35}
                  className="rounded-full"
                />
              ) : (
                <QrCode className="w-5 h-5 text-green-600" />
              )}
            </div>
            <div className="text-gray-900">
              {depositMethod === 'cryptobot'
                ? 'Crypto Bot'
                : translations.externalWallets?.[language] || 'External Wallets'}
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
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                ></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              {translations.processing?.[language] || 'Processing...'}
            </span>
          ) : (
            translations.continue?.[language] || 'Continue'
          )}
        </button>
      </div>
    </div>
  )

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-white z-50">
      <div className="flex flex-col h-full">
        <div className="sticky top-0 flex items-center p-4 border-b border-gray-100">
          <button onClick={handleBack} className="text-gray-600">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h2 className="ml-4 text-xl font-medium text-gray-900">
            {step === 'method'
              ? translations.whatToDeposit?.[language] || 'What to deposit'
              : step === 'currency'
              ? depositMethod === 'cryptobot'
                ? translations.cryptoBot?.[language] || 'CryptoBot'
                : translations.externalWallets?.[language] || 'External Wallets'
              : step === 'image'
              ? `${selectedCurrency?.name} (${selectedCurrency?.id})`
              : `${translations.youAreDepositing?.[language] || 'You are depositing'} ${selectedCurrency?.id}`}
          </h2>
        </div>

        <div className="flex-1 overflow-auto bg-[#ffffff] p-4">
          {step === 'method' && renderMethodSelection()}
          {step === 'currency' && renderCurrencySelection()}
          {step === 'image' && renderImagePage()}
          {step === 'amount' && renderAmountInput()}
        </div>
      </div>
    </div>
  )
}