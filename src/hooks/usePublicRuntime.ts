'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { apiFetch, DEFAULT_SITE_NAME } from '@/lib/api';
import type { AppConfig } from '@/components/PublicLayout';
import { CONTACT_PHONE } from '../../lib/constants';

const INITIAL_CONFIG: AppConfig = {
  siteName: DEFAULT_SITE_NAME,
  voteMinAmount: 500,
  countries: [],
  legal: {
    company: `${DEFAULT_SITE_NAME} Afrique SAS`,
    email: 'contactvoteslab@gmail.com',
    phone: CONTACT_PHONE,
    address: 'Cotonou, Bénin',
  },
};

export function usePublicRuntime() {
  const router = useRouter();
  const pathname = usePathname();
  const [config, setConfig] = useState<AppConfig>(INITIAL_CONFIG);

  const refreshConfig = useCallback(async () => {
    try {
      const nextConfig = await apiFetch<AppConfig>('/api/config');
      setConfig(nextConfig);
      document.title = `${nextConfig.siteName} — Vote en ligne & Billetterie pour événements africains`;
    } catch {
      // Keep the stable fallback configuration.
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const navigate = useCallback(
    (path: string) => {
      router.push(path);
      window.scrollTo({ top: 0, behavior: 'auto' });
      document.querySelector<HTMLElement>('.dash-workspace')?.scrollTo({ top: 0, behavior: 'auto' });
    },
    [router],
  );

  return { config, navigate, pathname: pathname || '/', refreshConfig };
}
