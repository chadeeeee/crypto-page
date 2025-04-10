'use client'

// Fix lodash TypeScript error
// @ts-ignore
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { ArrowLeft, ArrowUpDown, ChevronDown, X } from 'lucide-react'
import Image from 'next/image'
// @ts-ignore - TypeScript declaration missing
import { debounce } from 'lodash'; // Make sure to install: npm install lodash @types/lodash or yarn add lodash @types/lodash

// --- Types ---

type CurrencySymbol =
  | 'RUB' | 'KZT' | 'BYN'
  | 'USDT' | 'USDC' // Stablecoins
  | 'BTC' | 'ETH' | 'TON' | 'BNB' | 'SOL' | 'DOGE' | 'ADA' | 'TRX'
  | 'DOT' | 'LINK' | 'LTC' | 'UNI' | 'ETC' | 'APT' | 'FIL' | 'RENDER'
  | 'ATOM' | 'OP' | 'GRT' | 'AAVE' | 'NOT'; // Cryptos

type CurrencyInfo = {
  symbol: CurrencySymbol;
  name: string;
  icon: string | null; // URL or null for symbol display
  decimals: number; // Number of decimal places for display/formatting
  bgColor?: string; // Optional background color for icon container
};

// Structure for storing user balances for multiple currencies
type ExchangeBalances = {
  [key in CurrencySymbol]?: number; // Balance for each known currency (optional)
} & {
  [key: string]: number | undefined; // Allow other potential string keys if API returns extra data
}

// --- Props Type --- (Assuming this structure, adjust if needed)
interface ExchangeModalProps {
  isOpen: boolean;
  onClose: () => void;
  fromCurrency?: { symbol: string }; // Optional initial symbols
  toCurrency?: { symbol: string };
  userId: string; // Assuming userId is always passed directly now
}

// --- Translation Placeholder ---
// Replace with your actual translation mechanism if needed
const translations = {
  exchangeTitle: { ru: "Обмен валюты" },
  continue: { ru: "Продолжить" },
};

