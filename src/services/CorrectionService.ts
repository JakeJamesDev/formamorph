import AuthService from './AuthService';
import PolicyService from './PolicyService';
import { authHeaders } from './authRequest';
import { codedResponseError } from './responseError';
import { i18n } from '@/i18n/instance';
import type {
  AnswerablePolicy, ContributorAgreement, CorrectionDraft, OwnCorrection, TranslationLanguage,
  TranslationStringDetail, TranslationStringQuery, TranslationStringRow,
} from '@/types';

/** A page of strings, with the match count before paging. */
export interface TranslationStringPage {
  total: number;
  rows: TranslationStringRow[];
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
}

/** Parse a response, or throw the error with the server's `code` and `params`. */
async function read<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) throw await codedResponseError(response, fallback);
  return (await response.json()) as T;
}

const failedToLoad = () => i18n.t(($) => $.shared.corrections.failure.load);
const failedToSave = () => i18n.t(($) => $.shared.corrections.failure.save);

/** Text corrections: the strings of a language, corrections and votes on them, and the contributor agreement. */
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
}

export default new CorrectionService();
