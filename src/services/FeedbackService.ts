import AuthService from './AuthService';
import { authHeaders, unwrap } from './authRequest';
import { collectDiagnostics } from '@/lib/bugDiagnostics';
import type {
  FeedbackCategory, FeedbackComment, FeedbackDetail, FeedbackDraft, FeedbackLinkTarget, FeedbackStatus, FeedbackThread,
  FeedbackThreadSuggestion, FeedbackType, FeedbackUserSuggestion,
} from '@/types';
import { i18n } from '@/i18n/instance';

/** A page of threads, with the match count before paging so a pager can be drawn. */
export interface FeedbackPage {
  threads: FeedbackThread[];
  total: number;
}

/**
 * User-filed feedback: bug reports, suggestions and questions, and the comment thread on each.
 *
 * The one channel running user→admin. Reading is open to any signed-in account on both branches; who may
 * write differs, and the server is the authority on that whatever this asks for.
 */
class FeedbackService {
  private get apiUrl() {
    return AuthService.API_URL;
  }

  /**
   * File a bug report, a suggestion or a question.
   *
   * Diagnostics are collected here so every caller sends the same block — and only for a bug, since a
   * suggestion or question is about the game rather than the machine it was written on. The server drops
   * them from those regardless; not sending them is what makes the promise true on this side too.
   */
  async file(draft: FeedbackDraft): Promise<FeedbackThread> {
    const response = await fetch(`${this.apiUrl}/feedback`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        ...draft,
        ...(draft.type === 'bug' ? { diagnostics: collectDiagnostics() } : {}),
      }),
    });

    const body = await unwrap<{ data: FeedbackThread }>(response, i18n.t(($) => $.shared.services.feedback.failedFile));
    return body.data;
  }

  /**
   * A page of threads from one branch.
   *
   * @param options - `scope: 'all'` asks for everyone's; omit for the caller's own. A status list is one
   *   request; the server returns the union with an exact total. `search` matches title or body.
   */
  async list({ type, page = 1, limit = 20, status, category, scope, sort, search }: {
    type: FeedbackType;
    page?: number;
    limit?: number;
    status?: FeedbackStatus | FeedbackStatus[];
    category?: FeedbackCategory;
    scope?: 'all';
    sort?: string;
    search?: string;
  }): Promise<FeedbackPage> {
    const query = new URLSearchParams({ type, page: String(page), limit: String(limit) });
    const statuses = status ? [status].flat() : [];
    if (statuses.length) query.set('status', statuses.join(','));
    if (category) query.set('category', category);
    const term = search?.trim();
    if (term) query.set('search', term);
    if (scope) query.set('scope', scope);
    if (sort) query.set('sort', sort);

    const response = await fetch(`${this.apiUrl}/feedback?${query}`, { headers: authHeaders() });
    const body = await unwrap<{ data: FeedbackThread[]; total: number }>(response, i18n.t(($) => $.shared.services.feedback.failedLoadThese));

    return { threads: body.data, total: body.total };
  }

  /** One thread with its comments. Reading marks it seen for anyone it badges. */
  async fetchThread(id: string): Promise<FeedbackDetail> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}`, { headers: authHeaders() });
    const body = await unwrap<{ data: FeedbackThread; comments: FeedbackComment[] }>(response, i18n.t(($) => $.shared.services.feedback.failedLoadThis));

    return { thread: body.data, comments: body.comments };
  }

  /**
   * Accounts whose username starts with `query`, participants of `thread` first. An empty query lists only
   * the participants.
   */
  async searchUsers(query: string, thread?: string, signal?: AbortSignal): Promise<FeedbackUserSuggestion[]> {
    const params = new URLSearchParams({ q: query });
    if (thread) params.set('thread', thread);
    const response = await fetch(`${this.apiUrl}/feedback/search/users?${params}`, { headers: authHeaders(), signal });
    const body = await unwrap<{ data: FeedbackUserSuggestion[] }>(response, i18n.t(($) => $.shared.services.feedback.failedSearchAccounts));
    return body.data;
  }

  /** Threads the caller can read, by number prefix or title words; `types` narrows the boards. */
  async searchThreads(
    query: string, types?: readonly FeedbackType[] | null, signal?: AbortSignal,
  ): Promise<FeedbackThreadSuggestion[]> {
    const params = new URLSearchParams({ q: query });
    if (types?.length) params.set('types', types.join(','));
    const response = await fetch(`${this.apiUrl}/feedback/search/threads?${params}`, { headers: authHeaders(), signal });
    const body = await unwrap<{ data: FeedbackThreadSuggestion[] }>(response, i18n.t(($) => $.shared.services.feedback.failedSearchThreads));
    return body.data;
  }

  /** The links in unposted text, resolved for the caller. */
  async resolveLinks(text: string, signal?: AbortSignal): Promise<FeedbackLinkTarget[]> {
    const response = await fetch(`${this.apiUrl}/feedback/links/resolve`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ text }),
      signal,
    });
    const body = await unwrap<{ data: { targets: FeedbackLinkTarget[] } }>(response, i18n.t(($) => $.shared.services.feedback.failedResolveLinks));
    return body.data.targets;
  }

  /** Add a comment to a thread. */
  async comment(id: string, body: string): Promise<FeedbackComment> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}/comments`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ body }),
    });

    const payload = await unwrap<{ data: FeedbackComment }>(response, i18n.t(($) => $.shared.services.feedback.failedPostComment));
    return payload.data;
  }

  /** Rewrite a comment. The server allows this to its author only, admin or not. */
  async editComment(id: string, commentId: string, body: string): Promise<FeedbackComment> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}/comments/${commentId}`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ body }),
    });

    const payload = await unwrap<{ data: FeedbackComment }>(response, i18n.t(($) => $.shared.services.feedback.failedSaveComment));
    return payload.data;
  }

  /** Remove a comment — its author, or an admin moderating a thread. */
  async removeComment(id: string, commentId: string): Promise<void> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}/comments/${commentId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });

    await unwrap(response, i18n.t(($) => $.shared.services.feedback.failedDeleteComment));
  }

  /** Mark a reply as the answer to a question, or clear it with null. The asker and staff only. */
  async setAnswer(id: string, commentId: string | null): Promise<FeedbackThread> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}/answer`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ commentId }),
    });

    const body = await unwrap<{ data: FeedbackThread }>(response, i18n.t(($) => $.shared.services.feedback.failedUpdateAnswer));
    return body.data;
  }

  /** Vote for a suggestion or question, or take the vote back. */
  async setVote(id: string, voted: boolean): Promise<FeedbackThread> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}/vote`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ voted }),
    });

    const body = await unwrap<{ data: FeedbackThread }>(response, i18n.t(($) => $.shared.services.feedback.failedRecordYourVote));
    return body.data;
  }

  /**
   * Rewrite a report.
   *
   * Every field is optional and only what is passed is written. Who may change what is the server's
   * call — a bug's words are the team's to make useful, a suggestion's stay its author's, and the filing
   * is triage either way — so this sends what was asked for and surfaces a refusal verbatim.
   *
   * @param id - The thread
   * @param fields - `{ title, body, category, type }`, any subset. A type change must carry a category
   *   from the new type's own list.
   * @returns The thread as it now reads
   */
  async update(
    id: string,
    fields: { title?: string; body?: string; category?: FeedbackCategory; type?: FeedbackType }
  ): Promise<FeedbackThread> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify(fields),
    });

    const body = await unwrap<{ data: FeedbackThread }>(response, i18n.t(($) => $.shared.services.feedback.failedSaveChanges));
    return body.data;
  }

  /** Move a thread through triage (admin only). */
  async setStatus(id: string, status: FeedbackStatus): Promise<FeedbackThread> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}/status`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ status }),
    });

    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the triage controls
    const body = await unwrap<{ data: FeedbackThread }>(response, 'Failed to update the status');
    return body.data;
  }

  /** Close a thread to further replies, or reopen it (admin only). */
  async setLocked(id: string, locked: boolean): Promise<FeedbackThread> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}/lock`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ locked }),
    });

    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the triage controls
    const body = await unwrap<{ data: FeedbackThread }>(response, 'Failed to lock the thread');
    return body.data;
  }

  /** Delete a thread and everything on it (admin only). */
  async remove(id: string): Promise<void> {
    const response = await fetch(`${this.apiUrl}/feedback/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });

    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the triage controls
    await unwrap(response, 'Failed to delete this');
  }

  /** How many of the caller's threads have something new in them, both branches together. */
  async fetchUnreadCount(): Promise<number> {
    const response = await fetch(`${this.apiUrl}/feedback/unread-count`, { headers: authHeaders() });
    const body = await unwrap<{ unread: number }>(response, i18n.t(($) => $.shared.services.feedback.failedReadFeedbackCount));

    return body.unread || 0;
  }
}

export default new FeedbackService();
