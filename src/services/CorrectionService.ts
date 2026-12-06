import AuthService from './AuthService';
import PolicyService from './PolicyService';
import { authHeaders } from './authRequest';
import { codedResponseError } from './responseError';
import { i18n } from '@/i18n/instance';
import type {
  AcceptBody, AnswerablePolicy, BlockedPerson, ContributorAgreement, CorrectionAccount, CorrectionDraft, CorrectionEntry, FlaggedPerson, OwnCorrection,
  ReviewDecision, ReviewQueueItem, ReviewerRole, ReviewerRow, StringRef, TranslationLanguage, TranslationStringDetail,
  TranslationStringQuery, TranslationStringRow,
} from '@/types';

/** A page of strings, with the match count before paging. */
export interface TranslationStringPage {
  total: number;
  rows: TranslationStringRow[];
}

/** A page of a review queue, with the queue's length before paging. */
export interface ReviewQueuePage {
  total: number;
  items: ReviewQueueItem[];
}

/** A vote's result on the server. */
export interface CorrectionVote {
  id: string;
  votes: number;
  voted: boolean;
}

/** Every call the correction screens make. The dev fixture stubs the same methods. */
export interface CorrectionApi {
  /** Whether a session is held, so an action can go out. */
  signedIn(): boolean;
  languages(): Promise<TranslationLanguage[]>;
  strings(language: string, query: TranslationStringQuery, signal?: AbortSignal): Promise<TranslationStringPage>;
  string(language: string, namespace: string, key: string, signal?: AbortSignal): Promise<TranslationStringDetail>;
  send(draft: CorrectionDraft): Promise<OwnCorrection>;
  withdraw(id: string): Promise<OwnCorrection>;
  vote(id: string, voted: boolean): Promise<CorrectionVote>;
  mine(): Promise<OwnCorrection[]>;
  agreement(): Promise<ContributorAgreement>;
  acceptAgreement(version: number, bodyHash: string): Promise<ContributorAgreement>;
  /** The Privacy Policy and the caller's answer, or null while the server has none switched on. */
  privacyPolicy(): Promise<AnswerablePolicy | null>;
  acceptPrivacyPolicy(): Promise<void>;
  /** The languages the caller reviews. */
  reviewerRole(): Promise<ReviewerRole>;
  queue(language: string, page: { limit?: number; offset?: number }, signal?: AbortSignal): Promise<ReviewQueuePage>;
  accept(language: string, string: StringRef, body: AcceptBody): Promise<ReviewDecision>;
  /** "Shown text is right": the string is reviewed with no change. */
  confirm(language: string, string: StringRef, reason?: string): Promise<ReviewDecision>;
  declineAll(language: string, string: StringRef, reason: string): Promise<ReviewDecision>;
  undo(language: string, decisionId: string): Promise<ReviewDecision>;
  /** Staff only. */
  reviewers(): Promise<ReviewerRow[]>;
  giveReviewer(language: string, userId: string): Promise<ReviewerRow>;
  removeReviewer(language: string, userId: string): Promise<void>;
  /** Staff only: accounts whose name holds `query`, through the staff user search. */
  findAccounts(query: string): Promise<CorrectionAccount[]>;
  /** A reviewer flags the author of a correction in `language`; a repeat replaces the note. */
  flag(language: string, userId: string, note?: string): Promise<void>;
  /** Staff only: each flagged person with their flags and corrections, the latest flag first. */
  flagged(): Promise<FlaggedPerson[]>;
  /** Staff only: every blocked person, flagged or not, newest first. */
  blocks(): Promise<BlockedPerson[]>;
  /** Staff only. */
  clearFlags(userId: string): Promise<void>;
  /** Staff only: closes the person's pending corrections. */
  block(userId: string): Promise<void>;
  /** Staff only. */
  unblock(userId: string): Promise<void>;
  /** Whether the caller's name shows in the credits; false until set. */
  creditChoice(): Promise<boolean>;
  setCreditChoice(show: boolean): Promise<boolean>;
  /** The usernames in a language's credits list. */
  credits(language: string): Promise<string[]>;
}

