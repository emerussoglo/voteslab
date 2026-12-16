'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { FaqPage } from '@/features/StaticPages';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page() {
  const runtime = usePublicRuntime();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate} darkHeader><FaqPage config={runtime.config} navigate={runtime.navigate} /></PublicLayout>;
}
