'use client'; // Необхідно для використання хуків useState, useEffect та обробників подій

import React, { useState, useEffect } from 'react';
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

  useEffect(() => {
    setSelectedAsset(getInitialAsset());
  }, [initialCryptos]);

  // Оновлюємо стан при зміні пропсів
  useEffect(() => {
    if (initialCryptos && initialCryptos.length > 0) {
      setCryptos(initialCryptos);
    }
  }, [initialCryptos]);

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
    if (!tradeAmount || isNaN(parseFloat(tradeAmount)) || parseFloat(tradeAmount) <= 0) {
      toast({ title: "Error", description: "Please enter a valid trade amount.", variant: "destructive" });
      return;
    }
    if (!userId || userId === "0") {
       toast({ title: "Error", description: "User not identified.", variant: "destructive" });
       return;
    }

    setIsLoading(true);
    console.log(`Opening ${tradeDirection} trade for ${tradeAmount} ${selectedAsset} for user ${userId}`);

    // --- ВАША ЛОГІКА ВІДКРИТТЯ УГОДИ ---
    // Наприклад, відправка запиту на /api/trade
    try {
      // const response = await fetch('/api/trade', {
      //   method: 'POST',
      //   headers: { 'Content-Type': 'application/json' },
      //   body: JSON.stringify({
      //     userId,
      //     assetId: selectedAsset,
      //     amount: parseFloat(tradeAmount),
      //     direction: tradeDirection,
      //   }),
      // });
      // if (!response.ok) throw new Error('Failed to open trade');
      // const result = await response.json();
      // toast({ title: "Success", description: `Trade opened successfully. ID: ${result.tradeId}` });
      // Тут можна оновити баланси, викликавши функцію з app/page.tsx або через context
      await new Promise(resolve => setTimeout(resolve, 1000)); // Імітація запиту
      toast({ title: "Success", description: "Trade opened (simulated)." });

    } catch (error) {
      console.error("Trade error:", error);
      toast({ title: "Error", description: "Failed to open trade.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
    // ------------------------------------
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