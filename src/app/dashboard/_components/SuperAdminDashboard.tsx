import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { formatDateShort, formatMoney, formatNumber, statusLabel } from '../../../lib/format';
import { Icon } from '../../../components/Icons';
import type { AppConfig } from '../../../components/PublicLayout';

interface AdminOverview {
  metrics: {
    gmv: number;
    commissions: number;
    organizerNet: number;
    totalVotes: number;
    eventsCount: number;
    orgsCount: number;
  };
  events: { 
    id: string;
    slug: string;
    title: string;
    org_name: string;
    country: string;
    status: string;
    is_featured: number;
    total_votes: number;
  }[];
  plans: {
    id: string;
    name: string;
    commission_bp: number;
    fixed_fee: number;
    options_json: string;
    is_custom: number;
    active: number;
  }[];
  organizations: {
    id: string;
    name: string;
    country: string;
    plan_id: string;
    plan_name: string;
    commission_bp: number;
    status: string;
    event_count: number;
  }[];
  payouts: {
    id: string;
    org_name: string;
    amount: number;
    currency: string;
    status: string;
    method: string;
    account_details: string;
    reference: string;
    requested_at: string;
  }[];
  auditLogs: {
    id: string;
    actor: string;
    action: string;
    target: string;
    created_at: string;
  }[];
  settings: {
    siteName: string;
    countries: AppConfig['countries'];
  };
}

