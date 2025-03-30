const checkAllTrades = async () => {
  const userId = localStorage.getItem("user_id");
  if (!userId) {
    alert("Немає ID користувача");
    return;
  }
  
  try {
    const response = await fetch('/api/check-all-trades', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userId })
    });
    
    const result = await response.json();
    
    if (result.success) {
      alert(`Перевірено ${result.message}. Виправлено ${result.fixed} угод.`);
    } else {
      alert(`Помилка: ${result.error}`);
    }
  } catch (error) {
    console.error("Помилка при перевірці угод:", error);
    alert("Сталася помилка при перевірці угод");
  }
}; 