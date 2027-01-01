'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { HomePage, type HomeData } from '@/features/HomePage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function HomePageClient({ initialData }: { initialData: HomeData }) {
  const { config, navigate, pathname } = usePublicRuntime();
  return (
    <PublicLayout config={config} currentPath={pathname} navigate={navigate} darkHeader>
      <HomePage config={config} navigate={navigate} initialData={initialData} />
    </PublicLayout>
  );
}
