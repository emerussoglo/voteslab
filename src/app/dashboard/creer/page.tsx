'use client';

import { useSearchParams } from 'next/navigation';
import { OrganizerDashboard } from '../_components/OrganizerDashboard';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { apiFetch } from '@/lib/api';
import { Reveal } from '@/components/UiHelpers';

export default function Page() {
  const runtime = usePublicRuntime();
  const searchParams = useSearchParams();
  const onLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    runtime.navigate('/');
  };
  return (
    <Reveal>
      <OrganizerDashboard config={runtime.config} userRole="organizer" initialCreateMode={(searchParams?.get('type') === 'ticket') ? 'ticket' : 'vote'} navigate={runtime.navigate} onLogout={onLogout} />
    </Reveal>
  );
}
