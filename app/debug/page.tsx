'use client';

import { useEffect, useState } from 'react';

export default function DebugPage() {
  const [logs, setLogs] = useState([]);
  
  useEffect(() => {
    const storedLogs = JSON.parse(localStorage.getItem('tradingLogs') || '[]');
    setLogs(storedLogs);
  }, []);
  
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">Logs Debug Page</h1>
      <div className="bg-gray-100 p-4 rounded-lg">
        {logs.length === 0 ? (
          <p>No logs found</p>
        ) : (
          logs.map((log, index) => (
            <div key={index} className="mb-2 border-b pb-2">
              <div className="text-xs text-gray-500">{log.timestamp}</div>
              <div className={`font-mono ${log.type.includes('error') ? 'text-red-500' : 'text-green-700'}`}>
                {log.type}: {log.message}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
} 