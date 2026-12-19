import { describe, expect, it } from 'vitest';
import { DROP_RATE, FALLBACK_RATE, fillerClauses, inHalf, memoryOf, muted, stripFiller } from './memory-long-arms';
import { loadLongScript, type Verdicts } from './memory-long';
import { bootstrap, paired, type Item } from './memory-long-stats';

const verdicts = (stretch: Record<string, number[]>, incomplete = false): Verdicts =>
  ({ model: 'm', endpoint: 'e', replies: [], malformed: 0, snapshots: {}, stretch, incomplete });
const ids = (xs: number[]) => new Set(xs.map((i) => `t${i}`));

describe('memoryOf', () => {
  const stored = verdicts({ '248': [3, 5], '255': [3, 5, 9], '259': [3, 5, 9, 20], '467': [1], '473': [1, 2], '479': [1, 2, 3] });

  it('keeps every memory for keep and mute', () => {
    for (const arm of ['keep', 'mute'] as const) expect(memoryOf(arm, 'noir', stored, { turns: 256, at: 260 }).drop.size).toBe(0);
  });

  it('lets go what the verdicts let go through the turn before the fork', () => {
    expect(memoryOf('today', 'noir', stored, { turns: 256, at: 260 }).drop).toEqual(ids([3, 5, 9]));
    expect(memoryOf('today-b', 'noir', stored, { turns: 256, at: 260 }).drop).toEqual(ids([3, 5, 9]));
  });

  it('reads the questions at the checkpoint from the last judged turn', () => {
    expect(memoryOf('today', 'noir', stored, { turns: 261, at: 260 }).drop).toEqual(ids([3, 5, 9, 20]));
  });

  it('falls back to a 60% hash drop when the verdicts are missing or incomplete', () => {
    for (const v of [null, verdicts({ '255': [3] }, true)]) {
      const m = memoryOf('today', 'noir', v, { turns: 256, at: 260 });
      expect(m.fallback).toBe(true);
      expect(m.drop.size / 255).toBeGreaterThan((FALLBACK_RATE - 10) / 100);
      expect(m.drop.size / 255).toBeLessThan((FALLBACK_RATE + 10) / 100);
    }
  });

  it('drops about 40% of the memories by hash and never the opening', () => {
    const m = memoryOf('drop', 'noir', stored, { turns: 481, at: 480 });
    expect(m.drop.has('t0')).toBe(false);
    expect(m.drop.size / 480).toBeGreaterThan((DROP_RATE - 6) / 100);
    expect(m.drop.size / 480).toBeLessThan((DROP_RATE + 6) / 100);
  });

  it('switch holds today until six turns before the fork, then keeps everything', () => {
    expect(memoryOf('switch', 'noir', stored, { turns: 480, at: 480 }).drop).toEqual(ids([1, 2]));
    expect(memoryOf('switch', 'noir', stored, { turns: 480, at: 480 }).trimming).toBe('new');
  });
});

describe('fork actions', () => {
  it('strips a clause the script repeats and keeps one it does not', () => {
    const s = loadLongScript('noir');
    const fillers = fillerClauses({ ...s, steps: Array.from({ length: 9 }, () => ({ action: 'I wait, trying not to draw attention.', summary: 'x' })) });
    expect(stripFiller('I check the door, trying not to draw attention.', fillers)).toBe('I check the door.');
    expect(stripFiller('I check the door, and ask for his order.', fillers)).toBe('I check the door, and ask for his order.');
  });

  it('puts about half the forks in the half-size set', () => {
    const n = Array.from({ length: 200 }, (_, i) => inHalf('noir', `cue:k${i}@250`)).filter(Boolean).length;
    expect(n).toBeGreaterThan(70);
    expect(n).toBeLessThan(130);
  });

  it('draws each id on its own, not on the sum of its characters', () => {
    const ids = Array.from({ length: 60 }, (_, i) => `cue:k${i}@250`);
    const flipped = ids.map((id) => id.replace('@250', '@205'));
    expect(ids.map((id) => inHalf('noir', id))).not.toEqual(flipped.map((id) => inHalf('noir', id)));
    expect(ids.map((id) => muted('noir', id))).not.toEqual(ids.map((id) => inHalf('noir', id)));
  });
});

describe('bootstrap', () => {
  const items = (values: number[]): Item[] => values.map((value, i) => ({ script: `s${i % 2}`, cluster: `c${Math.floor(i / 2) % 2}`, id: `i${i}`, value }));

  it('has no spread when every item agrees', () => {
    const d = bootstrap(items(Array(40).fill(-5)), 0.05, 500);
    expect([d.mean, d.low, d.high]).toEqual([-5, -5, -5]);
  });

  it('widens with fewer items and brackets the mean', () => {
    const noisy = (n: number) => Array.from({ length: n }, (_, i) => (Math.floor(i / 4) % 2 ? 40 : -40));
    const wide = bootstrap(items(noisy(8)), 0.05, 2000);
    const narrow = bootstrap(items(noisy(160)), 0.05, 2000);
    expect(wide.mean - wide.low).toBeGreaterThan(narrow.mean - narrow.low);
    expect(narrow.low).toBeLessThan(narrow.mean);
  });

  it('pairs items by script and id and drops an item one arm lacks', () => {
    const a = items([10, 20, 30]);
    const b = items([1, 2]);
    expect(paired(a, b).map((i) => i.value)).toEqual([9, 18]);
  });
});
