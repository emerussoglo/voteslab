import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getActiveSession } from '../../../../server/session.ts';

export default async function AdminDashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const session = await getActiveSession(cookieStore.get('vl_session')?.value);

  if (!session || session.role !== 'super_admin') {
    redirect('/dashboard');
  }

  return children;
}
