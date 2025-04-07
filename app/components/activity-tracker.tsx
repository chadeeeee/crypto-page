'use client';

import { useEffect } from 'react';
import { setupActivityTracking } from '@/lib/activity-logger';

export function ActivityTracker() {
  useEffect(() => {
    try {
      // Only enable activity tracking in development mode
      if (process.env.NODE_ENV === 'development') {
        setupActivityTracking();
      }
    } catch (error) {
      console.error('Failed to setup activity tracking:', error);
    }
  }, []);

  return null; // This component doesn't render anything
} 