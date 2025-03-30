"use client";

import { useUserState } from '@/lib/state-context';

export function LoginForm() {
  const { setUserState } = useUserState();
  
  const handleLogin = async (credentials) => {
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        body: JSON.stringify(credentials)
      });
      
      if (response.ok) {
        const userData = await response.json();
        console.log("👤 User data received:", userData);
        
        // Переконайтеся, що userId є рядком
        const userId = String(userData.userId || '');
        
        if (!userId) {
          console.error("❌ No userId received from API");
          return;
        }
        
        // Створюємо таблицю для користувача, якщо її немає
        try {
          await fetch('/api/create-user-table', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId })
          });
        } catch (tableError) {
          console.error("❌ Error creating user table:", tableError);
        }
        
        // Зберігаємо дані в глобальному стані
        setUserState({
          userId,
          balance: userData.balance || 0,
          statistics: userData.statistics || null
        });
        
        // Також зберігаємо userId окремо
        localStorage.setItem('userId', userId);
        
        // Додайте код для негайного оновлення статистики
        try {
          const tableName = `stat_${userId}`;
          const statResponse = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}`);
          if (statResponse.ok) {
            const statsData = await statResponse.json();
            console.log("📊 Fetched statistics after login:", statsData);
            
            setUserState(prev => ({
              ...prev,
              statistics: statsData.stats
            }));
          }
        } catch (statError) {
          console.error("📊 Error fetching statistics after login:", statError);
        }
      }
    } catch (error) {
      console.error('Login failed', error);
    }
  };
  
  // ...
} 