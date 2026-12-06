import AuthService from './AuthService';
import { authHeaders, unwrap } from './authRequest';
import type { ContestPlace, ServerEvent, ServerEventDraft } from '@/types';
import { i18n } from '@/i18n/instance';

/** One step of a podium as the write routes take it: which place, and which listing is on it. */
export interface PodiumEntry {
  place: ContestPlace;
  worldId: string;
}

/**
 * Timed community events — contests and announcements the whole player base sees. Reads a public
 * endpoint, so it works signed out; the token rides along when there is one so the server can tell
 * staff-visible rows apart.
 *
 * Default-exported as one shared instance, matching `AuthService` and `MessageService`.
 */
class EventService {
  private get apiUrl() {
    return AuthService.API_URL;
  }

  /** Every event currently running, of every type. Empty on a server that has no events layer. */
  async fetchActive(): Promise<ServerEvent[]> {
    const response = await fetch(`${this.apiUrl}/events/active`, { headers: authHeaders() });
    const body = await unwrap<{ data: ServerEvent[] }>(response, i18n.t(($) => $.shared.services.events.failedLoadEvents));
    return body.data ?? [];
  }

  /**
   * Every event that has started, the ones already over included — what the contest archives are read
   * from. Staff additionally see what is still scheduled, which is why the token rides along.
   *
   * The archive is permanent, so this list only ever grows. Asked for slim, it comes back without the
   * poster body and rules prose, which is most of a row's bytes; a server that has never heard of the
   * parameter ignores it and answers with whole rows, which are a superset of the same shape.
   *
   * @param options - `slim` asks for rows without prose
   */
  async fetchList({ slim = false }: { slim?: boolean } = {}): Promise<ServerEvent[]> {
    const response = await fetch(`${this.apiUrl}/events${slim ? '?slim=1' : ''}`, { headers: authHeaders() });
    const body = await unwrap<{ data: ServerEvent[] }>(response, i18n.t(($) => $.shared.services.events.failedLoadEvents));
    return body.data ?? [];
  }

  /** One event in full, prose included — what a slim row is read out to when a surface needs its text. */
  async fetchOne(id: string): Promise<ServerEvent> {
    const response = await fetch(`${this.apiUrl}/events/${id}`, { headers: authHeaders() });
    return (await unwrap<{ data: ServerEvent }>(response, i18n.t(($) => $.shared.services.events.failedLoadEvent))).data;
  }

  /**
   * Schedule an event. Administrator only; the server posts its opening announcement itself.
   *
   * @param draft - The authored fields, with the window as ISO instants
   */
  async create(draft: ServerEventDraft): Promise<ServerEvent> {
    const response = await fetch(`${this.apiUrl}/events`, {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify(draft),
    });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the event form
    return (await unwrap<{ data: ServerEvent }>(response, 'Failed to create the event')).data;
  }

  /**
   * Rewrite an event. Nothing is re-announced: the notices already sent are ordinary broadcasts, edited
   * under Broadcasts. A started event's start cannot move, and a type never changes.
   *
   * @param draft - The fields to change; a key left out is a field left alone, which is how an edit
   *                to a started event avoids naming the start it may no longer move
   */
  async update(id: string, draft: Partial<ServerEventDraft>): Promise<ServerEvent> {
    const response = await fetch(`${this.apiUrl}/events/${id}`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify(draft),
    });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the event form
    return (await unwrap<{ data: ServerEvent }>(response, 'Failed to save the event')).data;
  }

  /** Call an event off — the answer for anything already announced. Releases a contest's entries. */
  async cancel(id: string): Promise<ServerEvent> {
    const response = await fetch(`${this.apiUrl}/events/${id}/cancel`, {
      method: 'POST',
      headers: authHeaders(true),
    });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the event form
    return (await unwrap<{ data: ServerEvent }>(response, 'Failed to cancel the event')).data;
  }

  /** Remove an event nobody was told about. The server refuses one that has started. */
  async remove(id: string): Promise<void> {
    const response = await fetch(`${this.apiUrl}/events/${id}`, {
      method: 'DELETE',
      headers: authHeaders(true),
    });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the event form
    await unwrap<{ success: boolean }>(response, 'Failed to delete the event');
  }

  /**
   * Publish a contest's podium and broadcast it. Admins only.
   *
   * The whole podium in one call, so no player ever meets a contest that has announced gold and is still
   * thinking about silver. The server refuses the judge's own entry, a quarantined one, a place given
   * twice and a podium with a gap in it.
   */
  async announceResults(id: string, placements: PodiumEntry[]): Promise<ServerEvent> {
    const response = await fetch(`${this.apiUrl}/events/${id}/results`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ placements }),
    });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the event form
    return (await unwrap<{ data: ServerEvent }>(response, 'Failed to announce the results')).data;
  }

  /** Correct an announced podium. Admins only; broadcasts nothing, and is recorded per change. */
  async editPlacements(id: string, placements: PodiumEntry[]): Promise<ServerEvent> {
    const response = await fetch(`${this.apiUrl}/events/${id}/placements`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ placements }),
    });
    // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): the event form
    return (await unwrap<{ data: ServerEvent }>(response, 'Failed to update the podium')).data;
  }
}

export default new EventService();
