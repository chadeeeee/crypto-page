"use client";

import { X } from "lucide-react";
import { useState, useEffect } from "react";
import { isBrowser, safeLocalStorage } from "@/lib/client-utils";
import { calculateTradeResult, type TradeType } from "@/lib/trade-details-handler";

interface TradeDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  trade: TradeType | null;
  onBalanceUpdate?: () => void;
}

// Модальное окно "read-only" для отображения информации о сделке
export function TradeDetailsModal({ isOpen, onClose, trade, onBalanceUpdate }: TradeDetailsModalProps) {
  // Состояние для хранения расчетного результата
  const [calculatedResult, setCalculatedResult] = useState<number | null>(null);
  
  useEffect(() => {
    setCalculatedResult(null); 
    if (isOpen && trade) {
      const userId = localStorage.getItem('user_id');
      if (!userId) {
        console.error("Не вдалося знайти user_id");
        return;
      }
      
      // Отримуємо актуальний sdelka_mode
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
        let profit;
        
        // Якщо угода вже закрита, використовуємо збережений result
        if (trade.status === 'completed' && trade.profitLoss !== undefined) {
          profit = parseFloat(trade.profitLoss);
          
          // Перевіряємо відповідність режиму
          const isCorrectProfit = (isWin && profit > 0) || (!isWin && profit < 0);
          
          if (!isCorrectProfit) {
            // Якщо результат не відповідає режиму, розраховуємо правильний
            if (isWin) {
              profit = amount * 0.8; // 80% прибутку для режиму win
            } else {
              profit = -amount; // Повна втрата для режиму off
            }
            
            // І виправляємо в базі даних
            console.log(`Виправляємо невідповідний результат угоди з ${trade.profitLoss} на ${profit}`);
            
            fetch(`/api/fix-trade`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                userId,
                tradeId: trade.id
              }),
            })
            .then(response => {
              if (!response.ok) {
                throw new Error(`Помилка виправлення угоди: ${response.status}`);
              }
              return response.json();
            })
            .then(data => {
              console.log('Угоду успішно виправлено:', data);
              if (onBalanceUpdate) {
                onBalanceUpdate(); // Оновлюємо баланс
              }
            })
            .catch(err => {
              console.error("Помилка при виправленні угоди:", err);
            });
          }
        } else {
          // Для відкритих угод розраховуємо очікуваний результат на основі режиму
          if (isWin) {
            profit = amount * 0.8;
          } else {
            profit = -amount;
          }
        }
        
        const roundedProfit = Math.round(profit * 100) / 100;
        console.log(`Розраховано прибуток для відображення: ${roundedProfit} (режим ${userData.sdelka_mode})`);
        setCalculatedResult(roundedProfit);
      })
      .catch(err => {
        console.error("Помилка при обчисленні результату:", err);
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
  const displayProfitLoss = typeof trade.profit_loss === 'number' && !isNaN(trade.profit_loss)
    ? trade.profit_loss
    : calculatedResult; // Використовуємо calculatedResult, якщо profit_loss недійсний або відсутній
  
  const profitLossText = typeof displayProfitLoss === 'number' && !isNaN(displayProfitLoss)
    ? `${displayProfitLoss >= 0 ? '+' : ''}${displayProfitLoss.toFixed(2)} USDT`
    : '—';
    
  const profitLossColor = typeof displayProfitLoss === 'number' && !isNaN(displayProfitLoss)
    ? (displayProfitLoss >= 0 ? 'text-green-500' : 'text-red-500')
    : 'text-gray-500';
  // --- Кінець логіки результату ---

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white text-black rounded-xl w-full max-w-sm shadow-md">
        <div className="flex justify-between items-center p-4 border-b">
          <div className="font-medium text-lg">Детали сделки</div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        
        <div className="p-4 space-y-4">
          <div>
            <div className="text-gray-500 text-sm">Статус</div>
            <div className="font-medium">{trade.status === 'active' ? 'Сделка активна' : 'Сделка закрыта'}</div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">Тип операции</div>
            <div className="font-medium">{trade.type === 'buy' ? 'Покупка' : 'Продажа'}</div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">Цена открытия</div>
            <div className="font-medium">{trade.openPrice || '—'}</div>
          </div>
          
          {/* {trade.status === 'completed' && (
            <div>
              <div className="text-gray-500 text-sm">Цена закрытия</div>
              <div className="font-medium">{trade.closePrice || '—'}</div>
            </div>
          )} */}
          
          <div>
            <div className="text-gray-500 text-sm">Время открытия</div>
            <div className="font-medium">{formatDisplayTime(trade.timestamp)}</div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">Экспирация</div>
            <div className="font-medium">{formatDisplayTime(trade.expiryTime)}</div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">Результат</div>
            <div className={`font-medium ${profitLossColor}`}>
              {profitLossText}
            </div>
          </div>
        </div>
        
        {/* {trade && trade.status === 'completed' && (
          <div className="flex space-x-2 mt-4">
            <button
              onClick={() => {
                const userId = localStorage.getItem('user_id');
                if (!userId) {
                  alert('Не вдалося знайти user_id');
                  return;
                }
                
                fetch(`/api/fix-trade`, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    userId,
                    tradeId: trade.id
                  }),
                })
                .then(response => response.json())
                .then(data => {
                  alert(`Угоду виправлено: ${JSON.stringify(data)}`);
                  if (onBalanceUpdate) {
                    onBalanceUpdate();
                  }
                })
                .catch(err => {
                  alert(`Помилка: ${err.message}`);
                });
              }}
              className="px-4 py-2 bg-blue-500 text-white rounded"
            >
              Виправити результат угоди
            </button>
            
            <button
              onClick={() => {
                const userId = localStorage.getItem('user_id');
                if (!userId) {
                  alert('Не вдалося знайти user_id');
                  return;
                }
                
                fetch(`/api/FORCE-fix-all`, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({ userId }),
                })
                .then(response => response.json())
                .then(data => {
                  alert(`Всі угоди виправлено і баланс оновлено: ${JSON.stringify(data)}`);
                  if (onBalanceUpdate) {
                    onBalanceUpdate();
                  }
                  onClose(); // Закриваємо модальне вікно
                })
                .catch(err => {
                  alert(`Помилка: ${err.message}`);
                });
              }}
              className="px-4 py-2 bg-red-500 text-white rounded"
            >
              Перерахувати баланс
            </button>
          </div>
        )} */}
      </div>
    </div>
  );
}