export const SuperAdminDashboard: React.FC<{
  config: AppConfig;
  navigate: (path: string) => void;
  onRefreshConfig: () => void;
  onLogout: () => void;
}> = ({ config, navigate, onRefreshConfig, onLogout }) => {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [tab, setTab] = useState<'events' | 'plans' | 'payouts' | 'audit' | 'settings'>('events');
  const [siteNameInput, setSiteNameInput] = useState(config.siteName);
  const [newPlanName, setNewPlanName] = useState('');
  const [newPlanBp, setNewPlanBp] = useState(750);
  const [newPlanEarly, setNewPlanEarly] = useState(true);
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    apiFetch<AdminOverview>('/api/admin/overview')
      .then((res) => {
        setData(res);
        setIsPreviewMode(false);
        setSiteNameInput(res.settings.siteName);
      })
      .catch(() => {
        setData({
          metrics: { gmv: 480000, commissions: 24000, organizerNet: 425000, totalVotes: 1248, eventsCount: 1, orgsCount: 1 },
          events: [
            {
              id: 'preview-event-1',
              slug: 'talent-afrique-2026',
              title: 'Talent Afrique 2026',
              org_name: 'Les Étoiles d’Abidjan',
              country: 'CI',
              status: 'live',
              is_featured: 1,
              total_votes: 1248,
            },
          ],
          plans: [
            {
              id: 'preview-plan-1',
              name: 'Standard',
              commission_bp: 500,
              fixed_fee: 0,
              options_json: '{}',
              is_custom: 0,
              active: 1,
            },
          ],
          organizations: [
            {
              id: 'preview-organization-1',
              name: 'Les Étoiles d’Abidjan',
              country: 'CI',
              plan_id: 'preview-plan-1',
              plan_name: 'Standard',
              commission_bp: 500,
              status: 'active',
              event_count: 1,
            },
          ],
          payouts: [],
          auditLogs: [],
          settings: { siteName: config.siteName, countries: config.countries },
        });
        setIsPreviewMode(true);
        setSiteNameInput(config.siteName);
      });
  }, [config.countries, config.siteName]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) {
    return (
      <div className="dash-shell">
        <main className="dash-main">
          <div className="skeleton" style={{ height: 340 }} />
        </main>
      </div>
    );
  }

  return (
    <div className="dash-shell">
      <aside className="dash-sidebar">
        <div className="dash-sidebar-scroll">
          <a href="/" className="dash-brand" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
            <span className="dash-brand-emblem" aria-hidden="true">
              <Icon name="shield" size={16} />
            </span>
            <span>{config.siteName} Admin</span>
          </a>

          <div className="dash-nav-group-label">Administration</div>
          <nav className="dash-nav-list">
            {[
              { id: 'events' as const, label: 'Événements & Une', icon: 'trophy' as const },
              { id: 'plans' as const, label: 'Plans & Commissions', icon: 'wallet' as const },
              { id: 'payouts' as const, label: 'Reversements', icon: 'chart' as const },
              { id: 'audit' as const, label: 'Audit & Anti-fraude', icon: 'shield' as const },
              { id: 'settings' as const, label: 'Réglages généraux', icon: 'settings' as const },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`dash-nav-btn ${tab === item.id ? 'is-active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                <span className="dash-nav-btn-inner">
                  <Icon name={item.icon} size={17} />
                  <span>{item.label}</span>
                </span>
              </button>
            ))}
          </nav>
        </div>

        <div className="dash-sidebar-footer" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
          <button type="button" className="dash-nav-btn" onClick={() => navigate('/dashboard')}>
            <span className="dash-nav-btn-inner">
              <Icon name="users" size={17} />
              <span>Vue Organisateur</span>
            </span>
          </button>
          <button type="button" className="dash-nav-btn" onClick={onLogout}>
            <span className="dash-nav-btn-inner">
              <Icon name="logout" size={17} />
              <span>Déconnexion</span>
            </span>
          </button>
        </div>
      </aside>

      <div className="dash-workspace">
        <main className="dash-main">
        <div className="dash-topbar">
          <div>
            <h1>Super Administration</h1>
            <p className="text-soft">Validation des événements, plans, commissions et flux financiers globaux.</p>
            {isPreviewMode && <div className="dash-preview-badge">Aperçu démo · les modifications ne sont pas enregistrées</div>}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/dashboard')}>
              Espace Organisateur
            </button>
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={async () => {
                const res = await apiFetch<{ checked: number; reconciled: number }>('/api/admin/reconcile', { method: 'POST' });
                setMsg(`Réconciliation terminée : ${res.checked} commande(s) vérifiée(s), ${res.reconciled} régularisée(s).`);
              }}
            >
              Réconcilier paiements
            </button>
          </div>
        </div>

        {msg && (
          <div className="pill-badge pill-ok" style={{ padding: '10px 18px', marginBottom: 20 }}>
            {msg}
          </div>
        )}

        <div className="dash-kpi-grid">
          <div className="dash-kpi-card">
            <div className="text-soft" style={{ fontSize: '0.84rem' }}>Volume brut plateforme</div>
            <div className="tabular-nums" style={{ fontSize: '1.7rem', fontWeight: 800, marginTop: 6 }}>
              {formatMoney(data.metrics.gmv, 'XOF')}
            </div>
          </div>
          <div className="dash-kpi-card">
            <div className="text-soft" style={{ fontSize: '0.84rem' }}>Commissions générées</div>
            <div className="tabular-nums" style={{ fontSize: '1.7rem', fontWeight: 800, marginTop: 6, color: 'var(--accent)' }}>
              {formatMoney(data.metrics.commissions, 'XOF')}
            </div>
          </div>
          <div className="dash-kpi-card">
            <div className="text-soft" style={{ fontSize: '0.84rem' }}>Total votes</div>
            <div className="tabular-nums" style={{ fontSize: '1.7rem', fontWeight: 800, marginTop: 6 }}>
              {formatNumber(data.metrics.totalVotes)}
            </div>
          </div>
          <div className="dash-kpi-card">
            <div className="text-soft" style={{ fontSize: '0.84rem' }}>Organisations / Événements</div>
            <div className="tabular-nums" style={{ fontSize: '1.7rem', fontWeight: 800, marginTop: 6 }}>
              {data.metrics.orgsCount} / {data.metrics.eventsCount}
            </div>
          </div>
        </div>

        {tab === 'events' && (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Événement</th>
                  <th>Organisateur</th>
                  <th>Votes</th>
                  <th>Statut</th>
                  <th>À la une</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.events.map((ev) => (
                  <tr key={ev.id}>
                    <td style={{ fontWeight: 700 }}>{ev.title}</td>
                    <td>{ev.org_name}</td>
                    <td className="tabular-nums">{formatNumber(ev.total_votes)}</td>
                    <td>
                      <span className={`pill-badge ${ev.status === 'live' ? 'pill-ok' : ev.status === 'suspended' ? 'pill-danger' : 'pill-warn'}`}>
                        {statusLabel(ev.status)}
                      </span>
                    </td>
                    <td>{ev.is_featured ? 'Vedette' : '—'}</td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {ev.status !== 'live' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={async () => {
                            await apiFetch(`/api/admin/events/${ev.id}/review`, {
                              method: 'PUT',
                              body: JSON.stringify({ status: 'live' }),
                            });
                            load();
                          }}
                        >
                          Publier
                        </button>
                      )}
                      {ev.status === 'live' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            await apiFetch(`/api/admin/events/${ev.id}/review`, {
                              method: 'PUT',
                              body: JSON.stringify({ status: 'suspended' }),
                            });
                            load();
                          }}
                        >
                          Suspendre
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-dark btn-sm"
                        onClick={async () => {
                          await apiFetch(`/api/admin/events/${ev.id}/review`, {
                            method: 'PUT',
                            body: JSON.stringify({ isFeatured: !ev.is_featured }),
                          });
                          load();
                        }}
                      >
                        {ev.is_featured ? 'Retirer Une' : 'Mettre à la une'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="dash-mobile-cards">
              {data.events.map((ev) => (
                <div key={ev.id} className="dash-mobile-card-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{ev.title}</strong>
                    <span className="pill-badge pill-ok">{statusLabel(ev.status)}</span>
                  </div>
                  <div className="text-soft" style={{ fontSize: '0.84rem' }}>{ev.org_name} · {formatNumber(ev.total_votes)} votes</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-dark btn-sm"
                      onClick={async () => {
                        await apiFetch(`/api/admin/events/${ev.id}/review`, {
                          method: 'PUT',
                          body: JSON.stringify({ status: 'live', isFeatured: !ev.is_featured }),
                        });
                        load();
                      }}
                    >
                      {ev.is_featured ? 'Retirer Une' : 'Mettre à la une'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'plans' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div className="events-grid">
              {data.plans.map((p) => (
                <div key={p.id} className="vl-card" style={{ padding: 24 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3>{p.name}</h3>
                    <span className="pill-badge pill-accent tabular-nums">{(p.commission_bp / 100).toFixed(1)}%</span>
                  </div>
                  <div style={{ marginTop: 14, display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input
                      type="number"
                      className="vl-input tabular-nums"
                      defaultValue={p.commission_bp}
                      onBlur={async (e) => {
                        await apiFetch(`/api/admin/plans/${p.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({ commissionBp: Number(e.target.value) }),
                        });
                        load();
                      }}
                    />
                    <span className="text-soft" style={{ fontSize: '0.82rem' }}>bps (100 = 1%)</span>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/plans', {
                  method: 'POST',
                  body: JSON.stringify({ name: newPlanName, commissionBp: newPlanBp, earlyPayout: newPlanEarly, isCustom: true }),
                });
                setNewPlanName('');
                load();
              }}
              className="vl-card"
              style={{ padding: 24, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}
            >
              <div className="vl-field" style={{ flex: '1 1 200px' }}>
                <label className="vl-label">Nouveau plan (ex: VIP Festival)</label>
                <input className="vl-input" required value={newPlanName} onChange={(e) => setNewPlanName(e.target.value)} />
              </div>
              <div className="vl-field" style={{ width: 160 }}>
                <label className="vl-label">Commission (bps)</label>
                <input type="number" className="vl-input tabular-nums" value={newPlanBp} onChange={(e) => setNewPlanBp(Number(e.target.value))} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 48 }}>
                <input type="checkbox" checked={newPlanEarly} onChange={(e) => setNewPlanEarly(e.target.checked)} />
                <span>Reversement anticipé</span>
              </label>
              <button type="submit" className="btn btn-primary">Créer le plan</button>
            </form>

            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Organisateur</th>
                    <th>Pays</th>
                    <th>Événements</th>
                    <th>Plan attribué</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {data.organizations.map((org) => (
                    <tr key={org.id}>
                      <td style={{ fontWeight: 700 }}>{org.name}</td>
                      <td>{org.country}</td>
                      <td className="tabular-nums">{org.event_count}</td>
                      <td>
                        <select
                          className="vl-select"
                          style={{ minHeight: 40 }}
                          value={org.plan_id}
                          onChange={async (e) => {
                            await apiFetch(`/api/admin/organizations/${org.id}/plan`, {
                              method: 'PUT',
                              body: JSON.stringify({ planId: e.target.value }),
                            });
                            load();
                          }}
                        >
                          {data.plans.map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              {pl.name} ({(pl.commission_bp / 100).toFixed(1)}%)
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`btn btn-sm ${org.status === 'active' ? 'btn-secondary' : 'btn-primary'}`}
                          onClick={async () => {
                            await apiFetch(`/api/admin/organizations/${org.id}/plan`, {
                              method: 'PUT',
                              body: JSON.stringify({ status: org.status === 'active' ? 'blocked' : 'active' }),
                            });
                            load();
                          }}
                        >
                          {org.status === 'active' ? 'Actif (Bloquer)' : 'Bloqué (Activer)'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'payouts' && (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Organisation</th>
                  <th>Montant</th>
                  <th>Compte</th>
                  <th>Statut</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.payouts.map((py) => (
                  <tr key={py.id}>
                    <td style={{ fontWeight: 700 }}>{py.org_name}</td>
                    <td className="tabular-nums">{formatMoney(py.amount, py.currency)}</td>
                    <td>{py.method} · {py.account_details}</td>
                    <td>
                      <span className={`pill-badge ${py.status === 'paid' ? 'pill-ok' : py.status === 'rejected' ? 'pill-danger' : 'pill-warn'}`}>
                        {statusLabel(py.status)}
                      </span>
                    </td>
                    <td style={{ display: 'flex', gap: 8 }}>
                      {py.status !== 'paid' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={async () => {
                            await apiFetch(`/api/admin/payouts/${py.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({ status: 'paid', reference: `PAY-${Date.now().toString().slice(-6)}` }),
                            });
                            load();
                          }}
                        >
                          Marquer payé
                        </button>
                      )}
                      {py.status === 'pending' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            await apiFetch(`/api/admin/payouts/${py.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({ status: 'rejected' }),
                            });
                            load();
                          }}
                        >
                          Refuser
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'audit' && (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Acteur</th>
                  <th>Action</th>
                  <th>Cible</th>
                </tr>
              </thead>
              <tbody>
                {data.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="tabular-nums">{formatDateShort(a.created_at)}</td>
                    <td>{a.actor}</td>
                    <td style={{ fontWeight: 700 }}>{a.action}</td>
                    <td className="text-soft">{a.target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'settings' && (
          <div className="vl-card" style={{ padding: 26, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <h3>Réglages généraux de la plateforme</h3>
            <div className="vl-field">
              <label className="vl-label">Nom de la plateforme (SITE_NAME)</label>
              <input className="vl-input" value={siteNameInput} onChange={(e) => setSiteNameInput(e.target.value)} />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                await apiFetch('/api/admin/settings', {
                  method: 'PUT',
                  body: JSON.stringify({ siteName: siteNameInput }),
                });
                onRefreshConfig();
                setMsg(`Nom de plateforme mis à jour : ${siteNameInput}`);
              }}
            >
              Enregistrer les réglages
            </button>
          </div>
        )}
        </main>
      </div>

      <nav className="dash-mobile-bar" aria-label="Navigation admin">
        {[
          { id: 'events' as const, label: 'Événements', icon: 'trophy' as const },
          { id: 'plans' as const, label: 'Plans', icon: 'wallet' as const },
          { id: 'payouts' as const, label: 'Paiements', icon: 'chart' as const },
          { id: 'audit' as const, label: 'Audit', icon: 'shield' as const },
          { id: 'settings' as const, label: 'Réglages', icon: 'settings' as const },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            className={`dash-mobile-btn ${tab === item.id ? 'is-active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            <span className="dash-mobile-icon-pill">
              <Icon name={item.icon} size={18} />
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
