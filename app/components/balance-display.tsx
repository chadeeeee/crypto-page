"use client";

import { useUserState } from '@/lib/state-context';
import { useEffect } from 'react';

export function BalanceDisplay() {
  const { userState, setUserState } = useUserState();
  
  // Перевірка при завантаженні компонента
  useEffect(() => {
    console.log("💰 Balance component mounted, userState:", userState);
    
    // Якщо ID є, але балансу немає - завантажуємо баланс
    if (userState.userId && userState.balance === 0) {
      console.log("🔄 Attempting to load balance for user:", userState.userId);
      fetchUserBalance(userState.userId);
    }
  }, [userState.userId]);
  
  const fetchUserBalance = async (userId) => {
    try {
      const response = await fetch(`/api/balance?user_id=${userId}&t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        }
      });
      if (response.ok) {
        const data = await response.json();
        console.log("💰 Fetched balance:", data.balance);
        
        // Оновлюємо тільки баланс, зберігаючи решту даних
        setUserState(prev => ({
          ...prev,
          balance: parseFloat(data.balance) || 0
        }));
      }
"use client";

import { useUserState } from '@/lib/state-context';
import { useEffect } from 'react';

export function BalanceDisplay() {
  const { userState, setUserState } = useUserState();
  
  // Перевірка при завантаженні компонента
  useEffect(() => {
    console.log("💰 Balance component mounted, userState:", userState);
    
    // Якщо ID є, але балансу немає - завантажуємо баланс
    if (userState.userId && userState.balance === 0) {
      console.log("🔄 Attempting to load balance for user:", userState.userId);
      fetchUserBalance(userState.userId);
    }
  }, [userState.userId]);
  
"use client";

import { useUserState } from '@/lib/state-context';
import { useEffect } from 'react';

export function BalanceDisplay() {
  const { userState, setUserState } = useUserState();
  
  // Перевірка при завантаженні компонента
  useEffect(() => {
    console.log("💰 Balance component mounted, userState:", userState);
    
    // Якщо ID є, але балансу немає - завантажуємо баланс
    if (userState.userId && userState.balance === 0) {
      console.log("🔄 Attempting to load balance for user:", userState.userId);
      fetchUserBalance(userState.userId);
    }
  }, [userState.userId]);
  
  const fetchUserBalance = async (userId) => {
    try {
      const response = await fetch(`/api/user-balance?userId=${userId}`);
      if (response.ok) {
        const data = await response.json();
        console.log("💰 Fetched balance:", data.balance);
        
        // Оновлюємо тільки баланс, зберігаючи решту даних
        setUserState(prev => ({
          ...prev,
          balance: data.balance
        }));
      }
    } catch (error) {
      console.error("Failed to fetch balance:", error);
    }
  };
  
  return (
    <div>
      <h2>Баланс: {userState.balance} USDT</h2>
    </div>
  );
}
