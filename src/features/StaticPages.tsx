import React, { useState } from 'react';
import { apiFetch, withMinDelay } from '../lib/api';
import { PegtopLoader } from '../components/PegtopLoader';
import { RotatingGlobe } from '../components/RotatingGlobe';
import type { AppConfig } from '../components/PublicLayout';
import { CONTACT_PHONE } from '../../lib/constants';

export const FaqPage: React.FC<{ config: AppConfig; navigate?: (path: string) => void }> = ({
  config,
  navigate,
}) => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const faqs = [
    {
      q: 'Comment garantissez-vous la sécurité des votes ?',
      a: `Nous utilisons des mesures de sécurité avancées pour empêcher tout accès non autorisé ou toute manipulation des données de vote. Aucun vote n'est crédité sur une simple redirection navigateur : chaque transaction est validée par webhook cryptographique signé, avec journal d'audit et détection d'anomalies.`,
    },
    {
      q: `Les utilisateurs peuvent-ils se fier aux résultats obtenus avec ${config.siteName} ?`,
      a: `Oui. Chaque vote confirmé par l'opérateur Mobile Money ou carte bancaire est horodaté et enregistré de manière immuable. Les organisateurs peuvent contrôler l'affichage public en direct tout en conservant un audit complet et transparent.`,
    },
    {
      q: `${config.siteName} peut-il être utilisé pour des concours, cérémonies d'awards, écoles ou associations ?`,
      a: `Tout à fait. ${config.siteName} accompagne les cérémonies de récompenses, concours de beauté, campagnes médias, festivals, écoles, clubs et associations souhaitant organiser un vote fiable ou vendre des billets QR.`,
    },
    {
      q: 'Que se passe-t-il si mon paiement Mobile Money échoue ou expire ?',
      a: `Votre sélection est conservée. ${config.siteName} propose une relance immédiate ou le changement d'opérateur (Wave, Orange Money, MTN MoMo, Moov) en un clic sans repasser par tout le formulaire.`,
    },
    {
      q: 'Un billet numérique peut-il être utilisé deux fois à l’entrée ?',
      a: `Non. Chaque billet contient un QR code signé côté serveur par HMAC. Dès le premier scan à l'entrée, il est marqué utilisé et tout second passage est refusé avec l'heure exacte du premier contrôle.`,
    },
    {
      q: 'Quel accompagnement proposez-vous aux organisateurs qui utilisent votre plateforme ?',
      a: `Nos équipes accompagnent les organisateurs 24 h/24 et 7 j/7 : configuration des catégories, personnalisation de la visibilité publique, suivi en direct pendant les galas et assistance technique dédiée le jour J.`,
    },
    {
      q: 'Proposez-vous des fonctionnalités d’analyse aux organisateurs d’événements ?',
      a: `Oui. Le tableau de bord organisateur offre le suivi des votes en temps réel, l'évolution des recettes par opérateur, l'export des rapports et 14 interrupteurs en direct pour personnaliser l'affichage public.`,
    },
    {
      q: 'Quels pays et devises peuvent utiliser la plateforme aujourd’hui ?',
      a: `Les fans peuvent voter dans plus de 16 devises locales en Afrique (XOF, XAF, GHS, NGN, KES, ZAR, etc.) via Mobile Money et dans plus de 100 autres devises internationales par carte bancaire.`,
    },
  ];

  return (
    <div>
      {/* Dark Hero Banner */}
      <section className="vl-page-hero">
        <div className="container">
          <div className="vl-page-hero-inner">
            <h1>Questions fréquentes</h1>
            <p className="text-on-ink-soft" style={{ fontSize: '0.98rem', maxWidth: 560, lineHeight: 1.55 }}>
              Découvrez comment {config.siteName} gère la sécurité du vote, les paiements Mobile Money, la billetterie
              QR, l&apos;assistance aux organisateurs, les analyses et l&apos;accès international.
            </p>
          </div>
        </div>
      </section>

      {/* Hairline Accordion + Need Help Section */}
      <section className="section section-paper">
        <div className="container">
          <div className="faq-list">
            {faqs.map((item, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div key={idx} className={`faq-item ${isOpen ? 'is-open' : ''}`}>
                  <button
                    type="button"
                    className="faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                  >
                    <span className="faq-question">{item.q}</span>
                    <span className="faq-circle-btn" aria-hidden="true">
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  {isOpen && <div className="faq-panel">{item.a}</div>}
                </div>
              );
            })}
          </div>

          <div
            style={{
              maxWidth: 520,
              margin: 'clamp(3.2rem, 6vw, 5rem) auto 1rem',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <h2 style={{ fontSize: 'clamp(1.85rem, 3.5vw, 2.6rem)' }}>Besoin d&apos;aide ?</h2>
            <p className="text-soft" style={{ fontSize: '0.95rem', lineHeight: 1.6 }}>
              Si vous avez d&apos;autres questions, écrivez-nous à{' '}
              <a
                href={`mailto:${config.legal.email}`}
                style={{ color: 'var(--ink)', textDecoration: 'underline', fontWeight: 600 }}
              >
                {config.legal.email}
              </a>{' '}
              ou contactez-nous directement via{' '}
              <a
                href="/contact"
                onClick={(e) => {
                  if (navigate) {
                    e.preventDefault();
                    navigate('/contact');
                  }
                }}
                style={{ color: 'var(--ink)', textDecoration: 'underline', fontWeight: 600 }}
              >
                notre formulaire de contact
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

export const ContactPage: React.FC<{ config: AppConfig }> = ({ config }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await withMinDelay(
        apiFetch('/api/contact', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone, message }),
        }),
        2000
      );
      setSent(true);
    } catch (err) {
      setError((err as Error).message || "Impossible d'envoyer votre message pour le moment.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="section section-mist" style={{ minHeight: '72vh' }}>
      <div className="container" style={{ maxWidth: 680 }}>
        <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3rem)', marginBottom: 10 }}>Support &amp; contact</h1>
        <p className="text-soft" style={{ marginBottom: 28 }}>
          Une question sur un vote, un billet ou l’organisation d’une cérémonie ? Notre équipe vous répond sous 24h.
        </p>
        <p className="text-soft" style={{ marginBottom: 20 }}>
          Téléphone : <a href={`tel:${CONTACT_PHONE.replace(/\s+/g, '')}`}>{CONTACT_PHONE}</a>
        </p>

        {sent ? (
          <div className="vl-card" style={{ padding: 32, textAlign: 'center' }}>
            <span className="pill-badge pill-ok" style={{ marginBottom: 12 }}>Message reçu</span>
            <h3>Merci {name}, votre demande est enregistrée.</h3>
            <p className="text-soft" style={{ marginTop: 8 }}>
              Notre support ({config.legal.email}) reviendra vers vous très rapidement.
            </p>
          </div>
        ) : loading ? (
          <div className="vl-card" style={{ padding: 48, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 320 }}>
            <PegtopLoader label="Envoi de votre message en cours..." />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="vl-card" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {error && (
              <div style={{ padding: '10px 14px', borderRadius: 12, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.86rem', fontWeight: 600 }}>
                {error}
              </div>
            )}
            <div className="vl-field">
              <label className="vl-label">Nom complet</label>
              <input type="text" required className="vl-input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="vl-field">
              <label className="vl-label">E-mail</label>
              <input type="email" required className="vl-input" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="vl-field">
              <label className="vl-label">Téléphone</label>
              <input type="tel" className="vl-input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="vl-field">
              <label className="vl-label">Message</label>
              <textarea required className="vl-textarea" value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              Envoyer le message
            </button>
          </form>
        )}
      </div>
    </section>
  );
};

export const LegalPage: React.FC<{
  type: 'legal' | 'terms' | 'privacy';
  config: AppConfig;
}> = ({ type, config }) => {
  const titles = {
    legal: 'Mentions légales',
    terms: 'Conditions générales d’utilisation',
    privacy: 'Politique de confidentialité',
  };
  return (
    <section className="section section-paper" style={{ minHeight: '70vh' }}>
      <div className="container" style={{ maxWidth: 800 }}>
        <h1 style={{ fontSize: 'clamp(1.9rem, 4vw, 2.8rem)', marginBottom: 20 }}>{titles[type]}</h1>
        <div className="vl-card" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p className="text-soft">
            <strong>Éditeur :</strong> {config.legal.company} — {config.legal.address}. Contact : {config.legal.email}.
          </p>
          <p className="text-soft">
            <strong>Finalité &amp; minimisation :</strong> {config.siteName} collecte uniquement le numéro de téléphone et, le cas échéant, l’adresse e-mail nécessaires à l’émission des reçus de vote et des billets numériques sécurisés.
          </p>
          <p className="text-soft">
            <strong>Conservation &amp; sécurité :</strong> Les empreintes anti-fraude sont anonymisées par hachage cryptographique. Les billets numériques comportent une signature HMAC côté serveur vérifiée à chaque contrôle d’entrée.
          </p>
          <p className="text-soft">
            <strong>Vos droits :</strong> Pour toute demande d’accès ou de suppression de données personnelles, écrivez à {config.legal.email}.
          </p>
        </div>
      </div>
    </section>
  );
};

export const NotFoundPage: React.FC<{ navigate: (path: string) => void }> = ({ navigate }) => (
  <section className="vl-not-found-page">
    <div className="vl-404-stars" aria-hidden="true" />
    <div className="vl-404-horizon" aria-hidden="true" />
    <div className="vl-404-content">
      <span className="vl-404-eyebrow">Oups ! Cette page est introuvable</span>
      <div className="vl-404-code" role="img" aria-label="Erreur 404 avec le globe au centre">
        <span aria-hidden="true">4</span>
        <div className="vl-404-globe" aria-hidden="true">
          <RotatingGlobe />
        </div>
        <span aria-hidden="true">4</span>
      </div>
      <p className="vl-404-message">
        L’adresse demandée n’existe pas ou a été déplacée. Revenons ensemble vers la bonne direction.
      </p>
      <button type="button" className="vl-404-home-button" onClick={() => navigate('/')}>
        Retour à l’accueil
        <span aria-hidden="true">→</span>
      </button>
    </div>
  </section>
);
