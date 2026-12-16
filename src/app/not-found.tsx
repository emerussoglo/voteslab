'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { NotFoundPage } from '@/features/StaticPages';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function NotFound() {
  const { config, navigate, pathname } = usePublicRuntime();
  return (
    <PublicLayout config={config} currentPath={pathname} navigate={navigate}>
      <NotFoundPage navigate={navigate} />
    </PublicLayout>
  );
}
