export default function DashboardLoading() {
  return (
    <main className="dash-loading" aria-busy="true" aria-label="Chargement du tableau de bord">
      <div className="dash-loading-header">
        <span className="dash-loading-block dash-loading-logo" />
        <span className="dash-loading-block dash-loading-avatar" />
      </div>
      <div className="dash-loading-content">
        <div className="dash-loading-title">
          <span className="dash-loading-block dash-loading-eyebrow" />
          <span className="dash-loading-block dash-loading-heading" />
        </div>
        <div className="dash-loading-cards">
          <span className="dash-loading-block dash-loading-card" />
          <span className="dash-loading-block dash-loading-card" />
          <span className="dash-loading-block dash-loading-card" />
        </div>
        <span className="dash-loading-block dash-loading-panel" />
      </div>
    </main>
  );
}
