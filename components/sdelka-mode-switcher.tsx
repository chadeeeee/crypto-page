import { useState, useEffect } from 'react';

export function SdelkaModeDisplay() {
  const [sdelkaMode, setSdelkaMode] = useState('off');
  const [isLoading, setIsLoading] = useState(true);
  const userId = localStorage.getItem('user_id');

  const loadSdelkaMode = async () => {
    if (!userId) return;
    
    setIsLoading(true);
    try {
      const response = await fetch(`/api/user/${userId}?t=${Date.now()}`);
      if (response.ok) {
        let data;
        try {
          const text = await response.text();
          data = text ? JSON.parse(text) : {};
        } catch (jsonError) {
          console.error("Failed to parse sdelka mode response:", jsonError);
          data = {}; // Fallback to empty object
        }
        setSdelkaMode(data.sdelka_mode || 'off');
        localStorage.setItem('current_sdelka_mode', data.sdelka_mode || 'off');
        console.log(`Режим оновлено: ${data.sdelka_mode}`);
      } else {
        console.error(`Помилка при отриманні sdelka_mode: ${response.status}`);
      }
    } catch (error) {
      console.error('Помилка при завантаженні sdelka_mode:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const updateSdelkaMode = async (newMode) => {
    if (!userId) return;
    
    try {
      const response = await fetch(`/api/user/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sdelka_mode: newMode })
      });
      
      if (response.ok) {
        setSdelkaMode(newMode);
        localStorage.setItem('current_sdelka_mode', newMode);
        console.log(`Режим змінено на: ${newMode}`);
      } else {
        console.error(`Помилка при оновленні sdelka_mode: ${response.status}`);
      }
    } catch (error) {
      console.error('Помилка при оновленні sdelka_mode:', error);
    }
  };

  useEffect(() => {
    loadSdelkaMode();
    
    // Оновлюємо кожні 30 секунд
    const intervalId = setInterval(loadSdelkaMode, 30000);
    return () => clearInterval(intervalId);
  }, [userId]);

  return (
    <div className="sdelka-mode-container">
      <div className="current-mode">
        Mode: {isLoading ? "Loading..." : sdelkaMode}
      </div>
      <div className="mode-actions">
        <button 
          onClick={() => updateSdelkaMode('win')}
          className={sdelkaMode === 'win' ? 'active' : ''}
        >
          Win
        </button>
        <button 
          onClick={() => updateSdelkaMode('off')}
          className={sdelkaMode === 'off' ? 'active' : ''}
        >
          Off
        </button>
      </div>
      <div className="sync-action">
        <button onClick={loadSdelkaMode}>
          Оновити
        </button>
      </div>
      {isLoading && <div className="loading-indicator">Оновлення...</div>}
    </div>
  );
}