'use client';

import { SuperAdminDashboard } from '../_components/SuperAdminDashboard';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { apiFetch } from '@/lib/api';

export default function Page() {
  const runtime = usePublicRuntime();
  const onLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    runtime.navigate('/');
  };
  return (
    <SuperAdminDashboard
      config={runtime.config}
      navigate={runtime.navigate}
      onRefreshConfig={runtime.refreshConfig}
      onLogout={onLogout}
    />
  );
}
