'use client';

import { useSearchParams } from 'next/navigation';
import { PublicLayout } from '@/components/PublicLayout';
import { VerifyTicketPage } from '@/features/VerifyTicketPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page() {
  const runtime = usePublicRuntime();
  const searchParams = useSearchParams();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><VerifyTicketPage config={runtime.config} initialCode={searchParams?.get('code') || ''} /></PublicLayout>;
}
