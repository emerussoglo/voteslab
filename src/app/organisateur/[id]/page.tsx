'use client';

import { use } from 'react';
import { PublicLayout } from '@/components/PublicLayout';
import { OrganizerProfilePage } from '@/features/OrganizerProfilePage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const runtime = usePublicRuntime();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><OrganizerProfilePage organizerId={decodeURIComponent(id)} config={runtime.config} navigate={runtime.navigate} /></PublicLayout>;
}
