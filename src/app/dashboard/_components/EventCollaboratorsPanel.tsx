'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../../../lib/api';

interface Collaborator {
  id: string;
  name: string;
  email: string;
  role: 'scanner' | 'gestionnaire';
  status: 'active' | 'revoked';
}

export function EventCollaboratorsPanel({ eventId }: { eventId: string }) {
  const [members, setMembers] = useState<Collaborator[]>([]);
  const [limit, setLimit] = useState(10);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Collaborator['role']>('scanner');
  const [error, setError] = useState('');
  const [signupLinkVisible, setSignupLinkVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiFetch<{ collaborators: Collaborator[]; limit: number }>(
        `/api/dashboard/events/${encodeURIComponent(eventId)}/collaborators`,
      );
      setMembers(response.collaborators);
      setLimit(response.limit);
      setError('');
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { void loadMembers(); }, [loadMembers]);

  const invite = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSignupLinkVisible(false);
    try {
      await apiFetch(`/api/dashboard/events/${encodeURIComponent(eventId)}/collaborators`, {
        method: 'POST',
        body: JSON.stringify({ email, role }),
      });
      setEmail('');
      await loadMembers();
    } catch (inviteError) {
      setError((inviteError as Error).message);
      setSignupLinkVisible(inviteError instanceof ApiError && inviteError.status === 404);
    } finally {
      setSaving(false);
    }
  };

  const updateRole = async (member: Collaborator, newRole: Collaborator['role']) => {
    setError('');
    try {
      await apiFetch(`/api/dashboard/events/${encodeURIComponent(eventId)}/collaborators/${encodeURIComponent(member.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ role: newRole }),
      });
      await loadMembers();
    } catch (updateError) {
      setError((updateError as Error).message);
    }
  };

  const revoke = async (member: Collaborator) => {
    setError('');
    try {
      await apiFetch(`/api/dashboard/events/${encodeURIComponent(eventId)}/collaborators/${encodeURIComponent(member.id)}`, {
        method: 'DELETE',
      });
      await loadMembers();
    } catch (revokeError) {
      setError((revokeError as Error).message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="dash-card">
        <h3>Équipe de l’événement</h3>
        <p className="text-soft" style={{ margin: '6px 0 16px' }}>
          Ajoutez jusqu’à {limit} personnes. Les scanners peuvent contrôler les billets ; les gestionnaires peuvent aussi modifier l’événement.
        </p>
        {error && <div role="alert" style={{ color: 'var(--danger)', marginBottom: 12 }}>{error}</div>}
        {signupLinkVisible && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ marginBottom: 14 }}
            onClick={() => {
              const signupUrl = `${window.location.origin}/inscription`;
              if (!navigator.clipboard?.writeText) {
                setError('La copie automatique n’est pas disponible dans ce navigateur. Copiez ce lien : ' + signupUrl);
                return;
              }
              void navigator.clipboard.writeText(signupUrl).then(
                () => setError(`Lien d’inscription copié : ${signupUrl}`),
                (copyError: unknown) => setError(`Impossible de copier le lien : ${(copyError as Error).message}`),
              );
            }}
          >
            Copier le lien d’inscription
          </button>
        )}
        <form onSubmit={invite} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input
            className="vl-input"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="E-mail du compte VotesLab"
            aria-label="E-mail du collaborateur"
            style={{ flex: '1 1 240px' }}
          />
          <select className="vl-select" value={role} onChange={(event) => setRole(event.target.value as Collaborator['role'])}>
            <option value="scanner">Scanner</option>
            <option value="gestionnaire">Gestionnaire</option>
          </select>
          <button type="submit" className="btn btn-dark" disabled={saving}>
            {saving ? 'Ajout en cours…' : 'Ajouter à l’équipe'}
          </button>
        </form>
      </div>
      <div className="dash-card">
        <h3 style={{ marginBottom: 12 }}>Membres</h3>
        {loading ? <p role="status">Chargement de l’équipe…</p> : members.length === 0 ? <p className="text-soft">Aucun collaborateur pour le moment.</p> : (
          <div style={{ display: 'grid', gap: 10 }}>
            {members.map((member) => (
              <div key={member.id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
                <div>
                  <strong>{member.name}</strong>
                  <div className="text-soft" style={{ fontSize: 13 }}>{member.email}{member.status === 'revoked' ? ' · Révoqué' : ''}</div>
                </div>
                {member.status === 'active' && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <select
                      className="vl-select"
                      value={member.role}
                      aria-label={`Rôle de ${member.name}`}
                      onChange={(event) => void updateRole(member, event.target.value as Collaborator['role'])}
                    >
                      <option value="scanner">Scanner</option>
                      <option value="gestionnaire">Gestionnaire</option>
                    </select>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => void revoke(member)}>Retirer</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
