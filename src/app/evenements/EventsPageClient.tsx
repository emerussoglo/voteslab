'use client';

import React from 'react';
import { PublicLayout } from '@/components/PublicLayout';
import { EventsListPage } from '@/features/EventsListPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import type { EventSummary } from '@/features/HomePage';

export default function EventsPageClient({
  initialQuery,
  initialEvents,
}: {
  initialQuery: URLSearchParams;
  initialEvents: EventSummary[];
}) {
  const runtime = usePublicRuntime();
  return (
    <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}>
      <EventsListPage config={runtime.config} initialQuery={initialQuery} initialEvents={initialEvents} navigate={runtime.navigate} />
    </PublicLayout>
  );
}
