import { describe, expect, it } from 'vitest';
import { letsThrough, parseGateReply, tallyGate } from './change-gate-score';

describe('parseGateReply', () => {
  it('reads the asked fields, fenced or with extra keys', () => {
    expect(parseGateReply('```json\n{"evidence":"a cut","stats":"yes","items":"no"}\n```', ['stats', 'items'])).toEqual({ stats: true, items: false });
    expect(parseGateReply('{"stats":"no"}', ['stats'])).toEqual({ stats: false });
  });
  it('rejects a missing field, a value outside yes and no, and broken JSON', () => {
    expect(parseGateReply('{"stats":"yes"}', ['stats', 'items'])).toBeNull();
    expect(parseGateReply('{"stats":true}', ['stats'])).toBeNull();
    expect(parseGateReply('{"stats":"ye', ['stats'])).toBeNull();
    expect(parseGateReply('', ['stats'])).toBeNull();
  });
});

describe('letsThrough', () => {
  it('runs the call when the gate gave no answer', () => {
    expect(letsThrough(null, 'stats')).toBe(true);
    expect(letsThrough({ stats: false }, 'stats')).toBe(false);
    expect(letsThrough({ stats: false }, 'items')).toBe(true);
  });
});

describe('tallyGate', () => {
  it('counts recall on changed turns, skips on idle turns, and leaves toss-ups out', () => {
    expect(tallyGate([
      { want: 'yes', runs: true }, { want: 'yes', runs: false }, { want: 'no', runs: false, weight: 6 },
      { want: 'no', runs: true, weight: 2 }, { want: 'either', runs: true },
    ])).toEqual({ changed: 2, caught: 1, idle: 8, skipped: 6 });
  });
});
