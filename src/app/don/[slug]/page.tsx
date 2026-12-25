'use client';

import { use } from 'react';
import { PublicLayout } from '@/components/PublicLayout';
import { DonationPage } from '@/features/DonationPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const runtime = usePublicRuntime();
  return (
    <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}>
      <DonationPage slug={slug} config={runtime.config} navigate={runtime.navigate} />
    </PublicLayout>
  );
}
