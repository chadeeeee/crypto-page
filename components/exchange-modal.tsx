'use client'

// Fix lodash TypeScript error
// @ts-ignore
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { ArrowLeft, ArrowUpDown, ChevronDown, X } from 'lucide-react'
import Image from 'next/image'
// @ts-ignore - TypeScript declaration missing
import { debounce } from 'lodash'; // Make sure to install: npm install lodash @types/lodash or yarn add lodash @types/lodash
import { translations } from '@/utils/translations'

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
  language?: 'ru' | 'en'; // Add language prop
}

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

// Используем переводы, но оставляем исходный массив доступных валют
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
    language = 'en',
}: {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (currency: CurrencyInfo) => void;
    balances: ExchangeBalances;
    excludeSymbol?: CurrencySymbol | string; // Allow string
    language?: 'ru' | 'en';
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
                    <h3 className="text-lg font-medium text-gray-900">{translations.selectCurrency[language]}</h3>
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
                        <p className="text-center text-gray-500 py-4">{translations.noCurrenciesAvailable[language]}</p>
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
  language = 'en',
}: ExchangeModalProps) {

    // --- Initial State Setup ---
    const getInitialCurrency = useCallback((prop: any, fallbackSymbol: CurrencySymbol): CurrencyInfo => {
        const symbol = prop?.symbol;
        const found = findCurrency(symbol);
        if (found) return found;
        const fallback = findCurrency(fallbackSymbol);
        if (fallback) return fallback;
        // Absolute fallback if even the default is missing (shouldn't happen)
        return availableCurrencies[0];
    }, []);

    const initialFromInfo = getInitialCurrency(initialFromProp, 'RUB');
    let initialToInfo = getInitialCurrency(initialToProp, 'USDT');

    // Ensure initial From and To are different
    if (initialFromInfo.symbol === initialToInfo.symbol) {
        const fallbackToIndex = availableCurrencies.findIndex(c => c.symbol !== initialFromInfo.symbol);
        initialToInfo = availableCurrencies[fallbackToIndex > -1 ? fallbackToIndex : 1] || availableCurrencies[0];
    }

    // --- State Variables ---
    const [amount, setAmount] = useState<string>('');
    const [debouncedAmount, setDebouncedAmount] = useState<string>('');
    const [from, setFrom] = useState<CurrencyInfo>(initialFromInfo);
    const [to, setTo] = useState<CurrencyInfo>(initialToInfo);
    const [convertedAmount, setConvertedAmount] = useState<string | null>(null);
    const [rateError, setRateError] = useState<string | null>(null);
    const [isRateLoading, setIsRateLoading] = useState<boolean>(false);
    const [balances, setBalances] = useState<ExchangeBalances>({});
    const [isLoading, setIsLoading] = useState<boolean>(true); // For initial data load
    const [isFindingOffer, setIsFindingOffer] = useState<boolean>(false); // Simulation step 1
    const [isExchanging, setIsExchanging] = useState<boolean>(false); // Actual exchange execution
    const [showConfirmation, setShowConfirmation] = useState<boolean>(false);
    const [username, setUsername] = useState<string>('');
    const [selectingFor, setSelectingFor] = useState<'from' | 'to' | null>(null); // Controls currency selector modal
    const [isTradingEnabled, setIsTradingEnabled] = useState<boolean>(true); // Default to true, fetch actual status
    const [minimalExchange, setMinimalExchange] = useState<number | null>(null);
    const [minimalExchangeError, setMinimalExchangeError] = useState<string | null>(null);

    // --- Refs ---
    const isFetchingData = useRef<boolean>(false); // Prevent concurrent initial fetches
    const isFetchingRate = useRef<boolean>(false); // Prevent concurrent rate fetches

    // --- Debounce Handler ---
    const debouncedSetAmountForRate = useCallback(
        debounce((value: string) => {
            setDebouncedAmount(value);
            console.log(`[ExchangeModal] Debounced amount set for rate fetch: ${value}`);
        }, 500), // 500ms delay
    [], // No dependencies needed for the debounce function itself
    );

    // Effect to call the debounced function when amount changes
    useEffect(() => {
        debouncedSetAmountForRate(amount);
        return () => {
            debouncedSetAmountForRate.cancel();
        };
    }, [amount, debouncedSetAmountForRate]);

    // --- Effects ---

    // Fetch initial data (User Balances, Username, Trading Status)
    useEffect(() => {
        if (!isOpen || !userId || isFetchingData.current) return;

        isFetchingData.current = true;
        if (Object.keys(balances).length === 0) {
             setIsLoading(true);
        }

        const fetchData = async () => {
            try {
                console.log('[ExchangeModal] Fetching initial data (balances, username, trading status)...');

                // Fetch All Balances
                const fetchAllBalances = async () => {
                    try {
                         const localUserId = userId || localStorage.getItem('user_id');
                         if (!localUserId) {
                             console.error('[ExchangeModal] No userId available for fetching balances');
                             return;
                         }
                         
                         console.log(`[ExchangeModal] Fetching balances for user ID: ${localUserId} from /api/crypto-balances`);
                         
                         // *** CHANGE ENDPOINT TO /api/crypto-balances ***
                        const response = await fetch(`/api/crypto-balances?user_id=${localUserId}&t=${Date.now()}`, { 
                            cache: 'no-store',
                            headers: { 'Content-Type': 'application/json' }
                        });
                        
                        if (!response.ok) {
                             let errorMsg = `Failed to fetch balances from /crypto-balances (${response.status})`;
                             try { const errorData = await response.json(); errorMsg = errorData.error || errorMsg; } catch(e) { /* Ignore */ }
                             console.error(`[ExchangeModal Backend Error] /crypto-balances failed: ${errorMsg}`);
                             throw new Error(`Не удалось получить балансы: ${errorMsg}`);
                        }
                        const data = await response.json();
                        console.log('[ExchangeModal] DEBUG: Raw response from /crypto-balances:', JSON.stringify(data)); // Log raw response

                        // *** ADJUST PARSING FOR /crypto-balances RESPONSE STRUCTURE ***
                        // Expecting structure like { success: true, rawData: { rub: '75.00', usdt: '1000'... } }
                        if (data.success && data.rawData && typeof data.rawData === 'object') {
                            const rawBalances = data.rawData;
                            const numericBalances: ExchangeBalances = {};
                            let hasChanges = false;
                            const currentBalances = balances; // Capture current state for comparison

                            // Iterate over the keys in rawData (e.g., 'rub', 'usdt')
                            for (const key in rawBalances) {
                                const upperKey = key.toUpperCase(); // Convert key to uppercase symbol (RUB, USDT)
                                
                                // Ensure the uppercase key is a valid CurrencySymbol before processing
                                if (availableCurrencies.some(c => c.symbol === upperKey)) {
                                    const symbol = upperKey as CurrencySymbol;
                                    const newBalance = Number(rawBalances[key]) || 0;
                                    
                                    // Check if balance actually changed
                                    if (currentBalances[symbol] !== newBalance) {
                                        hasChanges = true;
                                    }
                                    numericBalances[symbol] = newBalance;
                                    console.log(`[ExchangeModal] Parsed balance for ${symbol}: ${newBalance} from raw key '${key}'`); // Log parsing
                                } else {
                                     console.warn(`[ExchangeModal] Ignoring unknown currency symbol in rawData: ${key} (parsed as ${upperKey})`);
                                }
                            }

                            // Only update state if balances changed or it's the first load
                            if (hasChanges || Object.keys(currentBalances).length === 0) {
                                console.log('[ExchangeModal] Preparing to set balances state from /crypto-balances:', JSON.stringify(numericBalances)); // Added explicit log
                                setBalances(numericBalances); // Update local balance state
                                console.log('[ExchangeModal] Parsed and set balances state COMPLETE from /crypto-balances.', numericBalances); // Added log after set
                            } else {
                                 console.log('[ExchangeModal] Fetched balances from /crypto-balances same as current state, skipped update.');
                            }
                        } else {
                            console.warn('[ExchangeModal] Fetched data from /crypto-balances missing expected structure (success: true, rawData: object). Response:', data);
                            setBalances({}); // Reset if format is wrong
                        }
                    } catch (error) {
                        console.error('[ExchangeModal] Error during fetchAllBalances from /crypto-balances:', error);
                        setBalances({}); // Reset on error
                    }
                };

                // Fetch Username and Trading Status (**VERIFY YOUR BACKEND API HERE**)
                const fetchUserInfo = async () => {
                    try {
                         const localUserId = userId || localStorage.getItem('user_id');
                         if (!localUserId) {
                             console.error('[ExchangeModal] No userId available for fetching user info');
                             setUsername('');
                             setIsTradingEnabled(false); // Assume disabled if no user ID
                             return;
                         }
                         
                        // *** CHECK THIS API ENDPOINT AND RESPONSE FORMAT ***
                        // Assuming /api/user-info returns { success: true, user: { username: '...', trading_enabled: true/false } }
                        const response = await fetch(`/api/user-info?userId=${localUserId}&t=${Date.now()}`, {
                             cache: 'no-store'
                        });
                         if (!response.ok) {
                             let errorMsg = `Failed to fetch user info (${response.status})`;
                             try { const errorData = await response.json(); errorMsg = errorData.error || errorMsg; } catch (e) { /* Ignore */ }
                             console.error(`[ExchangeModal Backend Error] getUserInfo failed: ${errorMsg}`);
                             // Keep username empty, potentially disable trading on error?
                             setUsername(''); 
                             setIsTradingEnabled(false); // Disable trading if user info fails
                             throw new Error(`Database error`); 
                         }
                        const data = await response.json();
                        if (data.success && data.user) {
                            // Set Username
                            setUsername(data.user.username || '');
                            console.log(`[ExchangeModal] Username fetched: ${data.user.username || '(empty)'}`);
                            
                            // Set Trading Status
                            const tradingStatus = data.user.trading_enabled; // Expecting boolean
                            setIsTradingEnabled(tradingStatus === true); // Explicitly check for true
                            console.log(`[ExchangeModal] Trading enabled status fetched: ${tradingStatus} -> Set to: ${tradingStatus === true}`);
                            
                        } else {
                            console.warn('[ExchangeModal] Could not extract user info from response or user object missing:', data);
                             setUsername('');
                             setIsTradingEnabled(false); // Disable if response format is wrong
                        }
                    } catch (error) {
                        console.error('[ExchangeModal] Error fetching user info:', error);
                        setUsername('');
                        setIsTradingEnabled(false); // Disable on any fetch error
                    }
                };

                await Promise.all([fetchAllBalances(), fetchUserInfo()]);

            } catch (error) {
                console.error("[ExchangeModal] General error during initial data fetch:", error);
            } finally {
                setIsLoading(false);
                isFetchingData.current = false;
            }
        };

        fetchData();

        // Cleanup ref on unmount
        return () => { isFetchingData.current = false; }

    }, [isOpen, userId]); // Re-fetch only if modal opens or user changes


    // Reset form state when modal opens or initial currencies change significantly
    useEffect(() => {
        if (isOpen) {
            console.log('[ExchangeModal] Modal opened/props changed. Resetting form state.');
            // --- Get initial currencies based on props/defaults ---
            const newFrom = getInitialCurrency(initialFromProp, 'RUB');
            let newTo = getInitialCurrency(initialToProp, 'USDT');

            // Ensure they are different after potential prop changes
            if (newFrom.symbol === newTo.symbol) {
                const fallbackToIndex = availableCurrencies.findIndex(c => c.symbol !== newFrom.symbol);
                newTo = availableCurrencies[fallbackToIndex > -1 ? fallbackToIndex : 1] || availableCurrencies[0];
            }

            // --- Update state ONLY IF NEEDED ---
            // Check current state BEFORE setting to avoid unnecessary re-renders/loops
            setFrom(currentFrom => currentFrom.symbol === newFrom.symbol ? currentFrom : newFrom);
            setTo(currentTo => currentTo.symbol === newTo.symbol ? currentTo : newTo);

            // --- Reset interactive elements and results ---
            setAmount('');
            setDebouncedAmount(''); // Reset debounced amount as well
            setConvertedAmount(null);
            setRateError(null);
            setShowConfirmation(false);
            setIsFindingOffer(false);
            setIsExchanging(false);
            setSelectingFor(null);
            isFetchingRate.current = false; // Reset rate fetching flag

            // Don't reset isFetchingData here, let the other effect handle it
            console.log(`[ExchangeModal] Reset state complete. Initial From: ${newFrom.symbol}, Initial To: ${newTo.symbol}`);

        }
    }, [isOpen, initialFromProp?.symbol, initialToProp?.symbol, getInitialCurrency]);
    // ***** REMOVED from.symbol and to.symbol from dependencies *****


    // Calculate conversion using backend rate endpoint based on debounced amount
    useEffect(() => {
        // Skip if amount is invalid, currencies are same, or already fetching
        if (!debouncedAmount || parseFloat(debouncedAmount) <= 0 || !from || !to || from.symbol === to.symbol || isFetchingRate.current) {
            setConvertedAmount(null);
            setRateError(null);
            setIsRateLoading(false); // Ensure loading is off if conditions aren't met
            return;
        }

        const amountNum = parseFloat(debouncedAmount);
        if (isNaN(amountNum)) {
            setConvertedAmount(null);
            setRateError("Неверная сумма");
            setIsRateLoading(false);
            return;
        }
        
        // Проверка на минимальную сумму обмена
        if (from.symbol === 'RUB' && minimalExchange !== null && amountNum < minimalExchange) {
            console.log(`[ExchangeModal] Сумма ${amountNum} RUB меньше минимальной ${minimalExchange} RUB`);
            setConvertedAmount(null);
            setRateError(`${translations.minimumExchangeAmount[language]} - ${minimalExchange} ₽`);
            setIsRateLoading(false);
            return;
        }
        
        // Для других валют конвертируем в RUB перед проверкой
        if (from.symbol !== 'RUB' && minimalExchange !== null) {
            // Для криптовалют используем приблизительный курс к рублю
            let rubEquivalent = 0;
            
            if (from.symbol === 'USDT' || from.symbol === 'USDC') {
                // Приблизительный курс USDT к RUB - около 90 рублей
                rubEquivalent = amountNum * 90;
            } else if (from.symbol === 'BTC') {
                // Приблизительный курс BTC к RUB - около 5 млн рублей
                rubEquivalent = amountNum * 5000000;
            } else if (from.symbol === 'ETH') {
                // Приблизительный курс ETH к RUB - около 300,000 рублей
                rubEquivalent = amountNum * 300000;
            } else {
                // Для остальных криптовалют используем универсальную проверку через USDT
                // Это приблизительный расчет, и он может быть неточным
                const getApproximateRate = (symbol: string) => {
                    if (symbol === 'TON') return 50; // 1 TON ≈ 50 USDT
                    if (symbol === 'BNB') return 500; // 1 BNB ≈ 500 USDT
                    if (symbol === 'SOL') return 150; // 1 SOL ≈ 150 USDT
                    return 10; // Для остальных монет используем примерный курс
                };
                
                const usdtRate = getApproximateRate(from.symbol);
                rubEquivalent = amountNum * usdtRate * 90; // USDT rate * RUB/USDT rate
            }
            
            console.log(`[ExchangeModal] Сумма ${amountNum} ${from.symbol} ${rubEquivalent} RUB. Минимальная сумма: ${minimalExchange} RUB`);
            
            if (rubEquivalent < minimalExchange) {
                setConvertedAmount(null);
                setRateError(`${translations.minimumExchangeAmount[language]} -  ${minimalExchange} ₽`);
                setIsRateLoading(false);
                return;
            }
        }

        const fetchRateAndCalculate = async () => {
            console.log(`[ExchangeModal] Preparing fetch rate: ${amountNum} ${from.symbol} -> ${to.symbol}`);
            setIsRateLoading(true);
            setRateError(null);
            setConvertedAmount(null); // Clear previous result
            isFetchingRate.current = true;

            // Add special case for stablecoin-to-stablecoin conversions
            const isStablecoinPair = ['USDT', 'USDC'].includes(from.symbol) && ['USDT', 'USDC'].includes(to.symbol);
            
            // Add special case for RUB to crypto conversions
            const isRubToCryptoPair = from.symbol === 'RUB' && !['RUB', 'KZT', 'BYN', 'USDT'].includes(to.symbol);
            
            try {
                if (isStablecoinPair) {
                    // For USDT-USDC pairs, use 1:1 conversion with a small fee (0.5%)
                    console.log(`[ExchangeModal] Using direct stablecoin conversion for ${from.symbol}-${to.symbol}`);
                    const fee = 0.005; // 0.5% fee
                    const result = amountNum * (1 - fee);
                    setConvertedAmount(result.toString());
                    console.log(`[ExchangeModal] Direct stablecoin conversion: ${amountNum} -> ${result} (with ${fee*100}% fee)`);
                    
                    // Add a small delay to simulate API call
                    await new Promise(resolve => setTimeout(resolve, 300));
                } else if (from.symbol === 'RUB' && to.symbol === 'USDC') {
                    // Direct conversion for RUB to USDC specifically
                    console.log(`[ExchangeModal] Using direct RUB-to-USDC conversion`);
                    
                    // Hardcoded rate: approximately 90 RUB = 1 USDC
                    const rubToUsdcRate = 90;
                    const fee = 0.01; // 1% fee
                    const result = (amountNum / rubToUsdcRate) * (1 - fee);
                    
                    setConvertedAmount(result.toString());
                    console.log(`[ExchangeModal] Direct RUB-to-USDC conversion: ${amountNum} RUB → ${result} USDC (rate: ${rubToUsdcRate}, fee: ${fee*100}%)`);
                    
                    // Add a small delay to simulate API call
                    await new Promise(resolve => setTimeout(resolve, 300));
                } else if (isRubToCryptoPair) {
                    // For RUB to crypto pairs, calculate via USDT as an intermediate step
                    console.log(`[ExchangeModal] Using RUB-to-crypto fallback calculation for ${from.symbol}-${to.symbol}`);
                    
                    // First, try to fetch RUB to USDT rate
                    const rubToUsdtUrl = `/api/exchange/rate?from=RUB&to=USDT&amount=${amountNum}&t=${Date.now()}`;
                    console.log(`[ExchangeModal] Fetching intermediate rate from: ${rubToUsdtUrl}`);
                    const rubToUsdtResponse = await fetch(rubToUsdtUrl, { cache: 'no-store' });
                    
                    if (!rubToUsdtResponse.ok) {
                        // If even RUB to USDT fails, use a hardcoded fallback rate
                        // (approximately 90 RUB = 1 USDT as of mid-2023, adjust as needed)
                        console.log(`[ExchangeModal] RUB-USDT API failed, using hardcoded rates`);
                        
                        // Mapping of crypto to approximate USDT values (as of mid-2023)
                        // These rates should be updated regularly in a production app
                        const cryptoToUsdtRates: {[key: string]: number} = {
                            'BTC': 65000,    // 1 BTC ≈ 65000 USDT
                            'ETH': 3500,     // 1 ETH ≈ 3500 USDT
                            'TON': 5,        // 1 TON ≈ 5 USDT
                            'BNB': 550,      // 1 BNB ≈ 550 USDT
                            'USDC': 1,      // 1 USDC ≈ 1 USDT
                            'SOL': 140,      // 1 SOL ≈ 140 USDT
                            'DOGE': 0.16,    // 1 DOGE ≈ 0.16 USDT
                            'ADA': 0.45,     // 1 ADA ≈ 0.45 USDT
                            'TRX': 0.12,     // 1 TRX ≈ 0.12 USDT
                            'DOT': 7,        // 1 DOT ≈ 7 USDT
                            'LINK': 15,      // 1 LINK ≈ 15 USDT
                            'LTC': 80,       // 1 LTC ≈ 80 USDT
                            'UNI': 10,       // 1 UNI ≈ 10 USDT
                            'ETC': 25,       // 1 ETC ≈ 25 USDT
                            'APT': 8,        // 1 APT ≈ 8 USDT
                            'FIL': 5,        // 1 FIL ≈ 5 USDT
                            'RENDER': 7,     // 1 RENDER ≈ 7 USDT
                            'ATOM': 9,       // 1 ATOM ≈ 9 USDT
                            'OP': 3,         // 1 OP ≈ 3 USDT
                            'GRT': 0.17,     // 1 GRT ≈ 0.17 USDT
                            'AAVE': 100,     // 1 AAVE ≈ 100 USDT
                            'NOT': 0.01,     // 1 NOT ≈ 0.01 USDT
                        };
                        
                        const rubToUsdtRate = 90;  // 90 RUB ≈ 1 USDT
                        const cryptoRate = cryptoToUsdtRates[to.symbol] || 1;
                        
                        // Calculate: RUB → USDT → Crypto
                        const usdtAmount = amountNum / rubToUsdtRate;
                        const cryptoAmount = usdtAmount / cryptoRate;
                        
                        // Apply a fee (2% as example)
                        const fee = 0.02;
                        const result = cryptoAmount * (1 - fee);
                        
                        setConvertedAmount(result.toString());
                        console.log(`[ExchangeModal] Fallback calculation: ${amountNum} RUB → ${usdtAmount} USDT → ${result} ${to.symbol} (with ${fee*100}% fee)`);
                        
                        // Add a small delay to simulate API call
                        await new Promise(resolve => setTimeout(resolve, 500));
                    } else {
                        // If RUB to USDT succeeds, try USDT to target crypto
                        const rubToUsdtData = await rubToUsdtResponse.json();
                        
                        if (rubToUsdtData.success && typeof rubToUsdtData.convertedAmount !== 'undefined') {
                            const usdtAmount = parseFloat(rubToUsdtData.convertedAmount);
                            
                            // Now fetch USDT to target crypto
                            const usdtToCryptoUrl = `/api/exchange/rate?from=USDT&to=${to.symbol}&amount=${usdtAmount}&t=${Date.now()}`;
                            console.log(`[ExchangeModal] Fetching second step rate from: ${usdtToCryptoUrl}`);
                            const usdtToCryptoResponse = await fetch(usdtToCryptoUrl, { cache: 'no-store' });
                            
                            if (!usdtToCryptoResponse.ok) {
                                // Handle the second step failure with local conversion logic
                                console.log(`[ExchangeModal] Second step API (USDT→${to.symbol}) failed, using fallback rates`);
                                
                                // Special simple 1:1 conversion for stablecoins (USDT→USDC)
                                if (to.symbol === 'USDC') {
                                    // 1:1 conversion with a small fee for stablecoins
                                    const fee = 0.005; // 0.5% fee
                                    const result = usdtAmount * (1 - fee);
                                    setConvertedAmount(result.toString());
                                    console.log(`[ExchangeModal] Direct stablecoin fallback: ${usdtAmount} USDT → ${result} USDC (with ${fee*100}% fee)`);
                                } else {
                                    // Use fallback crypto rates as defined before
                                    const cryptoToUsdtRates: {[key: string]: number} = {
                                        'BTC': 65000,    // 1 BTC ≈ 65000 USDT
                                        'ETH': 3500,     // 1 ETH ≈ 3500 USDT
                                        'TON': 5,        // 1 TON ≈ 5 USDT
                                        'BNB': 550,      // 1 BNB ≈ 550 USDT
                                        'USDC': 1,      // 1 USDC ≈ 1 USDT
                                        'SOL': 140,      // 1 SOL ≈ 140 USDT
                                        'DOGE': 0.16,    // 1 DOGE ≈ 0.16 USDT
                                        'ADA': 0.45,     // 1 ADA ≈ 0.45 USDT
                                        'TRX': 0.12,     // 1 TRX ≈ 0.12 USDT
                                        'DOT': 7,        // 1 DOT ≈ 7 USDT
                                        'LINK': 15,      // 1 LINK ≈ 15 USDT
                                        'LTC': 80,       // 1 LTC ≈ 80 USDT
                                        'UNI': 10,       // 1 UNI ≈ 10 USDT
                                        'ETC': 25,       // 1 ETC ≈ 25 USDT
                                        'APT': 8,        // 1 APT ≈ 8 USDT
                                        'FIL': 5,        // 1 FIL ≈ 5 USDT
                                        'RENDER': 7,     // 1 RENDER ≈ 7 USDT
                                        'ATOM': 9,       // 1 ATOM ≈ 9 USDT
                                        'OP': 3,         // 1 OP ≈ 3 USDT
                                        'GRT': 0.17,     // 1 GRT ≈ 0.17 USDT
                                        'AAVE': 100,     // 1 AAVE ≈ 100 USDT
                                        'NOT': 0.01,     // 1 NOT ≈ 0.01 USDT
                                    };
                                    
                                    const cryptoRate = cryptoToUsdtRates[to.symbol] || 1;
                                    
                                    // Calculate final amount with fee
                                    const fee = 0.02; // 2% fee
                                    const result = (usdtAmount / cryptoRate) * (1 - fee);
                                    
                                    setConvertedAmount(result.toString());
                                    console.log(`[ExchangeModal] Fallback second-step: ${usdtAmount} USDT → ${result} ${to.symbol} (rate: ${cryptoRate}, fee: ${fee*100}%)`);
                                }
                                
                                // Add a small delay to simulate API call
                                await new Promise(resolve => setTimeout(resolve, 300));
                            }
                            else {
                                const usdtToCryptoData = await usdtToCryptoResponse.json();
                                
                                if (usdtToCryptoData.success && typeof usdtToCryptoData.convertedAmount !== 'undefined') {
                                    const result = parseFloat(usdtToCryptoData.convertedAmount);
                                    if (!isNaN(result)) {
                                        setConvertedAmount(result.toString());
                                        console.log(`[ExchangeModal] Two-step conversion complete: ${amountNum} RUB → ${usdtAmount} USDT → ${result} ${to.symbol}`);
                                    } else {
                                        throw new Error('Неверный формат суммы от API (шаг 2)');
                                    }
                                } else {
                                    throw new Error(usdtToCryptoData.error || 'Ошибка API при втором шаге конвертации');
                                }
                            }
                        } else {
                            throw new Error(rubToUsdtData.error || 'Ошибка API при первом шаге конвертации');
                        }
                    }
                } else {
                    // Normal API call for other currency pairs
                    const apiUrl = `/api/exchange/rate?from=${from.symbol}&to=${to.symbol}&amount=${amountNum}&t=${Date.now()}`;
                    console.log(`[ExchangeModal] Fetching rate from: ${apiUrl}`);
                    const response = await fetch(apiUrl, { cache: 'no-store' }); // Ensure no caching for rates

                    if (!response.ok) {
                        // Attempt to read error body for better debugging
                        let errorMsg = `Ошибка получения курса (${response.status})`;
                        try {
                            const errorData = await response.json();
                            errorMsg = errorData.error || errorMsg;
                            console.error('[ExchangeModal] Rate API error response body (JSON):', errorData);
                        } catch (e) {
                            try {
                               const textError = await response.text();
                               console.error('[ExchangeModal] Rate API error response body (Text):', textError);
                               errorMsg = `${errorMsg}: ${textError.substring(0, 100)}`; // Add snippet
                            } catch (readErr) { /* Ignore if reading text fails too */ }
                        }
                        throw new Error(errorMsg);
                    }

                    const data = await response.json();
                    console.log("[ExchangeModal] Rate API success response:", data);

                    if (data.success && typeof data.convertedAmount !== 'undefined') {
                        const result = parseFloat(data.convertedAmount);
                        if (!isNaN(result)) {
                            setConvertedAmount(result.toString());
                            console.log(`[ExchangeModal] Received and set converted amount: ${result}`);
                        } else {
                            console.error("[ExchangeModal] Invalid convertedAmount format from API:", data.convertedAmount);
                            throw new Error('Неверный формат суммы от API');
                        }
                    } else {
                        throw new Error(data.error || 'Ошибка API при расчете курса');
                    }
                }

            } catch (error: any) {
                console.error('[ExchangeModal] Error during rate fetch or processing:', error);
                setConvertedAmount(null);
                setRateError(error?.message || 'Не удалось получить курс');
            } finally {
                setIsRateLoading(false);
                isFetchingRate.current = false;
            }
        };

        fetchRateAndCalculate();

        // Cleanup ref on unmount or before next fetch
        return () => { isFetchingRate.current = false; }

    }, [debouncedAmount, from, to]); // Dependencies: amount (debounced), from/to currencies

    // Проверка на минимальную сумму обмена
    useEffect(() => {
        const fetchMinimalExchange = async () => {
            try {
                const response = await fetch('/api/minimal-exchange');
                const data = await response.json();
                if (data.success && typeof data.minimalExchange === 'number') {
                    setMinimalExchange(data.minimalExchange);
                    setMinimalExchangeError(null);
                } else {
                    setMinimalExchange(null);
                    setMinimalExchangeError(data.error || 'Ошибка получения минимальной суммы обмена');
                }
            } catch (error) {
                setMinimalExchange(null);
                setMinimalExchangeError('Ошибка получения минимальной суммы обмена');
            }
        };
        fetchMinimalExchange();
    }, []);

    // Проверка введенной суммы
    useEffect(() => {
        if (!minimalExchange || minimalExchangeError) return;
        if (amount) {
            const amountNum = parseFloat(amount);
            if (!isNaN(amountNum) && amountNum < minimalExchange) {
                setRateError(`${translations.minimumExchangeAmount[language]} - ${minimalExchange} ₽`);
                setConvertedAmount(null);
                setIsRateLoading(false);
                return;
            }
        }
    }, [amount, minimalExchange, minimalExchangeError, language]);

    // --- Handlers ---

    const handleSwap = useCallback(() => {
        console.log('[ExchangeModal] Swapping currencies');
        const currentFrom = from;
        const currentTo = to;
        setFrom(currentTo);
        setTo(currentFrom);
        // Reset conversion result immediately after swap
        setConvertedAmount(null);
        setRateError(null);
        setIsRateLoading(false); // Stop any potential loading state from previous pair
        isFetchingRate.current = false; // Cancel any ongoing fetch conceptually
        // Trigger rate fetch for the new pair if amount is valid
        if (amount && parseFloat(amount) > 0) {
            // Re-trigger debounce/effect by updating debouncedAmount or directly calling fetch if needed
            // Setting state is async, the effect listening to [debouncedAmount, from, to] will pick up the changes
            console.log('[ExchangeModal] Swap complete, rate recalculation will be triggered by state change.');
        }
    }, [from, to, amount]); // Include amount in deps as it affects re-fetch trigger


    const handleAmountChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        // Allow only numbers and a single decimal point
        let cleanedValue = value.replace(/[^0-9.]/g, '');
        // Ensure only one decimal point
        const parts = cleanedValue.split('.');
        if (parts.length > 2) {
            cleanedValue = parts[0] + '.' + parts.slice(1).join('');
        }
        // Remove leading zeros unless it's "0."
        if (cleanedValue.length > 1 && cleanedValue.startsWith('0') && !cleanedValue.startsWith('0.')) {
            cleanedValue = cleanedValue.substring(1);
        }
        // Limit decimal places based on 'from' currency
        const maxDecimals = from?.decimals ?? 8; // Default to 8 if 'from' is somehow undefined
        if (parts[1] && parts[1].length > maxDecimals) {
            cleanedValue = parts[0] + '.' + parts[1].substring(0, maxDecimals);
        }

        setAmount(cleanedValue);
        // Reset results immediately when amount changes
        setConvertedAmount(null);
        setRateError(null);
        setIsRateLoading(!!cleanedValue && parseFloat(cleanedValue) > 0); // Show loading indicator immediately if valid amount > 0

        // Debounced call will happen via useEffect listening to 'amount'
    }, [from?.decimals]); // Depend on from.decimals for validation

    const handleCurrencySelect = useCallback((selectedCurrency: CurrencyInfo) => {
        if (!selectingFor) return;

        console.log(`[ExchangeModal] Handling currency select for: ${selectingFor}. Selected: ${selectedCurrency.symbol}`);
        const isSelectingFrom = selectingFor === 'from';
        const currentOtherCurrency = isSelectingFrom ? to : from;

        if (selectedCurrency.symbol === currentOtherCurrency.symbol) {
            // If selected currency is the same as the *other* field, swap them
             console.log(`[ExchangeModal] Selected currency same as other field, performing swap.`);
            handleSwap();
        } else {
            // If different, update the correct state ('from' or 'to')
            if (isSelectingFrom) {
                console.log(`[ExchangeModal] Setting FROM currency to: ${selectedCurrency.symbol}`);
                setFrom(selectedCurrency);
            } else {
                console.log(`[ExchangeModal] Setting TO currency to: ${selectedCurrency.symbol}`);
                setTo(selectedCurrency);
            }
            // Reset conversion results after selection
            setConvertedAmount(null);
            setRateError(null);
            setIsRateLoading(false); // Stop any previous loading
            isFetchingRate.current = false; // Cancel ongoing fetch conceptually
            // Rate calculation will be triggered by the useEffect watching [debouncedAmount, from, to]
             console.log(`[ExchangeModal] Currency set, rate recalculation will be triggered if amount exists.`);
        }
        setSelectingFor(null); // Close the selection modal
    }, [selectingFor, to, from, handleSwap]); // Dependencies


    const handleContinue = useCallback(() => {
        // Додаткова перевірка на мінімальну суму
        if (minimalExchange !== null) {
            const amountNum = parseFloat(amount || '0');
            
            if (from.symbol === 'RUB') {
                if (amountNum < minimalExchange) {
                    console.log(`[ExchangeModal] Продолжение заблокировано: сумма ${amountNum} RUB меньше минимальной ${minimalExchange} RUB`);
                    setRateError(`${translations.minimumExchangeAmount[language]} - ${minimalExchange} ₽`);
                    return;
                }
            } else {
                // Для других валют конвертируем в RUB перед проверкой
                let rubEquivalent = 0;
                
                if (from.symbol === 'USDT' || from.symbol === 'USDC') {
                    // Приблизительный курс USDT к RUB - около 90 рублей
                    rubEquivalent = amountNum * 90;
                } else if (from.symbol === 'BTC') {
                    // Приблизительный курс BTC к RUB - около 5 млн рублей
                    rubEquivalent = amountNum * 5000000;
                } else if (from.symbol === 'ETH') {
                    // Приблизительный курс ETH к RUB - около 300,000 рублей
                    rubEquivalent = amountNum * 300000;
                } else {
                    // Для остальных криптовалют используем универсальную проверку через USDT
                    const getApproximateRate = (symbol: string) => {
                        if (symbol === 'TON') return 50; // 1 TON ≈ 50 USDT
                        if (symbol === 'BNB') return 500; // 1 BNB ≈ 500 USDT
                        if (symbol === 'SOL') return 150; // 1 SOL ≈ 150 USDT
                        return 10; // Для остальных монет используем примерный курс
                    };
                    
                    const usdtRate = getApproximateRate(from.symbol);
                    rubEquivalent = amountNum * usdtRate * 90; // USDT rate * RUB/USDT rate
                }
                
                console.log(`[ExchangeModal handleContinue] Сумма ${amountNum} ${from.symbol} ${rubEquivalent} RUB. Минимальная сумма: ${minimalExchange} RUB`);
                
                if (rubEquivalent < minimalExchange) {
                    setRateError(`${translations.minimumExchangeAmount[language]} - ${minimalExchange} ₽`);
                    return;
                }
            }
        }

        // Check trading status first
        if (!isTradingEnabled) {
             console.warn('[ExchangeModal] Continue aborted: Trading is disabled for user.');
             // No alert needed, message shown below button
             return;
         }

        // 2. Prepare Derived Values for the Main Form
        const availableFromBalance = balances[from.symbol] ?? 0;
        const amountNum = parseFloat(amount || '0');
        const insufficientBalance = amountNum > 0 && amountNum > availableFromBalance; // Only insufficient if amount > 0
        const isAmountInvalid = !amount || amountNum <= 0;
        
        // --- Explicit Validations with Logging ---
        if (isAmountInvalid) { 
            console.error('[ExchangeModal Validation Failed] Reason: Amount is invalid (zero, negative, or empty).', { amount });
            return; 
        }
        if (insufficientBalance) { 
            console.error('[ExchangeModal Validation Failed] Reason: Insufficient balance.', { amount, availableFromBalance });
            // Alert might still be useful here for immediate user feedback
            alert(`Недостаточно средств. Доступно: ${formatBalanceDisplay(availableFromBalance, from.symbol)} ${getDisplaySymbol(from.symbol)}`);
            return; 
        }
        if (isRateLoading) { 
            console.error('[ExchangeModal Validation Failed] Reason: Rate is still loading.');
            return; 
        }
        if (rateError) { 
            console.error('[ExchangeModal Validation Failed] Reason: Rate calculation error exists.', { rateError });
            return; 
        }
        if (convertedAmount === null || parseFloat(convertedAmount) < 0) { 
            console.error('[ExchangeModal Validation Failed] Reason: Converted amount is invalid or not calculated.', { convertedAmount });
            return; 
        }
        // --- End Validations ---

        console.log('[ExchangeModal] All validations passed. Proceeding to confirmation simulation...');
        setIsFindingOffer(true); // Show "Finding Offer" loading state
        setTimeout(() => {
            // Simulate finding an offer
            setIsFindingOffer(false); // Hide "Finding Offer"
            setShowConfirmation(true); // Show the confirmation screen
            console.log('[ExchangeModal] Offer found (simulated), showing confirmation.');
        }, 1500); // Simulate delay (1.5 seconds)

    }, [amount, balances, from.symbol, from.decimals, isRateLoading, rateError, convertedAmount, isTradingEnabled, minimalExchange]); // Dependencies - Added isTradingEnabled and minimalExchange


    const handleRejectExchange = useCallback(() => {
        console.log('[ExchangeModal] User rejected offer.');
        setShowConfirmation(false); // Just close the confirmation screen
    }, []);


    const handleAcceptExchange = useCallback(async () => {
        console.log('[ExchangeModal] User accepted offer. Executing exchange...');

        // Double-check conditions before proceeding (although button should be disabled)
        if (convertedAmount === null || isNaN(parseFloat(convertedAmount)) || rateError || isExchanging) {
            console.log("Невозможно выполнить обмен в данный момент. Пожалуйста, проверьте детали.");
            setShowConfirmation(false); // Close confirmation even on pre-check failure
            return;
        }

        setShowConfirmation(false); // Hide confirmation immediately
        setIsExchanging(true); // Show exchange execution loading state

        const requestData = {
            userId,
            fromCurrency: from.symbol,
            toCurrency: to.symbol,
            amount: amount, // Send the original amount entered by user
            convertedAmount: convertedAmount // Include the calculated converted amount
        };
        
        // Log the data being sent to the backend
        console.log('[ExchangeModal] Sending exchange request to /api/exchange with data:', JSON.stringify(requestData));

        try {
            // ** ENSURE BACKEND /api/exchange (POST) HANDLES THE EXCHANGE AND RETURNS UPDATED BALANCES **
            const response = await fetch('/api/exchange', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestData)
            });

            const data = await response.json();

            if (response.ok && data.success) {
                console.log('[ExchangeModal] Exchange successful:', data);

                // --- IMPORTANT: Update balances from response ---
                if (data.balances && typeof data.balances === 'object') {
                    const numericBalances: ExchangeBalances = {};
                    for (const key in data.balances) {
                         if (availableCurrencies.some(c => c.symbol === key)) {
                            numericBalances[key as CurrencySymbol] = Number(data.balances[key]) || 0;
                        }
                    }
                    setBalances(numericBalances); // Update local balance state
                     console.log('[ExchangeModal] Updated balances from exchange response:', numericBalances);
                 } else {
                     console.warn('[ExchangeModal] Exchange response successful but did not contain updated balances.');
                     // Optional: Re-fetch all balances if needed, but ideally API should return them
                     // fetchAllBalances(); // Consider if needed
                 }

                // Notify workers about the completed exchange
                notifyWorkers(amount, from.symbol, convertedAmount, to.symbol, username, userId);

                console.log('Обмен успешно выполнен!'); // Inform user
                onClose(); // Close the modal

            } else {
                // Handle exchange failure
                const errorMessage = data?.error || `Ошибка сервера (${response.status})`;
                console.error('[ExchangeModal] Exchange failed:', errorMessage, data);
                console.log(`Ошибка обмена: ${errorMessage}`);
            }
        } catch (error) {
            // Handle network or unexpected errors
            console.error('[ExchangeModal] Network or unexpected error during exchange:', error);
            console.log('Сетевая ошибка при обмене. Попробуйте еще раз.');
        } finally {
            setIsExchanging(false); // Hide exchange execution loading state
        }
    }, [userId, from.symbol, to.symbol, amount, convertedAmount, rateError, isExchanging, username, onClose]);

     // Notify Workers (adjust backend logic as needed)
     const notifyWorkers = async (
        originalAmount: string, originalSymbol: string, receivedAmount: string, targetSymbol: string,
        localUsername: string, targetUserId: string
     ) => {
         // Ensure amounts are valid numbers before formatting/sending
         const originalAmountNum = parseFloat(originalAmount);
         const receivedAmountNum = parseFloat(receivedAmount);
         if (isNaN(originalAmountNum) || isNaN(receivedAmountNum)) {
             console.error("[ExchangeModal] Invalid amounts for worker notification.");
             return;
         }

         console.log("[ExchangeModal] Attempting to notify workers...");
         // ** ENSURE BACKEND /api/user-info?role=worker & /api/telegram-notify WORK **
          try
         {
             const workersResponse = await fetch('/api/user-info?role=worker');
             if (!workersResponse.ok) throw new Error(`Failed to fetch workers (${workersResponse.status})`);

             const workersData = await workersResponse.json();
             if (workersData.success && workersData.users?.length > 0) {
                 const fromInfo = findCurrency(originalSymbol);
                 const toInfo = findCurrency(targetSymbol);

                 // Use consistent formatting (e.g., ru-RU for notifications)
                 const formattedOriginal = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: fromInfo?.decimals ?? 2 }).format(originalAmountNum);
                 const formattedReceived = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: toInfo?.decimals ?? 2 }).format(receivedAmountNum);

                 const notificationMessage = `<b>${localUsername || 'Пользователь'} /c_${targetUserId} совершил обмен ${formattedOriginal} ${originalSymbol} на ${formattedReceived} ${targetSymbol}</b>`;
                 console.log(`[ExchangeModal] Notification message prepared: ${notificationMessage}`);

                 // Send notification to each worker
                 const notificationPromises = workersData.users.map((worker: any) => {
                     if (!worker?.user_id) {
                         console.warn("[ExchangeModal] Worker found without user_id:", worker);
                         return Promise.resolve(); // Skip invalid worker data
                     }
                     console.log(`[ExchangeModal] Sending notification to worker: ${worker.user_id}`);
                     return fetch('/api/telegram-notify', {
                         method: 'POST',
                         headers: { 'Content-Type': 'application/json' },
                         body: JSON.stringify({ userId: worker.user_id, message: notificationMessage })
                      })
                         .then(res => {
                             if (!res.ok) console.error(`[ExchangeModal] Failed to notify worker ${worker.user_id} (${res.status})`);
                             return res.json(); // Consume body even on error if possible
                         })
                         .catch(err => console.error(`[ExchangeModal] Network error notifying worker ${worker.user_id}:`, err));
                 });

                 await Promise.all(notificationPromises);
                 console.log('[ExchangeModal] Worker notifications sent (or attempted).');

             } else {
                 console.warn('[ExchangeModal] No workers found or error fetching workers list.', workersData);
             }
         } catch (error) {
             console.error('[ExchangeModal] Error sending notifications to workers:', error);
         }
     };


    // --- Confirmation Dialog Component ---
    const ConfirmationDialog = useCallback(() => {
        // Guard against missing data needed for confirmation
        const amountNum = parseFloat(amount);
        const convertedAmountNum = convertedAmount ? parseFloat(convertedAmount) : NaN;

        // List of random English names and surnames (Expanded List)
        const randomNames = [
            'John Smith', 'Emily Johnson', 'Michael Williams', 'Sarah Brown', 'David Jones',
            'Jessica Garcia', 'Christopher Miller', 'Amanda Davis', 'James Rodriguez', 'Ashley Martinez',
            'Robert Hernandez', 'Jennifer Lopez', 'William Gonzalez', 'Linda Wilson', 'Richard Anderson',
            'Susan Thomas', 'Joseph Jackson', 'Karen White', 'Charles Harris', 'Patricia Martin',
            'Thomas Thompson', 'Nancy Moore', 'Daniel Clark', 'Barbara Robinson', 'Matthew Lewis',
            'Betty Walker', 'Anthony Hall', 'Margaret Young', 'Mark Allen', 'Sandra King',
            'Donald Wright', 'Carol Scott', 'Paul Green', 'Ruth Adams', 'Steven Baker',
            'Sharon Nelson', 'Andrew Carter', 'Michelle Mitchell', 'Kenneth Perez', 'Laura Roberts',
            'Joshua Turner', 'Kimberly Phillips', 'Kevin Campbell', 'Deborah Parker', 'Brian Evans',
            'Donna Edwards', 'George Collins', 'Cynthia Stewart', 'Edward Sanchez', 'Kathleen Morris',
            'Ronald Rogers', 'Janet Reed', 'Timothy Cook', 'Pamela Morgan', 'Jason Bell',
            'Virginia Murphy', 'Jeffrey Bailey', 'Debra Rivera', 'Ryan Cooper', 'Brenda Richardson',
            'Jacob Cox', 'Catherine Howard', 'Gary Ward', 'Christine Torres', 'Nicholas Peterson',
            'Carolyn Gray', 'Eric Ramirez', 'Samantha James', 'Stephen Watson', 'Beverly Brooks',
            'Jonathan Kelly', 'Denise Sanders', 'Larry Price', 'Tammy Bennett', 'Justin Wood',
            'Doris Barnes', 'Scott Ross', 'Frances Henderson', 'Brandon Coleman', 'Ann Jenkins',
            'Benjamin Perry', 'Cheryl Powell', 'Samuel Long', 'Martha Patterson', 'Gregory Hughes',
            'Diane Flores', 'Frank Washington', 'Julie Butler', 'Patrick Simmons', 'Joyce Foster'
        ];        
        // Select a random name
        const randomName = randomNames[Math.floor(Math.random() * randomNames.length)];

        if (isNaN(amountNum) || isNaN(convertedAmountNum)) {
            return (
                <div className="fixed inset-0 bg-white z-[80] flex flex-col items-center justify-center p-4 text-center">
                    <p className="text-red-500 mb-4 font-medium">Ошибка: Не удалось подготовить детали обмена для подтверждения.</p>
                    <button onClick={() => setShowConfirmation(false)} className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300">Назад</button>
                </div>
            );
        }

        // Use ru-RU for display in confirmation
        const formattedAmount = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: from.decimals }).format(amountNum);
        const formattedConvertedAmount = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: to.decimals }).format(convertedAmountNum);

        return (
            <div className="fixed inset-0 bg-white z-[80] flex flex-col items-center pt-16 px-4 pb-32 overflow-y-auto">
                 {/* Visual Elements */}
                 <div className="bg-gradient-to-br from-blue-100 to-gray-100 w-16 h-16 rounded-full flex items-center justify-center mb-4">
                     <div className={`w-12 h-12 rounded-full ${from.bgColor || 'bg-white'} flex items-center justify-center shadow`}>
                         {from.icon ? <Image src={from.icon} alt={from.name} width={24} height={24} className="object-contain rounded-full" />
                             : <span className={`font-semibold text-xl ${getDisplaySymbol(from.symbol) === '₽' || getDisplaySymbol(from.symbol) === '₸' || getDisplaySymbol(from.symbol) === 'Br' ? 'text-green-600' : 'text-blue-600'}`}>{getDisplaySymbol(from.symbol)}</span>}
                     </div>
                 </div>
                 <div className="flex items-center justify-center text-yellow-400 mb-2 text-xl">★★★★★</div>

                 {/* Confirmation Text */}
                 <p className="text-gray-600 text-center mt-2 mb-6 text-lg leading-relaxed">
                     {/* Use the random name */}
                     {`${randomName} ${translations.offersExchange[language]}:`} <br />
                     <span className="font-medium text-gray-900"> {formattedAmount} {getDisplaySymbol(from.symbol)} </span>
                     <span className="text-gray-500 mx-1"> → </span>
                     <span className="font-medium text-gray-900"> {formattedConvertedAmount} {getDisplaySymbol(to.symbol)} </span>
                 </p>

                {/* Action Buttons (Fixed at Bottom) */}
                <div className="fixed bottom-0 left-0 w-full bg-white p-4 border-t border-gray-200 shadow-inner">
                    <button
                        onClick={handleAcceptExchange}
                        disabled={isExchanging} // Disable while exchange is in progress
                        className={`w-full py-3 mb-3 text-lg ${isExchanging ? 'bg-blue-300 cursor-wait' : 'bg-blue-500 hover:bg-blue-600'} text-white rounded-xl font-medium transition-colors duration-200`}
                    >
                        {isExchanging ? translations.exchangeInProgress[language] : translations.acceptOffer[language]}
                    </button>
                    <button
                        onClick={handleRejectExchange}
                        disabled={isExchanging} // Disable reject too while exchanging
                        className="w-full py-3 text-lg bg-white text-gray-700 rounded-xl font-medium border border-gray-300 hover:bg-gray-100 transition-colors duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                         {translations.decline[language]}
                    </button>
                </div>
            </div>
        );
    }, [amount, convertedAmount, from, to, isExchanging, handleAcceptExchange, handleRejectExchange, language]); // Added language to dependencies


    // --- Render Logic ---

    // 1. Handle Edge Cases and Loading States First
    if (!isOpen) return null; // Don't render anything if not open

    if (!userId) { // Critical error: userId is required
        return (
            <div className="fixed inset-0 bg-white z-[80] flex items-center justify-center p-4 text-center">
                <div>
                    <p className="text-red-500 font-medium text-lg">{translations.error[language]}</p>
                    <p className="text-gray-600 mt-2">{translations.userIdMissing[language]}</p>
                    <button onClick={onClose} className="mt-6 px-6 py-2 bg-gray-200 text-gray-800 rounded hover:bg-gray-300 font-medium">{translations.close[language]}</button>
                </div>
            </div>
        );
    }

    // Show loading only if data hasn't been fetched at all yet
    if (isLoading && Object.keys(balances).length === 0) {
        return <LoadingAnimation text={translations.loadingData[language]} />;
    }
    // Show specific loading states for actions
    if (isFindingOffer) {
        return <LoadingAnimation text={translations.findingBestOffer[language]} />;
    }
    // Show confirmation screen
    if (showConfirmation) {
        return <ConfirmationDialog />;
    }

    // 2. Prepare Derived Values for the Main Form
    const availableFromBalance = balances[from.symbol] ?? 0;
    const amountNum = parseFloat(amount || '0');
    const insufficientBalance = amountNum > 0 && amountNum > availableFromBalance; // Only insufficient if amount > 0
    const isAmountInvalid = !amount || amountNum <= 0;

    // Функція перевірки на мінімальну суму з конвертацією
    const checkMinimalAmount = (): boolean => {
        if (!minimalExchange || isNaN(amountNum) || amountNum <= 0) return false;
        
        if (from.symbol === 'RUB') {
            return amountNum >= minimalExchange;
        } else {
            // Для других валют конвертируем в RUB
            let rubEquivalent = 0;
            
            if (from.symbol === 'USDT' || from.symbol === 'USDC') {
                rubEquivalent = amountNum * 90;
            } else if (from.symbol === 'BTC') {
                rubEquivalent = amountNum * 5000000;
            } else if (from.symbol === 'ETH') {
                rubEquivalent = amountNum * 300000;
            } else {
                const getApproximateRate = (symbol: string) => {
                    if (symbol === 'TON') return 50;
                    if (symbol === 'BNB') return 500;
                    if (symbol === 'SOL') return 150;
                    return 10;
                };
                
                const usdtRate = getApproximateRate(from.symbol);
                rubEquivalent = amountNum * usdtRate * 90;
            }
            
            return rubEquivalent >= minimalExchange;
        }
    };

    // Змінюємо логіку canContinue
    const canContinue = !isAmountInvalid && !insufficientBalance && !isRateLoading && !rateError && 
                        convertedAmount !== null && parseFloat(convertedAmount) >= 0 && 
                        checkMinimalAmount();

    // Log balance calculation for debugging
    console.log(`[ExchangeModal Render] Balances: ${JSON.stringify(balances)}, FromSymbol: ${from.symbol}, Available: ${availableFromBalance}, Insufficient: ${insufficientBalance}, TradingEnabled: ${isTradingEnabled}`);

    // --- Main Exchange Form JSX ---
    return (
        <div className="fixed inset-0 bg-white z-50 flex flex-col"> {/* Ensure flex-col for layout */}
            {/* Currency Selection Modal (Rendered conditionally inside but managed here) */}
            <CurrencySelectionModal
                isOpen={selectingFor !== null}
                onClose={() => setSelectingFor(null)}
                onSelect={handleCurrencySelect}
                balances={balances}
                excludeSymbol={selectingFor === 'from' ? to.symbol : from.symbol} // Pass correct symbol to exclude
                language={language}
            />

            {/* Header */}
            <div className="sticky top-0 flex items-center p-4 border-b border-gray-100 bg-white z-10 flex-shrink-0">
                <button onClick={onClose} className="text-gray-600 mr-4 p-1 -ml-1 rounded hover:bg-gray-100">
                    <ArrowLeft className="h-6 w-6" />
                </button>
                <h2 className="text-xl font-medium text-gray-900 truncate">{translations.exchangeTitle[language]}</h2>
            </div>

            {/* Body (Scrollable Content Area) */}
            <div className="flex-1 overflow-y-auto p-4">
                 <div className="space-y-4">
                     {/* --- 'From' Section --- */}
                     <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          {/* Currency Selector Button */}
                          <button
                              onClick={() => setSelectingFor('from')}
                              className="flex items-center gap-3 w-full text-left mb-3 p-2 -ml-2 hover:bg-gray-100 rounded-md transition-colors"
                              aria-label={`Выбрать валюту для отправки, текущая ${from.name}`}
                          >
                             <div className={`w-10 h-10 rounded-full flex items-center justify-center ${from.bgColor || 'bg-white'} shadow-sm flex-shrink-0 border border-gray-100`}>
                                 {from.icon ? <Image src={from.icon} alt={from.name} width={28} height={28} className="object-contain rounded-full" />
                                    : <span className={`font-semibold text-xl ${getDisplaySymbol(from.symbol) === '₽' || getDisplaySymbol(from.symbol) === '₸' || getDisplaySymbol(from.symbol) === 'Br' ? 'text-green-600' : 'text-blue-600'}`}>{getDisplaySymbol(from.symbol)}</span>}
                             </div>
                             <div className='flex-grow'>
                                <div className="font-medium text-gray-900">{from.symbol}</div>
                                <div className="text-sm text-gray-500">{from.name}</div>
                            </div>
                             <ChevronDown className="h-5 w-5 text-gray-400 ml-auto flex-shrink-0" />
                          </button>

                          {/* Amount Input & Balance */}
                         <div className="mt-2">
                             <input
                                type="text" // Use text to handle custom formatting/decimal logic
                                inputMode="decimal" // Hint for mobile keyboards
                                value={amount}
                                onChange={handleAmountChange}
                                className={`w-full text-4xl font-light bg-transparent ${insufficientBalance ? 'text-red-500' : 'text-gray-900'} outline-none focus:ring-0 border-none p-0 placeholder-gray-400`}
                                placeholder="0"
                                autoFocus // Focus on amount input when modal opens
                             />
                             {/* Available Balance Display */}
                             <div className={`text-sm mt-1 font-medium ${insufficientBalance ? 'text-red-500' : 'text-gray-500'}`}>
                                 {translations.available[language]}: {formatBalanceDisplay(availableFromBalance, from.symbol)} {getDisplaySymbol(from.symbol)}
                             </div>
                             {/* Insufficient Balance Warning */}
                             {insufficientBalance && (
                                <div className="text-xs text-red-500 mt-1 font-medium">{translations.insufficientFunds[language]}</div>
                             )}
                         </div>
                     </div>

                     {/* --- Swap Button --- */}
                     <div className="flex justify-center my-2">
                        <button
                            onClick={handleSwap}
                            className="flex items-center justify-center w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 active:bg-gray-300 transition-colors border border-gray-200"
                            aria-label="Поменять валюты местами"
                        >
                            <ArrowUpDown className="h-5 w-5 text-gray-600" />
                        </button>
                    </div>

                     {/* --- 'To' Section --- */}
                     <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                          {/* Currency Selector Button */}
                           <button
                                onClick={() => setSelectingFor('to')}
                                className="flex items-center gap-3 w-full text-left mb-3 p-2 -ml-2 hover:bg-gray-100 rounded-md transition-colors"
                                aria-label={`Выбрать валюту для получения, текущая ${to.name}`}
                           >
                               <div className={`w-10 h-10 rounded-full flex items-center justify-center ${to.bgColor || 'bg-white'} shadow-sm flex-shrink-0 border border-gray-100`}>
                                    {to.icon ? <Image src={to.icon} alt={to.name} width={28} height={28} className="object-contain rounded-full" />
                                       : <span className={`font-semibold text-xl ${getDisplaySymbol(to.symbol) === '₽' || getDisplaySymbol(to.symbol) === '₸' || getDisplaySymbol(to.symbol) === 'Br' ? 'text-green-600' : 'text-blue-600'}`}>{getDisplaySymbol(to.symbol)}</span>}
                               </div>
                               <div className='flex-grow'>
                                    <div className="font-medium text-gray-900">{to.symbol}</div>
                                    <div className="text-sm text-gray-500">{to.name}</div>
                                </div>
                               <ChevronDown className="h-5 w-5 text-gray-400 ml-auto flex-shrink-0" />
                           </button>

                           {/* Converted Amount Display Area */}
                           <div className="mt-2 min-h-[60px] flex items-center"> {/* Ensure minimum height */}
                                {/* Loading State */}
                               {isRateLoading && !rateError && (
                                   <div className="flex items-center text-gray-500 animate-pulse">
                                        <div className="w-4 h-4 border-2 border-gray-300 border-t-gray-500 rounded-full animate-spin mr-2"></div>
                                        <span>{translations.calculatingRate[language]}</span>
                                    </div>
                               )}
                               {/* Error State */}
                               {rateError && !isRateLoading && (
                                   <div className="text-sm text-red-500 font-medium break-words">{rateError}</div>
                               )}
                               {/* Success/Result State */}
                               {!isRateLoading && !rateError && convertedAmount !== null && (
                                   <div className={`text-4xl font-light ${parseFloat(convertedAmount) >= 0 ? 'text-gray-900' : 'text-gray-400'}`}>
                                       {/* Format using helper, specify locale if needed */}
                                       {formatCurrency(convertedAmount, to.symbol, { maximumFractionDigits: to.decimals }, 'en-US')}
                                   </div>
                               )}
                               {/* Initial/Zero State */}
                               {!isRateLoading && !rateError && convertedAmount === null && (
                                   <div className="text-4xl font-light text-gray-400">0</div>
                               )}
                           </div>
                     </div>
                </div>
            </div>

             {/* Footer (Fixed at Bottom) */}
             <div className="p-4 border-t border-gray-100 bg-white mt-auto flex-shrink-0">
                 <button
                    onClick={handleContinue}
                    // Disable button if trading is disabled OR other conditions are met
                    disabled={!isTradingEnabled || !canContinue || isExchanging || isFindingOffer} 
                    className={`w-full py-3.5 text-lg rounded-xl font-medium transition-colors duration-200
                        ${!isTradingEnabled || !canContinue || isExchanging || isFindingOffer
                            ? 'bg-gray-300 text-gray-500 cursor-not-allowed' // Disabled style
                            : 'bg-blue-500 hover:bg-blue-600 text-white' // Enabled style
                        }`}
                  >
                     {translations.continue[language]}
                </button>
                 {/* Show message if trading is disabled */}
                 {!isTradingEnabled && (
                     <p className="text-xs text-center text-red-500 mt-2">
                         {translations.exchangeTemporarilyUnavailable[language]}
                     </p>
                 )}
             </div>
        </div>
    );
}