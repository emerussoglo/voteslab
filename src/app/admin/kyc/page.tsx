'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../../lib/api';

type KycStatus = 'en_attente' | 'approuvé' | 'refusé';
interface KycRequest {
  id: string;
  status: KycStatus;
  document_type: string;
  full_name: string;
  country: string;
  phone: string;
  rejection_reason: string | null;
  requested_at: string;
  email: string;
  organization_name: string | null;
}

const statusNames: Record<KycStatus, string> = {
  en_attente: 'En attente',
  approuvé: 'Approuvé',
  refusé: 'Refusé',
};

const dateText = (value: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export default function AdminKycListPage() {
  const [status, setStatus] = useState<'all' | KycStatus>('en_attente');
  const [requests, setRequests] = useState<KycRequest[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = status === 'all' ? '' : `?status=${encodeURIComponent(status)}`;
      const result = await apiFetch<{ requests: KycRequest[] }>(`/api/admin/kyc${query}`);
      setRequests(result.requests);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { void load(); }, [load]);

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">VotesLab · Administration</p>
          <h1>Vérification d’identité</h1>
          <p className="admin-muted">Consultez et traitez les demandes des organisateurs.</p>
        </div>
        <nav className="admin-nav" aria-label="Administration">
          <a href="/admin">Vue d’ensemble</a>
          <a className="is-active" href="/admin/kyc">Demandes KYC</a>
          <a href="/dashboard/admin">Gestion plateforme</a>
        </nav>
      </header>
      {error && <div className="admin-alert" role="alert">{error}</div>}
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h2>Demandes</h2>
            <p className="admin-muted">{requests.length} demande(s)</p>
          </div>
          <label className="admin-filter">
            <span className="admin-sr-only">Filtrer les demandes</span>
            <select value={status} onChange={(event) => setStatus(event.target.value as 'all' | KycStatus)}>
              <option value="en_attente">En attente</option>
              <option value="approuvé">Approuvées</option>
              <option value="refusé">Refusées</option>
              <option value="all">Toutes</option>
            </select>
          </label>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Organisateur</th><th>E-mail</th><th>Pays</th><th>Pièce</th><th>Statut</th><th>Demande</th><th></th></tr></thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  <td>{request.full_name}<small>{request.organization_name || 'Organisation'}</small></td>
                  <td>{request.email}</td>
                  <td>{request.country}</td>
                  <td>{request.document_type}</td>
                  <td><span className={`admin-status status-${request.status}`}>{statusNames[request.status]}</span></td>
                  <td>{dateText(request.requested_at)}</td>
                  <td><a className="admin-row-link" href={`/admin/kyc/${encodeURIComponent(request.id)}`}>Ouvrir</a></td>
                </tr>
              ))}
              {loading && <tr><td colSpan={7} className="admin-empty">Chargement…</td></tr>}
              {!loading && requests.length === 0 && <tr><td colSpan={7} className="admin-empty">Aucune demande pour ce filtre.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
