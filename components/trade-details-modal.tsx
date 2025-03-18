import { ArrowLeft } from "lucide-react";

interface TradeDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  trade: {
    id: string;
    type: "buy" | "sell";
    amount: string;
    timestamp: number;
    expiryTime: number;
    openPrice: number;
    preliminaryResult?: "win" | "loss" | "pending";
    status: "active" | "completed";
  };
}

export function TradeDetailsModal({ isOpen, onClose, trade }: TradeDetailsModalProps) {
  if (!isOpen) return null;

  const formatPrice = (price: number) => price.toFixed(2);
  const formatTime = (timestamp: number) => new Date(timestamp).toLocaleTimeString();

  // Replace preliminaryResult display with computed value
  // Replace computed value to add the staked amount to the bonus:
  // Previously: openPrice * winPercent
  // Now: openPrice * (1 + winPercent)
  const winPercent = 0.8; // Alternatively, retrieve this value from user settings
  const resultAmount = trade.status === "completed"
    ? (Number(trade.openPrice) * (1 + winPercent)).toFixed(2)
    : "";

  return (
    <div className="fixed inset-0 bg-white z-50" style={{ pointerEvents: 'auto' }}>
      <div className="flex flex-col h-full">
        <div className="sticky top-0 flex items-center p-4 border-b">
          <button onClick={onClose} className="text-black">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h2 className="ml-4 text-xl font-medium text-black">Детали сделки</h2>
        </div>

        <div className="p-4 space-y-4">
          <div className="bg-gray-50 p-4 rounded-xl">
            <div className="text-sm text-gray-500">Результат</div>
            {resultAmount && (
              <div className={`text-lg font-medium ${Number(resultAmount) >= 0 ? "text-green-500" : "text-red-500"}`}>
                {resultAmount} USDT
              </div>
            )}
          </div>

          {/* Видалено блок зі статусом */}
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
        </div>
      </div>
    </div>
  );
}
