import { PUBLIC_ROUTE_FIXTURES } from '@safe-path/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiClientError, createApiClient } from './api.js';

describe('@safe-path/web api client (A8)', () => {
  it('validates live responses and forces credentials: omit', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const client = createApiClient({ fetchImpl: fetchMock });
    const health = await client.getHealth();

    expect(health).toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.credentials).toBe('omit');
  });

  it('falls back to synthetic fixtures when MOCK_MODE is enabled without calling fetch', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const onFallback = vi.fn();
    const client = createApiClient({ mockMode: true, fetchImpl: fetchMock, onFallback });

    const services = await client.listServices();
    expect(services).toEqual(PUBLIC_ROUTE_FIXTURES.services);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onFallback).toHaveBeenCalledWith('/services');
  });

  it('falls back automatically on network failure or 5xx responses', async () => {
    const failingFetch = vi.fn<typeof fetch>(async () => {
      throw new Error('Network unreachable');
    });
    const onFallback = vi.fn();

    const client = createApiClient({ fetchImpl: failingFetch, onFallback });
    const services = await client.listServices({ type: 'shelter' });

    expect(services).toEqual(PUBLIC_ROUTE_FIXTURES.services);
    expect(onFallback).toHaveBeenCalledTimes(1);

    const serverErrorFetch = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'down' } }), {
        status: 503,
      });
    });
    const client503 = createApiClient({ fetchImpl: serverErrorFetch });
    const health = await client503.getHealth();
    expect(health).toEqual(PUBLIC_ROUTE_FIXTURES.health);
  });

  it('surfaces typed ApiClientError on 4xx client errors instead of swallowing them', async () => {
    const badReqFetch = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request' } }),
        { status: 400 },
      );
    });

    const client = createApiClient({ fetchImpl: badReqFetch });
    await expect(client.getHealth()).rejects.toBeInstanceOf(ApiClientError);
  });
});
