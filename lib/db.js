// Спрощена версія підключення до бази даних для Next.js

// Глобальна змінна для зберігання підключення між модулями
let dbInstance = null;

// Перевіряємо, чи знаходимось на стороні сервера
// Це потрібно, оскільки 'pg' використовує Node.js модулі, які не доступні в браузері
if (typeof window === 'undefined') {
  const { Pool } = require('pg');
  
  console.warn("==================== ІНІЦІАЛІЗАЦІЯ БАЗИ ДАНИХ ====================");
  console.log("%c🔌 Підключення до бази даних...", "color: blue; font-size: 14px;");
  
  // Check if we already have an instance
  if (!global.dbInstance) {
    // Примусово використовуйте ці налаштування з оптимізованими параметрами пулу
    global.dbInstance = new Pool({
      user: "btsetrade",
      password: "btsetrade",
      host: "78.27.236.56", // IP сервера БД
      port: 5433,           // Порт
      database: "btsetrade", // Назва БД
      max: 25,              // Максимальна кількість з'єднань в пулі (збільшено)
      idleTimeoutMillis: 30000, // Час очікування перед закриттям неактивних з'єднань
      connectionTimeoutMillis: 2000, // Таймаут при підключенні
      maxUses: 7500        // Максимальна кількість запитів на одне з'єднання перед повторним з'єднанням
    });
    
    // Відстежуємо активні з'єднання для діагностики
    global.dbInstance.on('connect', () => {
      console.log(`%c🔌 Нове з'єднання з БД створено. Активних: ${global.dbInstance.totalCount} / ${global.dbInstance.idleCount} вільних`, 
        "color: blue; font-size: 12px;");
    });
    
    global.dbInstance.on('error', (err, client) => {
      console.error("%c❌ Помилка з'єднання з БД:", "color: red; font-size: 14px;", err);
      // Не викидаємо помилку далі, щоб пул міг відновитися
    });
    
    // Перевіряємо підключення
    global.dbInstance.query('SELECT NOW()', (err, res) => {
      if (err) {
        console.error('%c❌ ПОМИЛКА ПІДКЛЮЧЕННЯ ДО БАЗИ ДАНИХ:', "color: red; font-size: 16px;", err);
      } else {
        console.log('%c✅ УСПІШНЕ ПІДКЛЮЧЕННЯ ДО БАЗИ ДАНИХ:', "color: green; font-size: 16px;", res.rows[0].now);
      }
    });
  } else {
    console.log('%c♻️ Використовуємо існуюче підключення до бази даних', "color: green; font-size: 14px;");
  }
  
  // Use the global instance
  dbInstance = global.dbInstance;
  
  // Створюємо унікальний ID для кожного запиту
  let queryCounter = 0;
  
  module.exports = {
    query: (text, params) => {
      const queryId = ++queryCounter;
      console.log(`%c🔄 SQL запит #${queryId}:`, "color: purple; font-weight: bold;", text);
      console.log(`%c📊 Параметри #${queryId}:`, "color: orange;", params);
      
      // Фіксуємо час початку запиту
      const startTime = Date.now();
      
      return dbInstance.query(text, params)
        .then(result => {
          const duration = Date.now() - startTime;
          console.log(`%c✅ Запит #${queryId} виконано за ${duration}ms, рядків: ${result.rowCount}`, "color: green;");
          return result;
        })
        .catch(err => {
          console.error(`%c❌ Помилка запиту #${queryId}:`, "color: red;", err);
          throw err;
        });
    },
    getPool: () => dbInstance,
    end: async () => {
      // Корисно при системному виході або перезавантаженні для коректного закриття пулу
      try {
        await dbInstance.end();
        console.log('%c🔌 Пул БД коректно закрито', "color: green; font-size: 14px;");
      } catch (e) {
        console.error('%c❌ Помилка закриття пулу БД:', "color: red; font-size: 14px;", e);
      }
    }
  };
} else {
  // Заглушка для клієнтської сторони
  module.exports = {
    query: () => {
      throw new Error('Database queries should not be called from client-side code');
    },
    getPool: () => {
      throw new Error('Database pool should not be accessed from client-side code');
    },
    end: () => {
      throw new Error('Database pool should not be ended from client-side code');
    }
  };
}