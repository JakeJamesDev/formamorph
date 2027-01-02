/**
 * Supporter content: what the signed-in account may install, what is installed, and the start check that
 * keeps the two in step.
 *
 * A good check removes what it no longer lists and re-fetches what it lists at a higher revision. Failed
 * checks and signed-out starts keep the cache usable until 7 days after the last good check, then remove it.
 * Items installed for one account are never handed out while another account is signed in.
 */
import { i18n } from '@/i18n/instance';
import { CLIENT_UPDATE_REQUIRED, type ClientRequestInit } from '@/lib/clientIdentity';
import { withDownloadRetry } from '@/lib/downloadRetry';
import { NewerContentError, READABLE_FORMATS, gateContent, lockedFormat } from '@/lib/contentFormat';
import { isSupporterTier, tierNotOpenMessage } from '@/lib/supporterSchedule';
import { PRIVACY_REQUIRED } from '@/services/PolicyService';
import type { SupporterTier } from '@/types';
import { createSupporterCache, itemKey, type CheckRecord, type ItemRecord, type SupporterCache, type SupporterItemRef } from './cache';

export type { SupporterItemRef } from './cache';

export const OFFLINE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** A good check older than this is stale enough to re-run when the player acts or returns to the app. */
export const REFRESH_AFTER_MS = 5 * 60 * 1000;
/** The least time between two refreshes, so focus changes can't flood the server. */
export const REFRESH_MIN_GAP_MS = 30 * 1000;
/** The wait before a `failedOnly` refresh sends a refused token again. A 401 can also be a server fault, so it does retry. */
export const RETRY_REFUSED_MS = 30 * 60 * 1000;

const DEFAULT_TIMEOUT_MS = { check: 15_000, install: 60_000 };

export interface SupporterSession {
  accountId: string;
  token: string;
}

export interface SupporterContentDeps {
  fetch: typeof fetch;
  /** Epoch milliseconds. */
  now: () => number;
  /** The signed-in account, or null when signed out. */
  session: () => SupporterSession | null;
  apiBase: string;
  cache?: SupporterCache;
  /** Idle limits in milliseconds (no answer and no body bytes): the entitlement check, and each content download. */
  timeoutMs?: { check?: number; install?: number };
}

export interface SupporterContentSnapshot {
  /** `idle` until the first check finishes. */
  status: 'idle' | 'checking' | 'ready';
  qualifies: boolean;
  /** The account's tier as the last good check named it; null while unknown or for an account that does not qualify. */
  tier?: SupporterTier | null;
  /** What the account may install, as the last good check listed it. */
  entitled: SupporterItemRef[];
  installed: SupporterItemRef[];
  /** What Supporter Copies may stay, as the last good check and the offline window decide. Null or absent while unknown. */
  copyRule?: SupporterCopyRule | null;
  /** Mascot listings in a format this app cannot read: a refused download, or a newer card already cached. */
  newerMascots?: NewerMascot[];
}

export interface NewerMascot {
  id: string;
  format: number;
  /** The release the server's refusal named, when it named one. */
  minVersion?: string;
}

/**
 * Which stored Supporter Copies stay. `removeAll`: no check inside the offline window backs any copy.
 * Otherwise a copy stays when it is marked for `accountId` and its listing is in `keep` (current and expired
 * listings of a qualifying account, none for one that does not qualify).
 */
export type SupporterCopyRule = { removeAll: true } | { accountId: string; keep: string[] };

export type SupporterContentRefusal = 'signed-out' | 'not-entitled' | 'tier-not-open';

export class SupporterContentError extends Error {
  override name = 'SupporterContentError';
  constructor(readonly reason: SupporterContentRefusal, message: string) {
    super(message);
  }
}

/** A world as the gated route sent it: layers still scrambled. */
export interface SupporterWorldDownload {
  contentData: unknown;
  revision: number;
  /** The account the server marked and scrambled it for. */
  accountId: string;
}

