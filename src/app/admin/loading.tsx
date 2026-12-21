export default function AdminLoading() {
  return (
    <main className="admin-page" aria-busy="true" aria-label="Chargement de l’administration">
      <div className="admin-page-heading">
        <div>
          <p className="admin-eyebrow">Administration</p>
          <h1>Chargement…</h1>
        </div>
      </div>
      <section className="admin-metrics">
        {Array.from({ length: 9 }, (_, index) => (
          <div className="admin-metric-card" key={index}>
            <span>Chargement des données…</span>
            <strong>—</strong>
          </div>
        ))}
      </section>
    </main>
  );
}