/** An entry as the request body carries it: `text`, or `forms`. */
const entryBody = (entry: CorrectionEntry) => (entry.forms === undefined ? { text: entry.text } : { forms: entry.forms });

/** The reason, when the reviewer gave one. */
const reasonBody = (reason: string | undefined) => (reason?.trim() ? { reason: reason.trim() } : {});

/** Parse a response, or throw the error with the server's `code` and `params`. */
async function read<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) throw await codedResponseError(response, fallback);
  return (await response.json()) as T;
}

const failedToLoad = () => i18n.t(($) => $.shared.corrections.failure.load);
const failedToSave = () => i18n.t(($) => $.shared.corrections.failure.save);

/** Text corrections: the strings of a language, corrections and votes on them, the contributor agreement, and review. */
class CorrectionService implements CorrectionApi {
  private get apiUrl() {
    return `${AuthService.API_URL}/translations`;
  }

  signedIn(): boolean {
    return AuthService.token !== null;
  }

  async languages(): Promise<TranslationLanguage[]> {
    const response = await fetch(`${this.apiUrl}/languages`);
    return (await read<{ data: TranslationLanguage[] }>(response, failedToLoad())).data;
  }

  async strings(language: string, query: TranslationStringQuery, signal?: AbortSignal): Promise<TranslationStringPage> {
    const params = new URLSearchParams();
    if (query.state) params.set('state', query.state);
    if (query.pending) params.set('pending', 'true');
    const term = query.q?.trim();
    if (term) params.set('q', term);
    if (query.limit !== undefined) params.set('limit', String(query.limit));
    if (query.offset) params.set('offset', String(query.offset));
    const search = params.toString() ? `?${params}` : '';
    const response = await fetch(`${this.apiUrl}/${encodeURIComponent(language)}/strings${search}`, { signal });
    const body = await read<{ total: number; data: TranslationStringRow[] }>(response, failedToLoad());
    return { total: body.total, rows: body.data };
  }

  /** One string with its terms and pending corrections. A token adds the caller's marks. */
  async string(language: string, namespace: string, key: string, signal?: AbortSignal): Promise<TranslationStringDetail> {
    // eslint-disable-next-line i18next/no-literal-string -- URL path segments
    const path = [language, 'strings', namespace, key].map(encodeURIComponent).join('/');
    const response = await fetch(`${this.apiUrl}/${path}`, { headers: authHeaders(), signal });
    return (await read<{ data: TranslationStringDetail }>(response, failedToLoad())).data;
  }

