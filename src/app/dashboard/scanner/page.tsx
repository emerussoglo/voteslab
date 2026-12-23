'use client';

import { OrganizerDashboard } from '../_components/OrganizerDashboard';
import { useDashboardUser } from '../DashboardUserContext';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { logoutAndRedirect } from '@/lib/auth';

export default function Page() {
  const runtime = usePublicRuntime();
  const user = useDashboardUser();
  const onLogout = logoutAndRedirect;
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
