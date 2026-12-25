import { describe, it, expect } from 'vitest';
import { buildBandedHistory, type BandTurn } from './turnBanding';

const RECAP = 'Recap the story so far.';
// Each ~400-char digest costs ~100 tokens; a 620 window (margin 256) holds three, and every 100 more holds one more.
const digest = (n: number) => `D${n} ${'x'.repeat(392)}`;
const turnsOf = (count: number): BandTurn[] =>
  Array.from({ length: count }, (_, i) => ({
    index: i + 1, turnId: `t${i + 1}`, userMsg: { role: 'user' as const, content: `a${i + 1}` }, gameText: `g${i + 1}`, summary: digest(i + 1),
  }));
const base = { promptTokens: 0, maxTokens: 0, verbatimFloor: 0, rehydrateCap: 0, actionEntities: [] as string[], keywords: [] as string[], recapPrompt: RECAP };
const WIDE = 1_000_000;
const ids = (r: { bandTurnIds: string[] }) => r.bandTurnIds;

describe('protected trimming', () => {
  const SEVEN = turnsOf(7);
  const pins = new Set(['t2', 't3']);

  it('sends every memory when they all fit', () => {
    expect(ids(buildBandedHistory({ ...base, turns: SEVEN, contextWindow: WIDE, pinnedIds: pins }))).toEqual(['t1', 't2', 't3', 't4', 't5', 't6', 't7']);
  });

  it('lets the oldest unpinned memory leave first, with the newest two and the opening held', () => {
    expect(ids(buildBandedHistory({ ...base, turns: SEVEN, contextWindow: 820 }))).toEqual(['t1', 't4', 't5', 't6', 't7']);
  });

  it('lets an oldest pin leave only after every unpinned memory', () => {
    const at = (contextWindow: number) => ids(buildBandedHistory({ ...base, turns: SEVEN, contextWindow, pinnedIds: pins }));
    expect(at(820)).toEqual(['t1', 't2', 't3', 't6', 't7']); // both unpinned middle memories gone, pins ride
    expect(at(720)).toEqual(['t1', 't3', 't6', 't7']); // the oldest pin leaves next
    expect(at(620)).toEqual(['t1', 't6', 't7']); // then the other, before the opening
  });

  it('lets the opening leave before the newest two', () => {
    const at = (contextWindow: number) => ids(buildBandedHistory({ ...base, turns: SEVEN, contextWindow, pinnedIds: pins }));
    expect(at(520)).toEqual(['t6', 't7']);
    expect(at(420)).toEqual(['t7']);
  });

  it('never trims a note, and sends no forgotten memory', () => {
    const notes = [{ id: 'n1', text: 'NOTE the player wrote', anchorTurn: 2 }];
    const tight = buildBandedHistory({ ...base, turns: SEVEN, contextWindow: 300, notes, pinnedIds: pins });
    expect(tight.bandTurnIds).toEqual([]);
    expect(tight.recap).toContain('NOTE the player wrote');
    const forgotten = buildBandedHistory({ ...base, turns: SEVEN, contextWindow: WIDE, milestoneDrop: new Set(['t4']) });
    expect(ids(forgotten)).not.toContain('t4');
    expect(ids(forgotten)).toHaveLength(6);
  });

  it('cuts the oldest pins first at the Memory Cap', () => {
    const capped = buildBandedHistory({ ...base, turns: SEVEN, contextWindow: WIDE, pinnedIds: pins, memoryLimit: 4 });
    expect(ids(capped)).toEqual(['t1', 't3', 't6', 't7']);
  });

  describe('with relevance scores', () => {
    // The pinned t3 scores lowest of all; the unprotected t2, t4 and t5 score higher.
    const scored = { ...base, turns: SEVEN, memoryPriority: 1, contextWindow: 720, relevanceScores: new Map([['t1', 0], ['t2', 0.9], ['t3', 0], ['t4', 0.8], ['t5', 0.7], ['t6', 0], ['t7', 0]]) };

    it('ranks a pinned memory out only after every unprotected one', () => {
      expect(ids(buildBandedHistory({ ...scored, pinnedIds: new Set(['t3']) }))).toEqual(['t1', 't3', 't6', 't7']);
    });

    it('lets the same low score rank it out when it is not pinned', () => {
      expect(ids(buildBandedHistory(scored))).toEqual(['t1', 't2', 't6', 't7']);
    });

    it('divides the relevant places among the unpinned memories only', () => {
      // Limit 5 with two pins leaves no relevant place: the cap counts pins as protected.
      const result = buildBandedHistory({ ...scored, contextWindow: WIDE, memoryLimit: 5, pinnedIds: new Set(['t3', 't4']) });
      expect(ids(result)).toEqual(['t1', 't3', 't4', 't6', 't7']);
    });
  });
});
