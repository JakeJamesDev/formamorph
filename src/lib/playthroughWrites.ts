import { appendLogEntry, type LogKind } from '@/lib/playLog';
import { NO_HIDES, withHide, withStateHides } from '@/lib/entityHides';
import { withHideRead } from '@/lib/turnPipeline/scriptBook';
import { parseTurnContent, serializeTurnContent } from '@/lib/turnDigest';
import { MESSAGES_PER_PAGE, pageAssistantIndex, placeSnapshot } from '@/lib/turnHistory';
import { OPENING_SLICES, type OpeningSlices } from '@/lib/openingState';
import type { SliceAccess } from '@/lib/sliceStore';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { AITurnResult, Dictionary } from '@/types';

/** The playthrough's slices, on the store or a draft. */
type Play = SliceAccess<PlaythroughState>;

/** Appends a log line stamped `gameTime`; a story line shows it. */
export const logTo = (at: Play, text: string, kind: LogKind, gameTime: number): void =>
  at.set('logEntries', (prev) => appendLogEntry(prev, text, gameTime, kind));

/** Writes what an opening fold gives. */
export function writeOpeningSlices(at: Play, slices: OpeningSlices): void {
  const write = <K extends keyof OpeningSlices>(key: K) => at.set(key, slices[key]);
  for (const key of OPENING_SLICES) write(key);
}

/** Seeds a new playthrough's books, which drops the carried Supporter Copy marker; a load sets its own. */
export function seedRuntimeDictionaries(at: Play, books: Dictionary[] | ((prev: Dictionary[]) => Dictionary[])): void {
  at.set('carriedSupporterCopy', null);
  at.set('runtimeDictionaries', books);
}

/** Rewrites one page's stored turn; a turn that does not parse stays as it is. */
export function patchPageTurn(at: Play, page: number, patch: (turn: AITurnResult) => AITurnResult): void {
  const idx = pageAssistantIndex(page, MESSAGES_PER_PAGE);
  at.set('fullMessageHistory', (prev) => {
    const msg = prev[idx];
    if (!msg || msg.role !== 'assistant') return prev;
    const parsed = parseTurnContent(msg.content);
    if (!parsed) return prev;
    const next = [...prev];
    next[idx] = { ...msg, content: serializeTurnContent(patch(parsed)) };
    return next;
  });
}

/** A notes edit on `page`: the live scratchpad on the latest page, else that page's own turn. */
export function writeViewNotes(at: Play, text: string, page: number, totalPages: number): void {
  if (page >= totalPages) {
    at.set('playerNotes', text);
    return;
  }
  patchPageTurn(at, page, (turn) => ({ ...turn, notes: text }));
}

/**
 * Hides `entityId` where the player stands, or shows it. The snapshot of `page` takes it too, so a re-roll of the next
 * turn keeps it, and the page's own turn keeps the Hide its scripts read. A page snapshotted somewhere else is left alone.
 */
export function writeEntityHidden(at: Play, entityId: string, hidden: boolean, page: number): void {
  const here = at.get('currentLocation')?.id;
  if (!here) return;
  at.set('entityHides', (hides) => withHide(hides, entityId, hidden ? here : null));
  const idx = page - 1;
  const snapshot = at.get('gameStates')[idx];
  if (snapshot?.locationId !== here) return;
  at.set('gameStates', (prev) => (prev[idx]
    ? placeSnapshot(prev, idx, withStateHides(prev[idx], withHide(prev[idx].entityHides ?? NO_HIDES, entityId, hidden ? here : null)))
    : prev));
  const was = snapshot.entityHides?.[entityId];
  patchPageTurn(at, page, (turn) => ({ ...turn, scriptBook: withHideRead(turn.scriptBook, entityId, was) }));
}
