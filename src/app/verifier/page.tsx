'use client';

import { use } from 'react';
import { PublicLayout } from '@/components/PublicLayout';
import { VerifyTicketPage } from '@/features/VerifyTicketPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const runtime = usePublicRuntime();
  const query = use(searchParams);
  const code = Array.isArray(query.code) ? query.code[0] || '' : query.code || '';
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><VerifyTicketPage config={runtime.config} initialCode={code} /></PublicLayout>;
}
