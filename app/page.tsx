"use client";

import { useState, useEffect } from "react";
import { Navigation } from "@/components/navigation";
import { DepositModal } from "@/components/deposit-modal";
import { ExchangeModal } from "@/components/exchange-modal";
import { ArrowUpFromLine, ArrowDownToLine, RefreshCcw, Settings2 } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { LanguageSwitcher } from "@/components/language-switcher";
import { homeTranslations } from "@/utils/home-translations";
import { WithdrawModal } from "@/components/withdraw-modal";
import { WarningDialog } from "@/components/warning-dialog";
import type { CryptoId } from "@/app/types/app";
import type React from "react";

interface TelegramWebApp {
  ready: () => void;
  expand: () => void;
  close: () => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp: TelegramWebApp;
    };
  }
}

type Language = "ru" | "en";
type CurrencyId = "RUB" | "KZT" | "BYN";

interface Currency {
  id: CurrencyId;
  name: string;
  symbol: string;
  rate: string;
  balance: string;
  bgColor: string;
  textColor: string;
  icon: React.ReactNode;
  isVisible: boolean;
}

interface Crypto {
  id: string;
  name: string;
  subtitle: string;
  symbol: string;
  balance?: number;
  price?: number;
  change?: number;
  bgColor: string;
  textColor?: string;
  icon: string;
  isVisible: boolean;
}

const DEFAULT_VISIBLE: CurrencyId[] = ["RUB"];
const DEFAULT_VISIBLE_CRYPTO = ["BTC", "ETH", "USDT"];

const INITIAL_CURRENCIES: Omit<Currency, "rate" | "balance">[] = [
  {
    id: "RUB",
    name: "Российский рубль",
    symbol: "₽",
    bgColor: "bg-[#28c281]",
    textColor: "text-white",
    icon: "₽",
    isVisible: true,
  },
  {
    id: "KZT",
    name: "Казахстанский тенге",
    symbol: "₸",
    bgColor: "bg-[#28c281]",
    textColor: "text-white",
    icon: "₸",
    isVisible: false,
  },
  {
    id: "BYN",
    name: "Белорусский рубль",
    symbol: "Br",
    bgColor: "bg-[#28c281]",
    textColor: "text-white",
    icon: "Br",
    isVisible: false,
  },
];

const INITIAL_CRYPTOS: Omit<Crypto, "balance" | "price" | "change">[] = [
  {
    id: "BTC",
    name: "Bitcoin",
    subtitle: "BTC",
    symbol: "BTC",
    icon: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png",
    bgColor: "bg-orange-500",
    isVisible: true,
  },
  {
    id: "ETH",
    name: "Ethereum",
    subtitle: "ETH",
    symbol: "ETH",
    icon: "https://s2.coinmarketcap.com/static/img/coins/64x64/1027.png",
    bgColor: "bg-blue-500",
    isVisible: true,
  },
  {
    id: "USDT",
    name: "Tether",
    subtitle: "USDT",
    symbol: "USDT",
    icon: "https://s2.coinmarketcap.com/static/img/coins/64x64/825.png",
    bgColor: "bg-green-500",
    isVisible: true,
  },
];

