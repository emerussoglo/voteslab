'use client';

import { PublicLayout } from '@/components/PublicLayout';
import { AuthPage } from '@/features/AuthPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page() {
  const runtime = usePublicRuntime();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><AuthPage config={runtime.config} navigate={runtime.navigate} onAuthed={() => runtime.refreshConfig()} initialMode="register" /></PublicLayout>;
}
