"use client";

import { useState, useEffect } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useToast } from "@/hooks/use-toast";
import type { Language, DepositCurrency, CurrencyId } from "@/app/types/app";
import { translations } from "@/utils/translations";

interface DepositModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  searchParams?: { user_id?: string };
}

const FIAT_CURRENCIES: DepositCurrency[] = [
  {
    id: "RUB" as const,
    name: "Российский рубль",
    symbol: "₽",
    icon: "/rub-icon.svg",
    shortName: "RUB",
  },
  {
    id: "KZT" as const,
    name: "Казахстанский тенге",
    symbol: "₸",
    icon: "/kzt-icon.svg",
    shortName: "KZT",
  },
  {
    id: "BYN" as const,
    name: "Белорусский рубль",
    symbol: "Br",
    icon: "/byn-icon.svg",
    shortName: "BYN",
  },
];

const CRYPTO_CURRENCIES: DepositCurrency[] = [
  {
    id: "BTC",
    name: "Bitcoin",
    symbol: "BTC",
    icon: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png",
  },
  {
    id: "ETH",
    name: "Ethereum",
    symbol: "ETH",
    icon: "https://s2.coinmarketcap.com/static/img/coins/64x64/1027.png",
  },
  {
    id: "USDT",
    name: "Tether",
    symbol: "USDT",
    icon: "https://s2.coinmarketcap.com/static/img/coins/64x64/825.png",
  },
];

function isFiatCurrency(id: string): id is CurrencyId {
  return ["RUB", "KZT", "BYN"].includes(id);
}

