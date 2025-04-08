"use client";

import { useUserState } from '@/lib/state-context';
import { useEffect } from 'react';

export function BalanceDisplay() {
  const { userState, setUserState } = useUserState();
  
  // Перевірка при завантаженні компонента
  useEffect(() => {
    console.log("💰 Balance component mounted, userState:", userState);
    // Форматуємо баланс з двома десятковими знаками
    const formattedBalance = userState.balance.toFixed(2);
    console.log("💰 Current balance:", formattedBalance, "USDT");
    
    // Якщо ID є, але балансу немає - завантажуємо баланс
    if (userState.userId && userState.balance === 0) {
      console.log("🔄 Attempting to load balance for user:", userState.userId);
      fetchUserBalance(userState.userId);
    }
  }, [userState.userId, userState.balance]);
  
  const fetchUserBalance = async (userId: string) => {
    try {
      console.log(`💰 Fetching combined balance for userId: ${userId}`);
      const response = await fetch(`/api/crypto-balances?user_id=${userId}&t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        
        if (data.success && data.totalUsdtBalance !== undefined) {
          // Get the total balance calculated from USDT, RUB, KZT, BYN
          const newBalance = parseFloat(data.totalUsdtBalance) || 0;
          const balanceWithFormat = newBalance.toFixed(2);
          console.log("💰 Fetched combined balance (USDT+RUB+KZT+BYN):", balanceWithFormat, "USDT");
          
          // Update the state with the combined balance
          setUserState(prev => {
            console.log("💰 Previous balance:", prev.balance.toFixed(2), "USDT, new combined balance:", newBalance.toFixed(2), "USDT");
            return {
              ...prev,
              balance: newBalance
            };
          });
          
          // Add log after state update
          setTimeout(() => console.log("💰 Balance after update:", userState.balance.toFixed(2), "USDT"), 0);
        } else {
          console.error("❌ Invalid response format from crypto-balances:", data);
        }
      } else {
        console.error("❌ Failed to fetch balance:", await response.text());
      }
    } catch (error) {
      console.error("❌ Failed to fetch balance:", error);
    }
  };
  
  // Додаємо лог при кожному рендері з правильним форматуванням
  console.log("💰 Rendering BalanceDisplay component with balance:", userState.balance.toFixed(2), "USDT");
  
  return (
    <div>
      {/* Відображаємо баланс з двома десятковими знаками */}
      <h2>Баланс: {userState.balance.toFixed(2)} USDT</h2>
    </div>
  );
}
