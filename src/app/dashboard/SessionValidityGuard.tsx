'use client';

import { useEffect } from 'react';
import { apiFetch } from '../../lib/api';

export function SessionValidityGuard() {
  useEffect(() => {
    const validateRestoredPage = async (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      try {
        const response = await apiFetch<{ user: { platform_role: string } | null }>('/api/auth/me');
        if (!response.user) window.location.replace('/connexion');
      } catch (error) {
        console.error('Could not validate the session after restoring the dashboard:', error);
        window.location.replace('/connexion');
      }
    };
    window.addEventListener('pageshow', validateRestoredPage);
    return () => window.removeEventListener('pageshow', validateRestoredPage);
  }, []);

  return null;
}
