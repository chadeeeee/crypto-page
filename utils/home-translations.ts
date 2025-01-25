import type { Language, CurrencyId } from "@/app/types/app"

interface Translations {
  totalBalance: Record<Language, string>
  loading: Record<Language, string>
  deposit: Record<Language, string>
  withdraw: Record<Language, string>
  exchange: Record<Language, string>
  profile: Record<Language, string>
  accountId: Record<Language, string>
  statistics: Record<Language, string>
  tradingVolume: Record<Language, string>
  fiatAccounts: Record<Language, string>
  cryptocurrencies: Record<Language, string>
  settings: Record<Language, string>
  whatToDeposit: Record<Language, string> // Ensure this line is present
  youAreDepositing: Record<Language, string>
  balance: Record<Language, string>
  paymentMethod: Record<Language, string>
  continue: Record<Language, string>
  currencyNames: {
    [K in CurrencyId]: Record<Language, string>
  }
  russian: Record<Language, string>
  english: Record<Language, string>
  navigation: {
    assets: Record<Language, string>
    trading: Record<Language, string>
  }
  buying: Record<Language, string>
  selling: Record<Language, string>
  buy: Record<Language, string>
  sell: Record<Language, string>
  noDeals: Record<Language, string>
  back: Record<Language, string>
  available: Record<Language, string>
  tradingPair: Record<Language, string>
  insufficientFunds: Record<Language, string>
  exchangeTitle: Record<Language, string>
  collapse: Record<Language, string>
  showAll: Record<Language, string>
  payment: Record<Language, string>
  pay: Record<Language, string>
}

export const translations: Translations = {
  totalBalance: {
    ru: "Общий баланс",
    en: "Total Balance",
  },
  deposit: {
    ru: "Пополнить",
    en: "Deposit",
  },
  withdraw: {
    ru: "Вывести",
    en: "Withdraw",
  },
  exchange: {
    ru: "Обмен",
    en: "Exchange",
  },
  profile: {
    ru: "Профиль",
    en: "Profile",
  },
  accountId: {
    ru: "ID аккаунта",
    en: "Account ID",
  },
  statistics: {
    ru: "Статистика",
    en: "Statistics",
  },
  tradingVolume: {
    ru: "Объем торгов",
    en: "Trading Volume",
  },
  fiatAccounts: {
    ru: "Фиатные счета",
    en: "Fiat Accounts",
  },
  cryptocurrencies: {
    ru: "Криптовалюты",
    en: "Cryptocurrencies",
  },
  settings: {
    ru: "Настройки",
    en: "Settings",
  },
  whatToDeposit: {
    ru: "Что внести",
    en: "What to Deposit",
  },
  youAreDepositing: {
    ru: "Вы вносите",
    en: "You are Depositing",
  },
  balance: {
    ru: "Баланс",
    en: "Balance",
  },
  paymentMethod: {
    ru: "Способ оплаты",
    en: "Payment Method",
  },
  continue: {
    ru: "Продолжить",
    en: "Continue",
  },
  currencyNames: {
    RUB: {
      ru: "Российский рубль",
      en: "Russian Ruble",
    },
    KZT: {
      ru: "Казахстанский тенге",
      en: "Kazakhstani Tenge",
    },
    BYN: {
      ru: "Белорусский рубль",
      en: "Belarusian Ruble",
    },
  },
  russian: {
    ru: "Русский",
    en: "Russian",
  },
  english: {
    ru: "Английский",
    en: "English",
  },
  navigation: {
    assets: {
      ru: "Активы",
      en: "Assets",
    },
    trading: {
      ru: "Торговля",
      en: "Trading",
    },
  },
  buying: {
    ru: "Покупка",
    en: "Buying",
  },
  selling: {
    ru: "Продажа",
    en: "Selling",
  },
  buy: {
    ru: "Купить",
    en: "Buy",
  },
  sell: {
    ru: "Продать",
    en: "Sell",
  },
  noDeals: {
    ru: "Нет сделок",
    en: "No Deals",
  },
  back: {
    ru: "Назад",
    en: "Back",
  },
  available: {
    ru: "Доступно",
    en: "Available",
  },
  tradingPair: {
    ru: "Торговая пара",
    en: "Trading Pair",
  },
  insufficientFunds: {
    ru: "Недостаточно средств",
    en: "Insufficient Funds",
  },
  exchangeTitle: {
    ru: "Обмен",
    en: "Exchange",
  },
  collapse: {
    ru: "Свернуть",
    en: "Collapse",
  },
  showAll: {
    ru: "Показать все",
    en: "Show All",
  },
  payment: {
    ru: "Оплата",
    en: "Payment",
  },
  pay: {
    ru: "Оплатить",
    en: "Pay",
  },
  loading: {
    ru: "Загрузка...",
    en: "Loading...",
  },
}

export type { Translations }

export { translations as homeTranslations }
