'use client';

import React, { useState } from 'react';
import { useSessionContext } from './SessionContext';

export function CookieConsent({ navigate }: { navigate: (path: string) => void }) {
  const { cookieChoice, setCookieChoice } = useSessionContext();
  const [customizing, setCustomizing] = useState(false);

  if (cookieChoice) return null;

  return (
    <div className="vl-cookie-backdrop" role="presentation">
      <section
        className="vl-cookie-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vl-cookie-title"
        aria-describedby="vl-cookie-description"
      >
        <img className="vl-cookie-icon" src="/img/cookie.svg" alt="" aria-hidden="true" />
        <h2 id="vl-cookie-title">Cookies</h2>
        <p id="vl-cookie-description">
          Nous utilisons uniquement les cookies nécessaires au fonctionnement du site. Aucun suivi non essentiel n’est activé sans votre accord.
        </p>
        {customizing && (
          <p className="vl-cookie-preference">
            Cookies nécessaires : toujours actifs. Mesure d’audience facultative : désactivée tant que vous ne l’acceptez pas.
          </p>
        )}
        <a
          href="/confidentialite"
          onClick={(event) => {
            event.preventDefault();
            navigate('/confidentialite');
          }}
        >
          Lire la politique de confidentialité
        </a>
        <div className="vl-cookie-actions">
          <button type="button" className="vl-cookie-accept" onClick={() => setCookieChoice('accepted')}>
            Accepter
          </button>
          <button type="button" className="vl-cookie-decline" onClick={() => setCookieChoice('rejected')}>
            Refuser
          </button>
          <button
            type="button"
            className="vl-cookie-customize"
            onClick={() => {
              if (customizing) setCookieChoice('custom');
              else setCustomizing(true);
            }}
          >
            {customizing ? 'Enregistrer mon choix' : 'Personnaliser'}
          </button>
        </div>
      </section>
    </div>
  );
}
