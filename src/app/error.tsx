'use client';

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="vl-error-state">
      <h1>Une erreur est survenue</h1>
      <p>VotesLab n’a pas pu charger cette page.</p>
      <button type="button" className="btn btn-primary" onClick={() => reset()}>
        Réessayer
      </button>
    </main>
  );
}
