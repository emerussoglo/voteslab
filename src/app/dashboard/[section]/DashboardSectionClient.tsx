'use client';

import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { apiFetch } from '@/lib/api';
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

  const onLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    runtime.navigate('/');
  };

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
