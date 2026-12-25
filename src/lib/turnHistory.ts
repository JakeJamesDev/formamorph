// Pure helpers behind the GameViewer rollback / regenerate controls. They operate on the per-turn
// snapshot stack (`gameStates` — one entry saved after each turn, 0-indexed by page) and the AI-context
// turn log. Kept here, free of React/state, so the (off-by-one-prone) index math is unit-testable.

/** Flags the AI-context turn log carries so a superseded turn renders struck-through with a reason. */
export interface TurnFlags {
  regenerated?: boolean;
  pruned?: boolean;
}

/** Snapshot to restore when rolling back to `currentPage` (a page you've paged back to). Page P's
 *  post-turn snapshot is `gameStates[P - 1]`. */
export function rollbackState<S>(gameStates: readonly S[], currentPage: number): S | null {
  return gameStates[currentPage - 1] ?? null;
}

/** Snapshot to restore when regenerating the current turn — the state from *before* it. Turn ≥ 2 uses
 *  the previous turn's snapshot (`gameStates[currentPage - 2]`); turn 1 (the opening) has no predecessor
 *  there, so it uses `initialState`, the state from before page one was sent. */
export function regenerateState<S>(
  gameStates: readonly S[],
  initialState: S | null,
  currentPage: number,
): S | null {
  return currentPage >= 2 ? (gameStates[currentPage - 2] ?? null) : initialState;
}

/** Bring a v1.2 save's `stateHistory` to the current per-page shape. A v1.2 save stored `stateHistory`
 *  as the *prior* pages only (one snapshot per completed turn) with the latest turn kept separately in
 *  `currentState`; the current model keeps the latest turn's snapshot as the final `gameStates` entry too
 *  (so `gameStates[page - 1]` resolves every page, current included). Appending `currentState` restores
 *  that: a T-turn save's `T - 1` history entries plus the current one give T pages, index `i` = after-turn
 *  `i+1`. Opening-only saves (empty history) collapse to `[currentState]` — the after-turn-1 state. */
export function appendCurrentToHistory<S>(stateHistory: readonly S[], currentState: S): S[] {
  return [...stateHistory, currentState];
}

/** Two messages per turn: the player's action and the AI's reply. */
export const MESSAGES_PER_PAGE = 2;
/** The messages on `page`. */
export const pageMessages = <M>(history: readonly M[], page: number): M[] =>
  history.slice((page - 1) * MESSAGES_PER_PAGE, page * MESSAGES_PER_PAGE);
/** The pages a history of `historyLength` messages fills, at least one. */
export const pageCount = (historyLength: number) => Math.max(1, Math.ceil(historyLength / MESSAGES_PER_PAGE));

/** The past page's snapshot on show, or null on the latest page and on a page with none (it shows live). */
export const viewedSnapshotOf = <S>(historyLength: number, gameStates: readonly S[], userPage: number | null): S | null => {
  const page = pageOn(historyLength, userPage);
  return page < pageCount(historyLength) ? (gameStates[page - 1] ?? null) : null;
};

/** The page on show: the latest unless the player paged back to `userPage`, clamped so a shrunk history can't strand it. */
export const pageOn = (historyLength: number, userPage: number | null) => {
  const total = pageCount(historyLength);
  return userPage === null ? total : Math.min(Math.max(1, userPage), total);
};

/** The gameStates slot a post-turn snapshot belongs in, derived from the snapshot's *own* message-history
 *  length (two messages per turn). Indexing off the snapshot — not a closure variable that goes stale
 *  inside the async turn flow — keeps the slot aligned with the turn it represents. */
export function snapshotPageIndex(historyLength: number, messagesPerPage: number): number {
  return Math.ceil(historyLength / messagesPerPage) - 1;
}

/** Index of a page's assistant (narration) message in the flat history — the 2nd of the turn's two
 *  messages. Centralizes the `page * messagesPerPage - 1` math the view/rollback/regenerate paths all need. */
export function pageAssistantIndex(page: number, messagesPerPage: number): number {
  return page * messagesPerPage - 1;
}

/** The history with a page's player action set to `text`. The opening's action is the START GAME proxy, so
 *  page 1, and a page with no user message, return the history unchanged. */
export function rewriteTurnAction<M extends { role: string; content: string }>(
  history: M[],
  page: number,
  text: string,
  messagesPerPage: number,
): M[] {
  const index = pageAssistantIndex(page, messagesPerPage) - 1;
  if (page < 2 || history[index]?.role !== 'user') return history;
  return history.map((m, i) => (i === index ? { ...m, content: text } : m));
}

/** Index of the user message that follows a page's turn (the next turn's action) — used to infer which
 *  choice the player took. `page * messagesPerPage`. */
export function pageNextActionIndex(page: number, messagesPerPage: number): number {
  return page * messagesPerPage;
}

/** The flat message history trimmed to the first `page` turns (`page * messagesPerPage` messages). Rollback
 *  and regenerate rewind to a target page by slicing the *live* history — which carries the player's
 *  narration edits — rather than re-injecting a snapshot's frozen (pre-edit) copy. `page <= 0` yields `[]`. */
export function sliceHistoryToPage<M>(history: readonly M[], page: number, messagesPerPage: number): M[] {
  return history.slice(0, Math.max(0, page) * messagesPerPage);
}

/** Store `snapshot` at `pageIndex`: overwrite an existing slot (regenerate / kept-abort re-save) or
 *  append the next turn. Returns a new array; never mutates the input. */
export function placeSnapshot<S>(states: readonly S[], pageIndex: number, snapshot: S): S[] {
  const next = [...states];
  if (pageIndex < next.length) next[pageIndex] = snapshot;
  else next.push(snapshot);
  return next;
}

/** Whether the current page can be regenerated: you're on the latest page and at least one turn exists. */
export function canRegenerate(currentPage: number, totalPages: number): boolean {
  return totalPages > 0 && currentPage === totalPages;
}

/** The player action that produced the latest turn — the last user message — or null if the tail of the
 *  history isn't a completed user→assistant pair. */
export function lastTurnAction(history: readonly { role: string; content: string }[]): string | null {
  const user = history[history.length - 2];
  return user && user.role === "user" ? user.content : null;
}

/** Flag the most recent turn as superseded by a regenerate (it's about to be re-rolled). */
export function markRegeneratedTurn<T extends TurnFlags>(turns: readonly T[]): T[] {
  if (turns.length === 0) return [...turns];
  const next = [...turns];
  next[next.length - 1] = { ...next[next.length - 1], regenerated: true };
  return next;
}

/** Flag the turns a rollback to `currentPage` discards — every turn after it. In the common case (no
 *  prior regenerate) turn indices line up with pages, so these are the entries at `i >= currentPage`. */
export function markPrunedTurns<T extends TurnFlags>(turns: readonly T[], currentPage: number): T[] {
  return turns.map((t, i) => (i >= currentPage ? { ...t, pruned: true } : t));
}
