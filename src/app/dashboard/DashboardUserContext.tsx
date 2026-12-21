'use client';

import { createContext, useContext, type ReactNode } from 'react';

export interface DashboardUser {
  id: string;
  email: string;
  phone: string;
  name: string;
  initials: string;
  country: string;
  platform_role: string;
  two_factor_enabled: number;
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  kycRequest: {
    id: string;
    status: 'en_attente' | 'approuvé' | 'refusé';
    documentType: string;
    fullName: string;
    country: string;
    phone: string;
    rejectionReason: string | null;
    requestedAt: string;
    decidedAt: string | null;
  } | null;
}

const DashboardUserContext = createContext<DashboardUser | null>(null);

export function DashboardUserProvider({
  user,
  children,
}: {
  user: DashboardUser;
  children: ReactNode;
}) {
  return <DashboardUserContext.Provider value={user}>{children}</DashboardUserContext.Provider>;
}

export function useDashboardUser(): DashboardUser {
  const user = useContext(DashboardUserContext);
  if (!user) throw new Error('Dashboard user context is missing.');
  return user;
}
