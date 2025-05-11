// Функція для логування відкриття угоди
export function logTradeOpen(userId: string, tradeId: string, tradeAmount: number, oldBalance: number, newBalance: number) {
  const message = `
========= TRADE OPENING =========
User ID: ${userId}
Trade ID: ${tradeId}
Trade Amount: ${tradeAmount} USDT
📊 Database table: user_${userId}
💰 Balance before: ${oldBalance.toFixed(2)} USDT
💰 Balance after: ${newBalance.toFixed(2)} USDT
✅ Trade opened successfully
==============================
`;
  
  // Виводимо в консоль
  console.warn(message);
  
  // Додатково відправляємо на сервер для логування
  fetch('/api/log-transaction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      tradeId,
      operation: 'trade_open',
      oldBalance,
      newBalance,
      amount: -tradeAmount
    })
  }).catch(error => {
    console.error("Failed to log transaction:", error);
  });
  
  return message;
}

// Функція для логування закриття угоди
export function logTradeClose(
  userId: string, 
  tradeId: string, 
  tradeAmount: number, 
  profit: number, 
  totalAmount: number,
  oldBalance: number, 
  newBalance: number
) {
  const message = `
========= TRADE CLOSING =========
User ID: ${userId}
Trade ID: ${tradeId}
Trade Amount: ${tradeAmount} USDT
Profit: ${profit.toFixed(2)} USDT
Total to add: ${totalAmount.toFixed(2)} USDT
📊 Database table: user_${userId}
💰 Balance before: ${oldBalance.toFixed(2)} USDT
💰 Balance after: ${newBalance.toFixed(2)} USDT
✅ Trade closed successfully
==============================
`;
  
  // Виводимо в консоль
  console.warn(message);
  
  // Додатково відправляємо на сервер для логування
  fetch('/api/log-transaction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      tradeId,
      operation: 'trade_close',
      oldBalance,
      newBalance,
      amount: totalAmount
    })
  }).catch(error => {
    console.error("Failed to log transaction:", error);
  });
  
  return message;
}

// Функція для логування оновлення балансу
export function logBalanceUpdate(
  userId: string,
  amount: number,
  operation: string,
  oldBalance: number,
  newBalance: number,
  tableName: string,
  tradeId?: string
) {
  const message = `
========= BALANCE UPDATE ========= transaction logger
User ID: ${userId}
Update amount: ${amount > 0 ? '+' : ''}${amount.toFixed(2)}
Operation type: ${operation}
📊 Database table: ${tableName}
✏️ Update query:
        UPDATE ${tableName}
        SET balance = balance + $1
        RETURNING balance

📝 Update parameters: [ ${amount} ]
💰 Balance update result: {
  previousBalance: '${oldBalance.toFixed(2)}',
  changeAmount: ${amount.toFixed(2)},
  newBalance: '${newBalance.toFixed(2)}',
  operation: '${operation}',
  table: '${tableName}'
  ${tradeId ? `, tradeId: '${tradeId}'` : ''}
}
✅ Balance updated successfully
==============================
`;
  
  // Виводимо в консоль
  console.warn(message);
  
  // Додатково відправляємо на сервер для логування
  fetch('/api/log-transaction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      tradeId,
      operation,
      oldBalance,
      newBalance,
      amount
    })
  }).then(response => {
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return response.text().then(text => {
      try {
        return text ? JSON.parse(text) : {};
      } catch (error) {
        console.error("Failed to parse JSON response:", text);
        return { error: "Invalid JSON response" };
      }
    });
  }).catch(error => {
    console.error("Failed to log transaction:", error);
  });
  
  return message;
}

// Функція для логування помилок
export function logError(
  userId: string,
  operation: string,
  errorMessage: string,
  details?: any
) {
  const message = `
========= ERROR =========
User ID: ${userId}
Operation: ${operation}
Error message: ${errorMessage}
Details: ${details ? JSON.stringify(details) : 'None'}
===========================
`;
  
  console.error(message);
  
  return message;
}

export async function handleTrade(userId: string, tradeAmount: number, tradeType: 'buy' | 'sell'): Promise<void> {
  try {
    console.log("handleTrade викликано для userId:", userId); // додатковий лог
    console.warn(`
========= TRADE OPENED =========
User ID: ${userId}
Trade Amount: ${tradeAmount} USDT
Trade Type: ${tradeType}
Timestamp: ${new Date().toISOString()}
==============================
    `);
    // ...
  } catch (error) {
    console.error('Error processing trade:', error);
  }
}