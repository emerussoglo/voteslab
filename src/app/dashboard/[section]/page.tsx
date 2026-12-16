'use client';

import { use } from 'react';
import { notFound } from 'next/navigation';
import { Reveal } from '@/components/UiHelpers';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { apiFetch } from '@/lib/api';
import { DASHBOARD_SECTION_TABS, OrganizerDashboard } from '../_components/OrganizerDashboard';

export default function DashboardSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = use(params);
  const initialTab = DASHBOARD_SECTION_TABS[section];
  const runtime = usePublicRuntime();
  if (!initialTab) notFound();
  const onLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    runtime.navigate('/');
  };

  return (
    <Reveal>
      <OrganizerDashboard
        config={runtime.config}
        userRole="organizer"
        initialTab={initialTab}
        navigate={runtime.navigate}
        onLogout={onLogout}
      />
    </Reveal>
  );
}
