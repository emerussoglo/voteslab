'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { Icon, type IconName } from '../../components/Icons';
import { apiFetch } from '../../lib/api';

const links: { href: string; label: string; icon: IconName }[] = [
  { href: '/admin', label: 'Accueil', icon: 'home' },
  { href: '/admin/kyc', label: 'KYC', icon: 'idCard' },
  { href: '/admin/utilisateurs', label: 'Utilisateurs', icon: 'users' },
  { href: '/admin/evenements', label: 'Événements', icon: 'calendar' },
];

export function AdminNavigation() {
  const pathname = usePathname();
  const [pendingKyc, setPendingKyc] = useState<number>();
  const [pendingEvents, setPendingEvents] = useState<number>();
  const [refreshError, setRefreshError] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  const loadPendingKyc = useCallback(async () => {
    try {
      const [kyc, events] = await Promise.all([
        apiFetch<{ count: number }>('/api/admin/kyc/pending-count'),
        apiFetch<{ count: number }>('/api/admin/events/pending-count'),
      ]);
      setPendingKyc(Math.max(0, Number(kyc.count) || 0));
      setPendingEvents(Math.max(0, Number(events.count) || 0));
      setRefreshError('');
    } catch (error) {
      setRefreshError((error as Error).message);
    }
  }, []);

  useEffect(() => {
    void loadPendingKyc();
    const timer = window.setInterval(() => void loadPendingKyc(), 30_000);
    return () => window.clearInterval(timer);
  }, [loadPendingKyc, pathname]);

  const logout = async () => {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
      window.location.assign('/connexion');
    } catch (error) {
      setLogoutError((error as Error).message);
      setLoggingOut(false);
    }
  };

  const renderLinks = () => links.map(({ href, label, icon }) => {
    const active = pathname === href || (href !== '/admin' && Boolean(pathname?.startsWith(`${href}/`)));
    return (
      <Link
        key={href}
        className={`admin-nav-link${active ? ' is-active' : ''}`}
        href={href}
        aria-current={active ? 'page' : undefined}
      >
        <span className="admin-nav-link-icon"><Icon name={icon} size={18} /></span>
        <span>{label}</span>
        {((href === '/admin/kyc' && (pendingKyc ?? 0) > 0) ||
          (href === '/admin/evenements' && (pendingEvents ?? 0) > 0)) && (
          <span className="admin-nav-badge" aria-label={
            href === '/admin/kyc'
              ? `${pendingKyc} demande(s) KYC en attente`
              : `${pendingEvents} événement(s) en attente de validation`
          }>
            {href === '/admin/kyc' ? pendingKyc : pendingEvents}
          </span>
        )}
      </Link>
    );
  });

  return (
    <>
      <aside className="admin-sidebar">
        <Link className="admin-brand" href="/admin">
          <span className="admin-brand-emblem"><Icon name="lock" size={17} /></span>
          <span>VotesLab<small>Administration</small></span>
        </Link>
        <nav className="admin-nav" aria-label="Administration">
          <p className="admin-nav-heading">Menu principal</p>
          {renderLinks()}
        </nav>
        <div className="admin-sidebar-footer">
          <button type="button" className="admin-logout" onClick={() => void logout()} disabled={loggingOut}>
            <Icon name="logout" size={17} />
            <span>{loggingOut ? 'Déconnexion…' : 'Déconnexion'}</span>
          </button>
          {(logoutError || refreshError) && (
            <span className="admin-nav-error" role="status">{logoutError || refreshError}</span>
          )}
        </div>
      </aside>
      <nav className="admin-mobile-nav" aria-label="Navigation admin mobile">
        {renderLinks()}
      </nav>
    </>
  );
}
