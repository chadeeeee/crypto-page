const checkAllTrades = async () => {
  const userId = localStorage.getItem("user_id");
  if (!userId) {
    // console.log("Немає ID користувача");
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
      console.log(`Перевірено ${result.message}. Виправлено ${result.fixed} угод.`);
    } else {
      console.log(`Помилка: ${result.error}`);
    }
  } catch (error) {
    console.error("Помилка при перевірці угод:", error);
    console.log("Сталася помилка при перевірці угод");
  }
}; 