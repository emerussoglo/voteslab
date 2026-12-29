'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { TariffsPage } from '@/features/TariffsPage';

export default function Page() {
  const runtime = usePublicRuntime();
  return (
    <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}>
      <TariffsPage />
    </PublicLayout>
  );
}
