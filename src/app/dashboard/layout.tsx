import '../layout.css';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifySessionToken } from '../../../server/crypto.ts';

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const session = verifySessionToken(cookieStore.get('vl_session')?.value);

  if (!session || !['organizer', 'super_admin'].includes(session.role)) {
    redirect('/connexion');
  }

  return children;
}
