'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { CoveragePage } from '@/features/CoveragePage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page() {
  const runtime = usePublicRuntime();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate} darkHeader><CoveragePage config={runtime.config} navigate={runtime.navigate} /></PublicLayout>;
}
