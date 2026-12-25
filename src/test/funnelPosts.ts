import { vi } from 'vitest';

/** Makes a build that counts, with a `fetch` that accepts every post. */
export function stubFunnel(): void {
  vi.stubEnv('PROD', true);
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
}

/** The funnel step names posted through the stubbed `fetch`, in order. */
export const funnelPosts = (): string[] => vi.mocked(fetch).mock.calls
  .map(([url]) => String(url))
  .filter((url) => url.includes('/funnel/'))
  .map((url) => url.split('/funnel/')[1]);
