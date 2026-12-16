'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { HomePage } from '@/features/HomePage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page() {
  const { config, navigate, pathname } = usePublicRuntime();
  return (
    <PublicLayout config={config} currentPath={pathname} navigate={navigate} darkHeader>
      <HomePage config={config} navigate={navigate} />
    </PublicLayout>
  );
}
