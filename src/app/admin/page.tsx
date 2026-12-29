'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

interface AdminSummary {
  counts: {
    users: number;
    organizations: number;
    events_draft: number;
    events_published: number;
    events_closed: number;
    votes: number;
    tickets_sold: number;
    donations_received: number;
  };
  financials: { currency: string; gross: number; commission: number; donations_gross: number; donationCommission: number }[];
  recentDonations: {
    id: string;
    campaign_title: string;
    donor_name: string;
    amount: number;
    currency: string;
    created_at: string;
  }[];
  payoutRequests: {
    id: string;
    amount: number;
    currency: string;
    status: string;
    reference: string;
    method: string;
    account_details: string;
    commission_amount: number;
    net_amount: number;
    requested_at: string;
    organization_name: string;
  }[];
}

const countCards: { key: keyof AdminSummary['counts']; label: string }[] = [
  { key: 'users', label: 'Utilisateurs' },
  { key: 'organizations', label: 'Organisations' },
  { key: 'events_draft', label: 'Événements en brouillon' },
  { key: 'events_published', label: 'Événements publiés' },
  { key: 'events_closed', label: 'Événements clôturés' },
  { key: 'votes', label: 'Votes reçus' },
  { key: 'tickets_sold', label: 'Billets vendus' },
  { key: 'donations_received', label: 'Dons / Cagnottes reçus' },
];

const amount = (value: number, currency: string) =>
  `${Number(value || 0).toLocaleString('fr-FR')} ${currency}`;

export default function AdminOverviewPage() {
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [processingPayout, setProcessingPayout] = useState('');
  const [payoutReferences, setPayoutReferences] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError('');
    try {
      setSummary(await apiFetch<AdminSummary>('/api/admin/overview'));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const processPayout = async (payoutId: string) => {
    const reference = (
      payoutReferences[payoutId] ??
      summary?.payoutRequests.find((payout) => payout.id === payoutId)?.reference ??
      ''
    ).trim();
    if (!reference) {
      setError('La référence du paiement SasPay est obligatoire.');
      return;
    }
    setProcessingPayout(payoutId);
    setError('');
    try {
      await apiFetch(`/api/admin/payouts/${encodeURIComponent(payoutId)}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'paid', reference }),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setProcessingPayout('');
    }
  };

  useEffect(() => {
    void load();
    const refresh = () => {
      if (document.visibilityState === 'visible') void load();
    };
    const timer = window.setInterval(refresh, 10_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  return (
    <main className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="admin-eyebrow">VotesLab</p>
          <h1>Accueil admin</h1>
        </div>
      </div>
      {error && (
        <div className="admin-alert" role="alert">
          {error}
          <button type="button" className="admin-link" onClick={() => void load()}>Réessayer</button>
        </div>
      )}
      <section className="admin-metrics" aria-label="Indicateurs de la plateforme">
        {countCards.map(({ key, label }) => (
          <article className="admin-metric-card" key={key}>
            <span>{label}</span>
            <strong>{loading || !summary ? '—' : Number(summary.counts[key] || 0).toLocaleString('fr-FR')}</strong>
          </article>
        ))}
        {(['gross', 'commission', 'donations_gross', 'donationCommission'] as const).map((metric) => (
          <article className="admin-metric-card" key={metric}>
            <span>
              {metric === 'gross' ? 'Volume brut' : metric === 'commission' ? 'Commissions générées' : metric === 'donations_gross'               ? 'Dons / Cagnottes encaissés' : 'Commissions sur dons'}
            </span>
            {loading || !summary ? <strong>—</strong> : (
              <div className="admin-money-list">
                {summary.financials.length === 0
                  ? <strong>{amount(0, 'XOF')}</strong>
                  : summary.financials.map((row) => (
                    <strong key={row.currency}>
                      {amount(
                        metric === 'gross' ? row.gross
                          : metric === 'commission' ? row.commission
                            : metric === 'donations_gross' ? row.donations_gross
                              : row.donationCommission,
                        row.currency,
                      )}
                    </strong>
                  ))}
              </div>
            )}
          </article>
        ))}
      </section>
      <section className="admin-panel" style={{ marginTop: 20 }}>
        <h2>Dons récents (administration)</h2>
        {summary?.recentDonations.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Campagne</th><th>Donateur enregistré</th><th>Montant</th><th>Date</th></tr></thead>
              <tbody>
                {summary.recentDonations.map((donation) => (
                  <tr key={donation.id}>
                    <td>{donation.campaign_title}</td>
                    <td>{donation.donor_name}</td>
                    <td>{amount(donation.amount, donation.currency)}</td>
                    <td>{new Date(donation.created_at).toLocaleDateString('fr-FR')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="admin-muted">{loading ? 'Chargement…' : 'Aucun don enregistré.'}</p>}
      </section>
      <section className="admin-panel" style={{ marginTop: 20 }}>
        <h2>Demandes de retrait à traiter</h2>
        <p className="admin-muted">
          Effectuez le versement dans le tableau de bord SasPay, puis renseignez sa référence pour marquer la demande comme payée. Aucun frais supplémentaire n’est prélevé au retrait.
        </p>
        {summary?.payoutRequests.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Organisation</th>
                  <th>Montant à verser</th>
                  <th>Commission au retrait</th>
                  <th>Montant demandé</th>
                  <th>Compte</th>
                  <th>Date</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {summary.payoutRequests.map((payout) => (
                  <tr key={payout.id}>
                    <td>{payout.organization_name}<small>{payout.status}</small></td>
                    <td><strong>{amount(payout.net_amount, payout.currency)}</strong></td>
                    <td>{amount(payout.commission_amount, payout.currency)}</td>
                    <td>{amount(payout.amount, payout.currency)}</td>
                    <td>{payout.method} · {payout.account_details}</td>
                    <td>{new Date(payout.requested_at).toLocaleDateString('fr-FR')}</td>
                    <td>
                      <input
                        aria-label={`Référence SasPay du retrait ${payout.id}`}
                        required
                        value={payoutReferences[payout.id] ?? payout.reference ?? ''}
                        onChange={(event) => setPayoutReferences((current) => ({
                          ...current,
                          [payout.id]: event.target.value,
                        }))}
                        placeholder="Référence SasPay"
                        style={{ width: 160, padding: '8px 10px', marginBottom: 8, border: '1px solid #dfe1e7', borderRadius: 8 }}
                      />
                      <button
                        type="button"
                        className="admin-button"
                        disabled={processingPayout === payout.id || !(payoutReferences[payout.id] ?? payout.reference ?? '').trim()}
                        onClick={() => void processPayout(payout.id)}
                      >
                        {processingPayout === payout.id ? 'Traitement…' : 'Marquer payé'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="admin-muted">{loading ? 'Chargement…' : 'Aucune demande en attente.'}</p>
        )}
      </section>
    </main>
  );
}
