import { isBrowser, safeLocalStorage } from './client-utils';

export async function logSdelkaModeInfo() {
  // Only run this in browser environment
  if (!isBrowser) {
    console.log('logSdelkaModeInfo: Running in server environment, skipping');
    return;
  }

  try {
    const userId = safeLocalStorage.getItem("user_id", "");
    if (!userId) {
      console.log("logSdelkaModeInfo: No user_id found in localStorage");
      return;
    }

    // ТОЛЬКО БД: Always fetch from database directly
    console.log(`🔍 ТОЛЬКО БД: Получение sdelka_mode для user_${userId} из таблицы БД`);
    
    // Fetch from database - this is the only source of truth
    try {
      const response = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        }
      });

      if (response.ok) {
        let userData;
        try {
          const text = await response.text();
          userData = text ? JSON.parse(text) : {};
        } catch (jsonError) {
          console.error("Failed to parse response as JSON:", jsonError);
          userData = {}; // Fallback to empty object
        }
        console.log(`✅ SDELKA_MODE из БД: ${userData.sdelka_mode} (таблица user_${userId})`);
      } else {
        console.error(`❌ Ошибка получения данных из БД: ${response.status}`);
      }
    } catch (err) {
      console.error("❌ Критическая ошибка при запросе к БД:", err);
    }
  } catch (err) {
    console.error("❌ Ошибка в logSdelkaModeInfo:", err);
  }
}