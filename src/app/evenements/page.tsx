'use client';

import { useSearchParams } from 'next/navigation';
import { PublicLayout } from '@/components/PublicLayout';
import { EventsListPage } from '@/features/EventsListPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page() {
  const runtime = usePublicRuntime();
  const searchParams = useSearchParams();
  const queryParams = new URLSearchParams(searchParams?.toString());
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><EventsListPage config={runtime.config} initialQuery={queryParams} navigate={runtime.navigate} /></PublicLayout>;
}
