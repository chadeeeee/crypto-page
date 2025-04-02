'use client'; // Необхідно для використання хуків useState, useEffect та обробників подій

import React, { useState, useEffect, useMemo } from 'react';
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

  // Починаємо з 'USDT', якщо він є видимим, інакше 'BTC' або перший видимий
  const initialAsset = useMemo(() => {
      if (!initialCryptos || initialCryptos.length === 0) {
          return "USDT"; // Дефолтне значення, якщо немає даних
      }
      
      const usdt = initialCryptos.find(c => c.id === 'USDT' && c.isVisible);
      if (usdt) return usdt.id;
      const btc = initialCryptos.find(c => c.id === 'BTC' && c.isVisible);
      if (btc) return btc.id;
      const firstVisible = initialCryptos.find(c => c.isVisible);
      return firstVisible?.id ?? "BTC"; // Запасний варіант
  }, [initialCryptos]); // Перераховуємо тільки при зміні initialCryptos

  const [selectedAsset, setSelectedAsset] = useState<CryptoId>(initialAsset);
  const [tradeAmount, setTradeAmount] = useState('');
  const [tradeDirection, setTradeDirection] = useState<'buy' | 'sell'>('buy');
  const [isLoading, setIsLoading] = useState(false);
  
  // Ініціалізуємо локальний стан з дефолтним значенням
  const [cryptos, setCryptos] = useState<Crypto[]>(initialCryptos || []);

  // Оновлюємо selectedAsset, якщо initialAsset змінився (наприклад, після завантаження даних)
  useEffect(() => {
      setSelectedAsset(initialAsset);
  }, [initialAsset]);

  // Оновлюємо стан при зміні пропсів з перевіркою на undefined
  useEffect(() => {
      if (initialCryptos) {
          setCryptos(initialCryptos);
      }
  }, [initialCryptos]);

  // Використовуємо useMemo для оптимізації пошуку балансу
  const currentBalance = useMemo(() => {
    console.log(`Calculating balance for: ${selectedAsset}`);
    console.log("Current cryptos array:", cryptos); // Показуємо масив, в якому шукаємо
    const assetData = cryptos.find(c => c.id.toUpperCase() === selectedAsset.toUpperCase()); // Пошук без урахування регістру
    console.log(`Found asset data for ${selectedAsset}:`, assetData);
    return assetData?.balance ?? 0;
  }, [cryptos, selectedAsset]); // Перераховуємо тільки при зміні cryptos або selectedAsset

  const availableAssets: Crypto[] = useMemo(() => {
      console.log("Filtering available assets from:", cryptos);
      return cryptos.filter(c => c.isVisible);
  }, [cryptos]); // Перераховуємо тільки при зміні cryptos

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
      console.log(`Selected asset changed to: ${selectedAsset}. Recalculated Balance: ${currentBalance}`);
  }, [selectedAsset, currentBalance]);

  // Додаємо запит на отримання актуальних балансів
  useEffect(() => {
    if (typeof window !== 'undefined' && userId && cryptos && cryptos.length > 0) {
      fetch(`/api/crypto-balances?user_id=${userId}`)
        .then(response => response.json())
        .then(data => {
          console.log("TradePage directly fetched balances:", data);
          
          if (data.balances && Array.isArray(data.balances)) {
            // Створюємо копію поточного стану для оновлення
            const updatedCryptos = [...cryptos];
            
            // Оновлюємо баланси для всіх активів
            data.balances.forEach((balanceItem: any) => {
              const assetIndex = updatedCryptos.findIndex(
                crypto => crypto.id.toUpperCase() === balanceItem.asset.toUpperCase()
              );
              
              if (assetIndex !== -1) {
                updatedCryptos[assetIndex] = {
                  ...updatedCryptos[assetIndex],
                  balance: parseFloat(balanceItem.balance) || 0
                };
              }
            });
            
            // Оновлюємо стан з новими балансами
            setCryptos(updatedCryptos);
            console.log("Updated cryptos with fresh balances:", updatedCryptos);
          }
        })
        .catch(error => console.error("Error fetching in TradePage:", error));
    }
  }, [userId, cryptos.length]); // Додаємо cryptos.length щоб не створювати нескінченний цикл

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

       {/* Відображення балансу */}
       <div className="text-sm text-gray-600">
         Available: {currentBalance.toLocaleString(undefined, { maximumFractionDigits: 8 })} {selectedAsset}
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