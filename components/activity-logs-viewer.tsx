import { useEffect, useState } from 'react';
import { getAllActivityLogs, clearActivityLogs, exportActivityLogs, UserActivity } from '../lib/activity-logger';

export function ActivityLogsViewer() {
  const [logs, setLogs] = useState<UserActivity[]>([]);
  const [isExpanded, setIsExpanded] = useState(false);
  
  useEffect(() => {
    const fetchLogs = () => {
      setLogs(getAllActivityLogs());
    };
    
    fetchLogs();
    
    // Оновлюємо логи кожні 2 секунди
    const interval = setInterval(fetchLogs, 2000);
    
    return () => clearInterval(interval);
  }, []);
  
  if (!logs.length) return null;
  
  return (
    <div className="fixed bottom-4 right-4 z-50 bg-white border rounded-lg shadow-lg max-w-md">
      <div 
        className="p-3 bg-blue-500 text-white cursor-pointer flex justify-between items-center rounded-t-lg"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <h3 className="font-medium">
          Логи активності користувача ({logs.length})
        </h3>
        <span>{isExpanded ? '▼' : '▲'}</span>
      </div>
      
      {isExpanded && (
        <div className="p-4">
          <div className="mb-3 flex space-x-2">
            <button 
              onClick={clearActivityLogs}
              className="px-3 py-1 bg-red-500 text-white rounded"
            >
              Очистити
            </button>
            <button 
              onClick={exportActivityLogs}
              className="px-3 py-1 bg-green-500 text-white rounded"
            >
              Експортувати
            </button>
          </div>
          
          <div className="max-h-60 overflow-y-auto border rounded p-2">
            {logs.slice().reverse().map((log, index) => (
              <div key={index} className="mb-2 pb-2 border-b text-xs">
                <div className="font-medium">{new Date(log.timestamp).toLocaleTimeString()} - {log.type.toUpperCase()}</div>
                <div className="text-gray-600">
                  <div>User ID: {log.userId}</div>
                  <div>Table: {log.tableName}</div>
                  <pre className="whitespace-pre-wrap">{JSON.stringify(log.details, null, 2)}</pre>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
} 