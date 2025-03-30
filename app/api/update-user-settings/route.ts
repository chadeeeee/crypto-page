// Додайте цей код в ендпоінт update-user-settings

// Гарантуємо, що sdelka_mode буде встановлено правильно
// Приймаємо 'win', 'on', 'true' як виграш, решту - як програш (loss)
if (settings.sdelka_mode === 'win' || settings.sdelka_mode === 'on' || settings.sdelka_mode === true || settings.sdelka_mode === 'true') {
  settings.sdelka_mode = 'win';
} else {
  // Всі інші значення (включаючи null, undefined, 'loss', 'off', false і т.д.) стають 'loss'
  settings.sdelka_mode = 'loss'; 
}

// Логуємо оновлене значення
console.log(`Оновлюємо налаштування для ${userId}: sdelka_mode=${settings.sdelka_mode}`); 

// --- Подальший код оновлення в базі даних ---
// Переконайтесь, що цей код використовує оновлене значення settings.sdelka_mode
// ... (код для оновлення бази даних) ... 