export default function Home({ searchParams }: { searchParams: { [key: string]: string | string[] | undefined } }) {
  const [userId, setUserId] = useState<string>("0");
  const [language, setLanguage] = useState<Language>("ru");
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [isExchangeModalOpen, setIsExchangeModalOpen] = useState(false);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [isTradingEnabled, setIsTradingEnabled] = useState(true);
  const [isVerificationHidden, setIsVerificationHidden] = useState(false);
  const [isWithdrawalAllowed, setIsWithdrawalAllowed] = useState(true);
  const [isClient, setIsClient] = useState(false);
  const [utmParams, setUtmParams] = useState<{ [key: string]: string }>({});

  const [warningDialog, setWarningDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
  }>({
    isOpen: false,
    title: "",
    message: "",
  });

  const [currencies, setCurrencies] = useState<Currency[]>(() =>
    INITIAL_CURRENCIES.map((c) => ({
      ...c,
      rate: `0.00${c.symbol}`,
      balance: "0.00",
      isVisible: DEFAULT_VISIBLE.includes(c.id),
    }))
  );

  const [cryptos, setCryptos] = useState<Crypto[]>(() =>
    INITIAL_CRYPTOS.map((c) => ({
      ...c,
      balance: 0,
      price: 0,
      change: 0,
      isVisible: DEFAULT_VISIBLE_CRYPTO.includes(c.id),
    }))
  );

  // Зчитуємо параметри з localStorage при першому завантаженні на клієнті
  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsClient(true);
      const storedParams = localStorage.getItem("appParams");
      if (storedParams) {
        const parsedParams = JSON.parse(storedParams);
        setUtmParams(parsedParams.utmParams || {});
        setIsTradingEnabled(parsedParams.trading_enabled ?? true);
        setUserId(parsedParams.user_id || "0");
        setIsVerified(parsedParams.verified ?? false);
        setIsVerificationHidden(parsedParams.verification_hidden ?? false);
        setIsWithdrawalAllowed(parsedParams.withdrawal_allowed ?? true);
      }
    }
  }, []);

  // Виконуємо ранню перевірку на бан і оновлюємо UTM та інші параметри на клієнті
  useEffect(() => {
    if (!isClient) return;

    const urlParams = new URLSearchParams(window.location.search);
    const isBanned = urlParams.get("banned") === "true";

    console.log("Checking ban status on client load...");
    console.log("Full URL:", window.location.href);
    console.log("URL Parameters (Client):", Object.fromEntries(urlParams));
    console.log("Is user banned:", isBanned);

    // Збираємо UTM-параметри з клієнтського URL
    const clientUtmParams: { [key: string]: string } = {};
    for (const [key, value] of urlParams) {
      if (key.startsWith("utm_") && value) {
        clientUtmParams[key] = value as string;
      }
    }
    setUtmParams((prev) => ({ ...prev, ...clientUtmParams }));

    // Оновлюємо інші параметри з клієнтського URL
    const userIdFromClient = urlParams.get("user_id") || "0";
    const verificationStatusFromClient = urlParams.get("verification") === "true"; // Замінено verified на verification
    const tradingEnabledFromClient = urlParams.get("trading_enabled") === "true";
    const verificationHiddenFromClient = urlParams.get("verification_hidden") === "true";
    const withdrawalAllowedFromClient = urlParams.get("withdrawal_allowed") === "true";

    setUserId(userIdFromClient);
    setIsVerified(verificationStatusFromClient);
    setIsTradingEnabled(tradingEnabledFromClient);
    setIsVerificationHidden(verificationHiddenFromClient);
    setIsWithdrawalAllowed(withdrawalAllowedFromClient);

    // Зберігаємо в localStorage
    const paramsToSave = {
      utmParams: { ...utmParams, ...clientUtmParams },
      user_id: userIdFromClient,
      verified: verificationStatusFromClient, // Зберігаємо як verified для зворотної сумісності
      trading_enabled: tradingEnabledFromClient,
      verification_hidden: verificationHiddenFromClient,
      withdrawal_allowed: withdrawalAllowedFromClient,
    };
    localStorage.setItem("appParams", JSON.stringify(paramsToSave));
  }, [isClient]);

  // Оновлюємо UTM-параметри та інші параметри з searchParams (серверні дані)
  useEffect(() => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      if (Array.isArray(value)) {
        value.forEach((v) => {
          if (v) params.append(key, v);
        });
      } else if (value) {
        params.append(key, value);
      }
    }

    const serverUtmParams: { [key: string]: string } = {};
    for (const [key, value] of params) {
      if (key.startsWith("utm_") && value) {
        serverUtmParams[key] = value;
      }
    }
    setUtmParams((prev) => ({ ...prev, ...serverUtmParams }));

    const userIdFromServer = params.get("user_id") || "0";
    const verificationStatusFromServer = params.get("verification") === "true"; // Використовуємо verification
    const tradingEnabledFromServer = params.get("trading_enabled") === "true";
    const verificationHiddenFromServer = params.get("verification_hidden") === "true";
    const withdrawalAllowedFromServer = params.get("withdrawal_allowed") === "true";

    console.log("Processing URL parameters (Server):", {
      user_id: userIdFromServer,
      verification: verificationStatusFromServer,
      trading_enabled: tradingEnabledFromServer,
      verification_hidden: verificationHiddenFromServer,
      withdrawal_allowed: withdrawalAllowedFromServer,
      all_params: Object.fromEntries(params),
    });

    setUserId((prev) => prev || userIdFromServer);
    setIsVerified((prev) => (typeof prev === "boolean" ? prev : verificationStatusFromServer));
    setIsTradingEnabled((prev) => (typeof prev === "boolean" ? prev : tradingEnabledFromServer));
    setIsVerificationHidden((prev) => (typeof prev === "boolean" ? prev : verificationHiddenFromServer));
    setIsWithdrawalAllowed((prev) => (typeof prev === "boolean" ? prev : withdrawalAllowedFromServer));

    // Зберігаємо в localStorage
    const paramsToSave = {
      utmParams: { ...utmParams, ...serverUtmParams },
      user_id: userIdFromServer,
      verified: verificationStatusFromServer, // Зберігаємо як verified для зворотної сумісності
      trading_enabled: tradingEnabledFromServer,
      verification_hidden: verificationHiddenFromServer,
      withdrawal_allowed: withdrawalAllowedFromServer,
    };
    localStorage.setItem("appParams", JSON.stringify(paramsToSave));
  }, [searchParams]);

  // Функція для перевірки статусу бану
  const checkIsBanned = () => {
    if (!isClient) {
      console.log("Running on server, skipping ban check");
      return false;
    }

    const fullUrl = window.location.href;
    const urlParams = new URLSearchParams(window.location.search);
    const isBanned = urlParams.get("banned") === "true";

    console.log("Full URL:", fullUrl);
    console.log("URL Parameters:", Object.fromEntries(urlParams));
    console.log("Is user banned:", isBanned);

    return isBanned;
  };

  useEffect(() => {
    if (!isClient) {
      console.log("Initial render on server");
      return;
    }

    console.log("Client-side effect running");
    if (window.Telegram?.WebApp) {
      console.log("Initializing Telegram WebApp");
      window.Telegram.WebApp.ready();
      window.Telegram.WebApp.expand();
      console.log("Telegram WebApp initialized");
    }
  }, [isClient]);

  useEffect(() => {
    if (!isClient) return;

    const preferredLanguage = localStorage.getItem("preferred-language") as Language;
    if (preferredLanguage) {
      console.log("Setting preferred language from localStorage:", preferredLanguage);
      setLanguage(preferredLanguage);
    }
  }, [isClient]);

  useEffect(() => {
    if (!isClient) return;

    const savedCurrencies = localStorage.getItem("currencies");
    if (savedCurrencies) {
      console.log("Loading currencies from localStorage");
      const parsedCurrencies = JSON.parse(savedCurrencies);
      setCurrencies(
        parsedCurrencies.map((c: any) => ({
          ...c,
          rate: `0.00${c.symbol}`,
          balance: "0.00",
        }))
      );
      console.log("Currencies loaded:", parsedCurrencies);
    }

    const savedCryptos = localStorage.getItem("cryptos");
    if (savedCryptos) {
      console.log("Loading cryptos from localStorage");
      const parsedCryptos = JSON.parse(savedCryptos);
      setCryptos(
        parsedCryptos.map((c: any) => ({
          ...c,
          balance: 0,
          price: 0,
          change: 0,
        }))
      );
      console.log("Cryptos loaded:", parsedCryptos);
    }
  }, [isClient]);

  useEffect(() => {
    if (isClient) {
      console.log("Saving currencies to localStorage:", currencies);
      localStorage.setItem("currencies", JSON.stringify(currencies));
    }
  }, [currencies, isClient]);

  useEffect(() => {
    if (isClient) {
      console.log("Saving cryptos to localStorage:", cryptos);
      localStorage.setItem("cryptos", JSON.stringify(cryptos));
    }
  }, [cryptos, isClient]);

  const handleTradingAction = () => {
    if (!isTradingEnabled) {
      console.log("Trading disabled, showing warning");
      setWarningDialog({
        isOpen: true,
        title: "Торговля отключена",
        message: "В данный момент торговля недоступна для вашего аккаунта",
      });
      return false;
    }
    console.log("Trading enabled, proceeding");
    return true;
  };

  const handleWithdraw = () => {
    if (!isWithdrawalAllowed) {
      console.log("Withdrawal disabled, showing warning");
      setWarningDialog({
        isOpen: true,
        title: "Внимание",
        message: "Для совершения операции, пожалуйста, пройдите верификацию",
      });
      return;
    }
    console.log("Opening withdraw modal");
    setIsWithdrawModalOpen(true);
  };

  if (checkIsBanned() && window.Telegram?.WebApp) {
    console.log("User is banned, rendering empty page (if)");
    window.Telegram?.WebApp?.close();
    return <div></div>;
  }

  return (
    <main className="pb-20">
      <div className="fixed top-4 right-4 z-10">
        <LanguageSwitcher
          language={language}
          onChange={(newLang) => {
            console.log("Language changed to:", newLang);
            setLanguage(newLang);
            localStorage.setItem("preferred-language", newLang);
          }}
        />
      </div>

      <div className="p-4 space-y-6">
        <div className="text-center">
          <div suppressHydrationWarning className="text-sm text-gray-700">
            {homeTranslations.totalBalance[language]}
          </div>
          <div className="text-2xl font-bold text-black">0.00$</div>

          <div className="flex justify-center gap-8 mt-4">
            <button
              className="flex flex-col items-center text-[#3b82f6]"
              onClick={() => {
                console.log("Deposit button clicked");
                if (handleTradingAction()) {
                  setIsDepositModalOpen(true);
                }
              }}
            >
              <div className="p-2 rounded-full bg-[#3b82f6]/10">
                <ArrowUpFromLine className="h-6 w-6" />
              </div>
              <span className="text-sm mt-1">{homeTranslations.deposit[language]}</span>
            </button>

            <button
              className="flex flex-col items-center text-blue-500"
              onClick={() => {
                console.log("Withdraw button clicked");
                handleWithdraw();
              }}
            >
              <div className="p-2 rounded-full bg-blue-500/10">
                <ArrowDownToLine className="h-6 w-6" />
              </div>
              <span className="text-sm mt-1">{homeTranslations.withdraw[language]}</span>
            </button>

            <button
              className="flex flex-col items-center text-blue-500"
              onClick={() => {
                console.log("Exchange button clicked");
                if (handleTradingAction()) {
                  setIsExchangeModalOpen(true);
                }
              }}
            >
              <div className="p-2 rounded-full bg-blue-500/10">
                <RefreshCcw className="h-6 w-6" />
              </div>
              <span className="text-sm mt-1">{homeTranslations.exchange[language]}</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <div className="text-sm text-blue-500/80">{homeTranslations.profile[language]}</div>
          <div className="p-3 rounded bg-ededed">
            <div className="text-gray-900">{userId}</div>
            <div className="text-gray-600 text-sm">{homeTranslations.accountId[language]}</div>
          </div>
          <div className="p-3 rounded bg-ededed">
            <div className="flex items-center gap-2 text-gray-900">
              <span>0</span>
              <span>/</span>
              <span className="text-green-500">0</span>
              <span>/</span>
              <span className="text-red-500">0</span>
            </div>
            <div className="text-gray-600 text-sm">{homeTranslations.statistics[language]}</div>
          </div>
          <div className="p-3 rounded bg-ededed">
            <div className="text-gray-900">0,00 $</div>
            <div className="text-gray-600 text-sm">{homeTranslations.tradingVolume[language]}</div>
          </div>

          {!isVerificationHidden && (
            <div className="p-3 rounded bg-ededed">
              {isVerified ? (
                <>
                  <div className="text-gray-900">Верификация пройдена</div>
                  <div className="text-gray-500 text-sm">Аккаунт подтвержден</div>
                </>
              ) : (
                <>
                  <div className="text-gray-900">Верификация не пройдена</div>
                  <div className="text-gray-500 text-sm">Аккаунт не подтвержден</div>
                </>
              )}
            </div>
          )}

          {/* Додаємо блок для відображення UTM-параметрів */}
          {isClient && Object.keys(utmParams).length > 0 && (
            <div className="space-y-3">
              <div className="text-sm text-blue-500/80">UTM Parameters</div>
              <div className="p-3 rounded bg-ededed">
                {Object.entries(utmParams)
                  .sort()
                  .map(([key, value]) => (
                    <div key={key} className="text-gray-900">
                      {key}: {value}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="text-sm text-blue-500/80">{homeTranslations.fiatAccounts[language]}</div>
          <div className="space-y-2">
            {currencies
              .filter((currency) => currency.isVisible)
              .map((currency) => (
                <div key={currency.id} className="flex items-center justify-between p-3 rounded bg-ededed">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center overflow-hidden shadow-sm ${currency.bgColor}`}
                    >
                      {currency.icon}
                    </div>
                    <div>
                      <div className="text-gray-900">
                        {homeTranslations.currencyNames[currency.id as CurrencyId]?.[language] || currency.name}
                      </div>
                      <div className="text-sm text-gray-600">{currency.rate}</div>
                    </div>
                  </div>
                  <div className="text-gray-900">{`${currency.balance}${currency.symbol}`}</div>
                </div>
              ))}
          </div>
          <Link
            href="/settings?type=currencies"
            className="flex items-center justify-center gap-2 p-3 text-gray-600 hover:text-gray-900 rounded-xl bg-gray-100"
            onClick={() => console.log("Navigating to currency settings")}
          >
            <Settings2 className="w-5 h-5" />
            <span className="text-sm">{homeTranslations.settings[language]}</span>
          </Link>
        </div>

        <div className="space-y-3">
          <div className="text-sm text-blue-500/80">{homeTranslations.cryptocurrencies[language]}</div>
          <div className="space-y-2">
            {cryptos
              .filter((crypto) => crypto.isVisible)
              .map((crypto) => (
                <div key={crypto.id} className="flex items-center justify-between p-3 rounded bg-ededed">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full flex items-center justify-center overflow-hidden shadow-sm bg-white">
                      <Image
                        src={crypto.icon || "/placeholder.svg"}
                        alt={crypto.name}
                        width={32}
                        height={32}
                        className="object-cover"
                      />
                    </div>
                    <div>
                      <div className="text-gray-900">{crypto.name}</div>
                      <div className="text-sm text-gray-600">${crypto.price?.toFixed(2) || "0.00"}</div>
                    </div>
                  </div>
                  <div className="text-gray-900">{crypto.balance || 0}</div>
                </div>
              ))}
          </div>
          <Link
            href="/settings?type=cryptos"
            className="flex items-center justify-center gap-2 p-3 text-gray-600 hover:text-gray-900 rounded-xl bg-gray-100"
            onClick={() => console.log("Navigating to crypto settings")}
          >
            <Settings2 className="w-5 h-5" />
            <span className="text-sm">{homeTranslations.settings[language]}</span>
          </Link>
        </div>
      </div>

      <Navigation />

      <DepositModal
        isOpen={isDepositModalOpen}
        onClose={() => {
          console.log("Closing deposit modal");
          setIsDepositModalOpen(false);
        }}
        language={language}
      />
      <ExchangeModal
        isOpen={isExchangeModalOpen}
        onClose={() => {
          console.log("Closing exchange modal");
          setIsExchangeModalOpen(false);
        }}
        fromCurrency={{
          ...currencies[0],
          icon: currencies[0]?.icon?.toString() || "₽",
          rate: currencies[0]?.rate || "0",
          balance: currencies[0]?.balance || "0",
        }}
        toCurrency={{
          ...cryptos[0],
          id: cryptos[0]?.id as CryptoId,
          balance: cryptos[0]?.balance || 0,
          price: cryptos[0]?.price || 0,
          change: cryptos[0]?.change || 0,
        }}
      />

      <WithdrawModal
        isOpen={isWithdrawModalOpen}
        onClose={() => {
          console.log("Closing withdraw modal");
          setIsWithdrawModalOpen(false);
        }}
      />

      <WarningDialog
        isOpen={warningDialog.isOpen}
        onClose={() => {
          console.log("Closing warning dialog");
          setWarningDialog({ ...warningDialog, isOpen: false });
        }}
        title={warningDialog.title}
        message={warningDialog.message}
      />
    </main>
  );
}