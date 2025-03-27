export async function calculateTradeResult(userId: string, amount: number): Promise<{
  profit: number;
  totalAmount: number;
  isWin: boolean;
}> {
  // 1. Получаем настройки пользователя (sdelka_mode и win_percent)
  const settingsResponse = await fetch(`/api/user-settings?userId=${userId}&t=${Date.now()}`, { 
    cache: 'no-store' 
  });
  
  if (!settingsResponse.ok) {
    throw new Error(`Failed to fetch user settings: ${settingsResponse.status}`);
  }
  
  const settings = await settingsResponse.json();
  
  // 2. Определяем, выиграла ли сделка
  const isWin = settings.sdelka_mode === 'win' || settings.sdelka_mode === 'on';
  
  // 3. Получаем win_percent из настроек (или используем дефолтное значение)
  const winPercent = 
    settings.win_percent && 
    typeof settings.win_percent === 'number' && 
    settings.win_percent > 0 
      ? settings.win_percent 
      : 0.8; // Значение по умолчанию
  
  // 4. Рассчитываем результат согласно требованиям
  let profit;
  let totalAmount;
  
  if (isWin) {
    // Выигрыш: amount * win_percent
    profit = amount * winPercent;
    // Общая сумма: должна включать и ставку, и прибыль
    totalAmount = amount + profit;
  } else {
    // Проигрыш: -amount
    profit = -amount;
    totalAmount = 0; // Ничего не добавляем к балансу
  }
  
  // Округляем до 2 знаков после запятой
  profit = Math.round(profit * 100) / 100;
  totalAmount = Math.round(totalAmount * 100) / 100;
  
  // Логируем результат для отладки
  console.log(`
========= TRADE CALCULATION (LIB) =========
User ID: ${userId}
Amount: ${amount} USDT
Is Win: ${isWin}
Win Percent: ${winPercent}
Profit: ${profit} USDT
Total Amount: ${totalAmount} USDT
==============================
  `);
  
  return {
    profit,
    totalAmount,
    isWin
  };
} 