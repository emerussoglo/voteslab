import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { apiFetch, ApiError } from './api';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('apiFetch', () => {
  it('sends same-origin credentials and returns a successful JSON response', async () => {
    let requestUrl = '';
    let requestOptions: RequestInit | undefined;
    globalThis.fetch = async (input, init) => {
      requestUrl = String(input);
      requestOptions = init;
      return new Response(JSON.stringify({ siteName: 'VotesLab' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }, 
      });
    };

    const response = await apiFetch<{ siteName: string }>('/api/config');

    assert.deepEqual(response, {
      siteName: 'VotesLab',
    });
    assert.equal(requestUrl, '/api/config');
    assert.equal(requestOptions?.credentials, 'include');
    assert.equal(
      (requestOptions?.headers as Record<string, string>)['X-Requested-With'],
      'VotesLab',
    );
  });

  it('surfaces the API error message for failed responses', async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: 'Authentification requise.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });

    await assert.rejects(apiFetch('/api/dashboard/overview'), {
      name: 'ApiError',
      message: 'Authentification requise.',
      status: 401,
    });
  });

  it('preserves a 404 response status for shared not-found handling', async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: 'Événement introuvable.' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });

    await assert.rejects(apiFetch('/api/events/unknown'), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 404);
      assert.equal(error.message, 'Événement introuvable.');
      return true;
    });
  });
});
