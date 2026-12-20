import { describe, it, expect } from 'vitest';
import { milestoneCandidates, agedMilestoneCandidates, memoryEligibility } from './milestoneMemory';
import { buildBandedHistory, type BandTurn } from './turnBanding';
import type { ChatMessage } from '@/types';

/** A digest-carrying turn; `summary: undefined` models a turn whose digest hasn't been written yet. */
function turn(i: number, summary?: string): BandTurn {
  return {
    index: i * 2 + 1,
    turnId: `t${i}`,
    userMsg: { role: 'user', content: `action ${i}` } as ChatMessage,
    gameText: `narration ${i}`,
    summary,
  };
}

const turns = (n: number) => Array.from({ length: n }, (_, i) => turn(i, `digest ${i}`));

describe('milestoneCandidates', () => {
  it('lists every digest-carrying turn — a memory shows the turn it forms, floor included', () => {
    const list = turns(4);
    list[1] = turn(1, undefined); // digest not yet written
    expect(milestoneCandidates(list).map((t) => t.turnId)).toEqual(['t0', 't2', 't3']);
  });
});

describe('agedMilestoneCandidates', () => {
  it('returns the digest-carrying turns past the floor, chronological', () => {
    expect(agedMilestoneCandidates(turns(3), 3)).toEqual([]);
    const list = turns(6);
    list[1] = turn(1, undefined); // digest not yet written
    expect(agedMilestoneCandidates(list, 3).map((t) => t.turnId)).toEqual(['t0', 't2']);
  });
});

describe('memoryEligibility', () => {
  it('leaves out only what the player forgot, and holds what the player pinned', () => {
    const { drop, pinned } = memoryEligibility(turns(4), { t1: 'drop', t2: 'keep' });
    expect([...drop]).toEqual(['t1']);
    expect([...pinned]).toEqual(['t2']);
  });

  it('keeps every memory with no pins', () => {
    expect(memoryEligibility(turns(4)).drop.size).toBe(0);
  });
});

describe('buildBandedHistory milestone filtering', () => {
  const args = {
    contextWindow: 100000,
    promptTokens: 0,
    maxTokens: 0,
    verbatimFloor: 3,
    keywords: [],
    actionEntities: [],
    rehydrateCap: 0,
    recapPrompt: 'Recap the story so far.',
  };

  it('drops exactly the given turn ids from the digest band', () => {
    const list = turns(12);
    const { messages, counts } = buildBandedHistory({ ...args, turns: list, milestoneDrop: new Set(['t0', 't2']) });
    const joined = messages.map((m) => m.content).join('\n');
    expect(joined).not.toContain('digest 0');
    expect(joined).toContain('digest 1');
    expect(joined).not.toContain('digest 2');
    expect(joined).toContain('narration 11'); // floor untouched
    expect(counts.turnsSelectedOut).toBe(2);
  });

  it('an empty or absent drop set filters nothing', () => {
    const list = turns(12);
    const { counts } = buildBandedHistory({ ...args, turns: list, milestoneDrop: new Set() });
    expect(counts.turnsSelectedOut).toBe(0);
    expect(buildBandedHistory({ ...args, turns: list }).counts.turnsSelectedOut).toBe(0);
  });
});
