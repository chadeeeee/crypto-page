'use client';

import { useState, useCallback } from 'react';
import { toast } from "@/components/ui/use-toast";
import { logTradeClose, logBalanceUpdate } from "./transaction-logger";
import { updateBalanceDirectly, getCurrentBalanceDirect } from "./balance-updater";
import { logUserActivity } from "./activity-logger";

// Типи, які будуть використовуватися
export interface TradeType {
  id: string;
  type: 'buy' | 'sell';
  amount: string;
  timestamp: number;
  expiryTime: number;
  status: string;
  openPrice: number;
  preliminaryResult?: string;
  balanceUpdated?: boolean;
  balanceBefore?: number;
  balanceAfter?: number;
}

interface BalanceHistoryItem {
  timestamp: Date;
  balance: number;
  action: string;
}

export interface UseTradeDetailsResult {
  isClosing: boolean;
  currentPrice: number;
  currentBalance: number | null;
  balanceHistory: BalanceHistoryItem[];
  formatPrice: (price: number) => string;
  formatTime: (timestamp: number) => string;
  resultAmount: string;
  winPercent: number;
  handleCloseTransaction: () => Promise<void>;
  resetBalance: () => Promise<void>;
  setCurrentPrice: (price: number) => void;
  setCurrentBalance: (balance: number | null) => void;
  setBalanceHistory: React.Dispatch<React.SetStateAction<BalanceHistoryItem[]>>;
}

/**
 * Хук для управління логікою деталей угоди
 */
