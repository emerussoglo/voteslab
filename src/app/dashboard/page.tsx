import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getActiveSession } from '../../../server/session.ts';
import DashboardHomeClient from './_components/DashboardHomeClient';

export default async function DashboardHomePage() {
  const cookieStore = await cookies();
  const session = await getActiveSession(cookieStore.get('vl_session')?.value);
  if (!session) redirect('/connexion');
  if (session.role === 'user') redirect('/dashboard/scanner');
  if (session.role === 'super_admin') redirect('/admin');
  return <DashboardHomeClient />;
}
