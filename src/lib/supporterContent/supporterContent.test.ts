import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  OFFLINE_WINDOW_MS, REFRESH_AFTER_MS, REFRESH_MIN_GAP_MS, RETRY_REFUSED_MS, SupporterContentError, createSupporterContent,
  type SupporterItemRef, type SupporterSession,
} from './supporterContent';
import { createSupporterCache } from './cache';
import { DOWNLOAD_RETRY_DELAY_MS } from '@/lib/downloadRetry';
import { NewerContentError, READABLE_FORMATS } from '@/lib/contentFormat';
import { watchClientVersion } from '@/lib/clientIdentity';
import { formatSupporterDate } from '@/lib/supporterEndDate';
import { seedSampleTierNames } from '@/test/tierNames';

const API = 'https://api.test/api';
const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 9, 28);

const layer = (seed: number) => ({ dataUrl: 'data:image/png;base64,AAAA', seed, version: 1, sourceWidth: 3, sourceHeight: 5 });
const contentFor = (id: string, revision: number) => ({ name: `${id} r${revision}`, layers: [layer(revision)] });

/** The server as the module sees it: an entitlement answer, the gated route, and a switch to take it offline. */
class FakeServer {
  qualifies = true;
  listed: SupporterItemRef[] = [];
  expired: SupporterItemRef[] = [];
  offline = false;
  entitlementStatus = 200;
  /** The `code` of an entitlement refusal, as the server's Privacy Policy gate sends it. */
  entitlementCode: string | null = null;
  gatedStatus = 200;
  /** The tier the entitlement reply names; omitted when null, as an older server does. */
  tier: string | null = null;
  /** A gated-route refusal body for a tier that isn't open yet. */
  tierRefusal: { requiredTier: string; opensAt: string | null } | null = null;
  revisions = new Map<string, number>();
  /** Content the gated route serves in place of `contentFor`, per id. */
  contents = new Map<string, unknown>();
  /** The body of a 426 the gated route answers with, as the server's format check sends it. */
  updateRefusal: { feature: string; minVersion: string } | null = null;
  /** The kind the gated route serves per id; `mascot` when unset. */
  kinds = new Map<string, string>();
  requests: { url: string; authorization: string | undefined }[] = [];

  list(...items: [id: string, revision: number][]) {
    this.listed = items.map(([id, revision]) => ({ id, kind: 'mascot', revision }));
    items.forEach(([id, revision]) => this.revisions.set(id, revision));
  }

  fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    this.requests.push({ url, authorization: (init?.headers as Record<string, string> | undefined)?.Authorization });
    if (this.offline) throw new TypeError('Failed to fetch');
    if (url === `${API}/supporter-content/entitlement`) {
      if (this.entitlementStatus !== 200) {
        return Response.json({ success: false, ...(this.entitlementCode ? { code: this.entitlementCode } : {}) }, { status: this.entitlementStatus });
      }
      return Response.json(
        { success: true, data: { qualifies: this.qualifies, ...(this.tier ? { tier: this.tier } : {}), items: this.qualifies ? this.listed : [], expired: this.expired } },
      );
    }
    const gated = /\/worlds\/([^/]+)\/supporter-content$/.exec(url);
    if (gated) {
      const id = decodeURIComponent(gated[1]);
      const revision = this.revisions.get(id) ?? 1;
      if (this.tierRefusal) {
        return Response.json({ success: false, error: 'open to supporter_top now', ...this.tierRefusal }, { status: 403 });
      }
      if (this.updateRefusal) {
        return Response.json({ success: false, code: 'CLIENT_UPDATE_REQUIRED', ...this.updateRefusal }, { status: 426 });
      }
      if (this.gatedStatus !== 200) return Response.json({ success: false }, { status: this.gatedStatus });
      return Response.json({ success: true, data: { id, kind: this.kinds.get(id) ?? 'mascot', revision, contentData: this.contents.get(id) ?? contentFor(id, revision) } });
    }
    return Response.json({ success: false }, { status: 404 });
  });

  entitlementCalls = () => this.requests.filter((r) => r.url.endsWith('/entitlement')).length;
}

let server: FakeServer;
let now: number;
let session: SupporterSession | null;

const ALICE: SupporterSession = { accountId: 'acct-a', token: 'token-a' };
const BOB: SupporterSession = { accountId: 'acct-b', token: 'token-b' };

/** One app start: a fresh module over the same browser storage. */
const startApp = () => createSupporterContent({ fetch: server.fetch, now: () => now, session: () => session, apiBase: API });