export function DepositModal({ isOpen, onClose, language, searchParams }: DepositModalProps) {
  const [selectedCurrency, setSelectedCurrency] = useState<DepositCurrency | null>(null);
  const [amount, setAmount] = useState<string>("");
  const [isExpanded, setIsExpanded] = useState(false);
  const [convertedAmount, setConvertedAmount] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  // Fixed exchange rate for RUB to USDT conversion
  const USDT_RUB_RATE = 90; // 1 USDT = 90 RUB

  useEffect(() => {
    if (selectedCurrency?.id === "RUB" && amount) {
      const numAmount = Number.parseFloat(amount);
      if (!isNaN(numAmount)) {
        const usdtAmount = (numAmount / USDT_RUB_RATE).toFixed(2);
        setConvertedAmount(usdtAmount);
      } else {
        setConvertedAmount("");
      }
    } else {
      setConvertedAmount(amount);
    }
  }, [amount, selectedCurrency]);

  const getCurrencyName = (currency: DepositCurrency) => {
    if (isFiatCurrency(currency.id)) {
      return translations.currencyNames?.[currency.id]?.[language] || currency.name;
    }
    return currency.name;
  };

  const handleCurrencySelect = (currency: DepositCurrency) => {
    setSelectedCurrency(currency);
    setAmount("");
    setError(null);
  };

  const handleBack = () => {
    if (selectedCurrency) {
      setSelectedCurrency(null);
      setAmount("");
      setError(null);
    } else if (isExpanded) {
      setIsExpanded(false);
    } else {
      onClose();
    }
  };

  const handleContinue = async () => {
    if (!selectedCurrency || !amount) {
      setError(translations.errorMissingFields?.[language] || "Please select a currency and enter an amount");
      return;
    }

    const numericAmount = Number.parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      setError(translations.errorInvalidAmount?.[language] || "Invalid amount");
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      // Get userId from URL parameters or localStorage
      let userId = "0";
      if (searchParams?.user_id) {
        userId = searchParams.user_id; // Get user_id from URL
      } else {
        const storedParams = localStorage.getItem("appParams");
        if (storedParams) {
          try {
            const parsedParams = JSON.parse(storedParams);
            userId = parsedParams.user_id || "0";
          } catch (e) {
            console.error("Failed to parse stored params:", e);
          }
        }
      }

      // Calculate the amount in USDT if the selected currency is RUB
      const usdtAmount =
        selectedCurrency.id === "RUB" ? (numericAmount / USDT_RUB_RATE).toFixed(2) : amount;

      // Save deposit data if we have a valid userId
      if (userId && userId !== "0") {
        try {
          const depositData = {
            userId,
            currency: selectedCurrency.id,
            amount: Number(usdtAmount),
          };
          
          console.log("Saving deposit:", depositData);
          const depositResponse = await fetch("/api/deposit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(depositData),
          });

          if (!depositResponse.ok) {
            const responseText = await depositResponse.text();
            console.warn("Failed to save deposit record:", responseText);
          } else {
            console.log("Deposit saved successfully");
            toast({
              title: translations.successDeposit?.[language] || "Success",
              description: translations.depositSaved?.[language] || "Deposit saved successfully",
              variant: "success",
            });
          }
        } catch (e) {
          console.warn("Error saving deposit:", e);
        }
      }

      // Create invoice - key step
      console.log("Creating invoice with:", { amount: usdtAmount, asset: "USDT" });
      const invoiceResponse = await fetch("/api/create-invoice", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: usdtAmount,
          asset: "USDT", // Always create invoice in USDT
        }),
      });

      // Handle response and parse JSON carefully
      let responseText = "";
      try {
        responseText = await invoiceResponse.text();
        console.log("Raw invoice response:", responseText);
      } catch (e) {
        console.error("Failed to read invoice response:", e);
        throw new Error("Failed to read response from server");
      }

      // Parse JSON response
      let invoiceData;
      try {
        invoiceData = JSON.parse(responseText);
        console.log("Parsed invoice data:", invoiceData);
      } catch (e) {
        console.error("Failed to parse invoice response as JSON:", e);
        throw new Error("Invalid response format from invoice API");
      }

      // Check for error in response
      if (!invoiceResponse.ok || invoiceData.error) {
        const errorMsg = invoiceData.error || `Invoice creation failed: ${invoiceResponse.status}`;
        throw new Error(errorMsg);
      }

      // Find payment URL from response (handling different API formats)
      let paymentUrl = null;
      if (invoiceData.botPayUrl) {
        paymentUrl = invoiceData.botPayUrl;
      } else if (invoiceData.payment_url) {
        paymentUrl = invoiceData.payment_url;
      } else if (invoiceData.url) {
        paymentUrl = invoiceData.url;
      } else if (invoiceData.paymentLink) {
        paymentUrl = invoiceData.paymentLink;
      } else if (invoiceData.invoiceUrl) {
        paymentUrl = invoiceData.invoiceUrl;
      }

      if (!paymentUrl) {
        console.error("No payment URL found in response:", invoiceData);
        throw new Error("No payment URL found in invoice response");
      }

      // Redirect to the payment URL
      console.log("Redirecting to payment URL:", paymentUrl);
      window.location.href = paymentUrl;
    } catch (error) {
      console.error("Error processing deposit:", error);
      setError(error.message || (translations.errorGeneric?.[language] || "An error occurred"));
      
      toast({
        title: translations.error?.[language] || "Error",
        description: error.message || (translations.errorGeneric?.[language] || "An error occurred"),
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-white z-50">
      <div className="flex flex-col h-full">
        <div className="sticky top-0 flex items-center p-4 border-b border-gray-100">
          <button onClick={handleBack} className="text-gray-600">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h2 className="ml-4 text-xl font-medium text-gray-900">
            {selectedCurrency
              ? `${translations.youAreDepositing?.[language] || "You are depositing"} ${selectedCurrency.id}`
              : translations.whatToDeposit?.[language] || "What to deposit"}
          </h2>
        </div>

        <div className="flex-1 overflow-auto bg-[#fffff] p-4">
          {!selectedCurrency ? (
            <div className="space-y-4">
              <div className="space-y-2">
                {FIAT_CURRENCIES.slice(0, isExpanded ? undefined : 1).map((currency) => (
                  <button
                    key={currency.id}
                    className="w-full flex items-center justify-between p-4 rounded-lg bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
                    onClick={() => handleCurrencySelect(currency)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gray-300 flex items-center justify-center text-xl">
                        {currency.symbol}
                      </div>
                      <div className="text-left">
                        <div className="font-medium text-gray-900">{currency.id}</div>
                        <div className="text-sm text-gray-600">{getCurrencyName(currency)}</div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-600" />
                  </button>
                ))}

                {isExpanded && (
                  <button onClick={() => setIsExpanded(false)} className="w-full text-center py-2 text-blue-500">
                    {translations.collapse?.[language] || "Свернуть"}
                  </button>
                )}
                {!isExpanded && FIAT_CURRENCIES.length > 1 && (
                  <button onClick={() => setIsExpanded(true)} className="w-full text-center py-2 text-blue-500">
                    {language === "ru" ? "Показать все" : "Show all"}
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {CRYPTO_CURRENCIES.map((currency) => (
                  <button
                    key={currency.id}
                    className="w-full flex items-center justify-between p-4 rounded-lg bg-white hover:bg-gray-50 transition-colors cursor-pointer border border-gray-100"
                    onClick={() => handleCurrencySelect(currency)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-white flex items-center justify-center">
                        <Image
                          src={currency.icon || "/placeholder.svg"}
                          alt={currency.name}
                          width={32}
                          height={32}
                          className="object-contain"
                        />
                      </div>
                      <div className="text-left">
                        <div className="font-medium text-gray-900">{currency.id}</div>
                        <div className="text-sm text-gray-600">{currency.name}</div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-600" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl p-4">
              {error && (
                <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-lg text-center">
                  {error}
                </div>
              )}
              <div className="mb-6">
                <div className="flex items-baseline gap-2">
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="text-5xl bg-transparent text-gray-900 w-full outline-none"
                    placeholder="0"
                    min="0"
                    step="0.01"
                  />
                  <span className="text-2xl text-gray-500">{selectedCurrency.symbol}</span>
                </div>
                <div className="text-sm text-gray-500 mt-2">
                  {translations.balance?.[language] || "Balance"}: 0.00 {selectedCurrency.symbol}
                </div>
                {selectedCurrency.id === "RUB" && amount && !isNaN(Number(amount)) && (
                  <div className="text-sm text-blue-500 mt-2">≈ {convertedAmount} USDT</div>
                )}
              </div>

              {isFiatCurrency(selectedCurrency.id) && (
                <div className="grid grid-cols-4 gap-2 mb-6">
                  {[5000, 10000, 15000, 25000].map((value) => (
                    <button
                      key={value}
                      onClick={() => setAmount(value.toString())}
                      className="p-2 rounded-lg bg-gray-50 text-gray-900 hover:bg-gray-100 transition-colors"
                    >
                      {value} {selectedCurrency.symbol}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-6">
                <div className="p-4 rounded-lg bg-gray-50 mb-4">
                  <div className="text-sm text-gray-500">
                    {translations.paymentMethod?.[language] || "Payment Method"}
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center">
                      <Image 
                        src="/placeholder.svg" 
                        alt="Crypto Bot" 
                        width={35} 
                        height={35} 
                        className="rounded-full" 
                      />
                    </div>
                    <div className="text-gray-900">Crypto Bot</div>
                  </div>
                </div>

                {amount && !isNaN(Number(amount)) && Number(amount) > 0 && (
                  <button
                    onClick={handleContinue}
                    disabled={isLoading}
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
                        {translations.processing?.[language] || "Processing..."}
                      </span>
                    ) : (
                      translations.continue?.[language] || "Continue"
                    )}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}