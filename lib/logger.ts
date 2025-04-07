export function logTradeOpen(tradeId: number, openTime: Date, closeTime: Date, type: string, pair: string, amount: number, result: string) {
  console.log('\n');
  console.log('='.repeat(50));
  console.log('🎲 НОВАЯ СДЕЛКА 🎲');
  console.log('='.repeat(50));
  console.log(`ID сделки: ${tradeId}`);
  console.log(`Время открытия: ${openTime.toLocaleTimeString()}`);
  console.log(`Время закрытия: ${closeTime.toLocaleTimeString()}`);
  console.log(`Тип: ${type}`);
  console.log(`Пара: ${pair}`);
  console.log(`Ставка: ${amount.toFixed(2)} USDT`);
  console.log(`Предварительный результат: ${result === 'win' ? 'ВЫИГРЫШ 🟢' : 'ПРОИГРЫШ 🔴'}`);
  console.log('='.repeat(50));
  console.log('\n');
}

export function logTradeWin(tradeId: number, stake: number, profit: number, total: number, newBalance: number) {
  console.log('\n');
  console.log('='.repeat(50));
  console.log('🎉 СДЕЛКА ЗАВЕРШЕНА 🎉');
  console.log('='.repeat(50));
  console.log(`ID сделки: ${tradeId}`);
  console.log(`Результат: ВЫИГРЫШ 🟢`);
  console.log(`Ставка: ${stake.toFixed(2)} USDT`);
  console.log(`Прибыль: ${profit.toFixed(2)} USDT`);
  console.log(`Всего добавлено: ${total.toFixed(2)} USDT`);
  console.log(`Новый баланс: ${newBalance.toFixed(2)} USDT`);
  console.log('='.repeat(50));
  console.log('\n');
}

export function logTradeLoss(tradeId: number, stake: number) {
  console.log('\n');
  console.log('='.repeat(50));
  console.log('❌ СДЕЛКА ЗАВЕРШЕНА ❌');
  console.log('='.repeat(50));
  console.log(`ID сделки: ${tradeId}`);
  console.log(`Результат: ПРОИГРЫШ 🔴`);
  console.log(`Потеряно: ${stake.toFixed(2)} USDT`);
  console.log('='.repeat(50));
  console.log('\n');
} 