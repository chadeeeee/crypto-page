"use client";

export function validateTradeResult(trade, sdelkaMode) {
  const isWin = sdelkaMode === 'win' || sdelkaMode === 'true';
  const amount = parseFloat(trade.amount);
  const profit = parseFloat(trade.profit_loss || '0');
  
  if (isWin && profit <= 0) {
    console.error(`Неправильний результат угоди ${trade.id}: sdelka_mode=${sdelkaMode}, але profit=${profit}`);
    return false;
  }
  
  if (!isWin && profit >= 0) {
    console.error(`Неправильний результат угоди ${trade.id}: sdelka_mode=${sdelkaMode}, але profit=${profit}`);
    return false;
  }
  
  return true;
} 