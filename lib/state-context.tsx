"use client";

import React, { createContext, useContext, useState, useEffect } from 'react';

// Тип для користувацького стану
type UserState = {
  userId: string;
  balance: number;
  statistics: any;
};

// Початковий стан
const initialState: UserState = {
  userId: '',
  balance: 0,
  statistics: null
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
        const parsedState = JSON.parse(savedState);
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