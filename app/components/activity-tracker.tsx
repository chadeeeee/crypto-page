'use client';

import { useEffect } from 'react';
import { setupActivityTracking } from '@/lib/activity-logger';

export function ActivityTracker() {
  useEffect(() => {
    setupActivityTracking();
  }, []);

  return null; // This component doesn't render anything
} 