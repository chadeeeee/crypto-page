'use client'; // Необхідно для використання хуків useState, useEffect та обробників подій

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import type { Currency, Crypto, CryptoId } from "@/app/types/app"; // Імпортуємо типи

// Перейменовуємо пропс на initialCryptos
interface TradePageProps {
  currencies: Currency[];
  initialCryptos: Crypto[]; // Перейменовано з cryptos
  userId: string;
}

// Додаємо перевірку на undefined з дефолтним значенням
export default function TradePage({ currencies = [], initialCryptos = [], userId = "" }: TradePageProps) {
  const router = useRouter();
  console.log("TradePage RENDERED. Received cryptos:", initialCryptos);

  // Звичайна функція замість useMemo для знаходження початкового активу
  const getInitialAsset = () => {
    if (!initialCryptos || initialCryptos.length === 0) {
      return "USDT";
    }
    const usdt = initialCryptos.find(c => c.id === 'USDT' && c.isVisible);
    if (usdt) return usdt.id;
    const btc = initialCryptos.find(c => c.id === 'BTC' && c.isVisible);
    if (btc) return btc.id;
    const firstVisible = initialCryptos.find(c => c.isVisible);
    return firstVisible?.id ?? "BTC";
  };
  
  // Отримуємо початковий актив через виклик функції
  const initialAsset = getInitialAsset();

  const [selectedAsset, setSelectedAsset] = useState<CryptoId>(initialAsset);
  const [tradeAmount, setTradeAmount] = useState('');
  const [tradeDirection, setTradeDirection] = useState<'buy' | 'sell'>('buy');
  const [isLoading, setIsLoading] = useState(false);
  
  // Ініціалізуємо локальний стан за допомогою початкових даних
  const [cryptos, setCryptos] = useState<Crypto[]>(initialCryptos || []);

  const [minimalDealAmount, setMinimalDealAmount] = useState<number>(100); // Default to 100 until fetched
  const [isLoadingMinAmount, setIsLoadingMinAmount] = useState<boolean>(true);

  useEffect(() => {
    setSelectedAsset(getInitialAsset());
  }, [initialCryptos]);

  // Оновлюємо стан при зміні пропсів
  useEffect(() => {
    if (initialCryptos && initialCryptos.length > 0) {
      setCryptos(initialCryptos);
    }
  }, [initialCryptos]);

  // Add this useEffect to fetch the minimal deal amount when component mounts
  useEffect(() => {
    const fetchMinimalDealAmount = async () => {
      try {
        setIsLoadingMinAmount(true);
        const response = await fetch('/api/minimal-deal?t=' + Date.now(), {
          headers: {
            'Cache-Control': 'no-store, must-revalidate, no-cache',
            'Pragma': 'no-cache',
            'Expires': '0',
          }
        });

        if (!response.ok) {
          throw new Error(`Error fetching minimal deal amount: ${response.status}`);
        }

        const data = await response.text().then(text => {
          try {
            return text ? JSON.parse(text) : {};
          } catch (error) {
            console.error("Failed to parse minimal deal response:", error);
            return { minimalDeal: 100 }; // Fallback to default
          }
        });

        if (data.success && typeof data.minimalDeal === 'number') {
          console.log(`Minimal deal amount fetched: ${data.minimalDeal} USDT`);
          setMinimalDealAmount(data.minimalDeal);
        } else {
          console.warn("Using default minimal deal amount: 100 USDT");
        }
      } catch (error) {
        console.error("Failed to fetch minimal deal amount:", error);
        // Keep using default value on error
      } finally {
        setIsLoadingMinAmount(false);
      }
    };

    fetchMinimalDealAmount();
  }, []);

  // Розрахунок балансу напряму, без useMemo
  const getCurrentBalance = () => {
    console.log(`Calculating balance for: ${selectedAsset}`);
    console.log("Current cryptos array:", cryptos);
    const assetData = cryptos.find(c => c.id.toUpperCase() === selectedAsset.toUpperCase());
    console.log(`Found asset data for ${selectedAsset}:`, assetData);
    return assetData?.balance ?? 0;
  };
  
  // Отримуємо поточний баланс виклику функції
  const currentBalance = getCurrentBalance();

  // Відфільтровані активи, які видно на екрані
  const availableAssets = cryptos.filter(c => c.isVisible);

  console.log("Current selected asset:", selectedAsset);
  console.log("Calculated currentBalance:", currentBalance);

  // Функція відкриття угоди (адаптуйте під вашу логіку)
  const handleOpenTrade = async () => {
    // Check if trading is enabled - исправляем проверку
    const tradingEnabledValue = localStorage.getItem('trading_enabled');
    const tradingEnabled = tradingEnabledValue === null || tradingEnabledValue === 'true' || tradingEnabledValue === true;
    
    // Выводим userId и статус tradingEnabled в консоль
    console.log(`[handleOpenTrade] User ID: ${userId}, Trading Enabled Status: ${tradingEnabled}`);
    
    if (!tradingEnabled) {
      toast({ 
        title: "Торговля отключена", 
        description: "В данный момент торговля недоступна для вашего аккаунта", 
        variant: "destructive" 
      });
      return;
    }

    if (!tradeAmount || isNaN(parseFloat(tradeAmount)) || parseFloat(tradeAmount) <= 0) {
      toast({ title: "Ошибка", description: "Пожалуйста, введите корректную сумму", variant: "destructive" });
      return;
    }
    
    const amountToTrade = parseFloat(tradeAmount);
    
    // Update this check to use the fetched minimalDealAmount instead of hard-coded 100
    if (selectedAsset === 'USDT' && amountToTrade < minimalDealAmount) {
      toast({
        title: "Ошибка",
        description: `Минимальная сумма сделки - ${minimalDealAmount} USDT`,
        variant: "destructive",
      });
      return;
    }
    
    // Для других криптовалют проверяем  в USDT
    if (selectedAsset !== 'USDT') {
      // Находим актив USDT в массиве cryptos
      const usdtAsset = cryptos.find(c => c.id === 'USDT');
      const currentAsset = cryptos.find(c => c.id === selectedAsset);
      
      if (currentAsset && usdtAsset) {
        // Получаем приблизительный курс конвертации
        const assetPrice = currentAsset.price || 0;
        const usdtEquivalent = amountToTrade * assetPrice;
        
        if (usdtEquivalent < minimalDealAmount) {
          toast({ 
            title: "Ошибка", 
            description: `Минимальная сумма сделки - ${minimalDealAmount} USDT (примерно ${(minimalDealAmount / assetPrice).toFixed(6)} ${selectedAsset})`, 
            variant: "destructive" 
          });
          return;
        }
      }
    }
    
    if (!userId || userId === "0") {
       toast({ title: "Ошибка", description: "Пользователь не идентифицирован", variant: "destructive" });
       return;
    }

    setIsLoading(true);
    console.log(`Opening ${tradeDirection} trade for ${amountToTrade} ${selectedAsset} for user ${userId}`);
    console.log('[TradePage] Preparing to call /api/record-trade with payload:', {
      userId,
      cryptoName: selectedAsset,
      amount: amountToTrade,
      tradeType: tradeDirection,
      trading_enabled: true,
      tradingEnabled: true
    });

    try {
      // --- ВАША ЛОГІКА ВІДКРИТТЯ УГОДИ (потрібно реалізувати API) ---
      
      // Add a call to record-trade API with trading_enabled flag
      const recordTradeResponse = await fetch('/api/record-trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          cryptoName: selectedAsset,
          amount: amountToTrade,
          tradeType: tradeDirection,
          trading_enabled: true, // Устанавливаем явное значение true
          tradingEnabled: true // Добавляем также параметр tradingEnabled=true
        })
      });
      
      console.log('[TradePage] Received response from /api/record-trade:', {
        status: recordTradeResponse.status,
        ok: recordTradeResponse.ok,
      });
      
      if (!recordTradeResponse.ok) {
        let errorText = 'Failed to record trade';
        try {
            // Попытка прочитать тело ответа как текст
            errorText = await recordTradeResponse.text();
            console.error(`[TradePage] API Error Response Text: ${errorText}`);
            // Попытка распарсить как JSON, если это возможно
             try {
                const errorJson = JSON.parse(errorText);
                errorText = errorJson.error || errorText; // Используем поле error, если есть
            } catch (jsonError) {
                // Не удалось распарсить как JSON, используем текстовый ответ
            }
        } catch (readError) {
            console.error('[TradePage] Failed to read error response body:', readError);
        }
        console.error(`[TradePage] API call failed with status ${recordTradeResponse.status}. Error: ${errorText}`);
        throw new Error(errorText);
      }
      
      // Simulate API call and trade duration
      console.log("SIMULATING TRADE EXECUTION AND DURATION...");
      await new Promise(resolve => setTimeout(resolve, 2500)); // Simulate trade lasting 2.5 seconds
      
      // --- SIMULATE TRADE OUTCOME --- 
      const didWin = Math.random() > 0.5; // Random win/loss
      const profitPercentage = Math.random() * 0.8 + 0.1; // Random profit % (10-90%)
      const profitAmount = amountToTrade * profitPercentage;
      let simulatedFinalBalance = simulatedBalanceAfterOpen;
      let profitOrLoss = 0;

      console.log(`------- TRADE CLOSED (SIMULATED) -------`);
      if (didWin) {
          profitOrLoss = profitAmount;
          simulatedFinalBalance = simulatedBalanceAfterOpen + amountToTrade + profitOrLoss; // Return traded amount + profit
          console.log(`TRADE RESULT: WIN`);
          console.log(`PROFIT CALCULATION: ${amountToTrade} * ${profitPercentage.toFixed(4)} = ${profitOrLoss.toFixed(4)} ${selectedAsset}`);
          console.log(`ADDING PROFIT: +${profitOrLoss.toFixed(4)} ${selectedAsset}`);
          console.log(`RETURNING INITIAL AMOUNT: +${amountToTrade} ${selectedAsset}`);
      } else {
          profitOrLoss = -amountToTrade; // Loss is the traded amount
          simulatedFinalBalance = simulatedBalanceAfterOpen; // Amount was already deducted
          console.log(`TRADE RESULT: LOSS`);
          console.log(`LOSS AMOUNT: -${amountToTrade} ${selectedAsset}`);
      }
      console.log(`FINAL SIMULATED BALANCE FOR ${selectedAsset}: ${simulatedFinalBalance.toFixed(4)}`);
      console.log(`----------------------------------------`);

      toast({ title: "Success", description: `Trade ${didWin ? 'Won' : 'Lost'} (Simulated). Profit/Loss: ${profitOrLoss.toFixed(4)} ${selectedAsset}. Refreshing data...` });

      // --- REFRESH PAGE DATA --- 
      router.refresh(); 
      console.log("Trade completed (simulated), router.refresh() called.");

    } catch (error) {
      console.error("Trade error:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to open trade.";
      toast({ title: "Error", description: errorMessage, variant: "destructive" });
      // Log error in caps too?
      console.log(`TRADE FAILED: ${errorMessage.toUpperCase()}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Логуємо зміни пропсів
  useEffect(() => {
    console.log("TradePage Props Updated - initialCryptos:", initialCryptos);
  }, [initialCryptos]);

  // Логуємо зміни вибраного активу та балансу
  useEffect(() => {
    console.log(`Selected asset changed to: ${selectedAsset}. Recalculated Balance: ${getCurrentBalance()}`);
  }, [selectedAsset, cryptos]);

  // Додаємо запит на отримання актуальних балансів
  useEffect(() => {
    if (typeof window !== 'undefined' && userId) {
      console.log(`🔄 Запит балансів для користувача ${userId} та активу ${selectedAsset}`);
      
      fetch(`/api/crypto-balances?user_id=${userId}`)
        .then(response => response.json())
        .then(data => {
          console.log("📊 Отримані дані балансів:", data);
          
          if (data.balances && Array.isArray(data.balances)) {
            // Створюємо копію поточного стану для оновлення
            const updatedCryptos = [...cryptos];
            
            // Оновлюємо баланси для всіх активів
            data.balances.forEach((balanceItem: any) => {
              const assetIndex = updatedCryptos.findIndex(
                crypto => crypto.id.toUpperCase() === balanceItem.asset.toUpperCase()
              );
              
              if (assetIndex !== -1) {
                const balanceValue = parseFloat(balanceItem.balance) || 0;
                const usdtValue = parseFloat(balanceItem.usdtEquivalent) || 0;
                
                console.log(`💰 Баланс ${balanceItem.asset}: ${balanceValue} (${usdtValue} USDT)`);
                
                updatedCryptos[assetIndex] = {
                  ...updatedCryptos[assetIndex],
                  balance: balanceValue,
                  usdtEquivalent: usdtValue
                };
              }
            });
            
            // Оновлюємо стан з новими балансами
            setCryptos(updatedCryptos);
            
            // Відразу перевіряємо поточний вибраний актив
            const selectedCrypto = updatedCryptos.find(
              c => c.id.toUpperCase() === selectedAsset.toUpperCase()
            );
            
            if (selectedCrypto) {
              console.log(`✅ Поточний баланс ${selectedAsset}: ${selectedCrypto.balance}`);
            } else {
              console.log(`❌ Не знайдено баланс для активу ${selectedAsset}`);
            }
          }
        })
        .catch(error => console.error("Error fetching in TradePage:", error));
    }
  }, [userId, selectedAsset]); // Змінено залежності, щоб запит відбувався при зміні активу

  return (
    <div className="p-4 bg-white rounded-lg shadow space-y-4">
      <h2 className="text-lg font-semibold">Open Trade</h2>

      {/* Вибір активу */}
      <Select value={selectedAsset} onValueChange={(value) => setSelectedAsset(value as CryptoId)}>
        <SelectTrigger>
          <SelectValue placeholder="Select Asset" />
        </SelectTrigger>
        <SelectContent>
          {availableAssets.length > 0 ? (
            availableAssets.map((asset) => (
              <SelectItem key={asset.id} value={asset.id}>
                {asset.name} ({asset.symbol})
              </SelectItem>
            ))
          ) : (
            <div className="p-2 text-sm text-gray-500">No visible assets</div>
          )}
        </SelectContent>
      </Select>

       {/* Відображення балансу з більшою видимістю */}
       <div className="p-3 rounded bg-blue-50 border border-blue-100">
         <div className="text-sm text-gray-500">Available Balance:</div>
         <div className="text-lg font-medium">
           {currentBalance.toLocaleString(undefined, { maximumFractionDigits: 8 })} {selectedAsset}
         </div>
         {cryptos.find(c => c.id === selectedAsset)?.usdtEquivalent && (
           <div className="text-sm text-green-600">
             ≈ ${(cryptos.find(c => c.id === selectedAsset)?.usdtEquivalent || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      )}
       </div>

      {/* Сума угоди */}
      <Input
        type="number"
        placeholder="Amount"
        value={tradeAmount}
        onChange={(e) => setTradeAmount(e.target.value)}
        min="0"
        step="any"
      />

      {/* Вибір напрямку */}
      <div className="flex gap-2">
        <Button
          variant={tradeDirection === 'buy' ? 'default' : 'outline'}
          onClick={() => setTradeDirection('buy')}
          className="flex-1 bg-green-500 hover:bg-green-600 text-white"
        >
          Buy / Up
        </Button>
        <Button
          variant={tradeDirection === 'sell' ? 'default' : 'outline'}
          onClick={() => setTradeDirection('sell')}
           className="flex-1 bg-red-500 hover:bg-red-600 text-white"
        >
          Sell / Down
        </Button>
      </div>

      {/* Кнопка відкриття */}
      <Button onClick={handleOpenTrade} disabled={isLoading} className="w-full">
        {isLoading ? "Opening..." : `Open ${tradeDirection.toUpperCase()} Trade`}
      </Button>
    </div>
  );
}