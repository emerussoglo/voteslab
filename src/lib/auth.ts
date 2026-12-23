import { apiFetch } from './api';

export async function logoutAndRedirect(): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST' });
  window.location.replace('/');
}
