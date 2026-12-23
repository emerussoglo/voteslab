import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getActiveSession } from '../../../../server/session.ts';

export default async function CreateEventLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const session = await getActiveSession(cookieStore.get('vl_session')?.value);
  if (!session) redirect('/connexion');
  if (session.role === 'user') redirect('/dashboard/scanner');
  if (session.role !== 'organizer' && session.role !== 'super_admin') redirect('/connexion');
  return children;
}
