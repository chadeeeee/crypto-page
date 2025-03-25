import { calculateTradeResult } from '../lib/trade-details-handler';

const handleTrade = (amount) => {
    const rate = 1.5; // Приклад курсу
    const result = calculateTradeResult(amount, rate);
    console.log('Результат торгівлі:', result);
};

// Виклик функції
handleTrade(100); // Приклад виклику