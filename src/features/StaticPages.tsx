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
    { group: 'Votes', q: 'Comment créer un événement de vote ?', a: 'Créez un compte organisateur, choisissez « Vote », ajoutez les informations, les candidats et les règles, puis publiez après validation.' },
    { group: 'Votes', q: 'Comment sont confirmés les votes ?', a: 'Un vote n’est crédité qu’après confirmation du paiement par notification signée du partenaire.' },
    { group: 'Votes', q: 'Le classement est-il fiable ?', a: 'Les votes confirmés sont horodatés. L’organisateur peut contrôler l’affichage public depuis le tableau de bord.' },
    { group: 'Billetterie', q: 'Comment créer une billetterie ?', a: 'Choisissez « Billetterie », ajoutez les catégories de billets, les prix, les quotas et les dates, puis publiez.' },
    { group: 'Billetterie', q: 'Que faire si un billet est perdu ?', a: 'L’organisateur peut rechercher la commande dans le tableau de bord. Selon les règles, il peut régénérer ou remplacer le billet.' },
    { group: 'Billetterie', q: 'Un billet peut-il être scanné plusieurs fois ?', a: 'Non. Après le premier scan valide, le billet est marqué utilisé. Tout second passage est refusé.' },
    { group: 'Billetterie', q: 'Puis-je demander un remboursement ?', a: 'Le remboursement dépend des conditions de l’événement et du statut du paiement. Contactez l’organisateur ou le support.' },
    { group: 'Cagnottes / Dons', q: 'Comment lancer une cagnotte ?', a: 'Créez une campagne de dons depuis le tableau de bord, ajoutez son objectif et sa description, puis partagez le lien.' },
    { group: 'Cagnottes / Dons', q: 'Puis-je donner anonymement ?', a: 'Oui, lorsque l’organisateur autorise les dons anonymes. Votre identité n’est pas affichée publiquement.' },
    { group: 'Cagnottes / Dons', q: 'Quand un don est-il confirmé ?', a: 'Après validation du paiement par notification signée. Le don apparaît alors dans le suivi de la campagne.' },
    { group: 'Compte et paiements', q: 'Pourquoi vérifier l’identité de l’organisateur ?', a: 'La vérification KYC confirme l’identité avant certains paiements ou retraits. Elle protège l’organisateur et les participants.' },
    { group: 'Compte et paiements', q: 'Mon événement doit-il être validé ?', a: 'Oui. L’équipe vérifie les informations essentielles avant publication, selon le type d’événement.' },
    { group: 'Compte et paiements', q: 'Quels sont les délais de retrait ?', a: 'La demande est traitée après vérification. Le délai dépend du moyen choisi et du partenaire de paiement.' },
    { group: 'Compte et paiements', q: 'La commission est-elle prélevée au retrait ?', a: 'Oui. La commission VotesLab est prélevée au moment du retrait : 10 % votes, 8 % billets, 8 % dons/cagnottes.' },
    { group: 'Compte et paiements', q: 'Que faire si le paiement échoue ?', a: 'La commande reste conservée. Réessayez depuis la page de paiement ou choisissez un autre moyen sur le checkout.' },
    { group: 'Compte et paiements', q: 'Quels pays sont disponibles ?', a: 'Consultez la page Couverture. Elle utilise la liste SasPay : pays concernés et moyens proposés.' },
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
              const showGroup = idx === 0 || faqs[idx - 1].group !== item.group;
              return (
                <React.Fragment key={item.q}>
                {showGroup && <h2 style={{ marginTop: idx === 0 ? 0 : 36, marginBottom: 10 }}>{item.group}</h2>}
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
                </React.Fragment>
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
  const [subject, setSubject] = useState('Vote');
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
          body: JSON.stringify({ name, email, phone, subject, message }),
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
          Une question sur un vote, un billet, une cagnotte ou votre compte ? Notre équipe vous répond sous 24 h.
        </p>
        <p className="text-soft" style={{ marginBottom: 20 }}>
          Téléphone : <a href={`tel:${CONTACT_PHONE.replace(/\s+/g, '')}`}>{CONTACT_PHONE}</a>
          {' · '}E-mail : <a href={`mailto:${config.legal.email}`}>{config.legal.email}</a>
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
              <label className="vl-label">Sujet</label>
              <select className="vl-select" value={subject} onChange={(e) => setSubject(e.target.value)}>
                {['Vote', 'Billetterie', 'Cagnotte', 'Compte', 'Autre'].map((item) => <option key={item}>{item}</option>)}
              </select>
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
