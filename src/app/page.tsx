import HomePageClient from './HomePageClient';
import type { HomeData } from '@/features/HomePage';

export const dynamic = 'force-dynamic';

async function getInitialHome(): Promise<HomeData | undefined> {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || 'http://localhost:3000';
  try {
    const response = await fetch(`${base}/api/home`, { cache: 'no-store' });
    if (!response.ok) return undefined;
    return await response.json() as HomeData;
  } catch {
    return undefined;
  }
}

export default async function Page() {
  const initialData = await getInitialHome();
  return <HomePageClient initialData={initialData ?? {
    featured: null,
    events: [],
    stats: { totalVotes: 0, totalEvents: 0, totalCountries: 0, totalTickets: 0 },
    blogPosts: [],
  }} />;
}
