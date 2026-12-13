import { describe, expect, it, vi } from 'vitest';
import { freeUnsentScenes, planHistoryRecall, type RecallBook } from './historyRecall';

const book = (over: Partial<RecallBook> = {}): RecallBook => ({ lastRecallTurn: null, lastFired: new Map(), ...over });
const take = () => true;
/** The turns that `recall` keeps from its picker. */
const blockedIn = (recall: ReturnType<typeof planHistoryRecall>, select: ReturnType<typeof vi.fn>) => {
  if (typeof recall.scenes === 'function') recall.scenes(take);
  return select.mock.calls[0]?.[0];
};

describe('planHistoryRecall', () => {
  it('records the scenes a live trim sent at this turn, and hands them to a re-render', () => {
    const recall = book();
    const picks = planHistoryRecall({ live: true, turnCount: 7, book: recall, sticky: new Set(['t1']), select: vi.fn() }).settle(['t3']);
    expect(picks).toEqual({ scenes: ['t3'], stickyIds: new Set(['t1']) });
    expect(recall).toEqual({ lastRecallTurn: 7, lastFired: new Map([['t3', 7]]) });
  });

  it('starts no cooldown for a scene it offered and did not send', () => {
    const recall = book();
    const plan = planHistoryRecall({ live: true, turnCount: 7, book: recall, sticky: new Set(), select: (_, offer) => { offer('t3'); offer('t5'); } });
    if (typeof plan.scenes === 'function') plan.scenes((id) => id === 't5');
    plan.settle(['t5']);
    expect([...recall.lastFired.keys()]).toEqual(['t5']);
  });

  it('keeps out a turn still cooling down from an earlier recall', () => {
    const select = vi.fn();
    const plan = planHistoryRecall({ live: true, turnCount: 7, book: book({ lastFired: new Map([['t3', 6]]) }), sticky: new Set(), select });
    expect(blockedIn(plan, select)).toEqual(new Set(['t3']));
  });

  it('re-renders with the first trim’s picks, selecting and recording nothing again', () => {
    const recall = book();
    const first = planHistoryRecall({ live: true, turnCount: 7, book: recall, sticky: new Set(['t1']), select: vi.fn() }).settle(['t3']);
    const again = planHistoryRecall({ live: false, picks: first, turnCount: 7, book: recall, sticky: new Set(['t3']), select: vi.fn() });
    expect(again.scenes).toEqual(['t3']);
    expect(again.stickyIds).toEqual(new Set(['t1']));
    expect(again.settle(['t3'])).toEqual(first);
    expect(recall).toEqual({ lastRecallTurn: 7, lastFired: new Map([['t3', 7]]) });
  });

  it('records nothing for a preview trim, which reads the cooldown at the last live turn', () => {
    const recall = book({ lastRecallTurn: 6, lastFired: new Map([['t3', 6]]) });
    const select = vi.fn();
    const plan = planHistoryRecall({ live: false, turnCount: 7, book: recall, sticky: new Set(), select });
    expect(blockedIn(plan, select)).toEqual(new Set());
    plan.settle(['t5']);
    expect(recall).toEqual({ lastRecallTurn: 6, lastFired: new Map([['t3', 6]]) });
  });

  it('ends the cooldown of a scene that a smaller request of the turn left out, and of no other', () => {
    const recall = book({ lastFired: new Map([['t1', 6]]) });
    const first = planHistoryRecall({ live: true, turnCount: 7, book: recall, sticky: new Set(), select: vi.fn() }).settle(['t3', 't5']);
    const smaller = planHistoryRecall({ live: false, picks: first, turnCount: 7, book: recall, sticky: new Set(), select: null }).settle(['t5']);
    expect(recall.lastFired.has('t3')).toBe(true); // a trial build writes nothing
    freeUnsentScenes(recall, first, smaller);
    expect(recall.lastFired).toEqual(new Map([['t1', 6], ['t5', 7]]));
    freeUnsentScenes(recall, first, undefined); // no smaller request fits
    expect(recall.lastFired).toEqual(new Map([['t1', 6], ['t5', 7]]));
  });

  it('offers no scene and records nothing while Scene Recall is off', () => {
    const recall = book();
    const plan = planHistoryRecall({ live: true, turnCount: 7, book: recall, sticky: new Set(), select: null });
    expect(plan.scenes).toBeNull();
    plan.settle([]);
    expect(recall).toEqual(book());
  });
});
