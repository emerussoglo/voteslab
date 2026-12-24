'use client';

import { use } from 'react';
import { OrganizerDashboard } from '../../_components/OrganizerDashboard';
import { useDashboardUser } from '../../DashboardUserContext';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { logoutAndRedirect } from '@/lib/auth';

export default function ScannerEventPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const runtime = usePublicRuntime();
  const user = useDashboardUser();
  const { eventId } = use(params);
  return (
    <OrganizerDashboard
      config={runtime.config}
      userRole={user.platform_role}
      navigate={runtime.navigate}
      onLogout={logoutAndRedirect}
      scannerMode
      initialScannerEventId={eventId}
    />
  );
}
