// Типи подій, які ми будемо відстежувати
export type UserActivityType = 
  | 'page_view'        // перегляд сторінки
  | 'trade_open'       // відкриття угоди
  | 'trade_close'      // закриття угоди
  | 'button_click'     // клік по кнопці
  | 'balance_change'   // зміна балансу
  | 'modal_open'       // відкриття модального вікна
  | 'modal_close'      // закриття модального вікна
  | 'input_change'     // зміна текстового поля
  | 'select_change'    // зміна вибору з випадаючого списку
  | 'error'            // помилка
  | 'custom';          // власний тип події

// Інтерфейс для даних активності
export interface UserActivity {
  type: UserActivityType;
  timestamp: number;
  userId: string;
  tableName: string;
  details: Record<string, any>;
}

/**
 * Логує активність користувача на сторінці
 */
export function logUserActivity(
  type: UserActivityType,
  details: Record<string, any> = {}
): void {
  // Отримуємо user_id з локального сховища
  const userId = localStorage.getItem('user_id') || 'unknown';
  const tableName = `user_${userId}`;
  
  const activity: UserActivity = {
    type,
    timestamp: Date.now(),
    userId,
    tableName,
    details
  };
  
  // Форматуємо дату для логу
  const date = new Date();
  const timeString = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}.${date.getMilliseconds().toString().padStart(3, '0')}`;
  
  // Форматуємо лог для консолі
//   const formattedMessage = `
// 🔍 [${timeString}] КОРИСТУВАЧ (${userId}): ${type.toUpperCase()}
// 📊 Таблиця: ${tableName}
// 📋 Деталі: ${JSON.stringify(details, null, 2)}
// -----------------------------`;
  
  // Вивід у консоль з різним стилем в залежності від типу
  // switch(type) {
  //   case 'error':
  //     console.error(formattedMessage);
  //     break;
  //   case 'trade_open':
  //   case 'trade_close':
  //   case 'balance_change':
  //     console.warn(formattedMessage);
  //     break;
  //   default:
  //     console.log(`%c${formattedMessage}`, 'color: #4a6da7; background: #f0f8ff;');
  // }
  
  // Зберігаємо лог в масиві в локальному сховищі для можливості експорту
  try {
    const existingLogs = JSON.parse(localStorage.getItem('user_activity_logs') || '[]');
    existingLogs.push(activity);
    localStorage.setItem('user_activity_logs', JSON.stringify(existingLogs.slice(-100))); // Зберігаємо останні 100 записів
  } catch (e) {
    console.error('Помилка збереження логу в localStorage:', e);
  }
}

/**
 * Встановлює глобальні обробники подій для відстеження активності
 */
