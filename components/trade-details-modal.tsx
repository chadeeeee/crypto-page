// components/trade-details-modal.tsx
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
  
  // Изменяем useEffect, чтобы он срабатывал и для закрытых сделок без profitLoss
  useEffect(() => {
    // Рассчитываем результат, если:
    // 1. Сделка активна ИЛИ
    // 2. Сделка закрыта, но profitLoss не определен
    if (isOpen && trade && (
        trade.status === 'active' || 
        (trade.status === 'completed' && (trade.profitLoss === undefined || trade.profitLoss === null))
      )) {
      const userId = trade.userId || safeLocalStorage.getItem("user_id");
      if (userId && trade.amount) {
        console.log("Расчет результата для", trade.status === 'active' ? "активной" : "закрытой", "сделки");
        
        fetch(`/api/user-settings?userId=${userId}&t=${Date.now()}`, { cache: 'no-store' })
          .then(res => res.json())
          .then(settings => {
            const isWin = settings.sdelka_mode === 'win' || settings.sdelka_mode === 'on';
            
            const winPercent = 
              settings.win_percent && 
              typeof settings.win_percent === 'number' && 
              settings.win_percent > 0 
                ? settings.win_percent 
                : 0.8;
                
            const amount = parseFloat(trade.amount);
            let profit;
            
            if (isWin) {
              profit = amount * winPercent;
        } else {
              profit = -amount;
            }
            
            setCalculatedResult(Math.round(profit * 100) / 100);
          })
          .catch(err => {
            console.error("Error calculating result for display:", err);
          });
      }
    }
  }, [isOpen, trade]);

  if (!isOpen || !trade) {
    return null;
  }

  const formatTime = (timestamp: number): string => {
    const date = new Date(timestamp);
    return `${date.getHours()}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;
  };

  // Функция для форматирования времени экспирации
  const formatExpirationTime = (timestamp: number): string => {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit'
    });
  };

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
            <div className="font-medium">
              {trade.timestamp 
                ? new Date(trade.timestamp).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'}) 
                : '—'}
            </div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">Экспирация</div>
            <div className="font-medium">
              {trade.expiryTime 
                ? new Date(trade.expiryTime).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'}) 
                : '—'}
            </div>
          </div>
          
          <div>
            <div className="text-gray-500 text-sm">
              {trade.status === 'active' ? 'Предварительный результат' : 'Результат'}
            </div>
            <div className={`font-medium ${
              // Для активних угод завжди червоний, для закритих - залежно від результату
              trade.status === 'active' ? 'text-red-500' : 
              ((calculatedResult !== null && calculatedResult > 0) || 
               (trade.profitLoss !== undefined && trade.profitLoss > 0) 
                ? 'text-green-500' 
                : 'text-red-500')
            }`}>
              {trade.status === 'active' 
                // Для активних угод завжди показуємо від'ємну суму ставки
                ? `-${parseFloat(trade.amount).toFixed(2)} USDT`
                // Для закритих угод показуємо результат (профіт або збиток)
                : (trade.profitLoss !== undefined && trade.profitLoss !== null
                    ? `${trade.profitLoss > 0 ? '+' : ''}${trade.profitLoss.toFixed(2)} USDT` 
                    : (calculatedResult !== null 
                        ? `${calculatedResult > 0 ? '+' : ''}${calculatedResult.toFixed(2)} USDT` 
                        : 'Расчет результата...'))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}