  async send({ language, namespace, key, proposed, note }: CorrectionDraft): Promise<OwnCorrection> {
    const response = await fetch(`${this.apiUrl}/corrections`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ language, namespace, key, ...proposed, ...(note ? { note } : {}) }),
    });
    return (await read<{ data: OwnCorrection }>(response, failedToSave())).data;
  }

  async withdraw(id: string): Promise<OwnCorrection> {
    const response = await fetch(`${this.apiUrl}/corrections/${encodeURIComponent(id)}/withdraw`, {
      method: 'POST',
      headers: authHeaders(),
    });
    return (await read<{ data: OwnCorrection }>(response, failedToSave())).data;
  }

  async vote(id: string, voted: boolean): Promise<CorrectionVote> {
    const response = await fetch(`${this.apiUrl}/corrections/${encodeURIComponent(id)}/vote`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ voted }),
    });
    return (await read<{ data: CorrectionVote }>(response, failedToSave())).data;
  }

  /** The caller's corrections, newest first. Withdrawn ones are left out. */
  async mine(): Promise<OwnCorrection[]> {
    const response = await fetch(`${this.apiUrl}/corrections/mine`, { headers: authHeaders() });
    return (await read<{ data: OwnCorrection[] }>(response, failedToLoad())).data;
  }

  async agreement(): Promise<ContributorAgreement> {
    const response = await fetch(`${this.apiUrl}/agreement`, { headers: authHeaders() });
    return (await read<{ data: ContributorAgreement }>(response, failedToLoad())).data;
  }

  /** Accept the text that `bodyHash` names; the server refuses a hash that is not the current text's. */
  async acceptAgreement(version: number, bodyHash: string): Promise<ContributorAgreement> {
    const response = await fetch(`${this.apiUrl}/agreement/accept`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ version, bodyHash }),
    });
    return (await read<{ data: ContributorAgreement }>(response, failedToSave())).data;
  }

  async privacyPolicy(): Promise<AnswerablePolicy | null> {
    return (await PolicyService.fetchPolicies()).privacyPolicy ?? null;
  }

  acceptPrivacyPolicy(): Promise<void> {
    return PolicyService.acceptPrivacyPolicy();
  }

  async reviewerRole(): Promise<ReviewerRole> {
    const response = await fetch(`${this.apiUrl}/reviewers/mine`, { headers: authHeaders() });
    // A body of another shape reads as no role, so the screen never trusts what it did not check.
    const role: unknown = (await read<{ data?: unknown }>(response, failedToLoad())).data;
    const fields = typeof role === 'object' && role !== null ? role as { staff?: unknown; languages?: unknown } : {};
    return {
      staff: fields.staff === true,
      languages: Array.isArray(fields.languages) ? fields.languages.filter((item): item is string => typeof item === 'string') : [],
    };
  }

  async queue(language: string, { limit, offset }: { limit?: number; offset?: number }, signal?: AbortSignal): Promise<ReviewQueuePage> {
    const params = new URLSearchParams();
    if (limit !== undefined) params.set('limit', String(limit));
    if (offset) params.set('offset', String(offset));
    const search = params.toString() ? `?${params}` : '';
    const response = await fetch(`${this.apiUrl}/${encodeURIComponent(language)}/queue${search}`, { headers: authHeaders(), signal });
    const body = await read<{ total: number; data: ReviewQueueItem[] }>(response, failedToLoad());
    return { total: body.total, items: body.data };
  }

  private stringPath(language: string, { namespace, key }: StringRef, action: 'accept' | 'confirm' | 'decline'): string {
    // eslint-disable-next-line i18next/no-literal-string -- URL path segments
    return `${this.apiUrl}/${[language, 'strings', namespace, key, action].map(encodeURIComponent).join('/')}`;
  }

  private async decide(url: string, body: Record<string, unknown>): Promise<ReviewDecision> {
    const response = await fetch(url, { method: 'POST', headers: authHeaders(true), body: JSON.stringify(body) });
    return (await read<{ data: ReviewDecision }>(response, failedToSave())).data;
  }

  accept(language: string, string: StringRef, { correctionId, proposed, reason }: AcceptBody): Promise<ReviewDecision> {
    return this.decide(this.stringPath(language, string, 'accept'), {
      ...(correctionId ? { correctionId } : {}),
      ...(proposed ? entryBody(proposed) : {}),
      ...reasonBody(reason),
    });
  }

  confirm(language: string, string: StringRef, reason?: string): Promise<ReviewDecision> {
    return this.decide(this.stringPath(language, string, 'confirm'), reasonBody(reason));
  }

  declineAll(language: string, string: StringRef, reason: string): Promise<ReviewDecision> {
    return this.decide(this.stringPath(language, string, 'decline'), { reason });
  }

  undo(language: string, decisionId: string): Promise<ReviewDecision> {
    return this.decide(`${this.apiUrl}/${encodeURIComponent(language)}/decisions/${encodeURIComponent(decisionId)}/undo`, {});
  }

  async reviewers(): Promise<ReviewerRow[]> {
    const response = await fetch(`${this.apiUrl}/reviewers`, { headers: authHeaders() });
    return (await read<{ data: ReviewerRow[] }>(response, failedToLoad())).data;
  }

  private reviewerUrl(language: string, userId: string): string {
    return `${this.apiUrl}/reviewers/${encodeURIComponent(language)}/${encodeURIComponent(userId)}`;
  }

  async giveReviewer(language: string, userId: string): Promise<ReviewerRow> {
    const response = await fetch(this.reviewerUrl(language, userId), { method: 'PUT', headers: authHeaders() });
    return (await read<{ data: ReviewerRow }>(response, failedToSave())).data;
  }

  async removeReviewer(language: string, userId: string): Promise<void> {
    const response = await fetch(this.reviewerUrl(language, userId), { method: 'DELETE', headers: authHeaders() });
    await read<unknown>(response, failedToSave());
  }

  async findAccounts(query: string): Promise<CorrectionAccount[]> {
    const params = new URLSearchParams({ page: '1', limit: '10', search: query });
    const response = await fetch(`${AuthService.API_URL}/users?${params}`, { headers: authHeaders() });
    const body = await read<{ data?: { id: unknown; username: unknown }[] }>(response, failedToLoad());
    return (body.data ?? [])
      .filter((user): user is CorrectionAccount => typeof user.id === 'string' && typeof user.username === 'string')
      .map(({ id, username }) => ({ id, username }));
  }

  async flag(language: string, userId: string, note?: string): Promise<void> {
    const response = await fetch(`${this.apiUrl}/${encodeURIComponent(language)}/flags`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ userId, ...(note?.trim() ? { note: note.trim() } : {}) }),
    });
    await read<unknown>(response, failedToSave());
  }

  async flagged(): Promise<FlaggedPerson[]> {
    const response = await fetch(`${this.apiUrl}/flags`, { headers: authHeaders() });
    return (await read<{ data: FlaggedPerson[] }>(response, failedToLoad())).data;
  }

  async blocks(): Promise<BlockedPerson[]> {
    const response = await fetch(`${this.apiUrl}/blocks`, { headers: authHeaders() });
    return (await read<{ data: BlockedPerson[] }>(response, failedToLoad())).data;
  }

  async clearFlags(userId: string): Promise<void> {
    const response = await fetch(`${this.apiUrl}/flags/${encodeURIComponent(userId)}`, { method: 'DELETE', headers: authHeaders() });
    await read<unknown>(response, failedToSave());
  }

  async block(userId: string): Promise<void> {
    const response = await fetch(`${this.apiUrl}/blocks/${encodeURIComponent(userId)}`, { method: 'PUT', headers: authHeaders() });
    await read<unknown>(response, failedToSave());
  }

  async unblock(userId: string): Promise<void> {
    const response = await fetch(`${this.apiUrl}/blocks/${encodeURIComponent(userId)}`, { method: 'DELETE', headers: authHeaders() });
    await read<unknown>(response, failedToSave());
  }

  async creditChoice(): Promise<boolean> {
    const response = await fetch(`${this.apiUrl}/credits/choice`, { headers: authHeaders() });
    return (await read<{ data: { show?: unknown } }>(response, failedToLoad())).data.show === true;
  }

  async setCreditChoice(show: boolean): Promise<boolean> {
    const response = await fetch(`${this.apiUrl}/credits/choice`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ show }),
    });
    return (await read<{ data: { show?: unknown } }>(response, failedToSave())).data.show === true;
  }

  async credits(language: string): Promise<string[]> {
    const response = await fetch(`${this.apiUrl}/${encodeURIComponent(language)}/credits`);
    const body = await read<{ data?: { username?: unknown }[] }>(response, failedToLoad());
    // Only names the server listed, so a malformed row never shows as a name.
    return (body.data ?? []).map((row) => row.username).filter((name): name is string => typeof name === 'string' && name.trim() !== '');
  }
}

export default new CorrectionService();
