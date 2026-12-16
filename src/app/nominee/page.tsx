'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { NomineeSpacePage } from '@/features/NomineeSpacePage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page() {
  const runtime = usePublicRuntime();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><NomineeSpacePage config={runtime.config} navigate={runtime.navigate} /></PublicLayout>;
}