interface Entitlement {
  qualifies: boolean;
  tier: SupporterTier | null;
  items: SupporterItemRef[];
  expired: SupporterItemRef[];
}

const asObject = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

const asItemRef = (value: unknown): SupporterItemRef | null => {
  const item = asObject(value);
  if (!item || typeof item.id !== 'string' || !item.id || typeof item.kind !== 'string' || !Number.isInteger(item.revision)) return null;
  return { id: item.id, kind: item.kind, revision: item.revision as number };
};

/** Whether the server refused the session itself: a sign-in it no longer takes, or an unaccepted Privacy Policy. */
const refusesSession = ({ status, body }: { status: number; body: unknown }): boolean =>
  status === 401 || (status === 403 && asObject(body)?.code === PRIVACY_REQUIRED);

const contentPath = (id: string): string => `/worlds/${encodeURIComponent(id)}/supporter-content`;

const refOf = ({ id, kind, revision }: SupporterItemRef): SupporterItemRef => ({ id, kind, revision });

export function createSupporterContent(deps: SupporterContentDeps) {
  const cache = deps.cache ?? createSupporterCache();
  const listeners = new Set<() => void>();
  let check: CheckRecord | null = null;
  let items: ItemRecord[] = [];
  let loaded: Promise<void> | null = null;
  let status: SupporterContentSnapshot['status'] = 'idle';
  let snapshot: SupporterContentSnapshot = { status, qualifies: false, tier: null, entitled: [], installed: [], copyRule: null };
  /** Whether the stored check was read; a failed read must never look like "no check". */
  let stored = false;
  let queue: Promise<unknown> = Promise.resolve();
  let lastAttemptAt = Number.NEGATIVE_INFINITY;
  let lastAttemptFailed = false;
  /** The token the last check sent, when the server refused it. */
  let refusedToken: string | null = null;
  /** Refused Mascot downloads by listing id, in memory only. Each holds while the listing stays at its revision. */
  const refusals = new Map<string, Omit<NewerMascot, 'id'> & { accountId: string; revision: number }>();

  const withinWindow = (record: CheckRecord | null): record is CheckRecord =>
    !!record && deps.now() < record.checkedAt + OFFLINE_WINDOW_MS;

  /** The last good check, when it may still be used for whoever is (or was last) signed in. */
  const usableCheck = (): CheckRecord | null => {
    if (!withinWindow(check)) return null;
    const session = deps.session();
    return session && session.accountId !== check.accountId ? null : check;
  };

  const usableItems = (): ItemRecord[] => {
    const usable = usableCheck();
    return usable ? items.filter((item) => item.accountId === usable.accountId) : [];
  };

  const copyRule = (): SupporterCopyRule | null => {
    if (!stored) return null;
    if (!withinWindow(check)) return { removeAll: true };
    const usable = usableCheck();
    if (!usable) return null;
    // The lists are empty for an account that does not qualify, so the rule keeps nothing for it.
    return { accountId: usable.accountId, keep: [...usable.entitled, ...usable.expired].map((item) => item.id) };
  };

  const newerMascots = (): NewerMascot[] => {
    const usable = usableCheck();
    if (!usable) return [];
    const found = new Map<string, NewerMascot>();
    for (const item of usableItems()) {
      const format = item.kind === 'mascot' ? lockedFormat('mascot', item.content) : undefined;
      if (format !== undefined) found.set(item.id, { id: item.id, format });
    }
    for (const [id, { accountId, revision, format, minVersion }] of refusals) {
      const stillListed = usable.entitled.some((item) => item.id === id && item.revision <= revision);
      if (accountId === usable.accountId && stillListed) found.set(id, { id, format, ...(minVersion ? { minVersion } : {}) });
    }
    return [...found.values()];
  };

  const publish = () => {
    const usable = usableCheck();
    snapshot = {
      status,
      qualifies: !!usable?.qualifies,
      tier: usable?.qualifies ? usable.tier ?? null : null,
      entitled: usable ? usable.entitled.map(refOf) : [],
      installed: usableItems().map(refOf),
      copyRule: copyRule(),
      newerMascots: newerMascots(),
    };
    listeners.forEach((listener) => listener());
  };

  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  };

  const load = () => {
    loaded ??= Promise.all([cache.readCheck(), cache.readItems()]).then(([storedCheck, storedItems]) => {
      check = storedCheck;
      items = storedItems;
      stored = true;
    }).catch((error: unknown) => {
      loaded = null;
      throw error;
    });
    return loaded;
  };

  const timeouts = {
    check: deps.timeoutMs?.check ?? DEFAULT_TIMEOUT_MS.check,
    install: deps.timeoutMs?.install ?? DEFAULT_TIMEOUT_MS.install,
  };

  /** A response body as text; `onProgress` runs on every chunk that arrives. */
  const readText = async (response: Response, onProgress: () => void): Promise<string> => {
    if (!response.body) return response.text();
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      onProgress();
      text += decoder.decode(value, { stream: true });
    }
  };

  /**
   * GET a gated route as JSON. Aborts the request and rejects when `ms` pass with no answer and no body
   * bytes, so a large download on a slow line finishes while a stalled one ends.
   */
  const getJson = async (session: SupporterSession, path: string, ms: number, options: ClientRequestInit = {}): Promise<{ status: number; ok: boolean; body: unknown }> => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let expire: (error: Error) => void = () => {};
    const expired = new Promise<never>((_, reject) => { expire = reject; });
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        controller.abort();
        expire(new Error(i18n.t(($) => $.game.supporterContent.timedOut)));
      }, ms);
    };
    arm();
    try {
      return await Promise.race([
        (async () => {
          const response = await deps.fetch(`${deps.apiBase}${path}`, {
            ...options,
            headers: { Authorization: `Bearer ${session.token}` },
            signal: controller.signal,
          });
          arm();
          // A refusal's body names the tier and date, so it is read too; an unreadable one is null.
          const text = await readText(response, arm);
          let body: unknown = null;
          try { body = JSON.parse(text); } catch { /* unreadable body */ }
          return { status: response.status, ok: response.ok, body };
        })(),
        expired,
      ]);
    } finally {
      clearTimeout(timer);
    }
  };

  /** GET one listing's content for a download the player started, with one retry on a lost connection. */
  const getContent = (session: SupporterSession, id: string, options?: ClientRequestInit) =>
    withDownloadRetry(async (connectionLost) => {
      try {
        return await getJson(session, contentPath(id), timeouts.install, options);
      } catch (error) {
        // `getJson` rejects only on a stall or a broken connection.
        connectionLost();
        throw error;
      }
    });

  /** The entitlement route's answer, or null when the check failed in any way. */
  const fetchEntitlement = async (session: SupporterSession): Promise<Entitlement | null> => {
    try {
      const response = await getJson(session, '/supporter-content/entitlement', timeouts.check);
      if (refusesSession(response)) refusedToken = session.token;
      if (!response.ok) return null;
      const data = asObject(asObject(response.body)?.data);
      if (!data || typeof data.qualifies !== 'boolean' || !Array.isArray(data.items) || !Array.isArray(data.expired)) return null;
      const listed = data.items.map(asItemRef);
      const formerly = data.expired.map(asItemRef);
      if (listed.some((item) => !item) || formerly.some((item) => !item)) return null;
      return {
        qualifies: data.qualifies,
        tier: data.qualifies && isSupporterTier(data.tier) ? data.tier : null,
        items: data.qualifies ? listed as SupporterItemRef[] : [],
        expired: data.qualifies ? formerly as SupporterItemRef[] : [],
      };
    } catch {
      return null;
    }
  };

  /** Throw the refusal for a download the account's tier may not make yet, or a plain error for any other failure. */
  const failDownload = (response: { status: number; body: unknown }): never => {
    const body = asObject(response.body);
    if (response.status === 403 && isSupporterTier(body?.requiredTier)) {
      const opensAt = typeof body.opensAt === 'string' ? body.opensAt : null;
      throw new SupporterContentError('tier-not-open', tierNotOpenMessage(body.requiredTier, opensAt));
    }
    throw new Error(i18n.t(($) => $.game.supporterContent.downloadFailed, { status: response.status }));
  };

  /** Record a Mascot download this app cannot read, tell the listeners, and throw. */
  const refuseMascot = (id: string, accountId: string, revision: number, format: number, minVersion?: string): never => {
    refusals.set(id, { accountId, revision, format, minVersion });
    publish();
    throw new NewerContentError('mascot', format, minVersion);
  };

  /**
   * Fetch one listing from the gated route and store it in place of any other revision. A Mascot in a newer
   * format is not stored, so the cached revision stays whole. A `background` update has no retry: it holds the
   * queue, and a later check fetches it again.
   */
  const fetchAndStore = async (session: SupporterSession, id: string, { background = false } = {}): Promise<void> => {
    const listed = usableCheck()?.entitled.find((item) => item.id === id);
    const mascot = listed?.kind === 'mascot' ? listed : undefined;
    // A Mascot refusal shows in the Mascot tab, so a background check raises no dialog for it.
    const options = { ownsUpdateRefusal: !!mascot };
    const response = await (background
      ? getJson(session, contentPath(id), timeouts.install, options)
      : getContent(session, id, options));
    const body = asObject(response.body);
    if (mascot && response.status === 426 && body?.code === CLIENT_UPDATE_REQUIRED) {
      // The refusal names no format, only that it is above this app's.
      const minVersion = typeof body.minVersion === 'string' && body.minVersion ? body.minVersion : undefined;
      return refuseMascot(id, session.accountId, mascot.revision, READABLE_FORMATS.mascot + 1, minVersion);
    }
    if (!response.ok) return failDownload(response);
    const data = asObject(body?.data);
    const ref = asItemRef({ id, kind: data?.kind, revision: data?.revision });
    if (!data || !ref || data.contentData === undefined) throw new Error(i18n.t(($) => $.game.supporterContent.noContent));
    if (ref.kind === 'mascot') {
      const verdict = gateContent('mascot', data.contentData);
      if (!verdict.readable) return refuseMascot(id, session.accountId, ref.revision, verdict.format);
    }
    refusals.delete(id);
    const record = { ...ref, accountId: session.accountId, content: data.contentData };
    await cache.replaceItem(record);
    items = [...items.filter((item) => item.id !== id), { ...record, key: itemKey(id, ref.revision) }];
  };

  /** The signed-in session, once a good check lists `id` for it. Checks again first when none does. */
  const entitledSession = async (id: string): Promise<SupporterSession> => {
    await load();
    const session = deps.session();
    if (!session) throw new SupporterContentError('signed-out', i18n.t(($) => $.game.supporterContent.signIn));
    const listedNow = () => {
      const usable = usableCheck();
      return !!usable?.qualifies && usable.entitled.some((item) => item.id === id);
    };
    if (!listedNow()) await runCheck();
    if (!listedNow()) {
      throw new SupporterContentError('not-entitled', i18n.t(($) => $.game.supporterContent.notEntitled));
    }
    return session;
  };

  const applyGoodCheck = async (session: SupporterSession, entitlement: Entitlement) => {
    const listed = new Map(entitlement.items.map((item) => [item.id, item]));
    const formerly = new Set(entitlement.expired.map((item) => item.id));
    // An installed Mascot outlives its listing (R1, R4); other kinds go with it.
    const stays = (item: ItemRecord) => listed.has(item.id) || (item.kind === 'mascot' && formerly.has(item.id));
    const drop = items.filter((item) => item.accountId !== session.accountId || !stays(item));
    await cache.deleteItems(drop.map((item) => item.key));
    items = items.filter((item) => !drop.includes(item));
    const good: CheckRecord = { accountId: session.accountId, checkedAt: deps.now(), qualifies: entitlement.qualifies, tier: entitlement.tier, entitled: entitlement.items, expired: entitlement.expired };
    await cache.writeCheck(good);
    check = good;
    publish();

    const stale = items.filter((item) => (listed.get(item.id)?.revision ?? item.revision) > item.revision);
    for (const item of stale) {
      try {
        await fetchAndStore(session, item.id, { background: true });
      } catch (error) {
        // The installed copy stays until a later check fetches the new revision.
        console.error('Failed to update Supporter content:', error);
      }
    }
  };

  const applyOfflineWindow = async () => {
    if (withinWindow(check)) return;
    if (!check && !items.length) return;
    await cache.clearAll();
    check = null;
    items = [];
  };

  const runCheck = async () => {
    status = 'checking';
    publish();
    lastAttemptAt = deps.now();
    lastAttemptFailed = true;
    refusedToken = null;
    try {
      await load();
      const session = deps.session();
      const entitlement = session ? await fetchEntitlement(session) : null;
      if (session && entitlement) await applyGoodCheck(session, entitlement);
      else await applyOfflineWindow();
      lastAttemptFailed = !!session && !entitlement;
    } catch (error) {
      console.error('The Supporter content check failed:', error);
    } finally {
      status = 'ready';
      publish();
    }
  };

  /** Whether the check the app holds may be out of date: none usable, a failed last try, or an old answer. */
  const needsRefresh = (): boolean => {
    const usable = usableCheck();
    return lastAttemptFailed || !usable || deps.now() - usable.checkedAt > REFRESH_AFTER_MS;
  };

  return {
    /** Run the start check. Never rejects. */
    check: (): Promise<void> => serial(runCheck),

    /**
     * Run the check again when the one held may be out of date, such as after a pledge in another window.
     * With `failedOnly`, only when the last try failed, and a token the server refused waits `RETRY_REFUSED_MS`.
     * Does nothing while signed out or within `REFRESH_MIN_GAP_MS` of the last try. Never rejects.
     */
    refresh: ({ failedOnly = false }: { failedOnly?: boolean } = {}): Promise<void> => serial(async () => {
      await load();
      const session = deps.session();
      const sinceLast = deps.now() - lastAttemptAt;
      if (!session || sinceLast < REFRESH_MIN_GAP_MS) return;
      if (failedOnly ? !lastAttemptFailed : !needsRefresh()) return;
      if (failedOnly && session.token === refusedToken && sinceLast < RETRY_REFUSED_MS) return;
      await runCheck();
    }),

    /**
     * Install one listing the last good check listed. When that check doesn't list it, checks again first.
     *
     * @throws SupporterContentError when signed out or the listing is not entitled; Error when the download fails
     */
    install: (id: string): Promise<void> => serial(async () => {
      const session = await entitledSession(id);
      await fetchAndStore(session, id);
      publish();
    }),

    /**
     * Fetch one world listing from the gated route, still scrambled, without caching it. The caller stores
     * the world, so nothing of it stays in this module's cache.
     *
     * @throws SupporterContentError when signed out or the listing is not entitled; Error when the download fails
     */
    fetchWorld: (id: string): Promise<SupporterWorldDownload> => serial(async () => {
      const session = await entitledSession(id);
      const response = await getContent(session, id);
      if (!response.ok) return failDownload(response);
      const data = asObject(asObject(response.body)?.data);
      if (!data || data.contentData === undefined || !Number.isInteger(data.revision)) {
        throw new Error(i18n.t(($) => $.game.supporterContent.noContent));
      }
      return { contentData: data.contentData, revision: data.revision as number, accountId: session.accountId };
    }),

    /** The installed content of `id` with its layers still scrambled, or null when it is not usable now. */
    readItem: async (id: string): Promise<unknown> => {
      await load();
      return usableItems().find((item) => item.id === id)?.content ?? null;
    },

    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },

    getSnapshot: (): SupporterContentSnapshot => snapshot,
  };
}

export type SupporterContent = ReturnType<typeof createSupporterContent>;
