import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getActiveSession } from '../../../server/session.ts';
import { db } from '../../../server/db.ts';
import { AdminNavigation } from './AdminNavigation';
import './admin.css';

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const session = await getActiveSession(cookieStore.get('vl_session')?.value);
  if (!session) redirect('/connexion');
  if (session.role !== 'super_admin') redirect('/dashboard');

  let authorized = false;
  try {
    const user = await db.execute({
      sql: `SELECT id FROM users WHERE id = ? AND platform_role = 'super_admin' AND status = 'active'`,
      args: [session.userId],
    });
    authorized = Boolean(user.rows[0]);
  } catch (error) {
    console.error('Failed to verify admin access:', error);
    return (
      <div className="admin-layout">
        <main className="admin-page" role="alert">
          <section className="admin-panel">
            <p className="admin-eyebrow">Administration</p>
            <h1>Vérification indisponible</h1>
            <p className="admin-muted">
              La base de données ne permet pas de vérifier votre accès. Réessayez dans quelques instants.
            </p>
            <a className="admin-link" href="/admin">Réessayer</a>
          </section>
        </main>
      </div>
    );
  }
  if (!authorized) redirect('/connexion');

  const sasPaySecret = process.env.SASPAY_SECRET_KEY?.trim() || '';
  const sasPayMode = sasPaySecret.startsWith('sk_test_')
    ? 'test'
    : sasPaySecret.startsWith('sk_live_')
      ? 'live'
      : null;

  return (
    <div className="admin-layout">
      <AdminNavigation />
      <div
        role="status"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          padding: '10px 20px',
          background: sasPayMode ? (sasPayMode === 'test' ? '#fff4cc' : '#e7f6ec') : '#fdebec',
          color: sasPayMode ? (sasPayMode === 'test' ? '#714d00' : '#175b31') : '#8c2028',
          borderBottom: '1px solid currentColor',
          fontWeight: 800,
          textAlign: 'center',
        }}
      >
        SasPay configuré : {sasPayMode ? `oui — mode ${sasPayMode}` : 'non'}
      </div>
      {children}
    </div>
  );
}