/** Start the app and run its start check. */
const startAndCheck = async () => {
  const module = startApp();
  await module.check();
  return module;
};

/** What the browser profile holds, whatever the module would hand out. */
const storedKeys = async () => (await createSupporterCache().readItems()).map((item) => item.key).sort();

const installedIds = (module: ReturnType<typeof startApp>) => module.getSnapshot().installed.map((item) => `${item.id}@${item.revision}`);

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  server = new FakeServer();
  now = START;
  session = ALICE;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the start check', () => {
  it('reports a qualifying account and installs nothing on its own', async () => {
    server.list(['excl', 1]);
    const app = await startAndCheck();

    expect(app.getSnapshot()).toMatchObject({ status: 'ready', qualifies: true, installed: [] });
    expect(app.getSnapshot().entitled).toEqual([{ id: 'excl', kind: 'mascot', revision: 1 }]);
    expect(await app.readItem('excl')).toBeNull();
    expect(server.requests.some((r) => r.url.includes('/worlds/'))).toBe(false);
    expect(server.requests[0].authorization).toBe('Bearer token-a');
  });

  it('removes an installed item that a good check no longer lists', async () => {
    server.list(['excl', 1], ['other', 1]);
    const first = await startAndCheck();
    await first.install('excl');
    await first.install('other');

    server.list(['other', 1]);
    const next = await startAndCheck();

    expect(installedIds(next)).toEqual(['other@1']);
    expect(await next.readItem('excl')).toBeNull();
    expect(await storedKeys()).toEqual(['other@1']);
  });

  it('keeps an installed Mascot whose listing a good check lists as expired', async () => {
    server.list(['excl', 1], ['gone', 1]);
    const first = await startAndCheck();
    await first.install('excl');
    await first.install('gone');

    server.list();
    server.expired = [{ id: 'excl', kind: 'mascot', revision: 1 }];
    const next = await startAndCheck();

    expect(installedIds(next)).toEqual(['excl@1']);
    expect(await storedKeys()).toEqual(['excl@1']);
  });

  it('removes an installed item of another kind whose listing is expired', async () => {
    server.list(['world', 1]);
    server.kinds.set('world', 'world');
    const first = await startAndCheck();
    await first.install('world');
    expect(installedIds(first)).toEqual(['world@1']);

    server.list();
    server.expired = [{ id: 'world', kind: 'world', revision: 1 }];
    const next = await startAndCheck();

    expect(installedIds(next)).toEqual([]);
  });

  it('removes everything when the pledge ended', async () => {
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');

    server.qualifies = false;
    const next = await startAndCheck();

    expect(next.getSnapshot()).toMatchObject({ qualifies: false, entitled: [], installed: [] });
    expect(await next.readItem('excl')).toBeNull();
  });

  it('replaces the installed copy when a good check lists a new revision', async () => {
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');

    server.list(['excl', 2]);
    const next = await startAndCheck();

    expect(installedIds(next)).toEqual(['excl@2']);
    expect(await next.readItem('excl')).toEqual(contentFor('excl', 2));
    expect(await storedKeys()).toEqual(['excl@2']);
  });

  it('keeps the old revision when fetching the new one fails, and updates at a later check', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');

    server.list(['excl', 2]);
    server.gatedStatus = 503;
    const failed = await startAndCheck();
    expect(installedIds(failed)).toEqual(['excl@1']);
    expect(await failed.readItem('excl')).toEqual(contentFor('excl', 1));

    server.gatedStatus = 200;
    expect(installedIds(await startAndCheck())).toEqual(['excl@2']);
  });

  it('notifies subscribers with a new snapshot', async () => {
    server.list(['excl', 1]);
    const app = startApp();
    const seen: string[] = [];
    app.subscribe(() => seen.push(app.getSnapshot().status));
    const before = app.getSnapshot();

    await app.check();

    expect(seen).toContain('checking');
    expect(seen.at(-1)).toBe('ready');
    expect(app.getSnapshot()).not.toBe(before);
  });
});

