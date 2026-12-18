export const DEFAULT_SITE_NAME =
  process.env.NEXT_PUBLIC_SITE_NAME || 'VotesLab';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withMinDelay<T>(promise: Promise<T>, ms = 2000): Promise<T> {
  const timer = waitMs(ms);
  try {
    const res = await promise;
    await timer;
    return res;
  } catch (err) {
    await timer;
    throw err;
  }
}

export async function apiFetch<T = unknown>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'VotesLab',
    ...(options.headers as Record<string, string> | undefined),
  };

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError((data as { error?: string }).error || `Erreur serveur (${res.status})`, res.status);
  }
  return data as T;
}