export function setupActivityTracking(): void {
  if (typeof window === 'undefined') return; // Перевірка на SSR
  
  // Відстеження кліків по кнопках
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    
    // Перевіряємо, чи це кнопка або елемент з роллю кнопки
    if (
      target.tagName === 'BUTTON' || 
      target.getAttribute('role') === 'button' ||
      target.closest('button') ||
      target.closest('[role="button"]')
    ) {
      const button = target.tagName === 'BUTTON' ? target : (target.closest('button') || target.closest('[role="button"]'));
      if (!button) return;
      
      const text = button.textContent?.trim() || '';
      const id = button.id || '';
      const classes = Array.from(button.classList).join(' ');
      
      logUserActivity('button_click', {
        text,
        id,
        classes,
        path: getElementPath(button as HTMLElement)
      });
    }
  });
  
  // Відстеження відкриття модальних вікон (на прикладі, коли модальні вікна мають клас 'modal')
  const originalAppendChild = Node.prototype.appendChild;
  Node.prototype.appendChild = function<T extends Node>(newChild: T): T {
    const result = originalAppendChild.call(this, newChild);
    
    // Перевіряємо, чи доданий елемент є модальним вікном або містить його
    if (newChild instanceof HTMLElement) {
      setTimeout(() => {
        if (
          newChild.classList?.contains('modal') || 
          newChild.querySelector('.modal') ||
          newChild.classList?.contains('fixed') && newChild.classList?.contains('inset-0')
        ) {
          logUserActivity('modal_open', {
            id: newChild.id || '',
            classes: Array.from(newChild.classList || []).join(' '),
            content: newChild.innerText?.substring(0, 100)
          });
        }
      }, 100);
    }
    
    return result;
  };
  
  // Перезаписуємо метод removeChild для відстеження закриття модальних вікон
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function<T extends Node>(child: T): T {
    // Перевіряємо, чи справді child є дочірнім елементом
    if (!this.contains(child)) {
      console.warn('ActivityLogger: Спроба видалити вузол, який не є дочірнім. Операцію пропущено.');
      return child; // Повертаємо вузол без видалення
    }
    
    // Додаткова перевірка на null/undefined
    if (!child || !this) {
      console.warn('ActivityLogger: Невірні параметри для removeChild. Операцію пропущено.');
      return child;
    }
    
    // Перевірка на валідність вузла
    if (!(child instanceof Node)) {
      console.warn('ActivityLogger: Невірний тип вузла для removeChild. Операцію пропущено.');
      return child;
    }
    
    if (child instanceof HTMLElement) {
      if (
        child.classList?.contains('modal') || 
        child.querySelector('.modal') ||
        child.classList?.contains('fixed') && child.classList?.contains('inset-0')
      ) {
        try {
          logUserActivity('modal_close', {
            id: child.id || '',
            classes: Array.from(child.classList || []).join(' '),
            content: child.innerText?.substring(0, 100)
          });
        } catch (e) {
          console.error('Помилка при логуванні закриття модального вікна:', e);
        }
      }
    }
    
    try {
      return originalRemoveChild.call(this, child);
    } catch (error) {
      console.warn('ActivityLogger: Помилка при видаленні вузла:', error);
      return child; // Повертаємо вузол без видалення у випадку помилки
    }
  };
  
  // Відстеження змін в полях вводу
  document.addEventListener('input', (e) => {
    const target = e.target as HTMLInputElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
      const name = target.name || target.id || '';
      const type = target.type || '';
      
      // Якщо це поле для паролю, не логуємо значення
      const value = target.type === 'password' ? '******' : target.value;
      
      logUserActivity('input_change', {
        name,
        type,
        value: value.length > 50 ? value.substring(0, 50) + '...' : value,
        placeholder: target.placeholder || ''
      });
    }
  });
  
  // Відстеження змін в селектах
  document.addEventListener('change', (e) => {
    const target = e.target as HTMLSelectElement;
    if (target.tagName === 'SELECT') {
      logUserActivity('select_change', {
        name: target.name || target.id || '',
        value: target.value,
        options: Array.from(target.options).map(opt => ({
          value: opt.value,
          text: opt.text,
          selected: opt.selected
        }))
      });
    }
  });
  
  // Відстеження помилок
  window.addEventListener('error', (e) => {
    logUserActivity('error', {
      message: e.message,
      filename: e.filename,
      lineno: e.lineno,
      colno: e.colno,
      stack: e.error?.stack
    });
  });
  
  // Відстеження переходів по сторінках
  const originalPushState = history.pushState;
  history.pushState = function() {
    logUserActivity('page_view', {
      url: arguments[2],
      title: document.title
    });
    return originalPushState.apply(this, arguments as any);
  };
  
  window.addEventListener('popstate', () => {
    logUserActivity('page_view', {
      url: window.location.href,
      title: document.title,
      back: true
    });
  });
  
  // Логуємо початковий перегляд сторінки
  logUserActivity('page_view', {
    url: window.location.href,
    title: document.title,
    initial: true
  });
  
  console.log('%c🔍 Відстеження активності користувача увімкнено', 'color: white; background: #4a6da7; padding: 4px 10px; border-radius: 4px;');
}

// Допоміжна функція для отримання шляху до елемента в DOM
function getElementPath(element: HTMLElement): string {
  let path = '';
  let current = element;
  
  while (current && current !== document.body) {
    let name = current.tagName.toLowerCase();
    
    if (current.id) {
      name += `#${current.id}`;
    } else if (current.classList.length) {
      name += `.${Array.from(current.classList).join('.')}`;
    }
    
    path = name + (path ? ' > ' + path : '');
    current = current.parentElement as HTMLElement;
  }
  
  return path;
}

// Експортуємо функцію для отримання всіх логів (для відладки)
export function getAllActivityLogs(): UserActivity[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem('user_activity_logs') || '[]');
  } catch (e) {
    console.error('Помилка отримання логів з localStorage:', e);
    return [];
  }
}

// Функція для очищення логів
export function clearActivityLogs(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('user_activity_logs');
  console.log('%c🧹 Логи активності користувача очищено', 'color: white; background: #4a6da7; padding: 4px 10px; border-radius: 4px;');
}

// Функція для збереження логів у файл
export function exportActivityLogs(): void {
  const logs = getAllActivityLogs();
  const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = `user_activity_logs_${new Date().toISOString()}.json`;
  a.click();
  
  URL.revokeObjectURL(url);
} 