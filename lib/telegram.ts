// src/lib/telegram.ts
import fetch from 'node-fetch'; // Або використовуйте вбудований fetch, якщо доступний у вашому середовищі Node.js/Next.js
import { TELEGRAM_BOT_TOKEN } from './config';

interface TelegramResponse {
  ok: boolean;
  description?: string;
  result?: any;
}

export async function sendTelegramMessage(chatId: string | number, text: string): Promise<TelegramResponse> {
  const functionName = "[sendTelegramMessage]"; // Для зручності логування
  console.log(`${functionName} Init: Sending message to chatId: ${chatId}`);

  if (!TELEGRAM_BOT_TOKEN) {
    console.error(`${functionName} FATAL ERROR: TELEGRAM_BOT_TOKEN environment variable is not set!`);
    // Кидаємо помилку, яку спіймає вищий рівень (API роут)
    throw new Error("Telegram bot token is missing in server configuration.");
  }

  // Логуємо частину токена для перевірки, що він завантажився (Обережно!)
  console.log(`${functionName} Using Bot Token starting with: ${TELEGRAM_BOT_TOKEN.substring(0, 5)}... ending with ...${TELEGRAM_BOT_TOKEN.substring(TELEGRAM_BOT_TOKEN.length - 4)}`);

  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  const payload = {
    chat_id: String(chatId), // API очікує рядок або число, String() безпечніший
    text: text,
    parse_mode: 'HTML' // або 'MarkdownV2', якщо потрібно форматування. Не забувайте екранувати спецсимволи!
  };

  console.log(`${functionName} Request URL: ${url}`);
  console.log(`${functionName} Request Payload: ${JSON.stringify(payload)}`);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      // Додаємо таймаут, щоб запит не висів вічно (наприклад, 10 секунд)
      // timeout: 10000, // Примітка: стандартний fetch не має опції timeout, node-fetch має.
                       // Якщо використовуєте стандартний fetch, потрібен AbortController.
    });

    // ЗАВЖДИ намагаємося прочитати тіло відповіді, навіть при помилці
    let responseData: TelegramResponse;
    try {
      // Спочатку отримуємо текст відповіді
      const responseText = await response.text();
      // Потім намагаємося розпарсити його як JSON
      try {
        responseData = responseText ? JSON.parse(responseText) as TelegramResponse : { ok: false };
      } catch (jsonError) {
        console.error(`${functionName} Failed to parse response as JSON. Response text:`, responseText);
        responseData = { 
          ok: false, 
          description: `Invalid JSON response: ${responseText.substring(0, 100)}${responseText.length > 100 ? '...' : ''}`
        };
      }
    } catch (textError) {
      console.error(`${functionName} Failed to read response body:`, textError);
      responseData = { ok: false, description: 'Failed to read response body' };
    }

    console.log(`${functionName} Telegram API Response Status: ${response.status}`);
    console.log(`${functionName} Telegram API Response Body:`, responseData);

    // Перевіряємо статус відповіді HTTP АБО поле 'ok' у відповіді Telegram
    if (!responseData.ok) {
      // Telegram API повернув помилку
      console.error(`${functionName} Telegram API Error:`, responseData);
      // Кидаємо помилку з описом від Telegram
      throw new Error(`Telegram API error: ${responseData.description || 'Unknown error'}`);
    }

    console.log(`✅ ${functionName} Message successfully sent to chatId: ${chatId}.`);
    return responseData; // Повертаємо успішну відповідь від Telegram

  } catch (error: any) {
    console.error(`❌ ${functionName} Error:`, error);
    // Важливо перекинути помилку далі, щоб API роут знав про неї
    // Якщо це вже помилка, кинута вище (з описом від Telegram), вона просто пройде далі.
    // Якщо це помилка мережі (fetch fail), вона буде оброблена тут.
    throw new Error(`Failed to send Telegram message: ${error.message}`);
  }
}