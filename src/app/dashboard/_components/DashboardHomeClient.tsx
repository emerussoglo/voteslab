'use client';

import { OrganizerDashboard } from './OrganizerDashboard';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { logoutAndRedirect } from '@/lib/auth';

export default function DashboardHomeClient() {
  const runtime = usePublicRuntime();
  const onLogout = logoutAndRedirect;
  return <OrganizerDashboard config={runtime.config} userRole="organizer" navigate={runtime.navigate} onLogout={onLogout} />;
}
