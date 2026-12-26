'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../../../lib/api';

interface AdminNotification {
  id: string;
  title: string;
  message: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      const response = await apiFetch<{ notifications: AdminNotification[] }>('/api/dashboard/notifications');
      setNotifications(response.notifications);
      setError('');
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const refresh = () => {
      if (document.visibilityState === 'visible') void loadNotifications();
    };
    const timer = window.setInterval(refresh, 10_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadNotifications]);

  const markRead = async (notification: AdminNotification) => {
    if (notification.read) return;
    try {
      await apiFetch(`/api/dashboard/notifications/${encodeURIComponent(notification.id)}/read`, { method: 'POST' });
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, read: true } : item));
    } catch (readError) {
      setError((readError as Error).message);
    }
  };

  return (
    <main className="admin-page">
      <header className="admin-page-header">
        <h1>Notifications</h1>
        <p>Alertes et activités récentes de la plateforme.</p>
      </header>
      {error && <p role="alert" className="admin-inline-error">{error}</p>}
      {loading ? <p role="status">Chargement des notifications…</p> : notifications.length === 0 ? (
        <p className="admin-empty">Aucune notification pour le moment.</p>
      ) : (
        <div className="admin-list">
          {notifications.map((notification) => (
            <article key={notification.id} className={`admin-list-card${notification.read ? '' : ' is-unread'}`}>
              <div>
                <h2>{notification.title}</h2>
                <p>{notification.message}</p>
                <time dateTime={notification.createdAt}>{new Date(notification.createdAt).toLocaleString('fr-FR')}</time>
              </div>
              <div className="admin-list-actions">
                {!notification.read && <button type="button" className="btn btn-outline btn-sm" onClick={() => void markRead(notification)}>Marquer comme lu</button>}
                {notification.link && <Link className="btn btn-primary btn-sm" href={notification.link}>Ouvrir</Link>}
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
