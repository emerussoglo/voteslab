import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatMoney } from '../lib/format';
import { Icon } from './Icons';
import { CandidateAvatar } from './UiHelpers';

interface VoteDrawerProps {
  event: {
    id: string;
    title: string;
    slug: string;
    country: string;
    vote_price: number;
    currency: string;
    vote_mode?: 'free' | 'paid' | 'mixed';
  };
  candidate: {
    id: string;
    name: string;
    number: string;
    photo: string;
  };
  votePacks: { id: string; quantity: number; price: number; label: string }[];
  voteMinAmount: number;
  allowDailyFreeVote: boolean;
  operators: { id: string; name: string; label: string }[];
  onClose: () => void;
  onSuccess: () => void;
  onShare: () => void;
}

export const VoteDrawer: React.FC<VoteDrawerProps> = ({
  event,
  candidate,
  votePacks,
  voteMinAmount,
  allowDailyFreeVote,
  operators,
  onClose,
  onSuccess,
  onShare,
}) => {
  const voteMode: 'free' | 'paid' | 'mixed' = event.vote_mode || (allowDailyFreeVote ? 'mixed' : 'paid');
  const canPaid = voteMode !== 'free';
  const canFree = voteMode === 'free' || (voteMode === 'mixed' && allowDailyFreeVote);

  const [mode, setMode] = useState<'paid' | 'free'>(voteMode === 'free' ? 'free' : 'paid');
  const [quantity, setQuantity] = useState<number>(votePacks[1]?.quantity || 5);
  const [phone, setPhone] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [email, setEmail] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(operators[0]?.id || 'wave');
  const [provider, setProvider] = useState('');

  // Step state: 'form' | 'waiting' | 'failed' | 'success'
  const [step, setStep] = useState<'form' | 'waiting' | 'failed' | 'success'>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [orderId, setOrderId] = useState('');
  const [aggregatorRef, setAggregatorRef] = useState('');
  const [instructions, setInstructions] = useState('');
  const [idempotencyKey] = useState(() => `vote_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  // Discrete captcha for daily free vote
  const [captchaA] = useState(() => Math.floor(Math.random() * 5) + 2);
  const [captchaB] = useState(() => Math.floor(Math.random() * 5) + 1);
  const [captchaInput, setCaptchaInput] = useState('');
  const [freeSuccessMsg, setFreeSuccessMsg] = useState('');

  const allOperators = [
    ...operators,
    { id: 'card', name: 'Carte bancaire', label: 'Visa / Mastercard' },
  ];

  const totalAmount = quantity * event.vote_price;

  useEffect(() => {
    setMode(voteMode === 'free' ? 'free' : 'paid');
  }, [event.id, voteMode]);

  // Poll order status when waiting for webhook confirmation
  useEffect(() => {
    if (step !== 'waiting' || !orderId) return;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{ order: { status: string } }>(`/api/orders/${orderId}`);
        if (res.order.status === 'paid') {
          setStep('success');
          onSuccess();
        } else if (res.order.status === 'failed') {
          setStep('failed');
        }
      } catch {
        // ignore transient poll errors
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [step, orderId, onSuccess]);

  const handleSubmitPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{
        orderId: string;
        aggregatorRef: string;
        instructions: string;
        provider: string;
        checkoutUrl?: string;
      }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          eventId: event.id,
          type: 'vote',
          candidateId: candidate.id,
          quantity,
          phone,
          buyerName,
          email,
          paymentMethod,
          idempotencyKey,
        }),
      });
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      setOrderId(res.orderId);
      setAggregatorRef(res.aggregatorRef);
      setInstructions(res.instructions);
      setProvider(res.provider);
      setStep('waiting');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const simulateSandboxWebhook = async (outcome: 'succeeded' | 'failed') => {
    if (!orderId) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ status: string }>('/api/sandbox/simulate-webhook', {
        method: 'POST',
        body: JSON.stringify({ orderId, outcome }),
      });
      if (res.status === 'paid') {
        setStep('success');
        onSuccess();
      } else {
        setStep('failed');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRetryPayment = async (newMethod?: string) => {
    if (!orderId) {
      setStep('form');
      return;
    }
    setLoading(true);
    setError('');
    const methodToUse = newMethod || paymentMethod;
    setPaymentMethod(methodToUse);
    try {
      const res = await apiFetch<{ aggregatorRef: string; instructions: string; provider: string; checkoutUrl?: string }>(`/api/orders/${orderId}/retry`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: methodToUse, phone, email, buyerName }),
      });
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      setAggregatorRef(res.aggregatorRef);
      setInstructions(res.instructions);
      setProvider(res.provider);
      setStep('waiting');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitFree = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let deviceToken = localStorage.getItem('vl_device_fp');
      if (!deviceToken) {
        deviceToken = Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem('vl_device_fp', deviceToken);
      }
      const res = await apiFetch<{ message: string }>('/api/votes/free', {
        method: 'POST',
        body: JSON.stringify({
          eventId: event.id,
          candidateId: candidate.id,
          captchaAnswer: Number(captchaInput),
          captchaExpected: captchaA + captchaB,
          deviceToken,
        }),
      });
      setFreeSuccessMsg(res.message);
      setStep('success');
      onSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Voter pour un candidat" onClick={onClose}>
      <div className="side-sheet" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="pill-badge pill-accent">Parcours de vote sécurisé</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Step 1: Confirmed candidate */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            padding: 16,
            borderRadius: 20,
            backgroundColor: 'var(--mist)',
            border: '1px solid var(--line)',
          }}
        >
          <div style={{ width: 64, height: 64, flexShrink: 0, overflow: 'hidden', borderRadius: 16 }}>
            <CandidateAvatar photo={candidate.photo} name={candidate.name} size={64} borderRadius="16px" />
          </div>
          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-soft)', fontWeight: 600 }}>
              Candidat N°{candidate.number} · {event.title}
            </div>
            <h3 style={{ fontSize: '1.25rem', marginTop: 2 }}>{candidate.name}</h3>
          </div>
        </div>

        {step === 'form' && (
          <>
            {canPaid && canFree && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`filter-pill ${mode === 'paid' ? 'is-active' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    setMode('paid');
                    setError('');
                  }}
                >
                  Voter par packs
                </button>
                <button
                  type="button"
                  className={`filter-pill ${mode === 'free' ? 'is-active' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    setMode('free');
                    setError('');
                  }}
                >
                  Vote gratuit (1/jour)
                </button>
              </div>
            )}

            {error && (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: 16,
                  backgroundColor: 'var(--danger-tint)',
                  color: 'var(--danger)',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            {mode === 'paid' && canPaid ? (
              <form onSubmit={handleSubmitPaid} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div>
                  <span className="vl-label" style={{ display: 'block', marginBottom: 10 }}>
                    1. Choisissez le nombre de votes
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {(votePacks.length > 0
                      ? votePacks
                      : [
                          { id: 'p1', quantity: 1, price: event.vote_price, label: '' },
                          { id: 'p5', quantity: 5, price: 5 * event.vote_price, label: '' },
                          { id: 'p10', quantity: 10, price: 10 * event.vote_price, label: '' },
                          { id: 'p25', quantity: 25, price: 25 * event.vote_price, label: '' },
                          { id: 'p50', quantity: 50, price: 50 * event.vote_price, label: '' },
                          { id: 'p100', quantity: 100, price: 100 * event.vote_price, label: '' },
                        ]
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setQuantity(p.quantity)}
                        style={{
                          minHeight: 56,
                          borderRadius: 16,
                          border: quantity === p.quantity ? '2px solid var(--accent)' : '1px solid var(--line)',
                          backgroundColor: quantity === p.quantity ? 'var(--accent-tint)' : 'var(--paper)',
                          cursor: 'pointer',
                          padding: '8px 6px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <span className="tabular-nums" style={{ fontWeight: 800, fontSize: '1.05rem' }}>
                          {p.quantity} {p.quantity > 1 ? 'votes' : 'vote'}
                        </span>
                        <span className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--text-soft)' }}>
                          {formatMoney(p.quantity * event.vote_price, event.currency)}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="vl-field" style={{ marginTop: 12 }}>
                    <label className="vl-label" htmlFor="vl-custom-qty">
                      Ou quantité libre
                    </label>
                    <input
                      id="vl-custom-qty"
                      type="number"
                      min={1}
                      max={5000}
                      className="vl-input tabular-nums"
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <span className="vl-label">2. Vos coordonnées (sans création de compte)</span>
                  <div className="vl-field">
                    <label className="vl-label" htmlFor="vl-buyer-name" style={{ fontWeight: 500 }}>
                      Nom complet
                    </label>
                    <input
                      id="vl-buyer-name"
                      type="text"
                      required
                      autoComplete="name"
                      className="vl-input"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                    />
                  </div>
                  <div className="vl-field">
                    <label className="vl-label" htmlFor="vl-phone" style={{ fontWeight: 500 }}>
                      Téléphone Mobile Money (obligatoire pour le reçu)
                    </label>
                    <input
                      id="vl-phone"
                      type="tel"
                      required
                      placeholder="+225 07 00 00 00 00"
                      className="vl-input"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                  <div className="vl-field">
                    <label className="vl-label" htmlFor="vl-email" style={{ fontWeight: 500 }}>
                      E-mail (obligatoire)
                    </label>
                    <input
                      id="vl-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="nom@exemple.com"
                      className="vl-input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <span className="vl-label" style={{ display: 'block', marginBottom: 10 }}>
                    3. Moyen de paiement
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {allOperators.map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setPaymentMethod(op.id)}
                        style={{
                          minHeight: 48,
                          padding: '10px 12px',
                          borderRadius: 16,
                          border: paymentMethod === op.id ? '2px solid var(--accent)' : '1px solid var(--line)',
                          backgroundColor: paymentMethod === op.id ? 'var(--accent-tint)' : 'var(--paper)',
                          fontWeight: 600,
                          fontSize: '0.88rem',
                          cursor: 'pointer',
                        }}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  style={{
                    padding: 18,
                    borderRadius: 20,
                    backgroundColor: 'var(--ink)',
                    color: 'var(--paper)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.82rem', opacity: 0.72 }}>Total à payer</div>
                    <div className="tabular-nums" style={{ fontSize: '1.5rem', fontWeight: 800 }}>
                      {formatMoney(totalAmount, event.currency)}
                    </div>
                    {totalAmount < voteMinAmount && (
                      <div style={{ color: 'var(--danger)', fontSize: '0.8rem' }}>
                        Minimum : {formatMoney(voteMinAmount, event.currency)}
                      </div>
                    )}
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={loading || totalAmount < voteMinAmount}>
                    {loading && <span className="btn-spinner" />}
                    Payer &amp; voter
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSubmitFree} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <p className="text-soft" style={{ fontSize: '0.92rem' }}>
                  Soutenez gratuitement <strong>{candidate.name}</strong> avec 1 vote par jour.
                </p>
                <div className="vl-field">
                  <label className="vl-label" htmlFor="vl-captcha">
                    Vérification rapide : combien font {captchaA} + {captchaB} ?
                  </label>
                  <input
                    id="vl-captcha"
                    type="number"
                    required
                    className="vl-input tabular-nums"
                    placeholder="Réponse"
                    value={captchaInput}
                    onChange={(e) => setCaptchaInput(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading && <span className="btn-spinner" />}
                  Valider mon vote gratuit
                </button>
              </form>
            )}
          </>
        )}

        {step === 'waiting' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div
              style={{
                padding: 22,
                borderRadius: 20,
                backgroundColor: 'var(--mist)',
                border: '1px solid var(--line)',
                textAlign: 'center',
              }}
            >
              <div className="pill-badge pill-warn" style={{ marginBottom: 12 }}>
                En attente de confirmation
              </div>
              <h3>Confirmez sur votre téléphone</h3>
              <p className="text-soft" style={{ marginTop: 8, fontSize: '0.94rem' }}>
                {instructions}
              </p>
              <div style={{ marginTop: 14, fontSize: '0.84rem', color: 'var(--text-soft)' }}>
                Référence : <strong className="tabular-nums">{aggregatorRef}</strong> · Montant :{' '}
                <strong className="tabular-nums">{formatMoney(totalAmount, event.currency)}</strong>
              </div>
            </div>

            {provider === 'sandbox' && (
              <div
                style={{
                  padding: 18,
                  borderRadius: 20,
                  border: '1px dashed var(--accent)',
                  backgroundColor: 'var(--accent-tint)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--accent-ink)' }}>
                  Mode Sandbox : simulation du webhook opérateur
                </div>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-soft)' }}>
                  Les votes ne sont comptés qu’après réception du webhook signé côté serveur.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={loading}
                    onClick={() => simulateSandboxWebhook('succeeded')}
                  >
                    {loading && <span className="btn-spinner" />}
                    Simuler paiement réussi
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={loading}
                    onClick={() => simulateSandboxWebhook('failed')}
                  >
                    Simuler un échec
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 'failed' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div
              style={{
                padding: 22,
                borderRadius: 20,
                backgroundColor: 'var(--danger-tint)',
                border: '1px solid var(--danger)',
                color: 'var(--danger)',
              }}
            >
              <h3 style={{ color: 'var(--danger)' }}>Paiement non abouti</h3>
              <p style={{ marginTop: 8, fontSize: '0.92rem' }}>
                La transaction n’a pas été validée par l’opérateur (solde insuffisant ou délai expiré). Votre sélection de{' '}
                <strong>{quantity} votes</strong> pour <strong>{candidate.name}</strong> est conservée.
              </p>
            </div>

            <button type="button" className="btn btn-primary" disabled={loading} onClick={() => handleRetryPayment()}>
              {loading && <span className="btn-spinner" />}
              Réessayer avec {allOperators.find((o) => o.id === paymentMethod)?.label || paymentMethod}
            </button>

            <div>
              <div className="vl-label" style={{ marginBottom: 8 }}>
                Ou changer de moyen de paiement :
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {allOperators
                  .filter((o) => o.id !== paymentMethod)
                  .map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={loading}
                      onClick={() => handleRetryPayment(op.id)}
                    >
                      {op.label}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        )}

        {step === 'success' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, textAlign: 'center', paddingTop: 12 }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                backgroundColor: 'var(--ok-tint)',
                color: 'var(--ok)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto',
              }}
            >
              <Icon name="check" size={30} />
            </div>
            <h3>{mode === 'free' ? 'Vote gratuit enregistré !' : 'Votes confirmés !'}</h3>
            <p className="text-soft" style={{ fontSize: '0.95rem' }}>
              {freeSuccessMsg ||
                `${quantity} vote${quantity > 1 ? 's' : ''} officiellement crédité${quantity > 1 ? 's' : ''} pour ${candidate.name}.`}
            </p>
            {orderId && (
              <div
                style={{
                  padding: 16,
                  borderRadius: 18,
                  backgroundColor: 'var(--mist)',
                  border: '1px solid var(--line)',
                  textAlign: 'left',
                  fontSize: '0.88rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div>
                  Reçu N° : <strong className="tabular-nums">{orderId}</strong>
                </div>
                <div>
                  Votes crédités : <strong className="tabular-nums">{quantity}</strong>
                </div>
                <div>
                  Montant réglé : <strong className="tabular-nums">{formatMoney(totalAmount, event.currency)}</strong>
                </div>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button type="button" className="btn btn-primary" onClick={onShare}>
                <Icon name="share" size={18} /> Partager mon soutien
              </button>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Voter pour un autre candidat
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
