import EventsPageClient from './EventsPageClient';
import type { EventSummary } from '@/features/HomePage';

export const dynamic = 'force-dynamic';

async function getInitialEvents(): Promise<EventSummary[]> {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || 'http://localhost:3000';
  try {
    const response = await fetch(`${base}/api/events`, { cache: 'no-store' });
    if (!response.ok) return [];
    const data = await response.json() as { events?: EventSummary[] };
    return Array.isArray(data.events) ? data.events : [];
  } catch {
    return [];
  }
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const queryParams = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((item) => queryParams.append(key, item));
    else if (value !== undefined) queryParams.set(key, value);
  });
  const initialEvents = await getInitialEvents();
  return <EventsPageClient initialQuery={queryParams.toString()} initialEvents={initialEvents} />;
}
