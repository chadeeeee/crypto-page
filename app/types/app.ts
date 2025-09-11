import { ReactNode } from "react";

export type Language = "ru" | "en"
export type CryptoId1 = "uah" | "btc" | "eth"
export type CurrencyId = "UAH" | "USD" | "EUR"
export type CryptoId =
  | "BTC"
  | "ETH"
  | "USDT"
  | "USDC"
  | "TON"
  | "BNB"
  | "SOL"
  | "DOGE"
  | "ADA"
  | "TRX"
  | "DOT"
  | "LINK"
  | "LTC"
  | "UNI"
  | "ETC"
  | "APT"
  | "FIL"
  | "RENDER"
  | "ATOM"
  | "OP"
  | "GRT"
  | "AAVE"
  | "NOT"
  | "NOTCOIN"

export interface DepositCurrency {
  id: CurrencyId | CryptoId
  name: string
  symbol: string
  icon: string
  shortName?: string
}

export interface TranslationKey {
  [key: string]: {
    ru: string
    en: string
  }
}

export type CurrencyTranslations = Record<
  CurrencyId | CryptoId,
  {
    ru: string
    en: string
  }
>

export interface Translations {
  totalBalance: {
    ru: string;
    en: string;
  };
  deposit: {
    ru: string;
    en: string;
  };
  withdraw: {
    ru: string;
    en: string;
  };
  exchange: {
    ru: string;
    en: string;
  };
  profile: {
    ru: string;
    en: string;
  };
  accountId: {
    ru: string;
    en: string;
  };
  statistics: {
    ru: string;
    en: string;
  };
  tradingVolume: {
    ru: string;
    en: string;
  };
  fiatAccounts: {
    ru: string;
    en: string;
  };
  cryptocurrencies: {
    ru: string;
    en: string;
  };
  settings: {
    ru: string;
    en: string;
  };
  whatToDeposit: {
    ru: string;
    en: string;
  };
  youAreDepositing: {
    ru: string;
    en: string;
  };
  balance: {
    ru: string;
    en: string;
  };
  paymentMethod: {
    ru: string;
    en: string;
  };
  continue: {
    ru: string;
    en: string;
  };
  currencyNames: {
    [key: string]: {
      ru: string;
      en: string;
    };
  };
  russian: {
    ru: string;
    en: string;
  };
  english: {
    ru: string;
    en: string;
  };
  navigation: {
    assets: {
      ru: string;
      en: string;
    };
    trading: {
      ru: string;
      en: string;
    };
  };
  buying: {
    ru: string;
    en: string;
  };
  selling: {
    ru: string;
    en: string;
  };
  buy: {
    ru: string;
    en: string;
  };
  sell: {
    ru: string;
    en: string;
  };
  noDeals: {
    ru: string;
    en: string;
  };
  back: {
    ru: string;
    en: string;
  };
  available: {
    ru: string;
    en: string;
  };
  tradingPair: {
    ru: string;
    en: string;
  };
  insufficientFunds: {
    ru: string;
    en: string;
  };
  exchangeTitle: {
    ru: string;
    en: string;
  };
  collapse: {
    ru: string;
    en: string;
  };
  showAll: {
    ru: string;
    en: string;
  };
  processing: {
    ru: string;
    en: string;
  }
  depositViaCryptoBot: {
    ru: string;
    en: string;
  };
  externalWallets: {
    ru: string;
    en: string;
  };
  depositViaExternal: {
    ru: string;
    en: string;
  };
  failedDeposit: {
    ru: string;
    en: string;
  };
  copy: {
    ru: string;
    en: string;
  };
  depositDetails: {
    ru: string;
    en: string;
  };
  cryptoBot: {
    ru: string;
    en: string;
  };
  minimumAmount: {
    ru: string;
    en: string;
  };
  currencyEquivalent: {
    ru: string;
    en: string;
  };
  invalidAmount: {
    ru: string;
    en: string;
  };
  fillAllFields: {
    ru: string;
    en: string;
  };
  verificationCompleted: {
    ru: string;
    en: string;
  };
  accountConfirmed: {
    ru: string;
    en: string;
  };
  withdrawToBank: {
    ru: string;
    en: string;
  };
  cardNumber: {
    ru: string;
    en: string;
  };
  cardholderName: {
    ru: string;
    en: string;
  };
  withdrawMethod: {
    ru: string;
    en: string;
  };
  bankCard: {
    ru: string;
    en: string;
  };
  withdrawToCard: {
    ru: string;
    en: string;
  };
  withdrawFunds: {
    ru: string;
    en: string;
  };
  withdrawToExternalWallet: {
    ru: string;
    en: string;
  };
  selectNetwork: {
    ru: string;
    en: string;
  };
  walletAddress: {
    ru: string;
    en: string;
  };
  yourTrc20Address: {
    ru: string;
    en: string;
  };
  externalWallet: {
    ru: string;
    en: string;
  };
  assets: {
    ru: string;
    en: string;
  };
  trading: {
    ru: string;
    en: string;
  };
  dealDetails: {
    ru: string;
    en: string;
  };
  status: {
    ru: string;
    en: string;
  };
  activeDeal: {
    ru: string;
    en: string;
  };
  closedDeal: {
    ru: string;
    en: string;
  };
  operationType: {
    ru: string;
    en: string;
  };
  purchase: {
    ru: string;
    en: string;
  };
  sale: {
    ru: string;
    en: string;
  };
  openingPrice: {
    ru: string;
    en: string;
  };
  openingTime: {
    ru: string;
    en: string;
  };
  expiration: {
    ru: string;
    en: string;
  };
  result: {
    ru: string;
    en: string;
  };
  selectCurrency: {
    ru: string;
    en: string;
  };
  noCurrenciesAvailable: {
    ru: string;
    en: string;
  };
  minimumExchangeAmount: {
    ru: string;
    en: string;
  };
  error: {
    ru: string;
    en: string;
  };
  userIdMissing: {
    ru: string;
    en: string;
  };
  close: {
    ru: string;
    en: string;
  };
  loadingData: {
    ru: string;
    en: string;
  };
  findingBestOffer: {
    ru: string;
    en: string;
  };
  calculatingRate: {
    ru: string;
    en: string;
  };
  exchangeTemporarilyUnavailable: {
    ru: string;
    en: string;
  };
  offersExchange: {
    ru: string;
    en: string;
  };
  exchangeInProgress: {
    ru: string;
    en: string;
  };
  acceptOffer: {
    ru: string;
    en: string;
  };
  decline: {
    ru: string;
    en: string;
  };
  whatToWithdraw: {
    ru: string;
    en: string;
  };
  missing: {
    ru: string;
    en: string;
  };
  sufficientFunds: {
    ru: string;
    en: string;
  };
}

export interface Currency {
  id: CurrencyId
  name: string
  symbol: string
  rate: string
  balance: string
  bgColor: string
  textColor: string
  icon: string
  isVisible: boolean
}

export interface Crypto {
  id: CryptoId
  name: string
  symbol: string
  balance: number
  price: number
  change: number
  bgColor: string
  textColor: string
  icon: string
  isVisible: boolean
  subtitle?: string
  usdtEquivalent?: number
}

export interface ExchangeModalProps {
  isOpen: boolean
  onClose: () => void
  fromCurrency: Currency | Crypto
  toCurrency: Currency | Crypto
}

export interface WithdrawModalProps {
  isOpen: boolean
  onClose: () => void
}

