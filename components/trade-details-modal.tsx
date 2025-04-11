"use client";

import { X } from "lucide-react";
import { useState, useEffect } from "react";
import { isBrowser, safeLocalStorage } from "@/lib/client-utils";
import { calculateTradeResult, type TradeType } from "@/lib/trade-details-handler";
import { translations } from "@/utils/translations";
import type { Language } from "@/app/types/app";

interface TradeDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  trade: TradeType | null;
  onBalanceUpdate?: () => void;
  language?: Language;
}

// Модальное окно "read-only" для отображения информации о сделке
export function TradeDetailsModal({ isOpen, onClose, trade, onBalanceUpdate, language = 'ru' }: TradeDetailsModalProps) {
  // Состояние для хранения расчетного результата
  const [calculatedResult, setCalculatedResult] = useState<number | null>(null);
  const [winPercent, setWinPercent] = useState<number | null>(null);
  
  useEffect(() => {
    setCalculatedResult(null);
    setWinPercent(null);
    if (isOpen && trade) {
      const userId = localStorage.getItem('user_id');
      if (!userId) {
        console.error("Не вдалося знайти user_id");
        return;
      }
      
      // Отримуємо налаштування користувача з таблиці settings
      fetch(`/api/user-settings?userId=${userId}&t=${Date.now()}`, { 
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        }
      })
      .then(response => {
        if (!response.ok) {
          throw new Error(`Помилка запиту налаштувань: ${response.status}`);
        }
        return response.json();
      })
      .then(settingsData => {
        console.log("Отримано налаштування користувача (RAW):", JSON.stringify(settingsData));
        
        // --- Покращена логіка парсингу win_percent ---
        const rawWinPercent = settingsData.win_percent;
        console.log(`Raw win_percent value: ${rawWinPercent}, type: ${typeof rawWinPercent}`);
        
        let parsedWinPercent = parseFloat(rawWinPercent); // Спробуємо parseFloat напряму
        console.log(`Attempted parseFloat on '${rawWinPercent}', result: ${parsedWinPercent}`);

        // Перевірка на валідність числа (NaN або <= 0)
        if (isNaN(parsedWinPercent) || parsedWinPercent <= 0) {
          const defaultValue = 0.8;
          console.warn(`win_percent ('${rawWinPercent}') is invalid after parsing or non-positive. Using default value: ${defaultValue}`);
          parsedWinPercent = defaultValue;
        } else {
          console.log(`Parsed win_percent successfully: ${parsedWinPercent}`);
        }
        // --- Кінець покращеної логіки ---
        
        console.log("Фінально використовуємо win_percent:", parsedWinPercent);
        setWinPercent(parsedWinPercent);
        
        // Отримуємо sdelka_mode з таблиці user
        fetch(`/api/user/${userId}?t=${Date.now()}`, { 
          headers: {
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0"
          }
        })
        .then(response => {
          if (!response.ok) {
            throw new Error(`Помилка запиту: ${response.status}`);
          }
          return response.json();
        })
        .then(userData => {
          console.log("Отримано дані користувача:", userData);
          const isWin = userData.sdelka_mode === 'true' || userData.sdelka_mode === 'win';
          
          const amount = parseFloat(trade.amount);
          let profit: number;
          
          // Якщо угода вже закрита, використовуємо збережений result
          if (trade.status === 'completed' && trade.profitLoss !== undefined && !isNaN(Number(trade.profitLoss))) {
            profit = Number(trade.profitLoss);
            console.log(`Використовуємо збережений результат для завершеної угоди: ${String(profit)}`);
            
            // --- ВИДАЛЕНО БЛОК ПЕРЕВІРКИ ТА ВИПРАВЛЕННЯ РЕЗУЛЬТАТУ ---
            // Видалено логіку перевірки isCorrectProfit та виклик fetch('/api/fix-trade')
            // Тепер для завершених угод завжди показується історичний результат.
            // --- КІНЕЦЬ ВИДАЛЕНОГО БЛОКУ ---

          } else {
            // Для відкритих угод розраховуємо очікуваний результат на основі режиму та win_percent
            if (isWin) {
              // Розрахунок прибутку за формулою: ставка * win_percent (або win_percent/100, якщо > 1)
              if (parsedWinPercent > 1) {
                profit = amount * (parsedWinPercent / 100);
              } else {
                profit = amount * parsedWinPercent;
              }
            } else {
              profit = -amount; // Повна втрата для режиму off
            }
            console.log(`Розраховуємо потенційний результат для активної угоди (режим ${userData.sdelka_mode}, win_percent=${String(parsedWinPercent)}): ${String(profit)}`);
          }
          
          // Округлюємо до двох знаків після коми лише якщо profit - це число
          const roundedProfit = typeof profit === 'number' ? Math.round(profit * 100) / 100 : null; 
          
          console.log(`Встановлюємо calculatedResult: ${roundedProfit}`);
          setCalculatedResult(roundedProfit);
        })
        .catch(err => {
          console.error("Помилка при обчисленні результату:", err);
        });
      })
      .catch(err => {
        console.error("Помилка при отриманні налаштувань користувача:", err);
      });
    }
  }, [isOpen, trade, onBalanceUpdate]);

  if (!isOpen || !trade) {
    return null;
  }

  // --- Додаємо логування для відладки часу ---
  console.log("TradeDetailsModal received trade:", trade);
  console.log("Timestamp value:", trade.timestamp, typeof trade.timestamp);
  console.log("ExpiryTime value:", trade.expiryTime, typeof trade.expiryTime);
  // --- Кінець логування ---

  // --- Переносимо форматування часу в окрему функцію для чистоти ---
  const formatDisplayTime = (value: any): string => {
    const timestamp = Number(value); // Спробуємо перетворити на число
    if (timestamp && !isNaN(timestamp) && timestamp > 0) {
      try {
        return new Date(timestamp).toLocaleTimeString([], { 
          hour: '2-digit', 
          minute: '2-digit', 
          second: '2-digit' 
        });
      } catch (e) {
        console.error("Error formatting time:", value, e);
        return 'Invalid Date'; // Помилка форматування
      }
    }
    return '—'; // Недійсне або відсутнє значення
  };
  // --- Кінець змін ---

  // --- Логіка для визначення, яке значення результату показати ---
  const displayProfitLoss = typeof trade.profitLoss === 'number' && !isNaN(Number(trade.profitLoss))
    ? Number(trade.profitLoss)
    : calculatedResult; // Використовуємо calculatedResult, якщо profitLoss недійсний або відсутній
  
  const profitLossText = typeof displayProfitLoss === 'number' && !isNaN(displayProfitLoss)
    ? `${displayProfitLoss >= 0 ? '+' : ''}${displayProfitLoss.toFixed(2)} USDT`
    : '—';
    
  const profitLossColor = typeof displayProfitLoss === 'number' && !isNaN(displayProfitLoss)
    ? (displayProfitLoss >= 0 ? 'text-green-500' : 'text-red-500')
    : 'text-gray-500';
  // --- Кінець логіки результату ---

  // Формула расчета для отображения
  const getProfitFormula = (): string => {
    const amount = parseFloat(trade.amount);
    
    if (typeof winPercent !== 'number') return '—';
    
    if (trade.status === 'completed' && trade.profitLoss !== undefined) {
      return language === 'ru' 
        ? 'Исторический результат сделки' 
        : 'Historical trade result';
    }
    
    if (winPercent > 1) {
      return `${amount} × (${winPercent}%) = ${amount * (winPercent / 100)} USDT`;
    } else {
      return `${amount} × ${winPercent} = ${amount * winPercent} USDT`;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white text-black rounded-xl w-full max-w-sm shadow-md">
        <div className="flex justify-between items-center p-4 border-b">
          <div className="font-medium text-lg">{translations.dealDetails?.[language] || 'Детали сделки'}</div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        
        <div className="p-4 space-y-4">
          <div>
            <div className="text-gray-500 text-sm">{translations.status?.[language] || 'Статус'}</div>
            <div className="font-medium">
              {trade.status === 'active' 
                ? translations.activeDeal?.[language] || 'Сделка активна' 
                : translations.closedDeal?.[language] || 'Сделка закрыта'}
            </div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">{translations.operationType?.[language] || 'Тип операции'}</div>
            <div className="font-medium">
              {trade.type === 'buy' 
                ? translations.purchase?.[language] || 'Покупка'
                : translations.sale?.[language] || 'Продажа'}
            </div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">{translations.openingPrice?.[language] || 'Цена открытия'}</div>
            <div className="font-medium">{trade.openPrice || '—'}</div>
          </div>
          
          {/* {trade.status === 'completed' && (
            <div>
              <div className="text-gray-500 text-sm">Цена закрытия</div>
              <div className="font-medium">{trade.closePrice || '—'}</div>
            </div>
          )} */}
          
          <div>
            <div className="text-gray-500 text-sm">{translations.openingTime?.[language] || 'Время открытия'}</div>
            <div className="font-medium">{formatDisplayTime(trade.timestamp)}</div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">{translations.expiration?.[language] || 'Экспирация'}</div>
            <div className="font-medium">{formatDisplayTime(trade.expiryTime)}</div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">{translations.result?.[language] || 'Результат'}</div>
            <div className={`font-medium ${profitLossColor}`}>
              {profitLossText}
            </div>
          </div>
          
          {/* Показываем win_percent и формулу расчета */}
          {/* <div>
            <div className="text-gray-500 text-sm">Win Percent</div>
            <div className="font-medium">
              {winPercent !== null ? (winPercent > 1 ? `${winPercent}%` : `${winPercent * 100}%`) : '—'}
            </div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">{language === 'ru' ? 'Формула расчета' : 'Calculation Formula'}</div>
            <div className="font-medium text-sm">
              {getProfitFormula()}
            </div>
          </div> */}
        </div>

      </div>
    </div>
  );
}
