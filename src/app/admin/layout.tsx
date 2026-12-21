import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifySessionToken } from '../../../server/crypto.ts';
import { db } from '../../../server/db.ts';
import { AdminNavigation } from './AdminNavigation';
import './admin.css';

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const session = verifySessionToken(cookieStore.get('vl_session')?.value);
  if (!session) redirect('/connexion');
  if (session.role !== 'super_admin') redirect('/dashboard');

  const user = await db.execute({
    sql: `SELECT id FROM users WHERE id = ? AND platform_role = 'super_admin' AND status = 'active'`,
    args: [session.userId],
  });
  if (!user.rows[0]) redirect('/connexion');

  return (
    <div className="admin-layout">
      <AdminNavigation />
      {children}
    </div>
  );
}
