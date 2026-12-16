'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { ContactPage } from '@/features/StaticPages';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page() {
  const runtime = usePublicRuntime();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><ContactPage config={runtime.config} /></PublicLayout>;
}
