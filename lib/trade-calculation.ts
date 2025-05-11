export async function calculateTradeResult(userId: string, amount: number): Promise<{
  profit: number;
  totalAmount: number;
  isWin: boolean;
}> {
  try {
    // 1. Получаем win_percent из таблицы user_settings
    const userSettingsResponse = await fetch(`/api/user-settings?userId=${userId}&t=${Date.now()}`, { 
      cache: 'no-store' 
    });
    
    if (!userSettingsResponse.ok) {
      throw new Error(`Failed to fetch user settings: ${userSettingsResponse.status}`);
    }
    
    let userSettings;
    try {
      const text = await userSettingsResponse.text();
      userSettings = text ? JSON.parse(text) : {};
    } catch (error) {
      console.error("Failed to parse user settings response:", error);
      userSettings = {}; // Fallback to default empty object
    }
    
    const rawWinPercent = userSettings.win_percent;
    let winPercent = parseFloat(rawWinPercent);
    if (isNaN(winPercent) || winPercent <= 0) {
      winPercent = 0.8; // Дефолтное значение
    }

    // 2. Получаем sdelka_mode из таблицы user
    const userDataResponse = await fetch(`/api/user/${userId}?t=${Date.now()}`, { 
      cache: 'no-store' 
    });

    if (!userDataResponse.ok) {
      throw new Error(`Failed to fetch user data: ${userDataResponse.status}`);
    }

    const userData = await userDataResponse.json();
    const isWin = userData.sdelka_mode === 'true' || userData.sdelka_mode === 'win';

    // 3. Рассчитываем результат
    let profit;
    let totalAmount;
    
    if (isWin) {
      if (winPercent > 1) {
        profit = amount * (winPercent / 100);
      } else {
        profit = amount * winPercent;
      }
      totalAmount = amount + profit;
    } else {
      profit = -amount;
      totalAmount = 0;
    }
    
    profit = Math.round(profit * 100) / 100;
    totalAmount = Math.round(totalAmount * 100) / 100;
    
    console.log(`
========= TRADE CALCULATION (LIB) =========
User ID: ${userId}
Amount: ${amount} USDT
Is Win: ${isWin}
Win Percent Source: user_settings table
Win Percent Used: ${winPercent} (raw: ${rawWinPercent})
Profit: ${profit} USDT
Total Amount: ${totalAmount} USDT
==============================
    `);
    
    return {
      profit,
      totalAmount,
      isWin
    };

  } catch (error) {
    console.error("Error in calculateTradeResult:", error);
    // В случае ошибки возвращаем проигрыш
    return {
      profit: -amount, 
      totalAmount: 0, 
      isWin: false 
    };
  }
}