import '../layout.css';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getActiveSession } from '../../../server/session.ts';
import { db } from '../../../server/db.ts';
import { DashboardUserProvider } from './DashboardUserContext';
import { SessionValidityGuard } from './SessionValidityGuard';

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const session = await getActiveSession(cookieStore.get('vl_session')?.value);

  if (!session) {
    redirect(cookieStore.get('vl_session') ? '/connexion?expired=1' : '/connexion');
  }

  if (session.role === 'user') {
    const collaborator = await db.execute({
      sql: `SELECT id FROM event_collaborators WHERE user_id = ? AND role = 'scanner' AND status = 'active' LIMIT 1`,
      args: [session.userId],
    });
    if (!collaborator.rows[0]) redirect('/connexion');
  } else if (!['organizer', 'super_admin'].includes(session.role)) {
    redirect('/connexion');
  }

  let user;
  let kycRequest;
  try {
    const [userResult, kycResult] = await Promise.all([
      db.execute({
        sql: `SELECT id, email, phone, name, COALESCE(country, 'BJ') AS country,
                     platform_role, two_factor_enabled
              FROM users WHERE id = ? AND platform_role = ? AND status = 'active'`,
        args: [session.userId, session.role],
      }),
      db.execute({
        sql: `SELECT id, status, document_type AS documentType, full_name AS fullName,
                     country, phone, rejection_reason AS rejectionReason,
                     requested_at AS requestedAt, decided_at AS decidedAt
              FROM kyc_requests WHERE user_id = ? ORDER BY requested_at DESC LIMIT 1`,
        args: [session.userId],
      }),
    ]);
    user = userResult.rows[0];
    kycRequest = kycResult.rows[0] || null;
  } catch (error) {
    console.error('Failed to load dashboard user:', error);
    throw error;
  }
  if (!user) redirect('/connexion');
  const kycStatus =
    kycRequest?.status === 'approuvé'
      ? 'verified'
      : kycRequest?.status === 'en_attente'
        ? 'pending'
        : kycRequest?.status === 'refusé'
          ? 'rejected'
          : 'unverified';
  const initials = String(user.name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part, index, parts) => (index === 0 || index === parts.length - 1 ? part[0] : ''))
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'VL';

  return (
    <DashboardUserProvider
      user={{
        id: String(user.id),
        email: String(user.email),
        phone: String(user.phone || ''),
        name: String(user.name),
        initials,
        country: String(user.country || 'BJ'),
        platform_role: String(user.platform_role),
        two_factor_enabled: Number(user.two_factor_enabled || 0),
        kycStatus,
        kycRequest: kycRequest
          ? {
              id: String(kycRequest.id),
              status: String(kycRequest.status) as 'en_attente' | 'approuvé' | 'refusé',
              documentType: String(kycRequest.documentType),
              fullName: String(kycRequest.fullName),
              country: String(kycRequest.country),
              phone: String(kycRequest.phone),
              rejectionReason: kycRequest.rejectionReason ? String(kycRequest.rejectionReason) : null,
              requestedAt: String(kycRequest.requestedAt),
              decidedAt: kycRequest.decidedAt ? String(kycRequest.decidedAt) : null,
            }
          : null,
      }}
    >
      <SessionValidityGuard />
      {children}
    </DashboardUserProvider>
  );
}
