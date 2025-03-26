import { calculateTradeResult } from '../lib/trade-details-handler';
import { useEffect } from 'react';

export default function Page() {
  useEffect(() => {
    const handleTrade = (amount: number) => {
      const tradeType = "buy"; // Must be "buy" or "sell"
      const openPrice = 1.5; // Example price
      const result = calculateTradeResult(amount, tradeType, openPrice);
      console.log('Результат торгівлі:', result);
    };
    
    // Виклик функції
    handleTrade(100); // Приклад виклику
  }, []);
  
  return (
    <div>
      <h1>Crypto Page</h1>
    </div>
  );
}