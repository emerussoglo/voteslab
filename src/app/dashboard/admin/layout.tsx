import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifySessionToken } from '../../../../server/crypto.ts';

export default async function AdminDashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const session = verifySessionToken(cookieStore.get('vl_session')?.value);

  if (!session || session.role !== 'super_admin') {
    redirect('/dashboard');
  }

  return children;
}
