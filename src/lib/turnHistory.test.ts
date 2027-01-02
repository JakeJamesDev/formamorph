import { describe, it, expect } from 'vitest';
import {
  rollbackState,
  regenerateState,
  canRegenerate,
  lastTurnAction,
  markRegeneratedTurn,
  markPrunedTurns,
  snapshotPageIndex,
  placeSnapshot,
  appendCurrentToHistory,
  sliceHistoryToPage,
  pageAssistantIndex,
  pageNextActionIndex,
  rewriteTurnAction,
} from './turnHistory';

// Stand-in for the AI-context DebugTurn — carries the flags plus an identifying field.
type Turn = { action: string; turnId?: string; regenerated?: boolean; pruned?: boolean };

// Snapshots saved after turns 1, 2, 3 (i.e. pages 1, 2, 3).
const states = ['s1', 's2', 's3'];

describe('rollbackState', () => {
  it('returns the snapshot of the page being rolled back to', () => {
    expect(rollbackState(states, 1)).toBe('s1');
    expect(rollbackState(states, 2)).toBe('s2');
  });
  it('returns null when the index is out of range', () => {
    expect(rollbackState(states, 0)).toBeNull();
    expect(rollbackState([], 1)).toBeNull();
  });
});

describe('regenerateState', () => {
  it("uses the previous turn's snapshot for turn 2 or later", () => {
    expect(regenerateState(states, 'init', 2)).toBe('s1'); // before turn 2 = state after turn 1
    expect(regenerateState(states, 'init', 3)).toBe('s2');
  });
  it('uses the captured pre-game state for the opening turn (page 1)', () => {
    expect(regenerateState(states, 'init', 1)).toBe('init');
  });
  it('returns null when no snapshot is available', () => {
    expect(regenerateState([], null, 1)).toBeNull(); // page 1, never captured
    expect(regenerateState([], 'init', 2)).toBeNull(); // page 2, gameStates[0] missing
  });
});

describe('appendCurrentToHistory', () => {
  it('appends currentState so page → snapshot indexing spans every page', () => {
    // A 3-turn v1.2 save stored 2 prior-page entries (afterTurn1, afterTurn2); current is separate.
    const legacy = ['afterTurn1', 'afterTurn2'];
    const pages = appendCurrentToHistory(legacy, 'afterTurn3');
    expect(pages).toEqual(['afterTurn1', 'afterTurn2', 'afterTurn3']);
    // Every page maps to its own real snapshot — no duplicate opening, current is the last page.
    expect(rollbackState(pages, 1)).toBe('afterTurn1');
    expect(rollbackState(pages, 2)).toBe('afterTurn2');
    expect(rollbackState(pages, 3)).toBe('afterTurn3');
  });
  it('collapses an opening-only save to just currentState (the after-turn-1 state)', () => {
    expect(appendCurrentToHistory([], 'current')).toEqual(['current']);
  });
  it('does not mutate the input', () => {
    const legacy = ['a', 'b'];
    appendCurrentToHistory(legacy, 'current');
    expect(legacy).toEqual(['a', 'b']);
  });
});

describe('pageAssistantIndex / pageNextActionIndex', () => {
  // History [u1,a1, u2,a2, u3,a3]; page P's assistant is at 2P-1, the next action at 2P.
  it('maps a page to its assistant message and the following action (2 messages per turn)', () => {
    expect(pageAssistantIndex(1, 2)).toBe(1);
    expect(pageAssistantIndex(3, 2)).toBe(5);
    expect(pageNextActionIndex(1, 2)).toBe(2);
    expect(pageNextActionIndex(3, 2)).toBe(6);
  });
});

describe('sliceHistoryToPage', () => {
  // Two messages per turn: [u1, a1, u2, a2, u3, a3] = 3 pages.
  const history = ['u1', 'a1', 'u2', 'a2', 'u3', 'a3'];
  it('keeps the first `page` turns (page * messagesPerPage messages)', () => {
    expect(sliceHistoryToPage(history, 1, 2)).toEqual(['u1', 'a1']);
    expect(sliceHistoryToPage(history, 2, 2)).toEqual(['u1', 'a1', 'u2', 'a2']);
    expect(sliceHistoryToPage(history, 3, 2)).toEqual(history);
  });
  it('yields an empty history for page 0 or below (opening regenerate)', () => {
    expect(sliceHistoryToPage(history, 0, 2)).toEqual([]);
    expect(sliceHistoryToPage(history, -1, 2)).toEqual([]);
  });
  it('preserves a live edit made to a kept page (the rollback/regen regression)', () => {
    // Player edited turn 2's assistant message in the live flat history.
    const edited = ['u1', 'a1', 'u2', 'a2-edited', 'u3', 'a3'];
    // Rolling back to page 2 slices to 4 messages — the edit at index 3 survives.
    expect(sliceHistoryToPage(edited, 2, 2)).toEqual(['u1', 'a1', 'u2', 'a2-edited']);
    // Regenerating page 3 rewinds to page 2 — turn 2's edit is still kept.
    expect(sliceHistoryToPage(edited, 3 - 1, 2)).toEqual(['u1', 'a1', 'u2', 'a2-edited']);
  });
  it('does not mutate the input', () => {
    const copy = [...history];
    sliceHistoryToPage(history, 1, 2);
    expect(history).toEqual(copy);
  });
});

describe('canRegenerate', () => {
  it('is true only on the latest page when at least one turn exists', () => {
    expect(canRegenerate(3, 3)).toBe(true);
    expect(canRegenerate(1, 1)).toBe(true); // page 1 is now allowed
  });
  it('is false on a past page or before any turn exists', () => {
    expect(canRegenerate(2, 3)).toBe(false);
    expect(canRegenerate(0, 0)).toBe(false);
  });
});