export function useTradeDetails(
  trade: TradeType,
  onClose: () => void,
  onBalanceUpdate?: () => void
): UseTradeDetailsResult {
  const [isClosing, setIsClosing] = useState(false);
  const [currentPrice, setCurrentPrice] = useState(trade.openPrice);
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [balanceHistory, setBalanceHistory] = useState<BalanceHistoryItem[]>([]);

  const formatPrice = (price: number) => price.toFixed(2);
  const formatTime = (timestamp: number) => new Date(timestamp).toLocaleTimeString();

  const winPercent = 0.8;
  const resultAmount = trade.status === "completed"
    ? (Number(trade.amount) * winPercent).toFixed(2)
    : "";

  // Функція для оновлення балансу на сторінці
  const refreshBalance = async () => {
    try {
      const userId = localStorage.getItem('user_id');
      if (!userId) return;

      const response = await fetch(`/api/balance?user_id=${userId}`);
      if (!response.ok) throw new Error('Не вдалося завантажити баланс');
      
      const data = await response.json();
      
      if (data.balance !== undefined) {
        // Оновлюємо баланс на сторінці
        setCurrentBalance(parseFloat(data.balance));
        
        // Викликаємо функцію оновлення в батьківському компоненті, якщо вона є
        if (onBalanceUpdate) {
          onBalanceUpdate();
        }
        
        // Додатково можемо оновити баланс у DOM, якщо є елемент з певним ID
        const balanceElement = document.getElementById('user-balance');
        if (balanceElement) {
          balanceElement.textContent = `${parseFloat(data.balance).toFixed(2)} USDT`;
        }
      }
    } catch (error) {
      console.error('Помилка оновлення балансу:', error);
    }
  };

  // Function to handle trade closing and update balance if profit
  const handleCloseTransaction = async () => {
    try {
      setIsClosing(true);
      
      const userId = localStorage.getItem('user_id');
      if (!userId) {
        toast({
          title: "Помилка",
          description: "ID користувача не знайдено в локальному сховищі",
          variant: "destructive",
        });
        return;
      }
      
      // Додати явний лог, який буде видно у браузері
      console.warn(`
========= TRADE CLOSING - CLIENT SIDE =========
User ID: ${userId}
Trade ID: ${trade.id}
Trade Amount: ${trade.amount}
Trade Type: ${trade.type}
Timestamp: ${new Date().toISOString()}
==============================
      `);
      
      const response = await fetch('/api/close-trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          trade_id: trade.id,
          trade_amount: trade.amount,
          trade_type: trade.type
        })
      });

      if (!response.ok) {
        throw new Error('Failed to close trade');
      }

      const data = await response.json();
      
      // Додати лог результату
      console.warn(`
========= TRADE CLOSED SUCCESSFULLY - CLIENT SIDE =========
Previous Balance: ${currentBalance !== null ? currentBalance.toFixed(2) : 'unknown'} USDT
New Balance: ${data.newBalance.toFixed(2)} USDT
Profit: ${data.profit.toFixed(2)} USDT
==============================
      `);
      
      setCurrentBalance(data.newBalance);
      onBalanceUpdate?.();
      onClose();

    } catch (error) {
      console.error('Error closing trade:', error);
      toast({
        title: "Error",
        description: "Failed to close trade",
        variant: "destructive",
      });
    } finally {
      setIsClosing(false);
    }
  };

  const resetBalance = async () => {
    try {
      const userId = localStorage.getItem('user_id');
      if (!userId) return;
      
      // Оновлюємо баланс на 0 через API
      const response = await fetch('/api/balance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: userId,
          amount: 0,
          reset: true  // Додатковий флаг для скидання
        }),
      });
      
      if (response.ok) {
        toast({
          title: "Баланс скинуто",
          description: "Баланс був скинутий до 0",
          variant: "default",
        });
        
        // Оновлюємо відображення
        setCurrentBalance(0);
        
        // Оновлюємо UI в батьківському компоненті
        if (onBalanceUpdate) {
          onBalanceUpdate();
        }
      }
    } catch (error) {
      console.error("Помилка скидання балансу:", error);
    }
  };

  // Функція завантаження балансу
  const loadBalance = async () => {
    try {
      const userId = localStorage.getItem('user_id');
      if (!userId) {
        console.error("Користувача не знайдено в localStorage");
        return;
      }

      console.log("Завантаження балансу для користувача:", userId);
      const response = await fetch(`/api/balance?user_id=${userId}`);
      
      if (!response.ok) {
        console.error("Помилка HTTP:", response.status, response.statusText);
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
      
      const data = await response.json();
      console.log("Отримано відповідь:", data);
      
      if (data.balance !== undefined) {
        console.log("Отримано баланс:", data.balance);
        setCurrentBalance(parseFloat(data.balance));
      } else {
        console.error("Помилка в даних:", data);
        toast({
          title: "Помилка завантаження балансу",
          description: data.error || "Не вдалося завантажити баланс",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Помилка при завантаженні балансу:", error);
      toast({
        title: "Помилка завантаження балансу",
        description: "Перевірте консоль для деталей",
        variant: "destructive",
      });
    }
  };

  return {
    isClosing,
    currentPrice,
    currentBalance,
    balanceHistory,
    formatPrice,
    formatTime,
    resultAmount,
    winPercent,
    handleCloseTransaction,
    resetBalance,
    setCurrentPrice,
    setCurrentBalance,
    setBalanceHistory
  };
}

// Експортуємо функцію для завантаження балансу окремо
export async function loadUserBalance(setBalance: (balance: number) => void) {
  try {
    const userId = localStorage.getItem('user_id');
    if (!userId) return;

    const response = await fetch(`/api/balance?user_id=${userId}`);
    const data = await response.json();
    if (data.balance !== undefined) {
      setBalance(Number(data.balance));
    }
  } catch (error) {
    console.error('Error loading balance:', error);
  }
}

// Додаємо функцію для розрахунку результату угоди
export function calculateTradeResult(tradeAmount: number, tradeType: 'buy' | 'sell'): {
  profit: number;
  totalAmount: number;
  isWin: boolean;
} {
  // Симулюємо випадковий результат (в реальності тут буде ваша логіка)
  const isWin = Math.random() > 0.5;
  const winPercent = 0.8; // 80% від ставки
  const profit = isWin ? tradeAmount * winPercent : -tradeAmount;
  const totalAmount = isWin ? tradeAmount + profit : 0;

  return { profit, totalAmount, isWin };
}

// Модифікуємо функцію відкриття угоди
export async function handleTrade(userId: string, tradeAmount: number, tradeType: 'buy' | 'sell'): Promise<void> {
  try {
    // Виводимо інформацію про відкриття угоди
    console.warn(`
========= TRADE OPENED =========
User ID: ${userId}
Trade Amount: ${tradeAmount} USDT
Trade Type: ${tradeType}
Timestamp: ${new Date().toISOString()}
==============================
    `);

    // Одразу розраховуємо результат
    const { profit, totalAmount, isWin } = calculateTradeResult(tradeAmount, tradeType);

    // Виводимо результат
    console.warn(`
========= TRADE RESULT =========
Result: ${isWin ? 'WIN' : 'LOSS'}
Profit: ${profit.toFixed(2)} USDT
Total Amount: ${totalAmount.toFixed(2)} USDT
==============================
    `);

    // Оновлюємо баланс з результатом
    const response = await fetch('/api/update-balance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: userId,
        amount: totalAmount,
        operation: 'trade_result',
        trade_details: {
          type: tradeType,
          initial_amount: tradeAmount,
          profit: profit,
          is_win: isWin
        }
      })
    });

    if (!response.ok) {
      throw new Error('Failed to update balance');
    }

    const result = await response.json();
    
    // Виводимо оновлений баланс
    console.warn(`
========= BALANCE UPDATED =========
Previous Balance: ${result.previousBalance} USDT
New Balance: ${result.newBalance} USDT
Change: ${(result.newBalance - result.previousBalance).toFixed(2)} USDT
================================
    `);

  } catch (error) {
    console.error('Error processing trade:', error);
  }
}