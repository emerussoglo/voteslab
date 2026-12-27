import React, { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../lib/api';
import { formatMoney } from '../lib/format';
import { DigitalTicketCard, type DigitalTicketData } from '../components/DigitalTicketCard';
import { Icon } from '../components/Icons';
import { PegtopLoader } from '../components/PegtopLoader';
import type { AppConfig } from '../components/PublicLayout';
import type { EventDetailPayload } from './EventDetailPage';

export const TicketingPage: React.FC<{
  slug: string;
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ slug, config, navigate }) => {
  const [data, setData] = useState<EventDetailPayload | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [promoCode, setPromoCode] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('wave');

  const [step, setStep] = useState<'cart' | 'waiting' | 'failed' | 'issued'>('cart');
  const [orderId, setOrderId] = useState('');
  const [aggregatorRef, setAggregatorRef] = useState('');
  const [instructions, setInstructions] = useState('');
  const [provider, setProvider] = useState('');
  const [issuedTickets, setIssuedTickets] = useState<DigitalTicketData[]>([]);
  const [loading, setLoading] = useState(false);
  const [eventLoading, setEventLoading] = useState(true);
  const [eventLoadAttempt, setEventLoadAttempt] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    setEventLoading(true);
    apiFetch<EventDetailPayload>(`/api/events/${slug}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (res.ticketTypes[0]) {
          setQuantities({ [res.ticketTypes[0].id]: 1 });
        }
        const ops = config.countries.find((c) => c.code === res.event.country)?.operators;
        if (ops?.[0]) setPaymentMethod(ops[0].id);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiError && err.status === 404
            ? 'Cet événement ou sa billetterie n’est pas disponible.'
            : 'Impossible de joindre le serveur pour charger cette billetterie.',
        );
      })
      .finally(() => {
        if (active) setEventLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, config.countries, eventLoadAttempt]);

  if (!data) {
    if (error) {
      return (
        <section className="section section-mist" style={{ minHeight: '75vh' }}>
          <div className="container">
            <div className="vl-card" style={{ maxWidth: 560, margin: '0 auto', padding: 32, textAlign: 'center' }}>
              <h2>Billetterie indisponible</h2>
              <p className="text-soft" style={{ marginTop: 8 }}>{error}</p>
              <button type="button" className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => setEventLoadAttempt((attempt) => attempt + 1)}>
                Réessayer
              </button>
              <button type="button" className="btn btn-primary" style={{ marginTop: 20 }} onClick={() => navigate('/evenements')}>
                Voir les événements
              </button>
            </div>
          </div>
        </section>
      );
    }
    return (
      <section className="section section-mist" style={{ minHeight: '75vh', display: 'grid', placeItems: 'center' }}>
        <PegtopLoader label={eventLoading ? 'Chargement de la billetterie…' : 'Chargement en cours…'} />
      </section>
    );
  }

  const { event, ticketTypes } = data;
  const operators = [
    ...(config.countries.find((c) => c.code === event.country)?.operators || config.countries[0]?.operators || []),
    { id: 'card', name: 'Carte bancaire', label: 'Visa / Mastercard' },
  ];

  const subtotal = ticketTypes.reduce((sum, tt) => sum + (quantities[tt.id] || 0) * tt.price, 0);
  const selectedItems = ticketTypes
    .filter((tt) => (quantities[tt.id] || 0) > 0)
    .map((tt) => ({ ticketTypeId: tt.id, quantity: quantities[tt.id] }));

  if (ticketTypes.length === 0) {
    return (
      <section className="section section-mist" style={{ minHeight: '80vh' }}>
        <div className="container">
          <div className="vl-card" style={{ maxWidth: 560, margin: '0 auto', padding: 32, textAlign: 'center' }}>
            <h2>Aucun billet disponible pour le moment</h2>
            <p className="text-soft" style={{ marginTop: 8 }}>
              La billetterie de cet événement sera ouverte dès que des billets seront publiés.
            </p>
            {event.badge_enabled === 1 && (
              <button type="button" className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => navigate(`/e/${event.slug}/billets/badge`)}>
                Créer mon badge J’y serai
              </button>
            )}
            <button type="button" className="btn btn-primary" style={{ marginTop: 20 }} onClick={() => navigate(`/e/${event.slug}`)}>
              Retour à l’événement
            </button>
          </div>
        </div>
      </section>
    );
  }

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItems.length === 0) {
      setError('Sélectionnez au moins un billet.');
      return;
    }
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
          type: 'ticket',
          items: selectedItems,
          promoCode,
          buyerName,
          phone,
          email,
          paymentMethod,
          idempotencyKey: `tkt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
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

  const simulateWebhook = async (outcome: 'succeeded' | 'failed') => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ status: string }>('/api/sandbox/simulate-webhook', {
        method: 'POST',
        body: JSON.stringify({ orderId, outcome }),
      });
      if (res.status === 'paid') {
        const orderDetails = await apiFetch<{ tickets: { code: string }[] }>(`/api/orders/${orderId}`);
        const fullTickets: DigitalTicketData[] = [];
        for (const t of orderDetails.tickets) {
          const td = await apiFetch<{ ticket: DigitalTicketData }>(`/api/tickets/${t.code}`);
          fullTickets.push(td.ticket);
        }
        setIssuedTickets(fullTickets);
        setStep('issued');
      } else {
        setStep('failed');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (newMethod?: string) => {
    setLoading(true);
    const m = newMethod || paymentMethod;
    setPaymentMethod(m);
    try {
      const res = await apiFetch<{ aggregatorRef: string; instructions: string; provider: string; checkoutUrl?: string }>(`/api/orders/${orderId}/retry`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: m, phone, email, buyerName }),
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

  return (
    <section className="section section-mist" style={{ minHeight: '80vh' }}>
      <div className="container">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ marginBottom: 24 }}
          onClick={() => navigate(`/e/${event.slug}`)}
        >
          ← Retour à {event.title}
        </button>

        <div style={{ marginBottom: 32 }}>
          <h1 style={{ fontSize: 'clamp(1.9rem, 4vw, 3rem)' }}>Billetterie — {event.title}</h1>
          <p className="text-soft" style={{ marginTop: 8 }}>
            Recevez instantanément votre billet numérique avec QR code signé infalsifiable.
          </p>
          {event.badge_enabled === 1 && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginTop: 16, minHeight: 48, fontWeight: 700 }}
              onClick={() => navigate(`/e/${event.slug}/billets/badge`)}
            >
              Créer mon badge J’y serai
            </button>
          )}
        </div>

        {step === 'cart' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 28, alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {ticketTypes.map((tt) => {
                const qty = quantities[tt.id] || 0;
                return (
                  <div key={tt.id} className="vl-card" style={{ padding: 22 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                      <div>
                        <h3>{tt.name}</h3>
                        <p className="text-soft" style={{ fontSize: '0.9rem', marginTop: 4 }}>{tt.description}</p>
                        <div style={{ marginTop: 10, fontSize: '0.84rem' }} className="text-soft">
                          {tt.remaining} places restantes
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="tabular-nums" style={{ fontWeight: 800, fontSize: '1.25rem' }}>
                          {formatMoney(tt.price, event.currency)}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ minWidth: 40, padding: 0 }}
                            onClick={() => setQuantities((p) => ({ ...p, [tt.id]: Math.max(0, (p[tt.id] || 0) - 1) }))}
                          >
                            -
                          </button>
                          <span className="tabular-nums" style={{ minWidth: 24, textAlign: 'center', fontWeight: 700 }}>
                            {qty}
                          </span>
                          <button
                            type="button"
                            className="btn btn-dark btn-sm"
                            style={{ minWidth: 40, padding: 0 }}
                            onClick={() =>
                              setQuantities((p) => ({ ...p, [tt.id]: Math.min(tt.remaining, (p[tt.id] || 0) + 1) }))
                            }
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleOrder} className="vl-card" style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <h3>Finaliser votre commande</h3>
              {error && (
                <div style={{ padding: 12, borderRadius: 14, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.9rem' }}>
                  {error}
                </div>
              )}
              <div className="vl-field">
                <label className="vl-label">Nom complet sur le billet</label>
                <input
                  type="text"
                  required
                  className="vl-input"
                  placeholder="Ex: Amina Kouassi"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                />
              </div>
              <div className="vl-field">
                <label className="vl-label">Téléphone Mobile Money / WhatsApp</label>
                <input
                  type="tel"
                  required
                  className="vl-input"
                  placeholder="+225 07 00 00 00 00"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="vl-field">
                <label className="vl-label">E-mail (obligatoire)</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  className="vl-input"
                  placeholder="amina@exemple.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="vl-field">
                <label className="vl-label">Code promo (ex: ABIDJAN15 ou DAKAR10)</label>
                <input
                  type="text"
                  className="vl-input"
                  placeholder="Code promotionnel"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                />
              </div>
              <div>
                <span className="vl-label" style={{ display: 'block', marginBottom: 8 }}>Moyen de paiement</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {operators.map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setPaymentMethod(op.id)}
                      style={{
                        minHeight: 46,
                        borderRadius: 14,
                        border: paymentMethod === op.id ? '2px solid var(--accent)' : '1px solid var(--line)',
                        backgroundColor: paymentMethod === op.id ? 'var(--accent-tint)' : 'var(--paper)',
                        fontWeight: 600,
                        fontSize: '0.86rem',
                        cursor: 'pointer',
                      }}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ paddingTop: 14, borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="text-soft" style={{ fontSize: '0.84rem' }}>Total</div>
                  <div className="tabular-nums" style={{ fontSize: '1.5rem', fontWeight: 800 }}>
                    {formatMoney(subtotal, event.currency)}
                  </div>
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {event.badge_enabled === 1 && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/e/${event.slug}/billets/badge`)}>
                      Créer mon badge J’y serai
                    </button>
                  )}
                  <button type="submit" className="btn btn-primary" disabled={loading || subtotal === 0}>
                    {loading && <span className="btn-spinner" />}
                    Payer &amp; obtenir mes billets
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {step === 'waiting' && (
          <div className="vl-card" style={{ maxWidth: 540, margin: '0 auto', padding: 32, textAlign: 'center' }}>
            <span className="pill-badge pill-warn" style={{ marginBottom: 14 }}>Paiement en attente</span>
            <h3>Validation Mobile Money</h3>
            <p className="text-soft" style={{ marginTop: 10 }}>{instructions}</p>
            <p className="text-soft" style={{ marginTop: 8, fontSize: '0.86rem' }}>
              Référence : <strong className="tabular-nums">{aggregatorRef}</strong>
            </p>
            {provider === 'sandbox' && <div style={{ marginTop: 24, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => simulateWebhook('succeeded')}>
                {loading && <span className="btn-spinner" />}
                Simuler paiement réussi
              </button>
              <button type="button" className="btn btn-secondary" disabled={loading} onClick={() => simulateWebhook('failed')}>
                Simuler un échec
              </button>
            </div>}
          </div>
        )}

        {step === 'failed' && (
          <div className="vl-card" style={{ maxWidth: 540, margin: '0 auto', padding: 32 }}>
            <span className="pill-badge pill-danger" style={{ marginBottom: 12 }}>Échec du paiement</span>
            <h3>La transaction n’a pas abouti</h3>
            <p className="text-soft" style={{ marginTop: 8, marginBottom: 20 }}>
              Votre panier est intact. Vous pouvez relancer le paiement ou choisir un autre opérateur.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="button" className="btn btn-primary" disabled={loading} onClick={() => handleRetry()}>
                Réessayer
              </button>
              {operators
                .filter((o) => o.id !== paymentMethod)
                .map((op) => (
                  <button key={op.id} type="button" className="btn btn-secondary btn-sm" onClick={() => handleRetry(op.id)}>
                    {op.label}
                  </button>
                ))}
            </div>
          </div>
        )}

        {step === 'issued' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 28, alignItems: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <span className="pill-badge pill-ok" style={{ marginBottom: 10 }}>
                <Icon name="check" size={16} /> Billets émis avec succès
              </span>
              <h2>Voici votre billet numérique officiel</h2>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, justifyContent: 'center', width: '100%' }}>
              {issuedTickets.map((t) => (
                <DigitalTicketCard key={t.id} ticket={t} siteName={config.siteName} />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
