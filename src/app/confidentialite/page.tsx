'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { LegalPage } from '@/features/StaticPages';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page() {
  const runtime = usePublicRuntime();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><LegalPage type="privacy" config={runtime.config} /></PublicLayout>;
}
