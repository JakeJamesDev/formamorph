import { vi } from 'vitest';
import AuthService from '@/services/AuthService';
import type {
  AnswerablePolicy, BlockedPerson, CorrectionAccount, CorrectionEntry, ContributorAgreement, FlaggedPerson, OwnCorrection, PublicCorrection, ReviewCorrection,
  ReviewQueueItem, ReviewerRole, ReviewerRow, TranslationLanguage, TranslationStringDetail, TranslationStringRow,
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
 * A stand-in for the translation routes, as tickets 02 to 04 record them. Each test sets the state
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
    /** The caller's reviewer role. */
    role: { staff: false, languages: [] } as ReviewerRole,
    /** The review queue per language, in the server's order. A decision takes its string out. */
    queue: new Map<string, ReviewQueueItem[]>(),
    reviewers: [] as ReviewerRow[],
    /** Accounts the staff user search finds. */
    accounts: [] as CorrectionAccount[],
    /** Each decision: its language and the queue item it took, for undo. */
    decisions: new Map<string, { language: string; item: ReviewQueueItem; index: number }>(),
    /** Staff's flagged people, as `GET /flags` lists them. */
    flagged: [] as FlaggedPerson[],
    /** Blocked people with no flag; `GET /blocks` lists them after the flagged ones' blocks. */
    blockedOnly: [] as BlockedPerson[],
    /** The caller is blocked: a send, a vote, and an accept of own text are refused. */
    callerBlocked: false,
    /** The caller's credit choice. */
    creditShow: false,
    /** The usernames per language's credits list. */
    credits: new Map<string, string[]>(),
  };
  const calls: ServedCall[] = [];
  const overrides: Handler[] = [];

  // The server's own gates, in its order: session, Privacy Policy, agreement on a send.
  const gates: Handler = ({ method, path, body, authorized }) => {
    const pathname = new URL(path, 'http://api.invalid').pathname;
    const isProtected = pathname === '/users'
      || (pathname.startsWith('/translations/') && (method !== 'GET' || pathname === '/translations/corrections/mine'
        || pathname.startsWith('/translations/reviewers') || pathname.endsWith('/queue')
        || pathname === '/translations/flags' || pathname === '/translations/blocks' || pathname === '/translations/credits/choice'));
    if (!isProtected) return undefined;
    if (!authorized) return { status: 401, body: { success: false, error: 'Not authorized' } };
    if (state.policy && !state.policy.accepted) return refusal(403, 'PRIVACY_REQUIRED');
    const agreed = state.agreement.acceptance?.version === state.agreement.version;
    const send = method === 'POST' && pathname === '/translations/corrections';
    const vote = method === 'PUT' && pathname.endsWith('/vote');
    // The client sends text on an accept only when it is the reviewer's own or edited.
    const accept = pathname.endsWith('/accept') && typeof body === 'object' && body !== null && ('text' in body || 'forms' in body);
    // The server checks the block before the agreement.
    if (state.callerBlocked && (send || vote || accept)) return refusal(403, 'CORRECTION_BLOCKED');
    if (send && !agreed) return refusal(403, 'AGREEMENT_REQUIRED', { version: state.agreement.version });
    if (accept && !agreed) return refusal(403, 'AGREEMENT_REQUIRED', { version: state.agreement.version });
    return undefined;
  };

  const reviews = (language: string) => state.role.staff || state.role.languages.includes(language);
  const staffOnly = { status: 403, body: { success: false, error: 'Staff only' } };

  const review: Handler = ({ method, path, body }) => {
    const url = new URL(path, 'http://api.invalid');
    const parts = url.pathname.split('/').filter(Boolean);
    if (url.pathname === '/users' && method === 'GET') {
      if (!state.role.staff) return staffOnly;
      const term = url.searchParams.get('search')?.toLowerCase() ?? '';
      return { body: { success: true, total: 0, data: state.accounts.filter((item) => item.username.includes(term)) } };
    }
    if (parts[0] !== 'translations') return undefined;
    const route = parts.slice(1);
    if (route[0] === 'reviewers') {
      if (method === 'GET' && route[1] === 'mine') return { body: { data: state.role } };
      if (!state.role.staff) return staffOnly;
      if (method === 'GET' && route.length === 1) return { body: { data: state.reviewers } };
      const [, language, userId] = route;
      if (method === 'PUT') {
        const user = state.accounts.find((item) => item.id === userId);
        if (!user) return refusal(404, 'REVIEWER_ACCOUNT_UNKNOWN', { userId });
        const row = { language, user, grantedBy: { id: 'staff', username: 'staff' }, grantedAt: '2026-12-05T00:00:00.000Z' };
        state.reviewers = [...state.reviewers.filter((item) => !(item.language === language && item.user.id === userId)), row];
        return { body: { data: row } };
      }
      if (method === 'DELETE') {
        const removed = state.reviewers.some((item) => item.language === language && item.user.id === userId);
        state.reviewers = state.reviewers.filter((item) => !(item.language === language && item.user.id === userId));
        return { body: { data: { language, userId, removed } } };
      }
    }
    if (route[0] === 'flags') {
      if (!state.role.staff) return staffOnly;
      if (method === 'GET') return { body: { count: state.flagged.length, data: state.flagged } };
      if (method === 'DELETE') {
        const person = state.flagged.find((item) => item.user.id === route[1]);
        const cleared = person?.flags.length ?? 0;
        state.flagged = state.flagged.filter((item) => item.user.id !== route[1]);
        // A block outlives the flags.
        if (person?.block) state.blockedOnly = [...state.blockedOnly, { user: person.user, ...person.block }];
        return { body: { data: { userId: route[1], cleared } } };
      }
    }
    if (route[0] === 'blocks') {
      if (!state.role.staff) return staffOnly;
      if (method === 'GET') {
        const flaggedBlocks = state.flagged.flatMap((person) => (person.block ? [{ user: person.user, ...person.block }] : []));
        return { body: { data: [...flaggedBlocks, ...state.blockedOnly] } };
      }
      if (method === 'DELETE') state.blockedOnly = state.blockedOnly.filter((item) => item.user.id !== route[1]);
      const person = state.flagged.find((item) => item.user.id === route[1]);
      if (method === 'PUT') {
        if (!person) return refusal(404, 'BLOCK_ACCOUNT_UNKNOWN', { userId: route[1] });
        person.block ??= { blockedBy: { id: 'staff', username: 'staff' }, blockedAt: '2026-12-05T00:00:00.000Z' };
        let closed = 0;
        person.corrections = person.corrections.map((item) => {
          if (item.status !== 'pending') return item;
          closed += 1;
          return { ...item, status: 'closed', closedReason: 'blocked' };
        });
        return { body: { data: { user: person.user, ...person.block, closed } } };
      }
      if (method === 'DELETE') {
        if (person) person.block = null;
        return { body: { data: { userId: route[1], unblocked: Boolean(person) } } };
      }
    }
    if (route[1] === 'flags' && method === 'POST') {
      const [language] = route;
      if (!reviews(language)) return refusal(403, 'REVIEWER_REQUIRED', { language });
      const { userId, note } = body as { userId: string; note?: string };
      const flag = { id: `f-${calls.length}`, user: { id: userId, username: userId }, language, note: note ?? null,
        flaggedBy: { id: 'me', username: 'me' }, createdAt: '2026-12-05T00:00:00.000Z', updatedAt: '2026-12-05T00:00:00.000Z' };
      return { body: { data: flag } };
    }
    const language = route[0];
    const decide = route[1] === 'queue' || route[1] === 'decisions' || (route[1] === 'strings' && route.length === 5);
    if (!decide) return undefined;
    if (!reviews(language)) return refusal(403, 'REVIEWER_REQUIRED', { language });
    const items = state.queue.get(language) ?? [];
    if (method === 'GET' && route[1] === 'queue') return { body: { total: items.length, data: items } };
    if (method === 'POST' && route[1] === 'decisions' && route[3] === 'undo') {
      const decision = state.decisions.get(route[2]);
      if (!decision) return refusal(404, 'DECISION_NOT_FOUND');
      state.decisions.delete(route[2]);
      const held = state.queue.get(decision.language) ?? [];
      state.queue.set(decision.language, [...held.slice(0, decision.index), decision.item, ...held.slice(decision.index)]);
      return { body: { data: { decisionId: route[2], corrections: [] } } };
    }
    if (method === 'POST' && route[1] === 'strings') {
      const [, , namespace, key, action] = route;
      const index = items.findIndex((item) => item.namespace === namespace && item.key === key);
      if (index < 0) return refusal(404, 'TRANSLATION_STRING_UNKNOWN', { namespace, key });
      const reason = (body as { reason?: unknown } | undefined)?.reason;
      if (action === 'decline' && !(typeof reason === 'string' && reason.trim())) return refusal(400, 'DECISION_REASON_REQUIRED');
      const decisionId = `d-${calls.length}`;
      state.decisions.set(decisionId, { language, item: items[index], index });
      state.queue.set(language, items.filter((_, at) => at !== index));
      return { body: { data: { decisionId, corrections: [] } } };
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
    if (route.join('/') === 'credits/choice') {
      if (method === 'PUT') state.creditShow = (body as { show: boolean }).show;
      return { body: { data: { show: state.creditShow } } };
    }
    if (method === 'GET' && route[1] === 'credits' && route.length === 2) {
      const names = state.credits.get(route[0]) ?? [];
      return { body: { count: names.length, data: names.map((username) => ({ username })) } };
    }
    if (method === 'GET' && route.join('/') === 'corrections/mine')return { body: { count: state.mine.length, data: state.mine } };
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
    const reply = [gates, ...overrides, review, defaults].reduce<Reply | undefined>((found, handler) => found ?? handler(call), undefined)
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

/** A queue item for an English row, with its corrections; votes add up from them. */
export const queueItem = (row: TranslationStringRow, corrections: ReviewCorrection[] = []): ReviewQueueItem => ({
  ...row, pending: corrections.length, votes: corrections.reduce((sum, item) => sum + item.votes, 0), corrections,
});

/** A pending correction as a reviewer reads it. */
export const reviewCorrection = (id: string, text: string, fields: Partial<ReviewCorrection> = {}): ReviewCorrection => ({
  id, proposed: { text }, note: null, author: { id: `author-${id}`, username: `author-${id}` }, votes: 0, olderEnglish: false,
  writtenAgainst: null, createdAt: '2026-12-04T00:00:00.000Z', ...fields,
});

/** A pending correction by another person. */
export const otherCorrection = (id: string, text: string, fields: Partial<PublicCorrection> = {}): PublicCorrection => ({
  id, proposed: { text }, votes: 0, mine: false, voted: false, olderEnglish: false, writtenAgainst: null,
  createdAt: '2026-12-04T00:00:00.000Z', ...fields,
});
