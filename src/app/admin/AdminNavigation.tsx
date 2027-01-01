'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { Icon, type IconName } from '../../components/Icons';
import { apiFetch } from '../../lib/api';
import { logoutAndRedirect } from '../../lib/auth';

const links: { href: string; label: string; icon: IconName }[] = [
  { href: '/admin', label: 'Accueil', icon: 'home' },
  { href: '/admin/kyc', label: 'KYC', icon: 'idCard' },
  { href: '/admin/utilisateurs', label: 'Utilisateurs', icon: 'users' },
  { href: '/admin/evenements', label: 'Événements', icon: 'calendar' },
  { href: '/admin/diagnostic-paiement', label: 'Diagnostic paiement', icon: 'ticket' },
];

export function AdminNavigation() {
  const pathname = usePathname();
  const [pendingKyc, setPendingKyc] = useState<number>();
  const [pendingEvents, setPendingEvents] = useState<number>();
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [refreshError, setRefreshError] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  const loadPendingKyc = useCallback(async () => {
    try {
      const [kyc, events, notifications] = await Promise.all([
        apiFetch<{ count: number }>('/api/admin/kyc/pending-count'),
        apiFetch<{ count: number }>('/api/admin/events/pending-count'),
        apiFetch<{ unreadCount: number }>('/api/dashboard/notifications'),
      ]);
      setPendingKyc(Math.max(0, Number(kyc.count) || 0));
      setPendingEvents(Math.max(0, Number(events.count) || 0));
      setUnreadNotifications(Math.max(0, Number(notifications.unreadCount) || 0));
      setRefreshError('');
    } catch (error) {
      setRefreshError((error as Error).message);
    }
  }, []);

  useEffect(() => {
    void loadPendingKyc();
    const refresh = () => {
      if (document.visibilityState === 'visible') void loadPendingKyc();
    };
    const timer = window.setInterval(refresh, 10_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const validateRestoredPage = async (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      try {
        const { user } = await apiFetch<{ user: { platform_role: string } | null }>('/api/auth/me');
        if (!user || user.platform_role !== 'super_admin') window.location.replace('/connexion');
      } catch (error) {
        console.error('Could not validate the admin session after browser history navigation:', error);
        window.location.replace('/connexion');
      }
    };
    window.addEventListener('pageshow', validateRestoredPage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', validateRestoredPage);
    };
  }, [loadPendingKyc, pathname]);

  const logout = async () => {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await logoutAndRedirect();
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
      </aside>
      <div className="admin-topbar">
        <div className="admin-topbar-actions">
          <Link
            className="admin-top-action"
            href="/admin/notifications"
            aria-label={unreadNotifications > 0
              ? `Notifications, ${unreadNotifications} non lues`
              : 'Notifications'}
            title="Notifications"
          >
            <Icon name="bell" size={19} />
            {unreadNotifications > 0 && (
              <span className="admin-top-badge" aria-hidden="true">
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            )}
          </Link>
          <button
            type="button"
            className="admin-logout"
            onClick={() => void logout()}
            disabled={loggingOut}
            aria-label={loggingOut ? 'Déconnexion en cours' : 'Déconnexion'}
            title={loggingOut ? 'Déconnexion en cours' : 'Déconnexion'}
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
        {(logoutError || refreshError) && (
          <span className="admin-nav-error" role="status">{logoutError || refreshError}</span>
        )}
      </div>
      <nav className="admin-mobile-nav" aria-label="Navigation admin mobile">
        {renderLinks()}
      </nav>
    </>
  );
}
