"use client";

import { useEffect } from 'react';
import { useUserState } from '@/lib/state-context';

export function UserDataInitializer() {
  const { userState, setUserState } = useUserState();
  
  useEffect(() => {
    // Перевіряємо localStorage при завантаженні
    const storedUserId = localStorage.getItem('userId');
    
    console.log("🔍 Checking localStorage on page load");
    console.log("📋 Stored userId:", storedUserId);
    console.log("📋 Current userState:", userState);
    
    // Якщо в стані немає userId, але є в localStorage, відновлюємо стан
    if (!userState.userId && storedUserId) {
      console.log("🔄 Restoring user state from localStorage userId");
      
      // Відновлюємо дані користувача
      fetchUserData(storedUserId);
    }
  }, [userState.userId]);
  
  const fetchUserData = async (userId: string) => {
    try {
      console.log(`🔄 Fetching user data for userId: ${userId}`);
      
      // Проверяем таблицу пользователя
      await fetch('/api/create-user-table', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
      });
      
      // Получаем баланс
      console.log(`💰 Requesting balance for user: ${userId}`);
      const balanceResponse = await fetch(`/api/balance?user_id=${userId}`);
      if (balanceResponse.ok) {
        const balanceData = await balanceResponse.json();
        const balance = parseFloat(balanceData.balance) || 0;
        
        // Логируем перед обновлением состояния с форматированием
        console.log("💰 User initialization - fetched balance:", balance.toFixed(2), "USDT");
        
        const prevState = { ...userState };
        console.log("💰 User initialization - previous balance:", prevState.balance.toFixed(2), "USDT");
        
        setUserState(prev => {
          console.log("💰 Updating user state with balance:", balance.toFixed(2), "USDT (previous:", prev.balance.toFixed(2), "USDT)");
          return {
            ...prev,
            userId,
            balance: balance,
            statistics: null
          };
        });
        
        console.log("✅ User state restored with balance:", balance.toFixed(2), "USDT");
      } else {
        console.error("❌ Failed to fetch balance:", await balanceResponse.text());
      }
    } catch (error) {
      console.error("❌ Error fetching user data:", error);
    }
  };
  
  return null; // Цей компонент нічого не рендерить
} 