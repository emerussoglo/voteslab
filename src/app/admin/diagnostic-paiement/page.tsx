'use client';

import React, { useState } from 'react';
import { apiFetch } from '../../../lib/api';

type Diagnostic = {
  keyPresent: boolean;
  mode: 'test' | 'live' | null;
  httpStatus: number;
  errorMessage: string;
  liveWebhookSecretPresent: boolean;
  testWebhookSecretPresent: boolean;
  siteUrlPresent: boolean;
  keyFormatError: string;
};

export default function PaymentDiagnosticPage() {
  const [data, setData] = useState<Diagnostic | null>(null);
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const testConnection = async () => {
    setTesting(true); setError('');
    try { setData(await apiFetch<Diagnostic>('/api/admin/saspay-diagnostic')); }
    catch (err) { setError(err instanceof Error ? err.message : 'Diagnostic indisponible.'); }
    finally { setTesting(false); }
  };
  const createTestSession = async () => {
    setCheckoutUrl(''); setCheckoutError('');
    try {
      const result = await apiFetch<{ checkoutUrl?: string; error?: string }>('/api/admin/saspay-test-session', { method: 'POST' });
      if (result.checkoutUrl) setCheckoutUrl(result.checkoutUrl);
      else setCheckoutError(result.error || 'SasPay n’a pas renvoyé checkout_url.');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Création impossible.');
    }
  };
  return (
    <main className="admin-page">
      <section className="admin-panel">
        <p className="admin-eyebrow">Paiement</p>
        <h1>Diagnostic SasPay</h1>
        <button type="button" className="btn btn-primary" disabled={testing} onClick={() => void testConnection()}>
          {testing ? 'Test en cours…' : 'Tester la connexion SasPay'}
        </button>
        {error && <p role="alert" className="admin-muted">{error}</p>}
        {data && (
          <dl style={{ display: 'grid', gap: 10, marginTop: 24 }}>
            <dt>Clé présente</dt><dd>{data.keyPresent ? 'oui' : 'non'}</dd>
            <dt>Mode détecté</dt><dd>{data.mode ? (data.mode === 'test' ? 'sk_test_' : 'sk_live_') : 'non détecté'}</dd>
            <dt>Statut HTTP</dt><dd>{data.httpStatus || '—'}</dd>
            <dt>Message d’erreur SasPay</dt><dd>{data.errorMessage || '—'}</dd>
            <dt>Validation de la clé</dt><dd>{data.keyFormatError || 'OK'}</dd>
            <dt>SASPAY_WEBHOOK_SECRET_LIVE</dt><dd>{data.liveWebhookSecretPresent ? 'présente' : 'absente'}</dd>
            <dt>SASPAY_WEBHOOK_SECRET_TEST</dt><dd>{data.testWebhookSecretPresent ? 'présente' : 'absente'}</dd>
            <dt>NEXT_PUBLIC_SITE_URL</dt><dd>{data.siteUrlPresent ? 'présente' : 'absente'}</dd>
          </dl>
        )}
        <hr style={{ margin: '28px 0' }} />
        <button type="button" className="btn btn-secondary" onClick={() => void createTestSession()}>
          Créer une session de test de 100 F
        </button>
        {checkoutUrl && <p><a href={checkoutUrl} target="_blank" rel="noreferrer">{checkoutUrl}</a></p>}
        {checkoutError && <p role="alert" className="admin-muted">{checkoutError}</p>}
      </section>
    </main>
  );
}
