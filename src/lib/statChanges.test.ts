import { describe, it, expect } from 'vitest';
import {
  normalizeStatChanges,
  parseStatUpdates,
  pageStatDeltas,
  appliedStatDeltas,
  sumDeltas,
  applyRegen,
} from './statChanges';
import { applyStatResponse } from './statRequest';
import { effectLog, settleInstants } from './modifierSettle';
import { deriveEffectiveStats } from './traitRuntime';
import type { PlayerStat } from '@/types';

const stat = (over: Partial<PlayerStat>): PlayerStat => ({
  id: '1',
  name: 'Health',
  type: 'number',
  description: '',
  min: 0,
  max: 100,
  value: 50,
  regen: 0,
  descriptors: [],
  ...over,
});

/** `stats` after one AI ask on the stat `id`, every stat live. */
const ask = (stats: PlayerStat[], { value = 0, max = 0 }: { value?: number; max?: number }, id = stats[0].id) =>
  applyStatResponse(stats, { requestId: '', diagnostics: [], updates: [{ ownerId: null, id, name: id, value, max }] }, new Set(stats.map((s) => s.id)));

describe('applyRegen', () => {
  it('moves each stat by its regen times the hours, and reports the amount by id', () => {
    const out = applyRegen([stat({ id: 'a', value: 50, regen: 2 }), stat({ id: 'b', value: 10, regen: -1 })], 3, {});
    expect(out.stats.map(s => s.value)).toEqual([56, 7]);
    expect(out.applied).toEqual({ a: 6, b: -3 });
  });

  it('reports the clamped amount, so a stat at its cap applies nothing', () => {
    const out = applyRegen([stat({ id: 'a', value: 98, regen: 5 }), stat({ id: 'b', value: 100, regen: 5 })], 1, {});
    expect(out.stats.map(s => s.value)).toEqual([100, 100]);
    expect(out.applied).toEqual({ a: 2 });
  });

  it('leaves a disabled stat where it was', () => {
    const out = applyRegen([stat({ id: 'a', value: 50, regen: 2 })], 1, { a: false });
    expect(out.stats[0].value).toBe(50);
    expect(out.applied).toEqual({});
  });

  it('does not mutate its input', () => {
    const input = [stat({ id: 'a', value: 50, regen: 2 })];
    applyRegen(input, 1, {});
    expect(input[0].value).toBe(50);
  });

  it('lands as an Instant write from Regen, which the player\'s log leaves out', () => {
    const settled = settleInstants([stat({ id: 'a', value: 50, regen: 2 })], [{ source: { kind: 'regen' }, values: { a: 2 } }], 'hero');
    expect(settled.events).toEqual([{ kind: 'change', effectName: 'Regen', source: { kind: 'regen' }, holderId: 'hero', statId: 'a', statName: 'Health', facet: 'value', amount: 2 }]);
    expect(effectLog({ events: settled.events, playerDiagnostics: [] })).toEqual([]);
  });
});

describe('pageStatDeltas', () => {
  const resolve = (value: number, over: Partial<PlayerStat> = {}) =>
    stat({ name: 'Resolve', min: 0, max: 10, value, ...over });
  const coin = (value: number, over: Partial<PlayerStat> = {}) =>
    stat({ name: 'Coin', min: 0, max: 100, value, ...over });

  it('diffs each stat against the previous turn', () => {
    const cur = [resolve(7), coin(20)];
    const prev = [resolve(5), coin(30)];
    expect(pageStatDeltas(cur, prev)).toEqual({ resolve: 2, coin: -10 });
  });

  it('falls back to `starting` when there is no previous turn (the opening turn)', () => {
    const cur = [resolve(5, { starting: 3 }), coin(30, { starting: 25 })];
    expect(pageStatDeltas(cur, undefined)).toEqual({ resolve: 2, coin: 5 });
  });

  it('falls back to `min` when the opening turn has no `starting`', () => {
    expect(pageStatDeltas([resolve(4)], undefined)).toEqual({ resolve: 4 }); // min 0
  });

  it('uses `starting` for a stat absent from the previous turn (newly added mid-game)', () => {
    const cur = [resolve(7), coin(30, { starting: 25 })];
    const prev = [resolve(5)]; // Coin did not exist last turn
    expect(pageStatDeltas(cur, prev)).toEqual({ resolve: 2, coin: 5 });
  });

  it('reports 0 for an unchanged stat', () => {
    expect(pageStatDeltas([resolve(5)], [resolve(5)])).toEqual({ resolve: 0 });
  });
});

