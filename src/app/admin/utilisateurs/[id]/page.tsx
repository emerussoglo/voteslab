'use client';

import React, { use, useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../../../lib/api';

interface AdminUserDetails {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    country: string;
    role: string;
    status: string;
    created_at: string;
    last_login_at: string | null;
  };
  organizations: { id: string; name: string; status: string; kyc_status: string; role: string }[];
  kycHistory: {
    id: string;
    status: string;
    document_type: string;
    full_name: string;
    rejection_reason: string | null;
    requested_at: string;
    decided_at: string | null;
    decided_by: string | null;
  }[];
  events: {
    id: string;
    title: string;
    type: string;
    status: string;
    starts_at: string;
    ends_at: string;
    currency: string;
    organization_name: string;
    votes: number;
    tickets_sold: number;
    gross: number;
    commission: number;
  }[];
  activities: { id: string; action: string; target: string; created_at: string }[];
}

const formatDate = (value: string | null | undefined) =>
  value ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';

const statusLabel = (status: string) => ({
  en_attente: 'En attente',
  approuvé: 'Approuvé',
  refusé: 'Refusé',
  pending: 'En attente',
  verified: 'Approuvé',
  rejected: 'Refusé',
  non_verifie: 'Non vérifié',
  draft: 'Brouillon',
  live: 'Publié',
  upcoming: 'À venir',
  ended: 'Clôturé',
  suspended: 'Suspendu',
  active: 'Actif',
  blocked: 'Bloqué',
}[status] || status);

const roleLabel = (role: string) =>
  role === 'super_admin' ? 'Administrateur' : role === 'organizer' ? 'Organisateur' : role;

const amount = (value: number, currency: string) => `${Number(value || 0).toLocaleString('fr-FR')} ${currency}`;

export default function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<AdminUserDetails | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      setData(await apiFetch<AdminUserDetails>(`/api/admin/users/${encodeURIComponent(id)}`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const totals = useMemo(() => {
    const events = data?.events || [];
    return {
      votes: events.reduce((sum, event) => sum + Number(event.votes || 0), 0),
      tickets: events.reduce((sum, event) => sum + Number(event.tickets_sold || 0), 0),
      financials: [...new Set(events.map((event) => event.currency || 'XOF'))].map((currency) => ({
        currency,
        gross: events.filter((event) => (event.currency || 'XOF') === currency)
          .reduce((sum, event) => sum + Number(event.gross || 0), 0),
        commission: events.filter((event) => (event.currency || 'XOF') === currency)
          .reduce((sum, event) => sum + Number(event.commission || 0), 0),
      })),
    };
  }, [data?.events]);

  return (
    <main className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="admin-eyebrow"><a href="/admin/utilisateurs">Utilisateurs</a> · Fiche</p>
          <h1>{data?.user.name || (loading ? 'Chargement…' : 'Utilisateur')}</h1>
        </div>
      </div>
      {error && <div className="admin-alert" role="alert">{error}</div>}
      {data && (
        <>
          <section className="admin-panel">
            <h2>Informations</h2>
            <dl className="admin-details">
              <div><dt>E-mail</dt><dd>{data.user.email}</dd></div>
              <div><dt>Téléphone</dt><dd>{data.user.phone || '—'}</dd></div>
              <div><dt>Pays</dt><dd>{data.user.country}</dd></div>
              <div><dt>Rôle</dt><dd>{roleLabel(data.user.role)}</dd></div>
              <div><dt>Statut du compte</dt><dd>{statusLabel(data.user.status)}</dd></div>
              <div><dt>Inscription</dt><dd>{formatDate(data.user.created_at)}</dd></div>
              <div><dt>Dernière connexion</dt><dd>{formatDate(data.user.last_login_at)}</dd></div>
            </dl>
          </section>

          <section className="admin-metrics">
            <article className="admin-metric-card"><span>Votes reçus</span><strong>{totals.votes.toLocaleString('fr-FR')}</strong></article>
            <article className="admin-metric-card"><span>Billets vendus</span><strong>{totals.tickets.toLocaleString('fr-FR')}</strong></article>
            {totals.financials.map((row) => (
              <article className="admin-metric-card" key={row.currency}>
                <span>Revenus · {row.currency}</span><strong>{amount(row.gross, row.currency)}</strong>
                <span className="admin-submetric">Commission : {amount(row.commission, row.currency)}</span>
              </article>
            ))}
          </section>

          <section className="admin-panel">
            <h2>Organisations</h2>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Organisation</th><th>Rôle</th><th>Statut</th><th>KYC</th></tr></thead>
                <tbody>
                  {data.organizations.map((organization) => (
                    <tr key={organization.id}>
                      <td>{organization.name}</td><td>{organization.role}</td>
                      <td>{statusLabel(organization.status)}</td><td>{statusLabel(organization.kyc_status)}</td>
                    </tr>
                  ))}
                  {data.organizations.length === 0 && <tr><td colSpan={4} className="admin-empty">Aucune organisation.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-panel">
            <h2>Événements créés</h2>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Événement</th><th>Organisation</th><th>Type</th><th>Statut</th><th>Votes</th><th>Billets</th><th>Revenus / commission</th></tr></thead>
                <tbody>
                  {data.events.map((event) => (
                    <tr key={event.id}>
                      <td>{event.title}<small>{formatDate(event.starts_at)}</small></td>
                      <td>{event.organization_name}</td><td>{event.type}</td><td>{statusLabel(event.status)}</td>
                      <td>{Number(event.votes).toLocaleString('fr-FR')}</td><td>{Number(event.tickets_sold).toLocaleString('fr-FR')}</td>
                      <td>{amount(event.gross, event.currency)}<small>Commission : {amount(event.commission, event.currency)}</small></td>
                    </tr>
                  ))}
                  {data.events.length === 0 && <tr><td colSpan={7} className="admin-empty">Aucun événement.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-panel">
            <h2>Historique KYC</h2>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Demande</th><th>Identité</th><th>Pièce</th><th>Statut</th><th>Motif</th><th>Décision</th></tr></thead>
                <tbody>
                  {data.kycHistory.map((request) => (
                    <tr key={request.id}>
                      <td>{formatDate(request.requested_at)}</td><td>{request.full_name}</td><td>{request.document_type}</td>
                      <td>{statusLabel(request.status)}</td><td>{request.rejection_reason || '—'}</td>
                      <td>{formatDate(request.decided_at)}</td>
                    </tr>
                  ))}
                  {data.kycHistory.length === 0 && <tr><td colSpan={6} className="admin-empty">Aucun dossier KYC.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-panel">
            <h2>Dernières activités</h2>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Date</th><th>Action</th><th>Cible</th></tr></thead>
                <tbody>
                  {data.activities.map((activity) => (
                    <tr key={activity.id}><td>{formatDate(activity.created_at)}</td><td>{activity.action}</td><td>{activity.target}</td></tr>
                  ))}
                  {data.activities.length === 0 && <tr><td colSpan={3} className="admin-empty">Aucune activité enregistrée.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
