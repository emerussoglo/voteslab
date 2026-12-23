'use client';

import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { logoutAndRedirect } from '@/lib/auth';
import {
  OrganizerDashboard,
  type DashTab,
} from '../_components/OrganizerDashboard';

interface KycRequest {
  id: string;
  status: 'en_attente' | 'approuvé' | 'refusé';
  documentType: string;
  fullName: string;
  country: string;
  phone: string;
  rejectionReason: string | null;
  requestedAt: string;
  decidedAt: string | null;
}

export default function DashboardSectionClient({
  initialTab,
  initialKycRequest,
}: {
  initialTab: DashTab;
  initialKycRequest?: KycRequest | null;
}) {
  const runtime = usePublicRuntime();

  const onLogout = logoutAndRedirect;

  return (
    <OrganizerDashboard
      config={runtime.config}
      userRole="organizer"
      initialTab={initialTab}
      initialKycRequest={initialKycRequest}
      navigate={runtime.navigate}
      onLogout={onLogout}
    />
  );
}
