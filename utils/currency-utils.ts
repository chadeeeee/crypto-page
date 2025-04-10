import Image from 'next/image' // Needed if icons are used directly here

// --- Types ---
export type CurrencySymbol =
  | 'RUB' | 'KZT' | 'BYN'
  | 'USDT' | 'USDC' // Stablecoins
  | 'BTC' | 'ETH' | 'TON' | 'BNB' | 'SOL' | 'DOGE' | 'ADA' | 'TRX'
  | 'DOT' | 'LINK' | 'LTC' | 'UNI' | 'ETC' | 'APT' | 'FIL' | 'RENDER'
  | 'ATOM' | 'OP' | 'GRT' | 'AAVE' | 'NOT'; // Cryptos

export type CurrencyInfo = {
  symbol: CurrencySymbol;
  name: string;
  icon: string | null; // URL or null for symbol display
  decimals: number; // Number of decimal places for display/formatting
  bgColor?: string; // Optional background color for icon container
};

// Structure for storing user balances for multiple currencies
export type ExchangeBalances = {
  [key in CurrencySymbol]?: number; // Balance for each known currency (optional)
} & {
  [key: string]: number | undefined; // Allow other potential string keys if API returns extra data
}

// --- Available Currencies Definition ---
export const availableCurrencies: CurrencyInfo[] = [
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
export const findCurrency = (symbol?: CurrencySymbol | string): CurrencyInfo | undefined =>
  availableCurrencies.find(c => c.symbol === symbol);

// Format currency amount based on symbol and its defined decimals
export const formatCurrency = (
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
export const formatBalanceDisplay = (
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

// Helper for display symbols (₽, ₸, Br) in multiple places
export const getDisplaySymbol = (symbol: CurrencySymbol | string | undefined): string => {
    if (!symbol) return '';
    if (symbol === 'RUB') return '₽';
    if (symbol === 'KZT') return '₸';
    if (symbol === 'BYN') return 'Br';
    return symbol;
} 