"use client";

import React, { createContext, useContext, useState, useEffect } from 'react';

// Модифікуємо тип UserState, щоб включити статистику
interface UserState {
  userId: string;
  balance: number;
  statistics: {
    white: number;
    green: number;
    red: number;
  } | null;
}

// Початковий стан
const initialState: UserState = {
  userId: '',
  balance: 0,
  statistics: {
    white: 0,
    green: 0,
    red: 0
  }
};

// Контекст для управління станом
const StateContext = createContext<{
  userState: UserState;
  setUserState: React.Dispatch<React.SetStateAction<UserState>>;
}>({
  userState: initialState,
  setUserState: () => {}
});

export const StateProvider = ({ children }: { children: React.ReactNode }) => {
  const [userState, setUserState] = useState<UserState>(initialState);
  
  // Завантаження даних з localStorage при ініціалізації
  useEffect(() => {
    console.log("🔄 Attempting to load state from localStorage");
    const savedState = localStorage.getItem('userState');
    console.log("📂 savedState from localStorage:", savedState);
    
    if (savedState) {
      try {
        let parsedState;
        try {
          parsedState = JSON.parse(savedState);
        } catch (e) {
          console.error("Failed to parse savedState JSON:", e);
          parsedState = {}; // Fallback to empty object
        }
        console.log("✅ Successfully parsed state:", parsedState);
        setUserState(parsedState);
      } catch (e) {
        console.error('❌ Failed to parse saved state', e);
      }
    } else {
      console.log("⚠️ No saved state found in localStorage");
    }
  }, []);
  
  // Збереження даних у localStorage при зміні
  useEffect(() => {
    console.log("⏱️ userState changed:", userState);
    if (userState.userId) {
      console.log("💾 Saving state to localStorage:", userState);
      localStorage.setItem('userState', JSON.stringify(userState));
    }
  }, [userState]);
  
  return (
    <StateContext.Provider value={{ userState, setUserState }}>
      {children}
    </StateContext.Provider>
  );
};

// Hook для використання стану в компонентах
export const useUserState = () => useContext(StateContext);

// У функції fetchUserData для UserDataInitializer додамо завантаження статистики
const fetchUserData = async (userId: string) => {
  try {
    console.log(`🔄 Fetching user data for userId: ${userId}`);
    
    // Отримуємо ім'я таблиці
    const tableName = `stat_${userId}`;
    
    // Отримуємо статистику
    console.log(`📊 Requesting statistics for table:`, tableName);
    const statsResponse = await fetch(`/api/stat?table=${encodeURIComponent(tableName)}&user_id=${userId}&t=${Date.now()}`, {
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      }
    });
    
    if (statsResponse.ok) {
      const statsData = await statsResponse.json();
      console.log(`📊 Statistics data received:`, statsData);
      
      // Оновлюємо стан з статистикою
      setUserState(prev => {
        const stats = statsData.stats || { white: 0, green: 0, red: 0 };
        console.log(`📊 Updating user state with statistics:`, stats);
        const updatedStats = statsData.stats || { white: 0, green: 0, red: 0 };
        // Якщо ми виявили розбіжність між тим що показується і API - виводимо попередження
        if (prev.statistics && 
           (prev.statistics.white !== updatedStats.white || 
            prev.statistics.green !== updatedStats.green ||
            prev.statistics.red !== updatedStats.red)) {
          console.warn("📊 Detected statistics mismatch!");
          console.warn(`   Previous: white=${prev.statistics.white}, green=${prev.statistics.green}, red=${prev.statistics.red}`);
          console.warn(`   Current:  white=${updatedStats.white}, green=${updatedStats.green}, red=${updatedStats.red}`);
        }
        return {
          ...prev,
          userId,
          statistics: stats
        };
      });
    } else {
      console.error(`❌ Failed to fetch statistics:`, await statsResponse.text());
    }
    
    // ... інший код для завантаження балансу ...
    
  } catch (error) {
    console.error("❌ Error fetching user data:", error);
  }
};