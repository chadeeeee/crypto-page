'use client';

import { ArrowLeft } from "lucide-react";
import { useEffect } from "react";
import { useTradeDetails, loadUserBalance, type TradeType } from "../lib/trade-details-handler";
import { logUserActivity } from "../lib/activity-logger";

interface TradeDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  trade: TradeType;
  onBalanceUpdate?: () => void;
}

export function TradeDetailsModal({ isOpen, onClose, trade, onBalanceUpdate }: TradeDetailsModalProps) {
  if (!isOpen) return null;
  
  const {
    isClosing,
    currentBalance,
    balanceHistory,
    formatPrice,
    formatTime,
    resultAmount,
    handleCloseTransaction,
    resetBalance,
    setCurrentBalance
  } = useTradeDetails(trade, onClose, onBalanceUpdate);
  
  // Логуємо відкриття модального вікна
  useEffect(() => {
    if (isOpen) {
      // Логуємо відкриття модального вікна деталей угоди
      logUserActivity('modal_open', {
        component: 'TradeDetailsModal',
        tradeId: trade.id,
        tradeType: trade.type,
        tradeAmount: trade.amount,
        tradeStatus: trade.status
      });
      
      loadUserBalance(setCurrentBalance);
    }
    
    // Логуємо закриття модального вікна при розмонтуванні
    return () => {
      if (isOpen) {
        logUserActivity('modal_close', {
          component: 'TradeDetailsModal',
          tradeId: trade.id
        });
      }
    };
  }, [isOpen, trade.id, trade.type, trade.amount, trade.status, setCurrentBalance]);
  
  // Розширюємо функціонал закриття угоди з логуванням
  const handleCloseWithLogging = async () => {
    logUserActivity('button_click', {
      action: 'close_trade',
      tradeId: trade.id,
      tradeType: trade.type,
      tradeAmount: trade.amount,
      currentBalance: currentBalance
    });
    
    await handleCloseTransaction();
  };
  
  // Розширюємо функціонал скидання балансу з логуванням
  const handleResetWithLogging = async () => {
    logUserActivity('button_click', {
      action: 'reset_balance',
      currentBalance: currentBalance
    });
    
    await resetBalance();
  };

  return (
    <div className="fixed inset-0 bg-white z-50" style={{ pointerEvents: 'auto' }}>
      <div className="flex flex-col h-full">
        <div className="sticky top-0 flex items-center p-4 border-b">
          <button 
            onClick={() => {
              logUserActivity('button_click', { action: 'close_modal', component: 'TradeDetailsModal' });
              onClose();
            }} 
            className="text-black"
          >
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h2 className="ml-4 text-xl font-medium text-black">Детали сделки</h2>
        </div>

        <div className="p-4 space-y-4">
          {/* Display current balance if available */}
          {currentBalance !== null && (
            <div className="bg-gray-50 p-4 rounded-xl">
              <div className="text-sm text-gray-500">Поточний баланс</div>
              <div className="text-lg font-medium text-black">
                {currentBalance.toFixed(2)} USDT
              </div>
            </div>
          )}

          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Результат</div>
            {resultAmount && (
              <div className={`text-lg font-medium ${Number(resultAmount) >= 0 ? "text-green-500" : "text-red-500"}`}>
                {resultAmount} USDT
              </div>
            )}
          </div>

          {/* Display trade type */}
          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Тип операции</div>
            <div className="text-lg font-medium text-black">
              {trade.type === 'buy' ? 'Вверх' : 'Вниз'}
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Цена открытия</div>
            <div className="text-lg font-medium text-black">${formatPrice(trade.openPrice)}</div>
          </div>

          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Время открытия</div>
            <div className="text-lg font-medium text-black">{formatTime(trade.timestamp)}</div>
          </div>

          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Экспирация</div>
            <div className="text-lg font-medium text-black">{formatTime(trade.expiryTime)}</div>
          </div>
          
          {/* Add close transaction button if the trade is still active */}
          {trade.status === "active" && (
            <button 
              onClick={handleCloseWithLogging}
              disabled={isClosing}
              className="w-full bg-green-500 text-white py-3 rounded-lg font-medium mt-4"
            >
              {isClosing ? "Закрытие..." : "Закрыть сделку"}
            </button>
          )}

          <button 
            onClick={handleResetWithLogging}
            className="w-full bg-red-500 text-white py-3 rounded-lg font-medium mt-2"
          >
            Скинути баланс
          </button>

          {/* Додайте в JSX компонента для відображення історії (можна розгортати/згортати) */}
          {balanceHistory.length > 0 && (
            <div className="bg-gray-50 p-4 rounded-xl mt-4">
              <div className="text-sm text-gray-500 font-bold">Історія змін балансу (Debug)</div>
              {balanceHistory.map((item, index) => (
                <div key={index} className="text-xs text-gray-600 mt-1">
                  {item.timestamp.toLocaleTimeString()}: {item.action} → {item.balance.toFixed(2)} USDT
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