describe('appliedStatDeltas', () => {
  const stat = (name: string, value: number, over: Partial<PlayerStat> = {}): PlayerStat => ({
    id: name, name, type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], value, ...over,
  });

  it('reports the actual value movement, keyed by lowercased name, omitting unchanged stats', () => {
    const before = [stat('Health', 80), stat('Coin', 20)];
    const after = [stat('Health', 90), stat('Coin', 20)];
    expect(appliedStatDeltas(before, after)).toEqual({ health: 10 });
  });

  it('is empty when a change was clamped away (the capped-stat bug)', () => {
    // AI asked for +10 Health but it was already at max — the settle clamps, so the value held.
    const before = [stat('Health', 100)];
    expect(appliedStatDeltas(before, ask(before, { value: 10 }).stats)).toEqual({});
  });

  it('matches the raw request only when nothing is clamped', () => {
    const before = [stat('Rampage', 30)];
    expect(appliedStatDeltas(before, ask(before, { value: 5 }).stats)).toEqual({ rampage: 5 });
  });
});

describe('sumDeltas', () => {
  it('adds a stat that moved in both runs and keeps one that moved in a single run', () => {
    expect(sumDeltas({ health: 10, mana: -2 }, { health: 5, rage: 1 })).toEqual({ health: 15, mana: -2, rage: 1 });
  });

  it('drops a stat the two runs return to where it began', () => {
    expect(sumDeltas({ health: 10 }, { health: -10 })).toEqual({});
  });

  it('leaves both inputs as they were', () => {
    const first = { health: 10 };
    sumDeltas(first, { health: 1 });
    expect(first).toEqual({ health: 10 });
  });
});

describe('normalizeStatChanges', () => {
  it('merges objects, lowercases keys, and sums repeated names', () => {
    expect(normalizeStatChanges([{ Health: 5 }, { health: -2 }, { Mana: 3 }])).toEqual({
      health: 3,
      mana: 3,
    });
  });

  it('returns {} for an empty array', () => {
    expect(normalizeStatChanges([])).toEqual({});
  });
});

describe('an AI value ask', () => {
  it('applies a delta and clamps to max', () => {
    expect(ask([stat({ value: 50, max: 100 })], { value: 60 }).stats[0].value).toBe(100);
  });

  it('applies a negative delta and clamps to min', () => {
    expect(ask([stat({ value: 50, min: 0 })], { value: -60 }).stats[0].value).toBe(0);
  });

  it('respects noIncrease and noDecrease', () => {
    expect(ask([stat({ value: 50, noIncrease: true })], { value: 10 }).stats[0].value).toBe(50);
    expect(ask([stat({ value: 50, noDecrease: true })], { value: -10 }).stats[0].value).toBe(50);
  });

  it('moves only the stat it names', () => {
    const stats = [stat({ id: 'h', name: 'Health', value: 50 }), stat({ id: 'm', name: 'Mana', value: 10 })];
    expect(ask(stats, { value: 5 }, 'h').stats.map((s) => s.value)).toEqual([55, 10]);
  });

  it('returns the same object reference for unchanged stats (no needless re-renders)', () => {
    const s = stat({ value: 50 });
    expect(ask([s, stat({ id: 'other' })], { value: 5 }, 'other').stats[0]).toBe(s);
  });

  it('lands through the settle as an Instant write from the AI, logged under Narration', () => {
    const { events } = ask([stat({ value: 50 })], { value: -5, max: 10 });
    expect(events.map((event) => event.kind === 'change' && event.source)).toEqual([{ kind: 'ai' }, { kind: 'ai' }]);
    expect(effectLog({ events, playerDiagnostics: [] })).toEqual(['Narration: Max Health +10', 'Narration: Health -5']);
  });
});

