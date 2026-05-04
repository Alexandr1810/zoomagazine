import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';

const FlashContext = createContext(null);

export function FlashProvider({ children }) {
  const [messages, setMessages] = useState([]);
  const timers = useRef({});

  const addFlash = useCallback((text, type = 'info') => {
    const id = Date.now() + Math.random();
    setMessages(prev => [...prev, { id, text, type }]);
    timers.current[id] = setTimeout(() => {
      setMessages(prev => prev.filter(m => m.id !== id));
    }, 5000);
  }, []);

  const removeFlash = useCallback((id) => {
    clearTimeout(timers.current[id]);
    setMessages(prev => prev.filter(m => m.id !== id));
  }, []);

  return (
    <FlashContext.Provider value={{ addFlash }}>
      {children}
      <div className="flash-container">
        {messages.map(m => (
          <div key={m.id} className={`flash flash-${m.type}`}>
            {m.type === 'error' ? '⚠ ' : m.type === 'success' ? '✔ ' : 'ℹ '}
            {m.text}
            <button className="flash-close" onClick={() => removeFlash(m.id)}>×</button>
          </div>
        ))}
      </div>
    </FlashContext.Provider>
  );
}

export function useFlash() {
  return useContext(FlashContext);
}
