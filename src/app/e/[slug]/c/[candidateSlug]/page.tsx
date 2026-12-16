'use client';

import { use } from 'react';
import { PublicLayout } from '@/components/PublicLayout';
import { CandidateDetailPage } from '@/features/CandidateDetailPage';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';

export default function Page({ params }: { params: Promise<{ slug: string; candidateSlug: string }> }) {
  const { slug, candidateSlug } = use(params);
  const runtime = usePublicRuntime();
  return <PublicLayout config={runtime.config} currentPath={runtime.pathname} navigate={runtime.navigate}><CandidateDetailPage eventSlug={slug} candidateSlug={candidateSlug} config={runtime.config} navigate={runtime.navigate} /></PublicLayout>;
}
