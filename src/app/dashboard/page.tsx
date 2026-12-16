'use client';

import { OrganizerDashboard } from './_components/OrganizerDashboard';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { apiFetch } from '@/lib/api';
import { Reveal } from '@/components/UiHelpers';

export default function Page() {
  const runtime = usePublicRuntime();
  const onLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    runtime.navigate('/');
  };
  return (
    <Reveal>
      <OrganizerDashboard config={runtime.config} userRole="organizer" navigate={runtime.navigate} onLogout={onLogout} />
    </Reveal>
  );
}
