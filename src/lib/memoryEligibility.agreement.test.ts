import { describe, it, expect } from 'vitest';
import { buildBandedHistory, type BandTurn } from './turnBanding';
import { agedMilestoneCandidates, memoryEligibility } from './milestoneMemory';
import { buildPlannerBand } from './turnPipeline/plannerBand';
import { storySoFar } from './formaquestion/storySoFar';

const FLOOR = 2;
const turns: BandTurn[] = Array.from({ length: 10 }, (_, i) => ({
  index: i + 1, turnId: `t${i + 1}`, userMsg: { role: 'user', content: `a${i + 1}` }, gameText: `g${i + 1}`, summary: `Digest${i + 1}.`,
}));
const memoryOf = (text: string) => [...text.matchAll(/Digest\d+\./g)].map((m) => m[0]);

describe('which memories are eligible', () => {
  // t3 forgotten by the player, t5 pinned; the selector's verdict is still in force until it is removed.
  const pins = { t3: 'drop', t5: 'keep' } as const;
  const { drop, pinned } = memoryEligibility(agedMilestoneCandidates(turns, FLOOR), null, pins);

  it('marks the forgotten memory out and the pinned one held', () => {
    expect([...drop]).toEqual(['t3']);
    expect([...pinned]).toEqual(['t5']);
  });

  it('gives narration, the planner and Formaquestion the same memories', () => {
    const narration = buildBandedHistory({
      ...{ promptTokens: 0, maxTokens: 0, rehydrateCap: 0, actionEntities: [], keywords: [], recapPrompt: 'Recap.' },
      turns, contextWindow: 1_000_000, verbatimFloor: FLOOR, milestoneDrop: drop, pinnedIds: pinned,
    }).recap;
    const planner = buildPlannerBand({
      turns, template: 'Plan.', ctx: {}, contextWindow: 1_000_000, verbatimFloor: FLOOR, milestoneDrop: drop, pinnedIds: pinned,
      recapPrompt: 'Recap.', relevanceScores: null, memoryLimit: null, memoryPriority: 0, memoryFloor: FLOOR, stickyIds: null, notes: [], fallbackLastStory: '',
    }).recap;
    const help = storySoFar({ turns, memoryDigests: true, verbatimFloor: FLOOR, milestoneDrop: drop, pinnedIds: pinned, stripMedia: false }).memories;
    const expected = ['Digest1.', 'Digest2.', 'Digest4.', 'Digest5.', 'Digest6.', 'Digest7.', 'Digest8.'];
    expect(memoryOf(narration)).toEqual(expected);
    expect(memoryOf(planner)).toEqual(expected);
    expect(memoryOf(help)).toEqual(expected);
  });

  it('trims a tight Formaquestion story the way the band does: the unpinned oldest first', () => {
    const long = turns.map((t) => ({ ...t, summary: `${t.summary} ${'x'.repeat(300)}` }));
    const story = (budget?: number) =>
      storySoFar({ turns: long, memoryDigests: true, verbatimFloor: FLOOR, milestoneDrop: drop, pinnedIds: new Set(['t2']), stripMedia: false, budget });
    const tight = story(story().text.length - 310); // one memory too many
    const kept = memoryOf(tight.memories);
    expect(kept.length).toBeLessThan(7);
    expect(kept).toContain('Digest1.'); // opening
    expect(kept).toContain('Digest2.'); // the oldest, held by its pin
    expect(kept).not.toContain('Digest4.'); // the oldest unpinned
  });
});
