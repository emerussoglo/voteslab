'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';

interface AdminOverview {
  globalMetrics: Record<string, number>;
  signupSeries: { day: string; count: number }[];
  recentUsers: {
    id: string;
    name: string;
    email: string;
    role: string;
    kyc_status: string;
    created_at: string;
  }[];
}

const metricLabels: [string, string][] = [
  ['total_users', 'Utilisateurs'],
  ['new_users_7d', 'Nouveaux · 7 jours'],
  ['new_users_30d', 'Nouveaux · 30 jours'],
  ['organizers', 'Organisateurs'],
  ['kyc_pending', 'KYC en attente'],
  ['kyc_approved', 'KYC approuvés'],
  ['kyc_rejected', 'KYC refusés'],
  ['events_draft', 'Événements brouillon'],
  ['events_published', 'Événements publiés'],
  ['events_closed', 'Événements clôturés'],
  ['total_votes', 'Votes enregistrés'],
  ['tickets_sold', 'Billets vendus'],
];

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(value));

const kycLabel = (status: string) =>
  status === 'approuvé' ? 'Approuvé' : status === 'refusé' ? 'Refusé' : status === 'en_attente' ? 'En attente' : 'Non vérifié';

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = encodeURIComponent(appliedSearch);
      setData(await apiFetch<AdminOverview>(`/api/admin/overview?search=${query}`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  const signupValues = useMemo(() => {
    const counts = new Map((data?.signupSeries || []).map((item) => [item.day, Number(item.count)]));
    return Array.from({ length: 30 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (29 - index));
      const day = date.toISOString().slice(0, 10);
      return { day, count: counts.get(day) || 0 };
    });
  }, [data?.signupSeries]);
  const maxSignup = Math.max(1, ...signupValues.map((item) => item.count));

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">VotesLab · Administration</p>
          <h1>Vue d’ensemble</h1>
          <p className="admin-muted">Indicateurs globaux de la plateforme.</p>
        </div>
        <nav className="admin-nav" aria-label="Administration">
          <a className="is-active" href="/admin">Vue d’ensemble</a>
          <a href="/admin/kyc">Demandes KYC</a>
          <a href="/dashboard/admin">Gestion plateforme</a>
        </nav>
      </header>

      {error && <div className="admin-alert" role="alert">{error}</div>}

      <section className="admin-metrics" aria-label="Indicateurs">
        {metricLabels.map(([key, label]) => (
          <article className="admin-metric-card" key={key}>
            <span>{label}</span>
            <strong>{loading ? '—' : Number(data?.globalMetrics?.[key] || 0).toLocaleString('fr-FR')}</strong>
          </article>
        ))}
      </section>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h2>Inscriptions · 30 derniers jours</h2>
            <p className="admin-muted">Nombre de comptes créés chaque jour.</p>
          </div>
        </div>
        <div className="admin-chart" role="img" aria-label="Graphique des inscriptions sur les 30 derniers jours">
          {signupValues.map((item) => (
            <div className="admin-chart-column" key={item.day} title={`${item.day} : ${item.count}`}>
              <span style={{ height: `${Math.max(3, (item.count / maxSignup) * 100)}%` }} />
            </div>
          ))}
        </div>
        <div className="admin-chart-labels"><span>30 jours</span><span>Aujourd’hui</span></div>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h2>Derniers utilisateurs</h2>
            <p className="admin-muted">Les 50 inscriptions les plus récentes.</p>
          </div>
          <form
            className="admin-search"
            onSubmit={(event) => {
              event.preventDefault();
              setAppliedSearch(search.trim());
            }}
          >
            <input
              aria-label="Rechercher un utilisateur"
              placeholder="Nom ou e-mail"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button type="submit">Rechercher</button>
          </form>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>KYC</th><th>Inscription</th></tr>
            </thead>
            <tbody>
              {!loading && data?.recentUsers.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email}</td>
                  <td>{user.role === 'super_admin' ? 'Administrateur' : user.role === 'organizer' ? 'Organisateur' : user.role}</td>
                  <td>{kycLabel(user.kyc_status)}</td>
                  <td>{formatDate(user.created_at)}</td>
                </tr>
              ))}
              {!loading && data?.recentUsers.length === 0 && (
                <tr><td colSpan={5} className="admin-empty">Aucun utilisateur trouvé.</td></tr>
              )}
              {loading && <tr><td colSpan={5} className="admin-empty">Chargement…</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
