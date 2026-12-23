'use client';

import { OrganizerDashboard } from '../_components/OrganizerDashboard';
import { useDashboardUser } from '../DashboardUserContext';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { apiFetch } from '@/lib/api';

export default function Page() {
  const runtime = usePublicRuntime();
  const user = useDashboardUser();
  const onLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    runtime.navigate('/');
  };
  return (
    <OrganizerDashboard
      config={runtime.config}
      userRole={user.platform_role}
      navigate={runtime.navigate}
      onLogout={onLogout}
      scannerMode
    />
  );
}
