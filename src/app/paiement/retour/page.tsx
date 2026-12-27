'use client';

import { use } from 'react';
import { PublicLayout } from '@/components/PublicLayout';
import { PaymentReturnPage } from '@/features/PaymentReturnPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ commande?: string | string[] }>;
}) {
  const params = use(searchParams);
  const orderId = Array.isArray(params.commande) ? params.commande[0] || '' : params.commande || '';
  const runtime = usePublicRuntime();

  return (
    <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}>
      <PaymentReturnPage orderId={orderId} navigate={runtime.navigate} />
    </PublicLayout>
  );
}
