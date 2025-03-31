'use client'; // Необхідно для використання хуків useState, useEffect та обробників подій

import React, { useState } from 'react';

export default function TradePage() {
  // Стан для зберігання значень інпутів
  const [userId, setUserId] = useState<string>('');
  const [amount, setAmount] = useState<string>(''); // Зберігаємо як рядок для інпута

  // Стан для відстеження процесу завантаження
  const [isLoading, setIsLoading] = useState<boolean>(false);
  // Стан для зберігання повідомлень про помилки
  const [error, setError] = useState<string | null>(null);
  // Стан для зберігання повідомлень про успіх
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  // Стан для зберігання оновленого обсягу торгів з відповіді
  const [updatedTradeVolume, setUpdatedTradeVolume] = useState<number | null>(null);

  // Обробник відправки форми/натискання кнопки
  const handleTrade = async (event: React.FormEvent) => {
    event.preventDefault(); // Запобігаємо стандартній відправці форми
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);
    setUpdatedTradeVolume(null);

    // --- Клієнтська валідація (базова) ---
    if (!userId.trim()) {
      setError('User ID є обов\'язковим.');
      setIsLoading(false);
      return;
    }
    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      setError('Сума має бути позитивним числом.');
      setIsLoading(false);
      return;
    }
    // ------------------------------------

    console.log(`Sending request: userId=${userId}, amount=${numericAmount}`);
    try {
      const response = await fetch('/api/update-trade-volume', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: userId,
          amount: numericAmount, // Відправляємо як число
        }),
      });

      // Отримуємо тіло відповіді, навіть якщо статус невдалий (для деталей помилки)
      const data = await response.json();

      if (!response.ok) {
        // Якщо статус відповіді НЕ 2xx
        console.error('API Error Response:', data);
        // Формуємо повідомлення про помилку з відповіді API
        const apiError = data.error || 'Невідома помилка API';
        const apiDetails = data.details ? ` (${data.details})` : '';
        setError(`Помилка оновлення: ${apiError}${apiDetails}`);
        throw new Error(`HTTP error ${response.status}: ${apiError}`); // Можемо викинути помилку для логування
      }

      // Якщо відповідь успішна (статус 2xx)
      console.log('API Success Response:', data);
      setSuccessMessage(data.message || 'Обсяг торгів успішно оновлено!');
      setUpdatedTradeVolume(data.trade_volume);
      // Опціонально: очистити поля після успішної операції
      // setUserId('');
      // setAmount('');

    } catch (err) {
      // Обробка мережевих помилок або помилок, викинутих вище
      console.error('❌ Failed to update trade volume:', err);
      // Якщо помилка вже не встановлена (наприклад, мережева помилка)
      if (!error) {
         setError(err instanceof Error ? err.message : 'Сталася невідома помилка під час запиту.');
      }
    } finally {
      setIsLoading(false); // Завершення завантаження незалежно від результату
    }
  };

  return (
    <div className="p-4 border rounded-lg shadow-md mt-6">
      <h1 className="text-xl font-semibold mb-4">Оновити Обсяг Торгів (Тест)</h1>
      <form onSubmit={handleTrade} className="space-y-4">
        <div>
          <label htmlFor="userId" className="block text-sm font-medium text-gray-700 mb-1">User ID:</label>
          <input
            type="text"
            id="userId"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            disabled={isLoading}
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
          />
        </div>
        <div>
          <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-1">Сума:</label>
          <input
            type="number" // Використовуємо тип number для зручності введення
            id="amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={isLoading}
            required
            step="any" // Дозволяє вводити десяткові числа
            min="0.00000001" // Мінімальне позитивне значення (приклад)
            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={isLoading}
          className={`w-full inline-flex justify-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white ${
            isLoading ? 'bg-gray-400 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500'
          }`}
        >
          {isLoading ? 'Оновлення...' : 'Оновити Обсяг'}
        </button>
      </form>

      {/* Відображення стану завантаження */}
      {isLoading && <p className="mt-4 text-center text-gray-500">Обробка запиту...</p>}

      {/* Відображення повідомлення про помилку */}
      {error && (
          <p className="mt-4 text-red-600 text-sm">
              Помилка: {error}
          </p>
      )}

      {/* Відображення повідомлення про успіх */}
      {successMessage && (
        <div className="mt-4 text-green-600 text-sm">
          <p>{successMessage}</p>
          {updatedTradeVolume !== null && (
            <p>Новий обсяг торгів: {updatedTradeVolume}</p>
          )}
        </div>
      )}
    </div>
  );
} 