describe('lastTurnAction', () => {
  it('returns the action of the latest completed turn', () => {
    const history = [
      { role: 'user', content: 'look around' },
      { role: 'assistant', content: '...' },
    ];
    expect(lastTurnAction(history)).toBe('look around');
  });
  it('returns null when the tail is not a completed user→assistant pair', () => {
    expect(lastTurnAction([])).toBeNull();
    expect(lastTurnAction([{ role: 'user', content: 'x' }])).toBeNull(); // no assistant reply yet
    expect(
      lastTurnAction([
        { role: 'assistant', content: 'a' },
        { role: 'assistant', content: 'b' },
      ]),
    ).toBeNull();
  });
});

describe('markRegeneratedTurn', () => {
  it('flags only the most recent turn', () => {
    const turns: Turn[] = [{ action: 'a' }, { action: 'b' }];
    const out = markRegeneratedTurn(turns);
    expect(out[0]).toEqual({ action: 'a' });
    expect(out[1]).toEqual({ action: 'b', regenerated: true });
  });
  it('does not mutate the input and tolerates an empty log', () => {
    const turns: Turn[] = [{ action: 'a' }];
    markRegeneratedTurn(turns);
    expect(turns[0]).toEqual({ action: 'a' });
    expect(markRegeneratedTurn([] as Turn[])).toEqual([]);
  });
});

describe('markPrunedTurns', () => {
  it('flags the discarded turns wherever they sit, and no turn without an id', () => {
    const turns: Turn[] = [{ action: '1', turnId: 'a' }, { action: '2' }, { action: '3', turnId: 'c' }, { action: '4', turnId: 'd' }];
    const out = markPrunedTurns(turns, new Set(['a', 'd']));
    expect(out.map((t) => Boolean(t.pruned))).toEqual([true, false, false, true]);
  });
  it('does not mutate the input', () => {
    const turns: Turn[] = [{ action: '1', turnId: 'a' }, { action: '2', turnId: 'b' }];
    markPrunedTurns(turns, new Set(['b']));
    expect(turns.every((t) => !('pruned' in t))).toBe(true);
  });
});

describe('snapshotPageIndex', () => {
  it('maps a turn (two messages each) to its zero-based slot', () => {
    expect(snapshotPageIndex(2, 2)).toBe(0); // after turn 1
    expect(snapshotPageIndex(4, 2)).toBe(1); // after turn 2
    expect(snapshotPageIndex(6, 2)).toBe(2); // after turn 3
  });
});

describe('placeSnapshot', () => {
  it('appends when the slot is past the end and overwrites when it exists', () => {
    expect(placeSnapshot(['a'], 1, 'b')).toEqual(['a', 'b']); // next turn → append
    expect(placeSnapshot(['a', 'b'], 1, 'B')).toEqual(['a', 'B']); // re-save → overwrite
  });
  it('does not mutate the input', () => {
    const states = ['a'];
    placeSnapshot(states, 1, 'b');
    expect(states).toEqual(['a']);
  });
});

// Regression: the abort-then-rollback bug. Indexing each snapshot by its own history length must keep
// gameStates dense — including the turn kept after an abort — so rollback maps page → state correctly.
// (The bug indexed off a stale closure length, producing a sparse [2,6] where rollback no-op'd.)
describe('per-turn snapshot stack stays aligned', () => {
  const messagesPerPage = 2;
  // Replays normal turn 1, normal turn 2, then an aborted-but-kept turn 3 — each saving by its own length.
  const save = (states: number[], historyLength: number) =>
    placeSnapshot(states, snapshotPageIndex(historyLength, messagesPerPage), historyLength);

  it('builds a dense [2,4,6] across two turns plus a kept abort', () => {
    let states: number[] = [];
    states = save(states, 2); // turn 1
    states = save(states, 4); // turn 2
    states = save(states, 6); // turn 3 aborted, narration kept
    expect(states).toEqual([2, 4, 6]);
  });

  it('rolls a paged-back turn to the correct earlier state (not a no-op)', () => {
    const states = [2, 4, 6];
    // On page 2 of 3, rollback restores gameStates[currentPage - 1] = the turn-2 state (4), not the
    // current turn-3 state (6). A sparse array would have returned 6 and silently done nothing.
    expect(rollbackState(states, 2)).toBe(4);
  });
});

describe('rewriteTurnAction', () => {
  const history = [
    { role: 'user', content: 'START GAME' }, { role: 'assistant', content: '{"narration":"Opening."}' },
    { role: 'user', content: 'I step onto the pier.' }, { role: 'assistant', content: '{"narration":"Boards creak."}' },
    { role: 'user', content: 'I wave.' }, { role: 'assistant', content: '{"narration":"No wave back."}' },
  ];

  it("rewrites that turn's user message and leaves every other message as it was", () => {
    const next = rewriteTurnAction(history, 2, 'I step onto the dock.', 2);
    expect(next[2]).toEqual({ role: 'user', content: 'I step onto the dock.' });
    expect(next.filter((_, i) => i !== 2)).toEqual(history.filter((_, i) => i !== 2));
    expect(history[2].content).toBe('I step onto the pier.');
  });

  it('rewrites the latest turn', () => {
    expect(rewriteTurnAction(history, 3, 'I bow.', 2)[4].content).toBe('I bow.');
  });

  it('leaves the opening turn and a page past the end unchanged', () => {
    expect(rewriteTurnAction(history, 1, 'x', 2)).toBe(history);
    expect(rewriteTurnAction(history, 4, 'x', 2)).toBe(history);
  });
});
