'use client';

import { useRouter } from 'next/navigation';
import { CookieConsent } from './CookieConsent';

export function GlobalCookieConsent() {
  const router = useRouter();
  return <CookieConsent navigate={(path) => router.push(path)} />;
}
