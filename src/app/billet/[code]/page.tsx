'use client';

import { use } from 'react';
import { PublicLayout } from '@/components/PublicLayout';
import { PublicTicketViewPage } from '@/features/VerifyTicketPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const runtime = usePublicRuntime();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><PublicTicketViewPage code={decodeURIComponent(code)} config={runtime.config} navigate={runtime.navigate} /></PublicLayout>;
}
