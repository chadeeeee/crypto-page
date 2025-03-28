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
  }, []);
  
  const fetchUserData = async (userId) => {
    try {
      // Спочатку перевіряємо таблицю користувача
      await fetch('/api/create-user-table', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
      });
      
      // Отримуємо баланс
      const balanceResponse = await fetch(`/api/balance?userId=${userId}`);
      if (balanceResponse.ok) {
        const balanceData = await balanceResponse.json();
        
        // Відновлюємо стан
        setUserState({
          userId,
          balance: balanceData.balance || 0,
          statistics: null
        });
        
        console.log("✅ User state restored with balance:", balanceData.balance);
      }
    } catch (error) {
      console.error("❌ Error fetching user data:", error);
    }
  };
  
  return null; // Цей компонент нічого не рендерить
} 