describe('fetching a world', () => {
  it('returns the scrambled content, its revision and the account, and caches nothing', async () => {
    server.list(['sw', 3]);
    const app = await startAndCheck();

    const download = await app.fetchWorld('sw');

    expect(download).toEqual({ accountId: 'acct-a', revision: 3, contentData: contentFor('sw', 3) });
    expect(app.getSnapshot().installed).toEqual([]);
    expect(await storedKeys()).toEqual([]);
    expect(server.requests.at(-1)?.authorization).toBe('Bearer token-a');
  });

  it('refuses a listing the account is not entitled to, without asking the gated route', async () => {
    server.list(['other', 1]);
    const app = await startAndCheck();

    await expect(app.fetchWorld('sw')).rejects.toMatchObject({ reason: 'not-entitled' });
    expect(server.requests.some((r) => r.url.includes('/worlds/'))).toBe(false);
  });

  it('refuses when signed out', async () => {
    session = null;
    const app = await startAndCheck();

    await expect(app.fetchWorld('sw')).rejects.toMatchObject({ reason: 'signed-out' });
  });

  it('fails when the gated route answers with an error', async () => {
    server.list(['sw', 1]);
    const app = await startAndCheck();
    server.gatedStatus = 500;

    await expect(app.fetchWorld('sw')).rejects.toThrow('status 500');
  });

  it('reports a tier that is not open yet by display name and date, never the route\'s raw error', async () => {
    seedSampleTierNames();
    server.list(['sw', 1]);
    const app = await startAndCheck();
    server.tierRefusal = { requiredTier: 'supporter_top', opensAt: '2026-11-20T12:00:00.000Z' };

    const failure = await app.fetchWorld('sw').catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(SupporterContentError);
    expect(failure).toMatchObject({ reason: 'tier-not-open' });
    const message = (failure as Error).message;
    expect(message).toContain('Supporter++');
    expect(message).toContain(formatSupporterDate(new Date('2026-11-20T12:00:00.000Z')));
    expect(message).not.toContain('supporter_top');
  });

  it('says the tier is not scheduled when the account\'s own tier never opens', async () => {
    seedSampleTierNames();
    server.list(['sw', 1]);
    const app = await startAndCheck();
    server.tierRefusal = { requiredTier: 'supporter_plus', opensAt: null };

    await expect(app.fetchWorld('sw')).rejects.toThrow(/^This listing is open to the Supporter\+ tier now\. Your tier isn't scheduled yet\.$/);
  });
});

describe('the account tier', () => {
  it('comes from the entitlement reply and stays null when the reply names none or a tier this build does not know', async () => {
    server.list(['sw', 1]);
    server.tier = 'supporter_plus';
    expect((await startAndCheck()).getSnapshot().tier).toBe('supporter_plus');

    server.tier = 'supporter_mega';
    expect((await startAndCheck()).getSnapshot().tier).toBeNull();

    server.tier = null;
    expect((await startAndCheck()).getSnapshot().tier).toBeNull();
  });

  it('is null for an account that does not qualify', async () => {
    server.qualifies = false;
    server.tier = 'supporter';

    expect((await startAndCheck()).getSnapshot().tier).toBeNull();
  });
});

describe('request time limits', () => {
  /** A fetch that never answers the routes matching `route` while `hang` is on; it rejects only when aborted. */
  const stalling = (route: RegExp) => {
    const state = { hang: false, started: 0, aborted: 0 };
    const fetchImpl = ((input: RequestInfo | URL, init?: RequestInit) => {
      if (!state.hang || !route.test(String(input))) return server.fetch(input, init);
      state.started += 1;
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          state.aborted += 1;
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    }) as typeof fetch;
    return { state, fetchImpl };
  };

  const appWith = (fetchImpl: typeof fetch) =>
    createSupporterContent({ fetch: fetchImpl, now: () => now, session: () => session, apiBase: API });

  const untilStarted = async (state: { started: number }) => {
    for (let spins = 0; !state.started; spins += 1) {
      if (spins > 1000) throw new Error('The stalled request never started');
      await new Promise((resolve) => setImmediate(resolve));
    }
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ends a check with no answer as a failed check that keeps the cache inside the 7-day window', async () => {
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');
    const { state, fetchImpl } = stalling(/\/entitlement$/);
    state.hang = true;
    const app = appWith(fetchImpl);

    now = START + DAY;
    const checking = app.check();
    await untilStarted(state);
    expect(app.getSnapshot().status).toBe('checking');
    await vi.advanceTimersByTimeAsync(14_999);
    expect(app.getSnapshot().status).toBe('checking');
    await vi.advanceTimersByTimeAsync(1);
    await checking;

    expect(app.getSnapshot()).toMatchObject({ status: 'ready', qualifies: true });
    expect(installedIds(app)).toEqual(['excl@1']);
    expect(state.aborted).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('removes the cache when a check with no answer comes after the window', async () => {
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');
    const { state, fetchImpl } = stalling(/\/entitlement$/);
    state.hang = true;
    const app = appWith(fetchImpl);

    now = START + OFFLINE_WINDOW_MS;
    const checking = app.check();
    await untilStarted(state);
    await vi.advanceTimersByTimeAsync(15_000);
    await checking;

    expect(app.getSnapshot()).toMatchObject({ status: 'ready', qualifies: false, installed: [] });
    expect(await storedKeys()).toEqual([]);
  });

  it('fails an install with no answer and runs the next install', async () => {
    server.list(['one', 1], ['two', 1]);
    const { state, fetchImpl } = stalling(/\/worlds\/one\/supporter-content$/);
    const app = appWith(fetchImpl);
    await app.check();

    state.hang = true;
    const stuck = app.install('one');
    const rejected = expect(stuck).rejects.toThrow('timed out');
    const next = app.install('two');
    await untilStarted(state);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(state.aborted).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(state.aborted).toBe(1);
    await vi.advanceTimersByTimeAsync(DOWNLOAD_RETRY_DELAY_MS + 60_000);
    await rejected;
    await next;

    expect(state.aborted).toBe(2);
    expect(installedIds(app)).toEqual(['two@1']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('finishes a slow download that keeps sending bytes past the time limit', async () => {
    server.list(['big', 1]);
    const payload = new TextEncoder().encode(JSON.stringify({
      success: true, data: { id: 'big', kind: 'world', revision: 1, contentData: contentFor('big', 1) },
    }));
    const app = appWith(((input: RequestInfo | URL, init?: RequestInit) => {
      if (!/\/worlds\/big\/supporter-content$/.test(String(input))) return server.fetch(input, init);
      let sent = 0;
      // One byte every 10 seconds: far past 60 seconds in total, never 60 seconds idle.
      const body = new ReadableStream<Uint8Array>({
        pull: (controller) => new Promise<void>((resolve) => setTimeout(() => {
          if (sent < payload.length) controller.enqueue(payload.slice(sent, ++sent));
          else controller.close();
          resolve();
        }, 10_000)),
      });
      return Promise.resolve(new Response(body, { status: 200 }));
    }) as typeof fetch);
    await app.check();

    const installing = app.install('big');
    await vi.advanceTimersByTimeAsync((payload.length + 1) * 10_000);
    await installing;

    expect(installedIds(app)).toEqual(['big@1']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ['install', async (app: ReturnType<typeof appWith>) => { await app.install('excl'); return installedIds(app); }, ['excl@1']],
    ['fetchWorld', (app: ReturnType<typeof appWith>) => app.fetchWorld('excl'), { contentData: contentFor('excl', 1), revision: 1, accountId: 'acct-a' }],
  ])('%s succeeds on the retry after the connection breaks', async (_name, download, result) => {
    server.list(['excl', 1]);
    const state = { started: 0 };
    const app = appWith((async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!/\/supporter-content$/.test(String(input))) return server.fetch(input, init);
      state.started += 1;
      if (state.started === 1) throw new TypeError('Failed to fetch');
      return server.fetch(input, init);
    }) as typeof fetch);
    await app.check();

    const downloading = download(app);
    await untilStarted(state);
    await vi.advanceTimersByTimeAsync(DOWNLOAD_RETRY_DELAY_MS);

    expect(await downloading).toEqual(result);
    expect(state.started).toBe(2);
  });

  it('ends a download whose body stops arriving partway', async () => {
    server.list(['big', 1]);
    let aborted = 0;
    const app = appWith(((input: RequestInfo | URL, init?: RequestInit) => {
      if (!/\/worlds\/big\/supporter-content$/.test(String(input))) return server.fetch(input, init);
      const body = new ReadableStream<Uint8Array>({
        start: (controller) => {
          controller.enqueue(new TextEncoder().encode('{"success":'));
          init?.signal?.addEventListener('abort', () => {
            aborted += 1;
            controller.error(new DOMException('Aborted', 'AbortError'));
          });
        },
      });
      return Promise.resolve(new Response(body, { status: 200 }));
    }) as typeof fetch);
    await app.check();

    const rejected = expect(app.install('big')).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(59_999);
    expect(aborted).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(aborted).toBe(1);
    await vi.advanceTimersByTimeAsync(DOWNLOAD_RETRY_DELAY_MS + 60_000);
    await rejected;

    expect(aborted).toBe(2);
    expect(installedIds(app)).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends a stalled update download and keeps the installed copy', async () => {
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');
    server.list(['excl', 2]);
    const { state, fetchImpl } = stalling(/\/worlds\/excl\/supporter-content$/);
    state.hang = true;
    const app = appWith(fetchImpl);

    const checking = app.check();
    await untilStarted(state);
    await vi.advanceTimersByTimeAsync(60_000);
    await checking;

    // A background update waits for a later check; it has no retry to hold the queue with.
    expect(state.started).toBe(1);
    expect(app.getSnapshot().status).toBe('ready');
    expect(installedIds(app)).toEqual(['excl@1']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('honors a time limit passed in deps', async () => {
    server.list(['excl', 1]);
    const { state, fetchImpl } = stalling(/\/entitlement$/);
    state.hang = true;
    const app = createSupporterContent({
      fetch: fetchImpl, now: () => now, session: () => session, apiBase: API, timeoutMs: { check: 500 },
    });

    const checking = app.check();
    await untilStarted(state);
    await vi.advanceTimersByTimeAsync(500);
    await checking;

    expect(app.getSnapshot().status).toBe('ready');
    expect(state.aborted).toBe(1);
  });

  it('ends a request whose fetch ignores the abort signal', async () => {
    const state = { started: 0 };
    const app = appWith((() => {
      state.started += 1;
      return new Promise<Response>(() => {});
    }) as typeof fetch);

    const checking = app.check();
    await untilStarted(state);
    await vi.advanceTimersByTimeAsync(15_000);
    await checking;

    expect(app.getSnapshot().status).toBe('ready');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('leaves no timer behind after requests that settle', async () => {
    server.list(['excl', 1]);
    const app = await startAndCheck();
    await app.install('excl');
    server.entitlementStatus = 500;
    await app.check();
    server.offline = true;
    await app.check();

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('failed checks', () => {
  const installThenFail = async (fail: () => void) => {
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');
    fail();
  };

  it.each([
    ['the server is unreachable', () => { server.offline = true; }],
    ['the route answers an error', () => { server.entitlementStatus = 500; }],
  ])('keep the cache until 7 days after the last good check when %s, then remove it', async (_case, fail) => {
    await installThenFail(fail);

    now = START + OFFLINE_WINDOW_MS - 1;
    const inside = await startAndCheck();
    expect(inside.getSnapshot()).toMatchObject({ qualifies: true });
    expect(installedIds(inside)).toEqual(['excl@1']);
    expect(await inside.readItem('excl')).toEqual(contentFor('excl', 1));

    now = START + OFFLINE_WINDOW_MS;
    const after = await startAndCheck();
    expect(after.getSnapshot()).toMatchObject({ qualifies: false, installed: [] });
    expect(await after.readItem('excl')).toBeNull();

    expect(await storedKeys()).toEqual([]);
  });

  it('stop handing out the cache in an app left running past the window', async () => {
    server.list(['excl', 1]);
    const app = await startAndCheck();
    await app.install('excl');

    now = START + OFFLINE_WINDOW_MS - 1;
    expect(await app.readItem('excl')).toEqual(contentFor('excl', 1));
    now = START + OFFLINE_WINDOW_MS;
    expect(await app.readItem('excl')).toBeNull();
  });

  it('measure the window from the last good check, not the install', async () => {
    await installThenFail(() => {});
    now = START + 5 * DAY;
    await startAndCheck();

    server.offline = true;
    now = START + 5 * DAY + OFFLINE_WINDOW_MS - 1;
    expect(installedIds(await startAndCheck())).toEqual(['excl@1']);
  });
});

describe('signed out', () => {
  it('fetches nothing and keeps an existing cache for 7 days after the last good check', async () => {
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');
    const requests = server.requests.length;

    session = null;
    now = START + 6 * DAY;
    const inside = await startAndCheck();
    expect(server.requests.length).toBe(requests);
    expect(installedIds(inside)).toEqual(['excl@1']);
    expect(await inside.readItem('excl')).toEqual(contentFor('excl', 1));

    now = START + OFFLINE_WINDOW_MS;
    const after = await startAndCheck();
    expect(server.requests.length).toBe(requests);
    expect(installedIds(after)).toEqual([]);
    expect(await storedKeys()).toEqual([]);
  });

  it('installs nothing without a session', async () => {
    session = null;
    const app = await startAndCheck();

    expect(server.fetch).not.toHaveBeenCalled();
    expect(app.getSnapshot()).toMatchObject({ status: 'ready', qualifies: false, entitled: [], installed: [] });
    await expect(app.install('excl')).rejects.toMatchObject({ reason: 'signed-out' });
  });
});

describe('another account', () => {
  it('never hands out items installed for another account, and its good check deletes them', async () => {
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');

    session = BOB;
    server.offline = true;
    const offline = await startAndCheck();
    expect(offline.getSnapshot()).toMatchObject({ qualifies: false, installed: [] });
    expect(await offline.readItem('excl')).toBeNull();

    server.offline = false;
    const checked = await startAndCheck();
    expect(checked.getSnapshot()).toMatchObject({ qualifies: true, installed: [] });

    expect(await storedKeys()).toEqual([]);
  });

  it('hides another account\'s items from a running app the moment that account signs in', async () => {
    server.list(['excl', 1]);
    const app = await startAndCheck();
    await app.install('excl');

    session = BOB;
    expect(await app.readItem('excl')).toBeNull();
  });
});

describe('refresh', () => {
  it('grants a pledge made after a failed start check', async () => {
    server.offline = true;
    const app = await startAndCheck();
    expect(app.getSnapshot().qualifies).toBe(false);

    server.offline = false;
    server.list(['excl', 1]);
    now += REFRESH_MIN_GAP_MS;
    await app.refresh();

    expect(app.getSnapshot()).toMatchObject({ qualifies: true, entitled: [{ id: 'excl', revision: 1 }] });
  });

  it('checks again once a good check is older than the refresh age', async () => {
    server.qualifies = false;
    const app = await startAndCheck();
    server.qualifies = true;
    server.list(['excl', 1]);

    now += REFRESH_AFTER_MS - 1;
    await app.refresh();
    expect(server.entitlementCalls()).toBe(1);

    now += 2;
    await app.refresh();
    expect(server.entitlementCalls()).toBe(2);
    expect(app.getSnapshot().qualifies).toBe(true);
  });

  it('waits the minimum gap after any try', async () => {
    server.offline = true;
    const app = await startAndCheck();
    now += REFRESH_MIN_GAP_MS - 1;

    await app.refresh();

    expect(server.entitlementCalls()).toBe(1);
  });

  it('with failedOnly, skips an old good check and retries a failed one', async () => {
    server.list(['excl', 1]);
    const app = await startAndCheck();
    now += REFRESH_AFTER_MS + 1;
    await app.refresh({ failedOnly: true });
    expect(server.entitlementCalls()).toBe(1);

    server.offline = true;
    await app.check();
    server.offline = false;
    now += REFRESH_MIN_GAP_MS;
    await app.refresh({ failedOnly: true });
    expect(server.entitlementCalls()).toBe(3);
  });

  describe('after the server refuses the session', () => {
    const MINUTE = 60 * 1000;
    /** The retry timer's calls: one `failedOnly` refresh a minute. */
    const retryFor = async (app: ReturnType<typeof startApp>, minutes: number) => {
      for (let i = 0; i < minutes; i += 1) {
        now += MINUTE;
        await app.refresh({ failedOnly: true });
      }
    };

    it.each([
      ['a sign-in it no longer takes', 401, null],
      ['an unaccepted Privacy Policy', 403, 'PRIVACY_REQUIRED'],
    ])('retries %s every RETRY_REFUSED_MS, not every minute', async (_, status, code) => {
      server.entitlementStatus = status;
      server.entitlementCode = code;
      const app = await startAndCheck();

      await retryFor(app, RETRY_REFUSED_MS / MINUTE - 1);
      expect(server.entitlementCalls()).toBe(1);

      await retryFor(app, 1);
      expect(server.entitlementCalls()).toBe(2);

      await retryFor(app, RETRY_REFUSED_MS / MINUTE - 1);
      expect(server.entitlementCalls()).toBe(2);
    });

    it('recovers by itself when the refusal was a server fault', async () => {
      server.list(['excl', 1]);
      server.entitlementStatus = 401;
      const app = await startAndCheck();

      server.entitlementStatus = 200;
      await retryFor(app, RETRY_REFUSED_MS / MINUTE);

      expect(app.getSnapshot().qualifies).toBe(true);
    });

    it('sends a new token for the same account on the next retry', async () => {
      server.list(['excl', 1]);
      server.entitlementStatus = 401;
      const app = await startAndCheck();

      session = { ...ALICE, token: 'token-a2' };
      server.entitlementStatus = 200;
      await retryFor(app, 1);

      expect(server.requests.at(-1)?.authorization).toBe('Bearer token-a2');
      expect(app.getSnapshot().qualifies).toBe(true);
    });

    it('asks again when the player returns to the app', async () => {
      server.list(['excl', 1]);
      server.entitlementStatus = 403;
      server.entitlementCode = 'PRIVACY_REQUIRED';
      const app = await startAndCheck();

      server.entitlementStatus = 200;
      now += REFRESH_MIN_GAP_MS;
      await app.refresh();

      expect(app.getSnapshot().qualifies).toBe(true);
    });

    it('goes back to a retry a minute once a later check fails without a refusal', async () => {
      server.entitlementStatus = 401;
      const app = await startAndCheck();
      server.offline = true;
      await app.check();

      await retryFor(app, 3);

      expect(server.entitlementCalls()).toBe(5);
    });
  });

  it.each([403, 404, 426, 429, 500, 503])('with failedOnly, retries an uncoded %i every minute', async (status) => {
    server.entitlementStatus = status;
    const app = await startAndCheck();

    for (let i = 0; i < 3; i += 1) {
      now += 60 * 1000;
      await app.refresh({ failedOnly: true });
    }

    expect(server.entitlementCalls()).toBe(4);
  });

  it('does nothing while signed out', async () => {
    session = null;
    const app = await startAndCheck();
    now += REFRESH_AFTER_MS + 1;

    await app.refresh();

    expect(server.entitlementCalls()).toBe(0);
  });
});

describe('install', () => {
  it('downloads one listing from the gated route with the session token', async () => {
    server.list(['excl', 3], ['other', 1]);
    const app = await startAndCheck();

    await app.install('excl');

    expect(installedIds(app)).toEqual(['excl@3']);
    expect(await app.readItem('excl')).toEqual(contentFor('excl', 3));
    const gated = server.requests.filter((r) => r.url.includes('/worlds/'));
    expect(gated).toEqual([{ url: `${API}/worlds/excl/supporter-content`, authorization: 'Bearer token-a' }]);
  });

  it('refuses a listing the last good check did not list', async () => {
    server.list(['excl', 1]);
    const app = await startAndCheck();

    const refusal = app.install('elsewhere');
    await expect(refusal).rejects.toBeInstanceOf(SupporterContentError);
    await expect(refusal).rejects.toMatchObject({ reason: 'not-entitled' });
  });

  it('checks first when no good check has run, then installs', async () => {
    server.list(['excl', 1]);
    const app = startApp();

    await app.install('excl');

    expect(server.entitlementCalls()).toBe(1);
    expect(installedIds(app)).toEqual(['excl@1']);
  });

  it('checks again when the held check predates a pledge, then installs', async () => {
    server.qualifies = false;
    const app = await startAndCheck();
    server.qualifies = true;
    server.list(['excl', 2]);

    await app.install('excl');

    expect(installedIds(app)).toEqual(['excl@2']);
  });

  it('refuses before any good check when the check still does not list it', async () => {
    server.qualifies = false;
    await expect(startApp().install('excl')).rejects.toMatchObject({ reason: 'not-entitled' });
  });

  it('rejects and installs nothing when the download fails', async () => {
    server.list(['excl', 1]);
    const app = await startAndCheck();
    server.gatedStatus = 403;

    await expect(app.install('excl')).rejects.toThrow('403');
    expect(installedIds(app)).toEqual([]);
  });
});

describe('a Mascot in a newer format', () => {
  const NEWER = READABLE_FORMATS.mascot + 1;
  const newerCard = { formamorphKind: 'mascot', format: NEWER, images: [] };
  const refusal = [{ id: 'excl', format: NEWER }];

  /** r1 installed, then a check lists r2 in a newer format. */
  const updateToNewer = async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');
    server.list(['excl', 2]);
    server.contents.set('excl', newerCard);
    return startAndCheck();
  };

  it('is never stored over the cached revision by an update, and is reported', async () => {
    const app = await updateToNewer();

    expect(await app.readItem('excl')).toEqual(contentFor('excl', 1));
    expect(await storedKeys()).toEqual(['excl@1']);
    expect(app.getSnapshot().newerMascots).toEqual(refusal);
  });

  it('refuses a first install, stores nothing, and publishes the refusal', async () => {
    server.list(['excl', 1]);
    server.contents.set('excl', newerCard);
    const app = await startAndCheck();
    const seen: unknown[] = [];
    app.subscribe(() => seen.push(app.getSnapshot().newerMascots));

    await expect(app.install('excl')).rejects.toBeInstanceOf(NewerContentError);

    expect(await storedKeys()).toEqual([]);
    expect(seen.at(-1)).toEqual(refusal);
  });

  it('is installed when a newer app wrote it in a format this app reads', async () => {
    server.list(['excl', 1]);
    server.contents.set('excl', { ...newerCard, format: READABLE_FORMATS.mascot, appVersion: '99.0.0' });
    const app = await startAndCheck();
    await app.install('excl');

    expect(await storedKeys()).toEqual(['excl@1']);
    expect(app.getSnapshot().newerMascots).toEqual([]);
  });

  it('stops being reported once a readable revision is stored', async () => {
    const app = await updateToNewer();
    server.contents.delete('excl');
    await app.install('excl');

    expect(app.getSnapshot().newerMascots).toEqual([]);
  });

  it('is not reported once the check no longer lists it', async () => {
    const app = await updateToNewer();
    server.list();
    await app.check();

    expect(app.getSnapshot().newerMascots).toEqual([]);
  });

  it('is not reported for another account', async () => {
    const app = await updateToNewer();
    session = BOB;
    server.contents.delete('excl');
    await app.check();

    expect(app.getSnapshot().newerMascots).toEqual([]);
  });

  it('is reported when an older build already cached it', async () => {
    await createSupporterCache().replaceItem({ id: 'excl', kind: 'mascot', revision: 2, accountId: ALICE.accountId, content: newerCard });
    server.list(['excl', 2]);
    const app = await startAndCheck();

    expect(app.getSnapshot().newerMascots).toEqual(refusal);
  });

  it('does not gate another kind', async () => {
    server.list(['excl', 1]);
    server.kinds.set('excl', 'entity');
    server.contents.set('excl', newerCard);
    const app = await startAndCheck();
    await app.install('excl');

    expect(await storedKeys()).toEqual(['excl@1']);
    expect(app.getSnapshot().newerMascots).toEqual([]);
  });
});

describe('a 426 from the gated route, behind the app\'s update watch', () => {
  const NEWER = READABLE_FORMATS.mascot + 1;
  const refusal = { feature: 'This mascot card', minVersion: '3.12.0' };
  const recorded = [{ id: 'excl', format: NEWER, minVersion: '3.12.0' }];
  const dialog = vi.fn();

  /** One app start whose requests pass through the watch that raises the Update Required dialog. */
  const startWatched = async () => {
    vi.stubGlobal('window', { fetch: server.fetch });
    watchClientVersion(API, dialog, () => undefined);
    const app = createSupporterContent({ fetch: (...args) => window.fetch(...args), now: () => now, session: () => session, apiBase: API });
    await app.check();
    return app;
  };

  beforeEach(() => {
    dialog.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('records a background Mascot update, keeps the cached revision, and raises no dialog', async () => {
    server.list(['excl', 1]);
    await (await startAndCheck()).install('excl');
    server.list(['excl', 2]);
    server.updateRefusal = refusal;

    const app = await startWatched();

    expect(app.getSnapshot().newerMascots).toEqual(recorded);
    expect(await storedKeys()).toEqual(['excl@1']);
    expect(dialog).not.toHaveBeenCalled();
  });

  it('refuses a first Mascot install with the named release and leaves the dialog to the caller', async () => {
    server.list(['excl', 1]);
    server.updateRefusal = refusal;
    const app = await startWatched();

    await expect(app.install('excl')).rejects.toMatchObject({ name: 'NewerContentError', kind: 'mascot', minVersion: '3.12.0' });

    expect(app.getSnapshot().newerMascots).toEqual(recorded);
    expect(await storedKeys()).toEqual([]);
    expect(dialog).not.toHaveBeenCalled();
  });

  it('drops the refusal once the listing moves past the refused revision', async () => {
    server.list(['excl', 1]);
    server.updateRefusal = refusal;
    const app = await startWatched();
    await expect(app.install('excl')).rejects.toBeInstanceOf(NewerContentError);

    server.list(['excl', 2]);
    await app.check();

    expect(app.getSnapshot().newerMascots).toEqual([]);
  });

  it('still raises the dialog for a Supporter world', async () => {
    server.listed = [{ id: 'world', kind: 'world', revision: 1 }];
    server.updateRefusal = { feature: 'This world', minVersion: '' };
    const app = await startWatched();

    await expect(app.fetchWorld('world')).rejects.toThrow('426');

    expect(dialog).toHaveBeenCalledWith({ feature: 'This world', minVersion: '' });
  });

  it('still raises the dialog for another kind\'s install', async () => {
    server.listed = [{ id: 'excl', kind: 'entity', revision: 1 }];
    server.updateRefusal = { feature: 'This entity', minVersion: '' };
    const app = await startWatched();

    await expect(app.install('excl')).rejects.toThrow('426');

    expect(dialog).toHaveBeenCalledTimes(1);
  });
});
