import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { redirect } from 'next/navigation';
import { getActiveSession } from '../../../../server/session.ts';
import { db } from '../../../../server/db.ts';
import DashboardSectionClient from './DashboardSectionClient';

const sectionTabs = {
  billetterie: 'ticketing',
  votes: 'votes',
  ventes: 'sales',
  portefeuille: 'wallet',
  retraits: 'payouts',
  rapports: 'reports',
  dons: 'donations',
  identite: 'kyc',
  equipe: 'team',
  profil: 'security',
  notifications: 'notifications',
} as const;

export default async function DashboardSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const cookieStore = await cookies();
  const session = await getActiveSession(cookieStore.get('vl_session')?.value);
  if (!session) redirect('/connexion');
  if (session.role === 'user') redirect('/dashboard/scanner');
  const initialTab = sectionTabs[section as keyof typeof sectionTabs];
  if (!initialTab) notFound();

  let initialKycRequest;
  if (section === 'identite') {
    const result = await db.execute({
      sql: `SELECT id, status, document_type, full_name, country, phone,
                   rejection_reason, requested_at, decided_at
            FROM kyc_requests WHERE user_id = ? ORDER BY requested_at DESC LIMIT 1`,
      args: [session.userId],
    });
    const request = result.rows[0];
    initialKycRequest = request
      ? {
          id: String(request.id),
          status: String(request.status) as 'en_attente' | 'approuvé' | 'refusé',
          documentType: String(request.document_type),
          fullName: String(request.full_name),
          country: String(request.country),
          phone: String(request.phone),
          rejectionReason: request.rejection_reason ? String(request.rejection_reason) : null,
          requestedAt: String(request.requested_at),
          decidedAt: request.decided_at ? String(request.decided_at) : null,
        }
      : null;
  }

  return (
    <DashboardSectionClient
      initialTab={initialTab}
      initialKycRequest={initialKycRequest}
    />
  );
}
