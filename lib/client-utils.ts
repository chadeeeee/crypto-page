/**
 * Utility functions for safely accessing browser-only APIs in a Next.js environment
 */

// Check if code is running in browser environment
export const isBrowser = typeof window !== 'undefined';

// Safely access localStorage
export const safeLocalStorage = {
  getItem: (key: string, defaultValue = ''): string => {
    if (!isBrowser) return defaultValue;
    try {
      return localStorage.getItem(key) || defaultValue;
    } catch (e) {
      console.error('Error accessing localStorage:', e);
      return defaultValue;
    }
  },
  
  setItem: (key: string, value: string): boolean => {
    if (!isBrowser) return false;
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      console.error('Error writing to localStorage:', e);
      return false;
    }
  },
  
  removeItem: (key: string): boolean => {
    if (!isBrowser) return false;
    try {
      localStorage.setItem(key, '');
      localStorage.removeItem(key);
      return true;
    } catch (e) {
      console.error('Error removing from localStorage:', e);
      return false;
    }
  }
};

// Safely get window dimensions
export const getWindowDimensions = () => {
  if (!isBrowser) {
    return { width: 0, height: 0 };
  }
  
  return {
    width: window.innerWidth,
    height: window.innerHeight
  };
};

// Format price consistently
export const formatPrice = (price: number): string => {
  return price.toFixed(2) + " USDT";
}; 