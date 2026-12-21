'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

const links = [
  { href: '/admin', label: 'Accueil' },
  { href: '/admin/kyc', label: 'KYC' },
  { href: '/admin/utilisateurs', label: 'Utilisateurs' },
  { href: '/admin/evenements', label: 'Événements' },
];

export function AdminNavigation() {
  const pathname = usePathname();
  const [pendingKyc, setPendingKyc] = useState<number>();
  const [refreshError, setRefreshError] = useState('');

  const loadPendingKyc = useCallback(async () => {
    try {
      const result = await apiFetch<{ count: number }>('/api/admin/kyc/pending-count');
      setPendingKyc(Math.max(0, Number(result.count) || 0));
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

  return (
    <header className="admin-shell-header">
      <Link className="admin-brand" href="/admin">VotesLab <span>Administration</span></Link>
      <nav className="admin-nav" aria-label="Administration">
        {links.map(({ href, label }) => {
          const active = pathname === href || (href !== '/admin' && Boolean(pathname?.startsWith(`${href}/`)));
          return (
            <Link
              key={href}
              className={active ? 'is-active' : ''}
              href={href}
              aria-current={active ? 'page' : undefined}
            >
              {label}
              {href === '/admin/kyc' && (pendingKyc ?? 0) > 0 && (
                <span className="admin-nav-badge" aria-label={`${pendingKyc} demande(s) KYC en attente`}>
                  {pendingKyc}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      {refreshError && <span className="admin-nav-error" role="status">{refreshError}</span>}
    </header>
  );
}
