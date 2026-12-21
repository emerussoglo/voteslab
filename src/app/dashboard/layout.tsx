import '../layout.css';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifySessionToken } from '../../../server/crypto.ts';
import { db } from '../../../server/db.ts';
import { DashboardUserProvider } from './DashboardUserContext';

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const session = verifySessionToken(cookieStore.get('vl_session')?.value);

  if (!session || !['organizer', 'super_admin'].includes(session.role)) {
    redirect('/connexion');
  }

  let user;
  try {
    const result = await db.execute({
      sql: `SELECT id, email, phone, name, COALESCE(country, 'BJ') AS country,
                   platform_role, two_factor_enabled
            FROM users WHERE id = ? AND platform_role = ? AND status = 'active'`,
      args: [session.userId, session.role],
    });
    user = result.rows[0];
  } catch (error) {
    console.error('Failed to load dashboard user:', error);
    throw error;
  }
  if (!user) redirect('/connexion');

  return (
    <DashboardUserProvider
      user={{
        id: String(user.id),
        email: String(user.email),
        phone: String(user.phone || ''),
        name: String(user.name),
        country: String(user.country || 'BJ'),
        platform_role: String(user.platform_role),
        two_factor_enabled: Number(user.two_factor_enabled || 0),
      }}
    >
      {children}
    </DashboardUserProvider>
  );
}
