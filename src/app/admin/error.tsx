'use client';

import { useEffect } from 'react';

export default function AdminError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error('Admin route failed to render:', error);
  }, [error]);

  return (
    <main className="admin-page" role="alert">
      <section className="admin-panel">
        <p className="admin-eyebrow">Administration</p>
        <h1>Impossible d’afficher cette page</h1>
        <p className="admin-muted">
          Une erreur est survenue pendant le chargement. Réessayez ou revenez à l’accueil admin.
        </p>
        {error.digest && <p className="admin-muted">Référence : {error.digest}</p>}
        <div className="admin-actions">
          <button type="button" className="admin-button" onClick={retry}>Réessayer</button>
          <a className="admin-link" href="/admin">Accueil admin</a>
        </div>
      </section>
    </main>
  );
}
