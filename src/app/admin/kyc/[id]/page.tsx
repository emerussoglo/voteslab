'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../../../lib/api';

interface KycDetails {
  id: string;
  status: 'en_attente' | 'approuvé' | 'refusé';
  document_type: string;
  full_name: string;
  country: string;
  phone: string;
  email: string;
  organization_name: string | null;
  rejection_reason: string | null;
  requested_at: string;
  decided_at: string | null;
}
interface KycDocument { type: string; label: string; contentType: string; url: string }

const dateText = (value: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export default function AdminKycDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [request, setRequest] = useState<KycDetails | null>(null);
  const [documents, setDocuments] = useState<KycDocument[]>([]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiFetch<{ request: KycDetails; documents: KycDocument[] }>(`/api/admin/kyc/${encodeURIComponent(id)}`);
      setRequest(result.request);
      setDocuments(result.documents);
      setReason(result.request.rejection_reason || '');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const decide = async (status: 'approuvé' | 'refusé') => {
    setError('');
    if (status === 'refusé' && !reason.trim()) {
      setError('Le motif est obligatoire pour refuser une demande.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/api/admin/kyc/${encodeURIComponent(id)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ status, reason: reason.trim() }),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="admin-eyebrow"><a href="/admin/kyc">KYC</a> · Détail</p>
          <h1>Revue de dossier</h1>
        </div>
      </div>
      {error && <div className="admin-alert" role="alert">{error}</div>}
      {loading ? <section className="admin-panel admin-empty">Chargement du dossier…</section> : request && (
        <>
          <section className="admin-panel">
            <h2>Informations de l’organisateur</h2>
            <dl className="admin-details">
              <div><dt>Nom complet</dt><dd>{request.full_name}</dd></div>
              <div><dt>Organisation</dt><dd>{request.organization_name || '—'}</dd></div>
              <div><dt>E-mail</dt><dd>{request.email}</dd></div>
              <div><dt>Téléphone</dt><dd>{request.phone}</dd></div>
              <div><dt>Pays</dt><dd>{request.country}</dd></div>
              <div><dt>Type de pièce</dt><dd>{request.document_type}</dd></div>
              <div><dt>Demandée le</dt><dd>{dateText(request.requested_at)}</dd></div>
              {request.decided_at && <div><dt>Décision le</dt><dd>{dateText(request.decided_at)}</dd></div>}
            </dl>
            <h2 className="admin-subheading">Documents sécurisés</h2>
            <div className="admin-documents">
              {documents.map((document) => (
                <article className="admin-document-card" key={document.type}>
                  <strong>{document.label}</strong>
                  {document.contentType.startsWith('image/') ? (
                    <a
                      className="admin-document-preview"
                      href={document.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Ouvrir ${document.label}`}
                    >
                      <img src={document.url} alt={`${document.label} fourni`} loading="lazy" />
                    </a>
                  ) : (
                    <div className="admin-document-file" aria-label="Document PDF">
                      <span>PDF</span>
                      <span>Pièce PDF privée</span>
                    </div>
                  )}
                  <a className="admin-document-open" href={document.url} target="_blank" rel="noreferrer">
                    Ouvrir le document <span>↗</span>
                  </a>
                </article>
              ))}
              {documents.length === 0 && <p className="admin-muted">Aucun document disponible.</p>}
            </div>
          </section>
          {request.status === 'en_attente' ? (
            <section className="admin-panel">
              <h2>Décision</h2>
              <label className="admin-field">
                <span>Motif de refus (obligatoire en cas de refus)</span>
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} rows={4} />
              </label>
              <div className="admin-actions">
                <button type="button" className="admin-button is-danger" disabled={saving} onClick={() => void decide('refusé')}>
                  Refuser
                </button>
                <button type="button" className="admin-button" disabled={saving} onClick={() => void decide('approuvé')}>
                  Approuver
                </button>
              </div>
            </section>
          ) : (
            <section className="admin-panel">
              <h2>Demande {request.status === 'approuvé' ? 'approuvée' : 'refusée'}</h2>
              {request.rejection_reason && <p>{request.rejection_reason}</p>}
            </section>
          )}
        </>
      )}
    </main>
  );
}