const availableCurrencies: CurrencyInfo[] = [
  // Fiat
  { symbol: 'RUB', name: 'Российский рубль', icon: null, decimals: 2 },
  { symbol: 'KZT', name: 'Казахстанский тенге', icon: null, decimals: 2 },
  { symbol: 'BYN', name: 'Белорусский рубль', icon: null, decimals: 2 },

  // Stablecoins
  { symbol: 'USDT', name: 'Tether', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/825.png', decimals: 2, bgColor: "bg-white" },
  { symbol: 'USDC', name: 'USD Coin', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/3408.png', decimals: 2, bgColor: "bg-white" },
  // Cryptocurrencies (Ensure icon paths are correct or use null)
  { symbol: 'BTC', name: 'Bitcoin', icon: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png', decimals: 8, bgColor: "bg-white" },
  { symbol: 'ETH', name: 'Ethereum', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1027.png', decimals: 8, bgColor: "bg-white" },
  { symbol: 'TON', name: 'Toncoin', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/11419.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'BNB', name: 'BNB', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1839.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'SOL', name: 'Solana', icon: 'https://assets.coingecko.com/coins/images/4128/standard/solana.png?1718769756', decimals: 6, bgColor: "bg-white" },
  { symbol: 'DOGE', name: 'Dogecoin', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/74.png', decimals: 2, bgColor: "bg-white" },
  { symbol: 'ADA', name: 'Cardano', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/2010.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'TRX', name: 'Tron', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1958.png', decimals: 2, bgColor: "bg-white" },
  { symbol: 'DOT', name: 'Polkadot', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/6636.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'LINK', name: 'Chainlink', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1975.png', decimals: 4, bgColor: "bg-white" },
  { symbol: 'LTC', name: 'Litecoin', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/2.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'UNI', name: 'Uniswap', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/7083.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'ETC', name: 'Ethereum Classic', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/1321.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'APT', name: 'Aptos', icon: 'https://assets.coingecko.com/coins/images/26455/standard/aptos_round.png?1696525528', decimals: 6, bgColor: "bg-white" },
  { symbol: 'FIL', name: 'Filecoin', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/2280.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'RENDER', name: 'Render', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/5690.png', decimals: 4, bgColor: "bg-white" },
  { symbol: 'ATOM', name: 'Cosmos', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/3794.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'OP', name: 'Optimism', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/11840.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'GRT', name: 'The Graph', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/6719.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'AAVE', name: 'Aave', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/7278.png', decimals: 6, bgColor: "bg-white" },
  { symbol: 'NOT', name: 'Notcoin', icon: 'https://s2.coinmarketcap.com/static/img/coins/64x64/28850.png', decimals: 4, bgColor: "bg-white" }, // Review decimals for NOT
];

// --- Helper Functions ---

// Find currency details by symbol
const findCurrency = (symbol?: CurrencySymbol | string): CurrencyInfo | undefined =>
  availableCurrencies.find(c => c.symbol === symbol);

// Format currency amount based on symbol and its defined decimals
const formatCurrency = (
    amount: number | string | undefined | null,
    symbol: CurrencySymbol | string | undefined,
    options: Intl.NumberFormatOptions = {}, // Allow custom options
    locale: string = 'en-US' // Default locale
): string => {
    if (amount === undefined || amount === null || amount === '') return '0';
    const num = Number(amount);
    if (isNaN(num)) return '0';

    const currencyInfo = findCurrency(symbol);
    const defaultDecimals = currencyInfo?.decimals ?? 2;

    const formatOptions: Intl.NumberFormatOptions = {
        minimumFractionDigits: defaultDecimals,
        maximumFractionDigits: defaultDecimals,
        ...options, // Merge custom options
    };

    // For display purposes, ensure consistency (use period for decimals)
    // For actual calculations, always use the number. For final display, format appropriately.
    return new Intl.NumberFormat(locale, formatOptions).format(num);
};

// Format balance specifically for display in lists/available amount
const formatBalanceDisplay = (
    balance: number | undefined,
    symbol: CurrencySymbol | string | undefined // Changed type to allow string
): string => {
    const currencyInfo = findCurrency(symbol);
    let decimals = currencyInfo?.decimals ?? 2;

    // Show 0 decimals for *all* fiat balances in the "Available" display
    if (symbol === 'RUB' || symbol === 'KZT' || symbol === 'BYN') { 
        decimals = 0;
    }

    // Use 'ru-RU' locale here for user-friendly formatting (comma decimal separator)
    return formatCurrency(balance, symbol, {
        minimumFractionDigits: 0, // Show at least 0
        maximumFractionDigits: decimals, // Use determined decimals
        // Use ru-RU locale specifically for display to get comma separators etc. if desired
    }, 'ru-RU'); // Explicitly pass locale
};


// --- Helper Components ---

// Loading Animation Overlay
const LoadingAnimation = ({ text }: { text: string }) => (
    <div className="fixed inset-0 bg-white z-[60] flex flex-col items-center justify-center">
      <div className="w-10 h-10 border-4 border-gray-200 border-t-blue-500 rounded-full animate-spin mb-4"></div>
      <p className="text-gray-600 text-lg">{text}</p>
    </div>
);

// Helper for display symbols (₽, ₸, Br) in multiple places
const getDisplaySymbol = (symbol: CurrencySymbol | string | undefined): string => {
    if (!symbol) return '';
    if (symbol === 'RUB') return '₽';
    if (symbol === 'KZT') return '₸';
    if (symbol === 'BYN') return 'Br';
    return symbol;
}

// Currency Selection Modal (No Search)
const CurrencySelectionModal = ({
    isOpen,
    onClose,
    onSelect,
    balances,
    excludeSymbol,
}: {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (currency: CurrencyInfo) => void;
    balances: ExchangeBalances;
    excludeSymbol?: CurrencySymbol | string; // Allow string
}) => {
    if (!isOpen) return null;

    const displayCurrencies = availableCurrencies.filter(currency =>
        currency.symbol !== excludeSymbol
    );

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-[70] flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white rounded-xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-gray-200">
                    <h3 className="text-lg font-medium text-gray-900">Выберите валюту</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                {/* List */}
                <div className="flex-1 overflow-y-auto p-2">
                    {displayCurrencies.length > 0 ? (
                        displayCurrencies.map(currency => (
                            <button
                                key={currency.symbol}
                                onClick={() => onSelect(currency)}
                                className="flex items-center w-full p-3 hover:bg-gray-100 rounded-lg text-left transition-colors"
                            >
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${currency.bgColor || 'bg-gray-100'} mr-3 shadow-sm flex-shrink-0`}>
                                    {currency.icon ? (
                                        <Image src={currency.icon} alt={currency.name} width={20} height={20} className="object-contain rounded-full" />
                                    ) : (
                                         <span className={`font-semibold text-sm ${currency.symbol === 'RUB' || currency.symbol === 'KZT' || currency.symbol === 'BYN' ? 'text-green-600' : 'text-blue-600'}`}>
                                            {getDisplaySymbol(currency.symbol)}
                                        </span>
                                    )}
                                </div>
                                <div className="flex-1">
                                    <div className="font-medium text-gray-900">{currency.symbol}</div>
                                    <div className="text-sm text-gray-500">{currency.name}</div>
                                </div>
                                <div className="text-right text-sm text-gray-600">
                                    {/* Format balance appropriately for list display */}
                                    {formatBalanceDisplay(balances[currency.symbol], currency.symbol)}
                                </div>
                            </button>
                        ))
                    ) : (
                        <p className="text-center text-gray-500 py-4">Нет доступных валют</p>
                    )}
                </div>
            </div>
        </div>
    );
};

// --- Main Component: ExchangeModal ---
export function ExchangeModal({
  isOpen,
  onClose,
  fromCurrency: initialFromProp,
  toCurrency: initialToProp,
  userId,
}: ExchangeModalProps) {

    if (!isOpen) return null;
  
    return (
      <div className="fixed inset-0 bg-black z-[60] flex flex-col items-center justify-center">
        {/* <div className="bg-red-100 text-red-700 p-6 rounded-lg max-w-md w-full text-center"> */}
          {/* <h2 className="text-2xl font-bold mb-4">Ошибка</h2> */}
          <p className="text-lg text-white">405 | Method Not Allowed</p>
          {/* <button 
            onClick={onClose}
            className="mt-4 px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
          >
            Закрыть
          </button> */}
        {/* </div> */}
      </div>
    );
}