describe('parseStatUpdates', () => {
  it('splits value changes from MAX changes and lowercases/sums keys', () => {
    const { values, maxes } = parseStatUpdates('Health: 5\nhealth: -2\nStamina: 10 MAX');
    expect(values).toEqual({ health: 3 });
    expect(maxes).toEqual({ stamina: 10 });
  });

  it('detects MAX as a whole word anywhere, not as a substring', () => {
    const { values, maxes } = parseStatUpdates('Mana: MAX 7\nGrit: 4 (almost maxed)');
    expect(maxes).toEqual({ mana: 7 });
    // "maxed" must NOT be treated as a MAX change
    expect(values).toEqual({ grit: 4 });
  });

  it('rounds decimals and ignores lines without a colon or number', () => {
    const { values } = parseStatUpdates('Health: 2.5\njust some prose\nMana:\nLuck: +3');
    expect(values).toEqual({ health: 3, luck: 3 });
  });

  it('returns empty maps for empty input', () => {
    expect(parseStatUpdates('')).toEqual({ values: {}, maxes: {} });
  });

  it('skips display-format echoes (a number followed by "/") instead of mis-applying them', () => {
    // A weak model sometimes echoes the shown value "25/100 (Winded)"; that must not apply as +25.
    expect(parseStatUpdates('Vigor: 25/100 (Winded)')).toEqual({ values: {}, maxes: {} });
    // But real deltas and MAX changes (no fraction) still parse.
    const { values, maxes } = parseStatUpdates('Vigor: -15\nResolve: +2\nHealth: 10 MAX');
    expect(values).toEqual({ vigor: -15, resolve: 2 });
    expect(maxes).toEqual({ health: 10 });
  });

  it('strips leading/trailing markdown a model copies from the bulleted stat list', () => {
    // Decorated names ("- **Vigor:**", "**Resolve:**") should match; decoration never changes the stat.
    const { values } = parseStatUpdates('- **Vigor:** 5\n**Resolve:** -3\n- Luck: 2');
    expect(values).toEqual({ vigor: 5, resolve: -3, luck: 2 });
    // Decoration + a fraction echo is still dropped (guard runs after the key resolves).
    expect(parseStatUpdates('- **Vigor:** 5/100')).toEqual({ values: {}, maxes: {} });
  });
});

describe('an AI max ask on a code-set max', () => {
  // Base 60 under code; the code delta sets the cap to 40.
  const coded = (over: Partial<PlayerStat> = {}) => stat({
    value: 40, min: 0, max: 40, baseMin: 0, baseMax: 60, baseRegen: 0, codeDelta: { max: -20 }, ...over,
  });

  it('moves the code-set cap by the ask into the base, and the next derive keeps both moves', () => {
    const raised = ask([coded()], { max: 20 }).stats[0];
    expect(raised).toMatchObject({ max: 60, value: 40, baseMax: 80, codeDelta: { max: -20 } });
    expect(deriveEffectiveStats([raised], [])[0].max).toBe(60);
    const lowered = ask([coded()], { max: -30 }).stats[0];
    expect(lowered).toMatchObject({ max: 10, value: 10, baseMax: 30 });
    expect(deriveEffectiveStats([lowered], [])[0].max).toBe(10);
  });

  it('books only what the floor lets the cap move', () => {
    const floored = coded({ min: 30, baseMin: 30, value: 40 });
    const once = ask([floored], { max: -30 }).stats[0];
    expect(once).toMatchObject({ max: 30, baseMax: 50 });
    expect(ask([once], { max: -30 }).stats[0]).toMatchObject({ max: 30, baseMax: 50 });
  });

  it('books nothing for an ask the flags refuse', () => {
    const refused = coded({ noIncreaseMax: true });
    expect(ask([refused], { max: 20 }).stats[0]).toBe(refused);
  });
});

describe('an AI max ask', () => {
  it('raises the max without changing the current value', () => {
    const [out] = ask([stat({ value: 50, max: 100 })], { max: 20 }).stats;
    expect(out.max).toBe(120);
    expect(out.value).toBe(50);
  });

  it('re-clamps the value down when the max drops below it', () => {
    const [out] = ask([stat({ value: 100, max: 100 })], { max: -40 }).stats;
    expect(out.max).toBe(60);
    expect(out.value).toBe(60);
  });

  it('floors the new max at the stat min', () => {
    const [out] = ask([stat({ value: 50, min: 0, max: 100 })], { max: -999 }).stats;
    expect(out.max).toBe(0);
    expect(out.value).toBe(0);
  });

  it('respects noIncreaseMax and noDecreaseMax', () => {
    expect(ask([stat({ max: 100, noIncreaseMax: true })], { max: 10 }).stats[0].max).toBe(100);
    expect(ask([stat({ max: 100, noDecreaseMax: true })], { max: -10 }).stats[0].max).toBe(100);
  });

  it('leaves a stat with no base yet without one, so its recovery reads the moved cap once', () => {
    const [out] = ask([stat({ value: 50, max: 100 })], { max: 20 }).stats;
    expect(out.max).toBe(120);
    expect(out.baseMax).toBeUndefined();
  });

  it('keeps a hidden stat\'s change out of the player\'s log', () => {
    const { stats, events } = ask([stat({ value: 50, hidden: true })], { value: 5, max: 10 });
    expect(stats[0]).toMatchObject({ value: 55, max: 110 });
    expect(effectLog({ events, playerDiagnostics: [] })).toEqual([]);
  });

  it('never moves a percentage stat’s pinned max', () => {
    expect(ask([stat({ type: 'percentage', max: 100 })], { max: 20 }).stats[0].max).toBe(100);
  });
});
