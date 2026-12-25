import { afterEach, describe, expect, it, vi } from 'vitest';
import AuthService from './AuthService';
import HostedAiAdminService from './HostedAiAdminService';

afterEach(() => { vi.unstubAllGlobals(); });

describe('fetchUsageReport', () => {
  it('reads the report for the range asked', async () => {
    const fetchMock = vi.fn(async (url: string) => (url === `${AuthService.API_URL}/hosted-ai/admin/usage-report?days=30`
      ? new Response(JSON.stringify({ success: true, data: { since: '2026-01-01T00:00:00.000Z' } }))
      : new Response('{}', { status: 404 })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(HostedAiAdminService.fetchUsageReport(30)).resolves.toEqual({ since: '2026-01-01T00:00:00.000Z' });
  });

  it('rejects a refused read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"refused"}', { status: 403 })));

    await expect(HostedAiAdminService.fetchUsageReport(30)).rejects.toThrow('refused');
  });
});
