"use client";

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useUserState } from '@/lib/state-context';

export function NavigationListener() {
  const pathname = usePathname();
  const { userState } = useUserState();
  
  useEffect(() => {
    console.log(`🧭 Navigation changed to: ${pathname}`);
    console.log(`👤 Current userState:`, userState);
  }, [pathname, userState]);
  
  return null; // Цей компонент нічого не рендерить
} 