'use client';

import { use } from 'react';
import { PublicLayout } from '@/components/PublicLayout';
import { EventsListPage } from '@/features/EventsListPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const runtime = usePublicRuntime();
  const query = use(searchParams);
  const queryParams = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((item) => queryParams.append(key, item));
    else if (value !== undefined) queryParams.set(key, value);
  });
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><EventsListPage config={runtime.config} initialQuery={queryParams} navigate={runtime.navigate} /></PublicLayout>;
}
