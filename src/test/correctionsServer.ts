import { vi } from 'vitest';
import AuthService from '@/services/AuthService';
import type {
  AnswerablePolicy, CorrectionEntry, ContributorAgreement, OwnCorrection, PublicCorrection, TranslationLanguage,
  TranslationStringDetail, TranslationStringRow,
} from '@/types';

/** One request the screens made. */
export interface ServedCall {
  method: string;
  /** The path under the API, with its query. */
  path: string;
  body: unknown;
  authorized: boolean;
}

/** A coded refusal, in the server's error shape. */
export const refusal = (status: number, code: string, params: Record<string, unknown> = {}, error = `Refused: ${code}`) =>
  ({ status, body: { success: false, code, error, params } });

type Reply = { status?: number; body: unknown };
type Handler = (call: ServedCall) => Reply | undefined;

/**
 * A stand-in for the translation routes, as tickets 02 and 03 record them. Each test sets the state
 * it needs; `override` answers one route its own way. Every request is recorded in `calls`.
 */
export function serveCorrections() {
  const state = {
    languages: [{ language: 'en', source: true, draft: false, reviewedShare: 1 }] as TranslationLanguage[],
    rows: [] as TranslationStringRow[],
    /** Pending corrections per `namespace:key`. */
    corrections: new Map<string, PublicCorrection[]>(),
    /** Accepted text waiting for the next release, per `namespace:key`. */
    accepted: new Map<string, CorrectionEntry>(),
    mine: [] as OwnCorrection[],
    policy: null as AnswerablePolicy | null,
    agreement: { body: '# Agreement\n\nSee the [license](LICENSE).', version: 2, bodyHash: 'hash-2', acceptance: null } as ContributorAgreement,
  };
  const calls: ServedCall[] = [];
  const overrides: Handler[] = [];

  // The server's own gates, in its order: session, Privacy Policy, agreement on a send.
  const gates: Handler = ({ method, path, authorized }) => {
    const pathname = new URL(path, 'http://api.invalid').pathname;
    const isProtected = pathname.startsWith('/translations/') && (method !== 'GET' || pathname === '/translations/corrections/mine');
    if (!isProtected) return undefined;
    if (!authorized) return { status: 401, body: { success: false, error: 'Not authorized' } };
    if (state.policy && !state.policy.accepted) return refusal(403, 'PRIVACY_REQUIRED');
    const agreed = state.agreement.acceptance?.version === state.agreement.version;
    if (method === 'POST' && pathname === '/translations/corrections' && !agreed) {
      return refusal(403, 'AGREEMENT_REQUIRED', { version: state.agreement.version });
    }
    return undefined;
  };

  const defaults: Handler = ({ method, path, body }) => {
    const url = new URL(path, 'http://api.invalid');
    const parts = url.pathname.split('/').filter(Boolean);
    if (method === 'GET' && url.pathname === '/policies') return { body: { uploadGate: null, tagNotice: null, privacyPolicy: state.policy } };
    if (method === 'POST' && url.pathname === '/policies/privacy-policy/accept') {
      if (state.policy) state.policy = { ...state.policy, accepted: true };
      return { body: { success: true } };
    }
    if (parts[0] !== 'translations') return undefined;
    const route = parts.slice(1);
    if (method === 'GET' && route[0] === 'languages') return { body: { release: '3.9.0', uploadedAt: null, data: state.languages } };
    if (method === 'GET' && route[0] === 'agreement') return { body: { data: state.agreement } };
    if (method === 'POST' && route.join('/') === 'agreement/accept') {
      state.agreement = { ...state.agreement, acceptance: { version: state.agreement.version, acceptedAt: '2026-12-05T00:00:00.000Z' } };
      return { body: { data: state.agreement } };
    }
    if (method === 'GET' && route.join('/') === 'corrections/mine') return { body: { count: state.mine.length, data: state.mine } };
    if (method === 'POST' && route[0] === 'corrections' && route.length === 1) {
      const draft = body as { namespace: string; key: string; text?: string; forms?: Record<string, string> };
      const id = `sent-${calls.length}`;
      const proposed = draft.forms ? { forms: draft.forms } : { text: draft.text ?? '' };
      const key = `${draft.namespace}:${draft.key}`;
      state.corrections.set(key, [...(state.corrections.get(key) ?? []), {
        id, proposed, votes: 0, mine: true, voted: false, olderEnglish: false, writtenAgainst: null, createdAt: '2026-12-05T00:00:00.000Z',
      }]);
      return { status: 201, body: { data: { id, status: 'pending' } } };
    }
    if (method === 'POST' && route[0] === 'corrections' && route[2] === 'withdraw') {
      for (const [key, list] of state.corrections) state.corrections.set(key, list.filter((item) => item.id !== route[1]));
      state.mine = state.mine.filter((item) => item.id !== route[1]);
      return { body: { data: { id: route[1], status: 'withdrawn' } } };
    }
    if (method === 'PUT' && route[0] === 'corrections' && route[2] === 'vote') {
      const voted = (body as { voted: boolean }).voted;
      for (const list of state.corrections.values()) {
        const found = list.find((item) => item.id === route[1]);
        if (!found) continue;
        if (found.voted !== voted) found.votes += voted ? 1 : -1;
        found.voted = voted;
        return { body: { data: { id: found.id, votes: found.votes, voted } } };
      }
      return refusal(404, 'CORRECTION_NOT_FOUND');
    }
    if (method === 'GET' && route[1] === 'strings' && route.length === 2) {
      const q = url.searchParams.get('q')?.toLowerCase();
      const pending = url.searchParams.get('pending') === 'true';
      const wanted = url.searchParams.get('state');
      const rows = state.rows
        .map((row) => ({ ...row, pending: state.corrections.get(`${row.namespace}:${row.key}`)?.length ?? row.pending }))
        .filter((row) => (!pending || row.pending > 0) && (!wanted || row.state === wanted)
          && (!q || JSON.stringify([row.english, row.current, row.key]).toLowerCase().includes(q)));
      return { body: { total: rows.length, data: rows } };
    }
    if (method === 'GET' && route[1] === 'strings' && route.length === 4) {
      const row = state.rows.find((item) => item.namespace === route[2] && item.key === route[3]);
      if (!row) return refusal(404, 'TRANSLATION_STRING_UNKNOWN', { namespace: route[2], key: route[3] });
      const corrections = state.corrections.get(`${row.namespace}:${row.key}`) ?? [];
      const detail: TranslationStringDetail = {
        ...row, pending: corrections.length, terms: [], corrections, accepted: state.accepted.get(`${row.namespace}:${row.key}`) ?? null,
      };
      return { body: { data: detail } };
    }
    return undefined;
  };

  const fetchStub = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const path = url.startsWith(AuthService.API_URL) ? url.slice(AuthService.API_URL.length) : url;
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const call: ServedCall = {
      method: init?.method ?? 'GET',
      path,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      authorized: typeof headers.Authorization === 'string',
    };
    calls.push(call);
    const reply = [gates, ...overrides, defaults].reduce<Reply | undefined>((found, handler) => found ?? handler(call), undefined)
      ?? { status: 404, body: { error: `No route for ${call.method} ${path}` } };
    const response = new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { 'Content-Type': 'application/json' } });
    Object.defineProperty(response, 'url', { value: url });
    return response;
  });
  vi.stubGlobal('fetch', fetchStub);

  return {
    state,
    calls,
    /** Answers matching requests before the stand-in does. */
    override: (handler: Handler) => overrides.unshift(handler),
    /** The recorded calls of one method whose path starts with `prefix`. */
    callsTo: (method: string, prefix: string) => calls.filter((call) => call.method === method && call.path.startsWith(prefix)),
  };
}

/** A plain English row. */
export const englishRow = (key: string, text: string, fields: Partial<TranslationStringRow> = {}): TranslationStringRow => ({
  namespace: 'game', key, english: { text }, current: { text }, state: null, pending: 0, ...fields,
});

/** A pending correction by another person. */
export const otherCorrection = (id: string, text: string, fields: Partial<PublicCorrection> = {}): PublicCorrection => ({
  id, proposed: { text }, votes: 0, mine: false, voted: false, olderEnglish: false, writtenAgainst: null,
  createdAt: '2026-12-04T00:00:00.000Z', ...fields,
});
