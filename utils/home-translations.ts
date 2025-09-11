type Language = 'ru' | 'en';
type CurrencyId = 'RUB' | 'KZT' | 'BYN';

interface Translations {
  totalBalance: Record<Language, string>;
  deposit: Record<Language, string>;
  withdraw: Record<Language, string>;
  exchange: Record<Language, string>;
  profile: Record<Language, string>;
  accountId: Record<Language, string>;
  statistics: Record<Language, string>;
  tradingVolume: Record<Language, string>;
  fiatAccounts: Record<Language, string>;
  cryptocurrencies: Record<Language, string>;
  settings: Record<Language, string>;
  currencyNames: {
    [K in CurrencyId]: Record<Language, string>;
  };
}

export const homeTranslations: Translations = {
  totalBalance: {
    ru: 'Загальний баланс',
    en: 'Total Balance'
  },
  deposit: {
    ru: 'Поповнити',
    en: 'Deposit'
  },
  withdraw: {
    ru: 'Вивести',
    en: 'Withdraw'
  },
  exchange: {
    ru: 'Обмін',
    en: 'Exchange'
  },
  profile: {
    ru: 'Профіль',
    en: 'Profile'
  },
  accountId: {
    ru: 'ID акаунта',
    en: 'Account ID'
  },
  statistics: {
    ru: 'Статистика',
    en: 'Statistics'
  },
  tradingVolume: {
    ru: 'Обсяг торгів',
    en: 'Trading Volume'
  },
  fiatAccounts: {
    ru: 'Фіатні рахунки',
    en: 'Fiat Accounts'
  },
  cryptocurrencies: {
    ru: 'Криптовалюти',
    en: 'Cryptocurrencies'
  },
  settings: {
    ru: 'Налаштування',
    en: 'Settings'
  },
  currencyNames: {
    RUB: {
      ru: 'Українська гривня',
      en: 'Ukrainian Hryvnia'
    },
    KZT: {
      ru: 'Долар США',
      en: 'US Dollar'
    },
    BYN: {
      ru: 'Євро',
      en: 'Euro'
    }
  }
};

