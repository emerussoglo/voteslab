'use client';

import { use } from 'react';
import { OrganizerDashboard } from '../_components/OrganizerDashboard';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { logoutAndRedirect } from '@/lib/auth';
import { getActiveSession } from '../../../../server/session.ts';

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  const runtime = usePublicRuntime();
  const query = use(searchParams);
  const onLogout = logoutAndRedirect;
  return <OrganizerDashboard config={runtime.config} userRole="organizer" initialCreateMode={query.type === 'ticket' ? 'ticket' : 'vote'} navigate={runtime.navigate} onLogout={onLogout} />;
}
