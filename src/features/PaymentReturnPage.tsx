'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

type PaymentStatus = 'checking' | 'pending' | 'paid' | 'failed' | 'expired';

export const PaymentReturnPage: React.FC<{
  orderId: string;
  navigate: (path: string) => void;
}> = ({ orderId, navigate }) => {
  const [status, setStatus] = useState<PaymentStatus>('checking');
  const [provider, setProvider] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refreshStatus = useCallback(async (): Promise<PaymentStatus | undefined> => {
    if (!orderId) {
      setStatus('failed');
      setError('La référence de commande est manquante.');
      return 'failed';
    }
    try {
      const result = await apiFetch<{ status: Exclude<PaymentStatus, 'checking'>; provider: string }>(
        `/api/orders/${encodeURIComponent(orderId)}/payment-status`,
      );
      setStatus(result.status);
      setProvider(result.provider);
      setError('');
      return result.status;
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Le statut du paiement est temporairement indisponible.');
      return undefined;
    }
  }, [orderId]);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    const poll = async () => {
      if (!active) return;
      const nextStatus = await refreshStatus();
      if (!active) return;
      if (nextStatus === 'checking' || nextStatus === 'pending' || nextStatus === undefined) {
        timer = window.setTimeout(poll, 3000);
      }
    };
    void poll();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [refreshStatus, status]);

  const retryPayment = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch<{
        provider?: string;
        checkoutUrl?: string;
      }>(`/api/orders/${encodeURIComponent(orderId)}/retry`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      setProvider(result.provider || '');
      setStatus('pending');
      await refreshStatus();
    } catch (retryError) {
      setError(retryError instanceof Error ? retryError.message : 'Impossible de relancer le paiement.');
    } finally {
      setBusy(false);
    }
  };

  const simulatePayment = async (outcome: 'succeeded' | 'failed') => {
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/sandbox/simulate-webhook', {
        method: 'POST',
        body: JSON.stringify({ orderId, outcome }),
      });
      await refreshStatus();
    } catch (simulationError) {
      setError(simulationError instanceof Error ? simulationError.message : 'La simulation a échoué.');
    } finally {
      setBusy(false);
    }
  };

  const message =
    status === 'paid'
      ? 'Paiement confirmé'
      : status === 'failed' || status === 'expired'
        ? status === 'expired' ? 'Session de paiement expirée' : 'Paiement échoué'
        : 'Paiement en attente';

  return (
    <section className="section section-mist" style={{ minHeight: '75vh', display: 'grid', placeItems: 'center' }}>
      <div className="vl-card" style={{ width: 'min(100% - 32px, 560px)', padding: 32, textAlign: 'center' }}>
        <span className={`pill-badge ${status === 'paid' ? 'pill-ok' : status === 'failed' || status === 'expired' ? 'pill-danger' : 'pill-warn'}`}>
          {message}
        </span>
        <h1 style={{ marginTop: 18 }}>{message}</h1>
        {status === 'checking' || status === 'pending' ? (
          <p className="text-soft" style={{ marginTop: 10 }}>
            Nous vérifions le statut auprès du serveur de paiement. Cette page se met à jour automatiquement.
          </p>
        ) : status === 'paid' ? (
          <p className="text-soft" style={{ marginTop: 10 }}>
            Votre commande {orderId ? `(${orderId})` : ''} est confirmée. Les détails ont également été envoyés par e-mail.
          </p>
        ) : (
          <p className="text-soft" style={{ marginTop: 10 }}>
            Votre commande n’a pas été débitée. Vous pouvez créer une nouvelle session de paiement pour cette même commande.
          </p>
        )}
        {error && <p role="alert" style={{ color: 'var(--danger)', marginTop: 14 }}>{error}</p>}
        {(status === 'failed' || status === 'expired') && (
          <button type="button" className="btn btn-primary" style={{ marginTop: 18 }} disabled={busy} onClick={() => void retryPayment()}>
            {busy ? 'Préparation…' : 'Réessayer'}
          </button>
        )}
        {provider === 'sandbox' && status === 'pending' && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginTop: 18 }}>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void simulatePayment('succeeded')}>Simuler une réussite</button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void simulatePayment('failed')}>Simuler un échec</button>
          </div>
        )}
        <button type="button" className="btn btn-secondary" style={{ marginTop: 18 }} onClick={() => navigate('/')}>
          Retour à VotesLab
        </button>
      </div>
    </section>
  );
};
