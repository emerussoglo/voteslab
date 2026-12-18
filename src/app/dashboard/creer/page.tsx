'use client';

import { use } from 'react';
import { OrganizerDashboard } from '../_components/OrganizerDashboard';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { apiFetch } from '@/lib/api';
import { Reveal } from '@/components/UiHelpers';

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  const runtime = usePublicRuntime();
  const query = use(searchParams);
  const onLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    runtime.navigate('/');
  };
  return (
    <Reveal>
      <OrganizerDashboard config={runtime.config} userRole="organizer" initialCreateMode={query.type === 'ticket' ? 'ticket' : 'vote'} navigate={runtime.navigate} onLogout={onLogout} />
    </Reveal>
  );
}
