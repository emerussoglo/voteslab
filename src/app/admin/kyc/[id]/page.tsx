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
  const [viewingDocument, setViewingDocument] = useState<KycDocument | null>(null);
  const [documentVersion, setDocumentVersion] = useState(0);
  const [imageScale, setImageScale] = useState(1);
  const [documentError, setDocumentError] = useState(false);
  const [documentErrorMessage, setDocumentErrorMessage] = useState('');
  const [loadingDocument, setLoadingDocument] = useState(false);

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

  useEffect(() => {
    if (!viewingDocument) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setViewingDocument(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewingDocument]);

  const getFreshDocument = async (document: KycDocument) => {
    const result = await apiFetch<{ url: string; contentType: string }>(
      `/api/admin/kyc/${encodeURIComponent(id)}/documents/${encodeURIComponent(document.type)}?format=json`,
    );
    return { ...document, url: result.url, contentType: result.contentType };
  };

  const openDocument = async (document: KycDocument) => {
    setLoadingDocument(true);
    setDocumentError(false);
    setDocumentErrorMessage('');
    try {
      const freshDocument = await getFreshDocument(document);
      if (freshDocument.contentType === 'application/pdf') {
        window.open(freshDocument.url, '_blank', 'noopener,noreferrer');
      } else {
        setImageScale(1);
        setDocumentVersion((version) => version + 1);
        setViewingDocument(freshDocument);
      }
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      setDocumentErrorMessage(message);
      setDocumentError(true);
    } finally {
      setLoadingDocument(false);
    }
  };

  const reloadDocument = async () => {
    if (!viewingDocument) return;
    setLoadingDocument(true);
    setDocumentError(false);
    setDocumentErrorMessage('');
    try {
      const freshDocument = await getFreshDocument(viewingDocument);
      setViewingDocument(freshDocument);
      setDocumentVersion((version) => version + 1);
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      setDocumentErrorMessage(message);
      setDocumentError(true);
    } finally {
      setLoadingDocument(false);
    }
  };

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
                    <button
                      type="button"
                      className="admin-document-preview"
                      onClick={() => void openDocument(document)}
                      aria-label={`Ouvrir ${document.label}`}
                    >
                      <img src={document.url} alt={`${document.label} fourni`} loading="lazy" />
                      <span className="admin-document-preview-cta">Ouvrir en grand</span>
                    </button>
                  ) : (
                    <div className="admin-document-file" aria-label="Document PDF">
                      <span>PDF</span>
                      <span>Pièce PDF privée</span>
                    </div>
                  )}
                  {document.contentType.startsWith('image/') ? (
                    <div className="admin-document-actions">
                      <button type="button" className="admin-document-open" disabled={loadingDocument} onClick={() => void openDocument(document)}>
                        Ouvrir <span>⤢</span>
                      </button>
                      <a className="admin-document-open" href={`/api/admin/kyc/${encodeURIComponent(id)}/documents/${encodeURIComponent(document.type)}`} target="_blank" rel="noreferrer">
                        Ouvrir dans un nouvel onglet <span>↗</span>
                      </a>
                    </div>
                  ) : (
                    <a className="admin-document-open" href={`/api/admin/kyc/${encodeURIComponent(id)}/documents/${encodeURIComponent(document.type)}`} target="_blank" rel="noreferrer">
                      Ouvrir le PDF dans un nouvel onglet <span>↗</span>
                    </a>
                  )}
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
      {viewingDocument && (
        <div
          className="admin-document-viewer"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewingDocument(null);
          }}
        >
          <section
            className="admin-document-viewer-panel"
            role="dialog"
            aria-modal="true"
            aria-label={`Visionneuse : ${viewingDocument.label}`}
          >
            <header className="admin-document-viewer-header">
              <strong>{viewingDocument.label}</strong>
              <div className="admin-document-viewer-actions">
                <button type="button" className="admin-button is-secondary" aria-label="Réduire le zoom" onClick={() => setImageScale((scale) => Math.max(0.5, scale - 0.25))}>
                  −
                </button>
                <span>{Math.round(imageScale * 100)}%</span>
                <button type="button" className="admin-button is-secondary" aria-label="Augmenter le zoom" onClick={() => setImageScale((scale) => Math.min(3, scale + 0.25))}>
                  +
                </button>
                <a className="admin-document-open" href={`/api/admin/kyc/${encodeURIComponent(id)}/documents/${encodeURIComponent(viewingDocument.type)}`} target="_blank" rel="noreferrer">
                  Nouvel onglet ↗
                </a>
                <button type="button" className="admin-button" onClick={() => setViewingDocument(null)}>
                  Fermer
                </button>
              </div>
            </header>
            <div className="admin-document-viewer-content">
              {documentError ? (
                <div className="admin-document-viewer-error" role="alert">
                  <p>
                    {documentErrorMessage ||
                      'R2 a refusé le chargement : le lien a expiré, le document est absent ou le bucket privé est inaccessible.'}
                  </p>
                  <button type="button" className="admin-button" disabled={loadingDocument} onClick={() => void reloadDocument()}>
                    {loadingDocument ? 'Chargement…' : 'Régénérer le lien'}
                  </button>
                </div>
              ) : (
                <img
                  key={documentVersion}
                  src={viewingDocument.url}
                  alt={`${viewingDocument.label} fourni`}
                  style={{ transform: `scale(${imageScale})` }}
                  onError={() => {
                    setDocumentErrorMessage('R2 a refusé le chargement de l’image. Le lien a peut-être expiré ou le bucket privé est inaccessible.');
                    setDocumentError(true);
                  }}
                />
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
