'use client';

import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../../lib/api';

interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  kyc_status: string;
  created_at: string;
}

const kycLabel = (status: string) => ({
  approuvé: 'Approuvé',
  refusé: 'Refusé',
  en_attente: 'En attente',
  verified: 'Approuvé',
  rejected: 'Refusé',
  pending: 'En attente',
  non_verifie: 'Non vérifié',
}[status] || 'Non vérifié');

const roleLabel = (role: string) =>
  role === 'super_admin' ? 'Administrateur' : role === 'organizer' ? 'Organisateur' : role;

const dateLabel = (value: string) =>
  value ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(value)) : '—';

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const result = await apiFetch<{ users: AdminUser[] }>(
        `/api/admin/users?search=${encodeURIComponent(appliedSearch)}`,
      );
      setUsers(result.users);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch]);

  useEffect(() => { void load(); }, [load]);

  const searchUsers = (event: FormEvent) => {
    event.preventDefault();
    setAppliedSearch(search.trim());
  };

  return (
    <main className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="admin-eyebrow">Administration</p>
          <h1>Utilisateurs</h1>
          <p className="admin-muted">Rechercher par nom, e-mail ou téléphone.</p>
        </div>
        <form className="admin-search" onSubmit={searchUsers}>
          <input
            aria-label="Rechercher un utilisateur"
            placeholder="Nom, e-mail ou téléphone"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button type="submit">Rechercher</button>
        </form>
      </div>
      {error && <div className="admin-alert" role="alert">{error}</div>}
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <h2>{users.length} utilisateur(s)</h2>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Nom</th><th>E-mail</th><th>Téléphone</th><th>Rôle</th><th>KYC</th><th>Inscription</th><th></th></tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email}</td>
                  <td>{user.phone || '—'}</td>
                  <td>{roleLabel(user.role)}</td>
                  <td>{kycLabel(user.kyc_status)}</td>
                  <td>{dateLabel(user.created_at)}</td>
                  <td><a className="admin-row-link" href={`/admin/utilisateurs/${encodeURIComponent(user.id)}`}>Voir</a></td>
                </tr>
              ))}
              {loading && <tr><td colSpan={7} className="admin-empty">Chargement…</td></tr>}
              {!loading && users.length === 0 && <tr><td colSpan={7} className="admin-empty">Aucun utilisateur trouvé.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
