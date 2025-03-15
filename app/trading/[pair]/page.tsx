"use client";

import { useEffect, useRef, useState } from "react";
import { createChart, type IChartApi, type CandlestickSeriesApi } from "lightweight-charts";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { translations } from "@/utils/translations";
import type { Translations, Language } from "@/app/types/app";
import { WarningDialog } from "@/components/warning-dialog";

interface Transaction {
  id: string;
  type: "buy" | "sell";
  amount: string;
  timestamp: number;
  expiryTime: number;
}

const DURATION_MAP = {
  "30s": 30 * 1000,
  "1m": 60 * 1000,
  "5m": 5 * 60 * 1000,
  "15m": 15 * 60 * 1000,
  "30m": 30 * 60 * 1000,
  "1h": 60 * 60 * 1000,
};

export default function TradingPairPage() {
  const params = useParams();
  const pairId = decodeURIComponent(params.pair as string); // <-- ADDED: extract pairId
  const searchParams = useSearchParams();
  const utmUser = searchParams.get("utm_user") || "default"; // extract utm_user from URL
  const tableName = `stat_${utmUser}`; // table name

  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [candleData, setCandleData] = useState<
    { time: number; open: number; high: number; low: number; close: number }[]
  >([]);
  const [tradeType, setTradeType] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("");
  const [pair, setPair] = useState<any>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [showTradeMenu, setShowTradeMenu] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState("30s");
  const [language, setLanguage] = useState<Language>("ru");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isTradingEnabled, setIsTradingEnabled] = useState(true); 
  const [isWarningOpen, setIsWarningOpen] = useState(false); 
  const [statusColor, setStatusColor] = useState("white"); // new state for color

  useEffect(() => {
    const storedParams = localStorage.getItem("appParams");
    if (storedParams) {
      const parsedParams = JSON.parse(storedParams);
      setIsTradingEnabled(parsedParams.trading_enabled ?? true);
      console.log("Trading enabled from localStorage:", parsedParams.trading_enabled);
    }
  }, []);

  useEffect(() => {
    const savedLanguage = localStorage.getItem("preferred-language") as Language;
    setLanguage(savedLanguage || "ru");
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setTransactions((prev) => prev.filter((t) => t.expiryTime > now));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const fetchPair = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch("https://api.binance.com/api/v3/ticker/24hr");
        if (!response.ok) throw new Error("Failed to fetch pair data");
        const data = await response.json();
        const binancePair = data.find((p: any) => p.symbol === pairId.split("/")[0] + "USDT");
        if (!binancePair) throw new Error(`Pair ${pairId} not found`);
        setPair({
          id: pairId,
          name: pairId.split("/")[0],
          base: pairId.split("/")[0],
          price: Number.parseFloat(binancePair.lastPrice),
          change: Number.parseFloat(binancePair.priceChangePercent),
          icon: `https://s2.coinmarketcap.com/static/img/coins/64x64/1.png`,
          bgColor: "bg-white",
        });
      } catch (error) {
        console.error("Error fetching pair data:", error);
        setError("Не вдалося завантажити дані про торгову пару.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchPair();
  }, [pairId]);

  useEffect(() => {
    if (!chartContainerRef.current || !pair) return;

    let chart: IChartApi | undefined;
    let candlestickSeries: CandlestickSeriesApi | undefined;

    const initializeChart = () => {
      if (!chartContainerRef.current) return;
      chart = createChart(chartContainerRef.current, {
        width: chartContainerRef.current.clientWidth,
        height: 300,
        layout: { background: { color: "#ffffff" }, textColor: "#333333" },
        grid: { vertLines: { color: "#f0f0f0" }, horzLines: { color: "#f0f0f0" } },
      });

      candlestickSeries = chart.addCandlestickSeries({
        upColor: "#26a69a",
        downColor: "#ef5350",
        borderVisible: false,
        wickUpColor: "#26a69a",
        wickDownColor: "#ef5350",
      });

      const handleResize = () => {
        if (chartContainerRef.current && chart) {
          chart.applyOptions({ width: chartContainerRef.current.clientWidth });
        }
      };
      window.addEventListener("resize", handleResize);

      return () => {
        window.removeEventListener("resize", handleResize);
        if (chart) {
          chart.remove();
          chart = undefined;
        }
      };
    };

    const fetchCandleData = async () => {
      try {
        console.log("Fetching candle data for:", `${pair.base}USDT`);
        const response = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${pair.base}USDT&interval=1m&limit=100`
        );
        if (!response.ok) throw new Error("Failed to fetch candle data");
        const data = await response.json();
        const formattedData = data.map((d: any[]) => ({
          time: d[0] / 1000,
          open: Number.parseFloat(d[1]),
          high: Number.parseFloat(d[2]),
          low: Number.parseFloat(d[3]),
          close: Number.parseFloat(d[4]),
        }));
        setCandleData(formattedData);
        if (candlestickSeries) {
          candlestickSeries.setData(formattedData);
        }
      } catch (error) {
        console.error("Error fetching candle data:", error);
        setError("Не вдалося завантажити дані графіка.");
      }
    };

    initializeChart();
    fetchCandleData();
    const interval = setInterval(fetchCandleData, 60000);

    return () => {
      clearInterval(interval);
      if (chart) {
        chart.remove();
        chart = undefined;
      }
    };
  }, [pair]);

  // New useEffect to fetch status from DB via API using tableName
  useEffect(() => {
    async function fetchStatus() {
      try {
        console.log("Fetching status for table:", tableName);
        const res = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}`, {
          method: 'GET',
          headers: {
            'Cache-Control': 'no-cache'
          }
        });
        
        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }
        
        const data = await res.json();
        console.log("Received status data:", data);
        
        setStatusColor(data.color || "white");
      } catch (err) {
        console.error("Error fetching status:", err);
        setStatusColor("white");
      }
    }

    if (tableName) {
      console.log("Initiating status fetch for table:", tableName);
      fetchStatus();
    }
  }, [tableName]);

  const handleTrade = async () => {
    if (!amount || Number(amount) <= 0) {
      console.log("Invalid amount entered.");
      return;
    }

    const now = Date.now();
    const duration = DURATION_MAP[selectedDuration as keyof typeof DURATION_MAP];
    const newTransaction: Transaction = {
      id: Math.random().toString(36).substr(2, 9),
      type: tradeType,
      amount,
      timestamp: now,
      expiryTime: now + duration,
    };

    const storedParams = localStorage.getItem("appParams");
    let userId = "0";
    if (storedParams) {
      const parsedParams = JSON.parse(storedParams);
      userId = parsedParams.user_id || "0";
    }

    const tradeData = {
      userId,
      crypto: pair.base,
      amount_usdt: Number(amount),
      direction: tradeType === "buy" ? "вверх" : "вниз",
    };

    try {
      const response = await fetch("/api/trade", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(tradeData),
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Server error: ${response.status} - ${text || "No response body"}`);
      }

      const result = await response.json();
      console.log("Server response:", result);
    } catch (error) {
      console.error("Fetch error details:", error);
      setError("Не вдалося зберегти дані про угоду в базі даних.");
      return;
    }

    setTransactions((prev) => [newTransaction, ...prev]);
    setAmount("");
    console.log("Trade executed and saved:", newTransaction);
  };

  const handleTradeButtonClick = (type: "buy" | "sell") => {
    setTradeType(type);
    setShowTradeMenu(true);
  };

  const getTranslation = (key: keyof Translations) => {
    const translation = translations[key];
    if (translation && typeof translation === "object" && language in translation) {
      return translation[language as keyof typeof translation];
    }
    return key;
  };

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center">Завантаження...</div>;
  }

  if (error || !pair) {
    return (
      <div className="min-h-screen flex items-center justify-center text-red-500">
        {error || "Торгова пара не знайдена."}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      {/* Статус індикатор */}
      <div 
        className="p-2 text-center text-white font-medium"
        style={{ 
          backgroundColor: statusColor,
          transition: 'background-color 0.3s ease'
        }}
      >
        Trading Status: {statusColor.toUpperCase()}
      </div>
      <div className="flex flex-col h-full">
        <div className="p-4 border-b flex items-center bg-white sticky top-0 z-10">
          <Link href="/trading" className="text-gray-600">
            <ArrowLeft className="h-6 w-6" />
          </Link>
          <div className="ml-4 text-[#6b7280]">
            <div className="font-medium">
              {tradeType === "buy" ? getTranslation("buying") : getTranslation("selling")}
            </div>
          </div>
        </div>

        <div ref={chartContainerRef} className="w-full h-[300px]" />

        <div className="flex-1 p-4 overflow-hidden">
          <div className="p-4 bg-gray-50 rounded-xl h-full overflow-y-auto">
            {transactions.length === 0 ? (
              <div className="text-center text-[#6b7280]">
                <div className="mb-2">
                  <svg
                    className="w-12 h-12 mx-auto text-gray-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                </div>
                <div>{getTranslation("noDeals")}</div>
              </div>
            ) : (
              <div className="space-y-2">
                {transactions.map((transaction) => (
                  <div key={transaction.id} className="p-3 bg-white rounded-lg">
                    <div className="flex justify-between items-center">
                      <div className="text-[#6b7280]">
                        <div>{transaction.type === "buy" ? getTranslation("buy") : getTranslation("sell")}</div>
                        <div className="text-sm">{new Date(transaction.timestamp).toLocaleTimeString()}</div>
                      </div>
                      <div className="text-right text-[#6b7280]">
                        <div>{transaction.amount} USDT</div>
                        <div className="text-sm">
                          {Math.max(0, Math.ceil((transaction.expiryTime - Date.now()) / 1000))}s
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="p-4 bg-white border-t">
          <div className="flex gap-4">
            <button
              onClick={() => handleTradeButtonClick("buy")}
              className="flex-1 py-3 rounded-xl text-white font-medium bg-emerald-500"
            >
              {getTranslation("buy")}
            </button>
            <button
              onClick={() => handleTradeButtonClick("sell")}
              className="flex-1 py-3 rounded-xl text-white font-medium bg-[#ef4444]"
            >
              {getTranslation("sell")}
            </button>
          </div>

          {showTradeMenu && (
            <div className="fixed inset-0 bg-white z-50">
              <div className="flex flex-col h-full">
                <div className="p-4 border-b flex items-center">
                  <button onClick={() => setShowTradeMenu(false)} className="text-gray-600">
                    <ArrowLeft className="h-6 w-6" />
                  </button>
                  <div className="ml-4 text-[#6b7280]">
                    <div className="font-medium">
                      {tradeType === "buy" ? getTranslation("buying") : getTranslation("selling")}
                    </div>
                  </div>
                </div>

                <div className="p-4 flex-1">
                  <div className="mb-4">
                    <div className="flex items-baseline gap-2">
                      <input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="text-6xl bg-transparent text-[#1c1c1c] w-full outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        placeholder="0"
                      />
                      <span className="text-3xl text-gray-400">USDT</span>
                    </div>
                    <div className="text-sm text-gray-400 mt-2">{getTranslation("available")}: 0 USDT</div>
                  </div>

                  <div className="flex gap-2 mb-4 overflow-x-auto">
                    {Object.keys(DURATION_MAP).map((time) => (
                      <button
                        key={time}
                        onClick={() => setSelectedDuration(time)}
                        className={`px-4 py-2 rounded whitespace-nowrap ${
                          selectedDuration === time ? "bg-gray-200 text-gray-800" : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {time}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 border-t">
                  <button
                    onClick={() => {
                      handleTrade();
                      setShowTradeMenu(false);
                    }}
                    disabled={!amount || Number(amount) <= 0}
                    className={`w-full py-4 rounded-xl text-white font-medium ${
                      tradeType === "buy" ? "bg-emerald-500" : "bg-[#ef4444]"
                    } ${!amount || Number(amount) <= 0 ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {tradeType === "buy"
                      ? `${getTranslation("buy")} ${pair?.base}`
                      : `${getTranslation("sell")} ${pair?.base}`}
                  </button>
                  <button
                    onClick={() => setShowTradeMenu(false)}
                    className="w-full mt-2 py-4 text-gray-600 font-medium"
                  >
                    {getTranslation("back")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <WarningDialog
          isOpen={isWarningOpen}
          onClose={() => setIsWarningOpen(false)}
          title="Уведомление"
          message="На данный момент вы не можете открыть сделку"
        />
      </div>
    </div>
  );
}