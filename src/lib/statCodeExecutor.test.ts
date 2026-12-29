/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { clampToOwnRange, executeStatCode, type SandboxPlaceholderNode, type SandboxTrait, type StatCodeRunOptions } from './statCodeExecutor';
import { phMap, phNode, phUnpin, phWrite } from '@/test/sandboxPlaceholders';
import { PLACEHOLDER_ENTRY_MEMBERS } from './statCodePaths';
import type { Stat } from '@/types';
import { codeAt } from '@/test/scriptFixtures';
import { onSteppedClock } from '@/test/steppedClock';
import { migrateWorld } from './version';

const makeStat = (over: Partial<Stat>): Stat => ({
  id: '1',
  name: 'Stat',
  type: 'number',
  description: '',
  min: 0,
  max: 100,
  value: 0,
  regen: 0,
  descriptors: [],
  ...over,
});

describe('executeStatCode', () => {
  // The function logs to console.error on its error paths by design; keep test output clean.
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('returns null value and no error for empty / blank code', async () => {
    expect(await executeStatCode('', [], makeStat({}))).toEqual({ value: null, error: null });
    expect(await executeStatCode('   ', [], makeStat({}))).toEqual({ value: null, error: null });
  });

  it('returns a numeric result', async () => {
    expect(await executeStatCode('return 42;', [], makeStat({}))).toEqual({ value: 42, error: null });
  });

  it('hands back a returned number as written, for the turn to clamp once every bound has landed', async () => {
    const stat = makeStat({ min: 0, max: 50 });
    expect((await executeStatCode('return 999;', [], stat)).value).toBe(999);
    expect((await executeStatCode('return -999;', [], stat)).value).toBe(-999);
  });

  it('errors when the code does not return a number', async () => {
    const res = await executeStatCode('return "nope";', [], makeStat({}));
    expect(res.value).toBeNull();
    expect(res.error).toMatch(/number/i);
  });

  it('errors when the code throws', async () => {
    const res = await executeStatCode('throw new Error("boom");', [], makeStat({}));
    expect(res.value).toBeNull();
    expect(res.error).toContain('boom');
  });

  it('can read other stats via the stats argument', async () => {
    const stats = [makeStat({ name: 'Strength', value: 7 })];
    const res = await executeStatCode(
      'return stats.Strength.value * 2;',
      stats,
      makeStat({ max: 100 }),
    );
    expect(res.value).toBe(14);
  });

  it('runs in an isolated VM with no host globals (fetch/window/localStorage)', async () => {
    const res = await executeStatCode(
      `return (typeof fetch === 'undefined'
        && typeof window === 'undefined'
        && typeof localStorage === 'undefined'
        && typeof XMLHttpRequest === 'undefined') ? 1 : 0;`,
      [],
      makeStat({}),
    );
    expect(res).toEqual({ value: 1, error: null });
  });

  it('kills a runaway loop via the interrupt handler instead of hanging', async () => {
    const res = await onSteppedClock(20, () => executeStatCode('while (true) {}', [], makeStat({})));
    expect(res.value).toBeNull();
    expect(res.error).toMatch(/timed out/i);
  });

  it('provides a console.log shim inside the VM', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const res = await executeStatCode('console.log("hello", 5); return 1;', [], makeStat({}));
    expect(res).toEqual({ value: 1, error: null });
    expect(log).toHaveBeenCalledWith('Console output:', 'hello 5\n');
  });
});

describe('executeStatCode stats map', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  const health = makeStat({ id: 'h', name: 'Health', value: 70 });
  const vision = makeStat({ id: 'v', name: 'Night Vision', value: 30 });
  const me = makeStat({ id: 'me', name: 'Mood', value: 40, max: 1000 });
  const stats = [health, vision, me];
  const run = (code: string, list: Stat[] = stats, self: Stat = me) => executeStatCode(code, list, self);

  it('reads a stat by name, with brackets for a name with a space', async () => {
    await expect(run('return stats.Health.value + stats["Night Vision"].value;')).resolves.toEqual({ value: 100, error: null });
  });

  it('is not an array, so a find lookup fails the run', async () => {
    await expect(run('return typeof stats.find === "function" || Array.isArray(stats) ? 0 : 1;'))
      .resolves.toEqual({ value: 1, error: null });
    await expect(run('return stats.find(s => s.name === "Health").value;')).resolves.toMatchObject({ value: null, kind: 'throw' });
  });

  it('makes self the very entry the map holds under its name', async () => {
    await expect(run('return self === stats[self.name] && self === stats.Mood ? 1 : 0;')).resolves.toEqual({ value: 1, error: null });
  });

  it('reads an unknown name as a blank entry: the entry shape, names empty, every number zero', async () => {
    const code = `const blank = stats.Nope;
      const zeroed = (o) => Object.entries(o).every(([k, v]) => k === 'category' ? v === 'stat' : typeof v === 'object' ? zeroed(v) : v === 0 || v === '' || v === false);
      return Object.keys(blank).join() === Object.keys(stats.Health).join() && zeroed(blank) && zeroed(blank.previous)
        && blank.max === 0 && !('Nope' in stats) && stats.toString.value === 0 ? 1 : 0;`;
    await expect(run(code)).resolves.toEqual({ value: 1, error: null });
  });

  it('keeps the last authored of two stats sharing a name, and a self that loses its name stands alone', async () => {
    const first = makeStat({ id: 'h1', name: 'Health', value: 10 });
    const last = makeStat({ id: 'h2', name: 'Health', value: 20 });
    await expect(run('return stats.Health.id === "h2" ? stats.Health.value : 0;', [first, last], me))
      .resolves.toEqual({ value: 20, error: null });
    await expect(run('return self !== stats.Health && self.id === "h1" ? self.value : 0;', [first, last], first))
      .resolves.toEqual({ value: 10, error: null });
  });

  it('iterates every stat with Object.values', async () => {
    await expect(run('return Object.values(stats).reduce((sum, s) => sum + s.value, 0);')).resolves.toEqual({ value: 140, error: null });
  });

  it('writes another stat through the map, and drops and reports an entry replaced whole', async () => {
    await expect(run('stats.Health.value = 1; stats["Night Vision"] = 5;')).resolves.toEqual({
      value: null, error: null, statWrites: [{ id: 'h', name: 'Health', value: 1 }], readOnlyWrites: ['stats["Night Vision"]'],
    });
  });
});

describe('executeStatCode self and turn inputs', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  const me = makeStat({ id: 'me', name: 'Mood', value: 40 });
  const other = makeStat({ id: 'other', name: 'Health', value: 70 });
  const stats = [other, me];
  const run = (code: string, readings?: StatCodeRunOptions['readings']) =>
    executeStatCode(code, stats, me, { readings });

  it('injects self as the very entry that sits in stats', async () => {
    expect((await run('return self === stats.Mood ? 1 : 0;')).value).toBe(1);
  });

  /** The whole `delta` of `target` as the sandbox reads it. */
  const readDelta = async (readings?: StatCodeRunOptions['readings'], target = 'self') => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const res = await executeStatCode(`console.log(JSON.stringify(${target}.delta));`, stats, me, { readings });
    expect(res.error).toBeNull();
    // The main thread logs the run's whole output under one label.
    return JSON.parse(String(log.mock.calls[0]?.[1]));
  };
  const zero = { value: 0, min: 0, max: 0, regen: 0 };

  it('carries the turn inputs on every entry, not only on self', async () => {
    const turn = {
      other: {
        previous: makeStat({ id: 'other', name: 'Health', value: 90, max: 100 }),
        delta: { ai: { value: -25, max: 10 }, regen: { value: 5 } },
      },
    };
    expect(await readDelta(turn, 'stats.Health')).toEqual({
      ai: { ...zero, value: -25, max: 10 },
      regen: { ...zero, value: 5 },
      total: { ...zero, value: -20, max: 10 },
      actual: { ...zero, value: -20 },
    });
  });

  it('reads actual as the current numbers minus previous, field by field', async () => {
    const turn = { me: { previous: makeStat({ id: 'me', value: 30, min: 5, max: 80, regen: 2 }) } };
    expect((await readDelta(turn)).actual).toEqual({ value: 10, min: -5, max: 20, regen: -2 });
  });

  it('reads an untouched turn when the caller passes no inputs', async () => {
    expect(await readDelta()).toEqual({ ai: zero, regen: zero, total: zero, actual: zero });
    expect((await run('return self.previous.value === 40 && self.previous.max === 100 ? 1 : 0;')).value).toBe(1);
  });

  it('injects neither requested nor regenApplied', async () => {
    const res = await run('return "requested" in self || "regenApplied" in self || "requested" in stats.Health ? 1 : 0;');
    expect(res.value).toBe(0);
  });

  it('freezes delta at every depth, so a write to it changes nothing', async () => {
    const turn = { me: { delta: { ai: { value: 7 } } } };
    const code = 'self.delta.ai.value = 99; self.delta.total = null; stats.Health.delta.actual.max = 5;'
      + ' return self.delta.ai.value + self.delta.total.value + stats.Health.delta.actual.max;';
    expect((await run(code, turn)).value).toBe(14);
  });

  it('carries previous as the whole stat, not only value and max', async () => {
    const res = await run(
      'return self.previous.id === "me" && self.previous.name === "Mood" && self.previous.regen === 0 ? 1 : 0;',
    );
    expect(res.value).toBe(1);
  });

  it('freezes previous, so a write to it changes nothing', async () => {
    const res = await run('self.previous.value = 999; return self.previous.value;');
    expect(res.value).toBe(40);
  });

  it('sets the value from a self.value write with no return', async () => {
    expect(await run('self.value = 12;')).toEqual({ value: 12, error: null });
  });

  it('lets a number return win over a self.value write', async () => {
    expect((await run('self.value = 12; return 30;')).value).toBe(30);
  });

  it('reports no write when the code neither returns nor changes self.value', async () => {
    expect(await run('const x = self.value * 2;')).toEqual({ value: null, error: null });
    expect(await run('self.value = self.value; return undefined;')).toEqual({ value: null, error: null });
  });

  it('hands back a self.value write as written', async () => {
    expect((await run('self.value = 500;')).value).toBe(500);
  });

  it('fails on a non-number return even after a valid write', async () => {
    const res = await run('self.value = 12; return null;');
    expect(res).toMatchObject({ value: null, kind: 'non-number' });
  });

  it('fails when self.value is written with something other than a number', async () => {
    expect(await run('self.value = "high";')).toMatchObject({ value: null, kind: 'non-number' });
  });

  it('lets a number return win over a non-number self.value write', async () => {
    expect(await run('self.value = "high"; return 30;')).toEqual({ value: 30, error: null });
  });

  it('discards a write when the code throws after making it', async () => {
    expect(await run('self.value = 12; throw new Error("late");')).toMatchObject({ value: null, kind: 'throw' });
  });

  it('reads its own write to another stat entry back in the same run', async () => {
    expect(await run('stats.Health.value = 1; return stats.Health.value;'))
      .toEqual({ value: 1, error: null, statWrites: [{ id: 'other', name: 'Health', value: 1 }] });
  });
});

describe('executeStatCode bound writes', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  const me = makeStat({ id: 'me', min: 10, max: 100, value: 40, regen: 2 });
  const run = (code: string) => executeStatCode(code, [me], me);

  it('reads each bound the code assigned back out, changed or not, and leaves the rest out', async () => {
    expect(await run('self.min = 5; self.max = 60; self.regen = -1;'))
      .toEqual({ value: null, error: null, bounds: { min: 5, max: 60, regen: -1 } });
    expect(await run('self.max = 60; self.regen = self.regen;'))
      .toEqual({ value: null, error: null, bounds: { max: 60, regen: 2 } });
    expect(await run('return self.max;')).toEqual({ value: 100, error: null });
  });

  it('hands back a value write beside the bounds the same run wrote, unclamped', async () => {
    expect(await run('self.max = 30; self.value = 90;')).toEqual({ value: 90, error: null, bounds: { max: 30 } });
    expect(await run('self.min = 50; return 20;')).toEqual({ value: 20, error: null, bounds: { min: 50 } });
  });

  it('clamps to the range the run left on itself, the written max floored at the written min', () => {
    expect(clampToOwnRange(90, me, { max: 30 })).toBe(30);
    expect(clampToOwnRange(20, me, { min: 50 })).toBe(50);
    expect(clampToOwnRange(0, me, { min: 70, max: 20 })).toBe(70);
    expect(clampToOwnRange(500, me)).toBe(100);
    expect(clampToOwnRange(0, me)).toBe(10);
    expect(clampToOwnRange(3, me, { min: 5 })).toBe(10);
  });

  it('fails the run on a bound that is not a finite number, discarding every write', async () => {
    for (const code of ['self.max = "high"; self.value = 5;', 'self.min = NaN;', 'self.regen = Infinity;']) {
      expect(await run(code), code).toMatchObject({ value: null, kind: 'non-number' });
      expect((await run(code)).bounds, code).toBeUndefined();
    }
  });

  it.each(['value', 'min', 'max', 'regen'])('fails the run on null written to self.%s, discarding every write', async (field) => {
    const res = await run(`self.max = 60; self.${field} = null;`);
    expect(res).toMatchObject({ value: null, kind: 'non-number' });
    expect(res.bounds).toBeUndefined();
  });

  it('discards a bound write when the code throws after making it', async () => {
    const res = await run('self.max = 60; throw new Error("late");');
    expect(res).toMatchObject({ value: null, kind: 'throw' });
    expect(res.bounds).toBeUndefined();
  });
});

describe('executeStatCode on the bundled worlds', () => {
  const worlds = import.meta.glob<{ default: { stats?: Stat[] } }>('../defaultworlds/*.json', { eager: true });
  const coded = Object.entries(worlds).flatMap(([path, world]) => {
    const stats = migrateWorld(world.default).stats ?? [];
    return stats.filter(s => codeAt(s)?.trim()).map(s => [path, s.name, s, stats] as const);
  });

  it('finds stat code to run, so the guard below is not vacuous', () => {
    expect(coded.length).toBeGreaterThan(0);
  });

  it.each(coded)('%s: %s still returns a number', async (_path, _name, stat, stats) => {
    const res = await executeStatCode(codeAt(stat) ?? '', stats, stat);
    expect(res.error).toBeNull();
    expect(typeof res.value).toBe('number');
  });
});

describe('executeStatCode clock', () => {
  const big = makeStat({ max: 100000 });
  const run = (code: string, clock?: StatCodeRunOptions['clock']) =>
    executeStatCode(code, [], big, { clock });

  it('exposes the turn duration, and defaults it to the flat hour when no clock is given', async () => {
    expect((await run('return clock.deltaHours;', { deltaHours: 8 })).value).toBe(8);
    expect((await run('return clock.deltaHours;')).value).toBe(1);
  });

  it('exposes total elapsed hours, defaulting to one turn having closed', async () => {
    expect((await run('return clock.elapsedHours;', { elapsedHours: 30 })).value).toBe(30);
    expect((await run('return clock.elapsedHours;')).value).toBe(1);
  });

  it('reports day and daypart at the END of the turn', async () => {
    // Default calendar opens at 08:00, so 30 elapsed hours lands on day 2 at 14:00 — afternoon.
    expect((await run('return clock.day;', { elapsedHours: 30, deltaHours: 1 })).value).toBe(2);
    expect((await run("return clock.daypart === 'afternoon' ? 1 : 0;", { elapsedHours: 30, deltaHours: 1 })).value).toBe(1);
  });

  it('reports the start of the turn separately, so a long turn can cross dayparts', async () => {
    // Sleep beginning at 15:00 on day 1 (elapsed 7) and running 8 hours ends at 23:00 — night.
    const sleep = { elapsedHours: 15, deltaHours: 8 };
    expect((await run("return clock.previous.daypart === 'afternoon' ? 1 : 0;", sleep)).value).toBe(1);
    expect((await run("return clock.daypart === 'night' ? 1 : 0;", sleep)).value).toBe(1);
  });

  it('honors the world calendar when resolving the readings', async () => {
    // Opening at 22:00 puts a 4-hour turn past midnight, on day 2.
    const clock = { elapsedHours: 4, deltaHours: 4, calendar: { startHour: 22 } };
    expect((await run('return clock.day;', clock)).value).toBe(2);
    expect((await run('return clock.previous.day;', clock)).value).toBe(1);
  });

  it('clamps a start reading at zero rather than going negative before the story began', async () => {
    expect((await run('return clock.previous.day;', { elapsedHours: 1, deltaHours: 999 })).value).toBe(1);
  });
});

describe('executeStatCode placeholders', () => {
  const stat = makeStat({ id: 'a', max: 1000 });
  const entry = (name: string, value: string, rolls?: readonly string[]) => phNode(name, value, rolls);
  const run = (code: string, placeholders: SandboxPlaceholderNode[]) =>
    executeStatCode(code, [stat], stat, { placeholders });

  it('draws roll() from the entry it hangs off', async () => {
    const code = 'return placeholders.Mood.roll() === "drawn" && placeholders.Hair.roll() === "dyed" ? 1 : 0;';
    await expect(run(code, [entry('Mood', 'calm', ['drawn']), entry('Hair', 'red', ['dyed'])]))
      .resolves.toEqual({ value: 1, error: null });
  });

  it('leaves no trace of the roll hook for the code to reach', async () => {
    await expect(run('return Object.keys(globalThis).some(k => /roll/i.test(k)) ? 0 : 1;', [entry('Mood', 'calm')]))
      .resolves.toEqual({ value: 1, error: null });
  });

  it('keys a name like __proto__ as a plain entry, and an inherited member name reads as a blank entry', async () => {
    const code = 'return placeholders.__proto__.value === "odd" && placeholders.toString.value === "" ? 1 : 0;';
    await expect(run(code, [entry('__proto__', 'odd')])).resolves.toEqual({ value: 1, error: null });
  });
});

describe('executeStatCode placeholder writes', () => {
  const stat = makeStat({ id: 'a', max: 1000 });
  const entry = (name: string, value: string) => phNode(name, value);
  const run = (code: string, placeholders = [entry('Mood', 'calm'), entry('Hair', 'red')]) =>
    executeStatCode(code, [stat], stat, { placeholders });

  it('reads a changed value back as a write, leaving the value alone', async () => {
    await expect(run('placeholders.Mood.value = "Furious";'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Mood', 'Furious')] });
  });

  it('writes the text a value is set to even when it already reads that way, so it pins', async () => {
    await expect(run('placeholders.Mood.value = "calm";'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Mood', 'calm')] });
  });

  it('writes nothing for an entry the code only reads', async () => {
    await expect(run('return placeholders.Mood.value === "calm" ? 1 : 0;')).resolves.toEqual({ value: 1, error: null });
  });

  it('takes a string assigned to the entry itself as a write to its value', async () => {
    await expect(run('placeholders.Mood = "Furious"; return 1;'))
      .resolves.toEqual({ value: 1, error: null, placeholders: [phWrite('Mood', 'Furious')] });
  });

  it('writes a number as its text', async () => {
    await expect(run('placeholders.Mood.value = 3;'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Mood', '3')] });
  });

  it('writes each placeholder the run changed, in the order the map holds them', async () => {
    await expect(run('placeholders.Hair.value = "grey"; placeholders.Mood.value = "Furious";')).resolves.toEqual({
      value: null, error: null, placeholders: [phWrite('Mood', 'Furious'), phWrite('Hair', 'grey')],
    });
  });

  it('reads unpin() back as an unpin, with the value unchanged for the rest of the run', async () => {
    await expect(run('placeholders.Mood.unpin(); return placeholders.Mood.value === "calm" ? 1 : 0;'))
      .resolves.toEqual({ value: 1, error: null, placeholders: [phUnpin('Mood')] });
  });

  it('keeps the last of a write and an unpin', async () => {
    await expect(run('placeholders.Mood.unpin(); placeholders.Mood.value = "Furious";'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Mood', 'Furious')] });
    await expect(run('placeholders.Mood.value = "Furious"; placeholders.Mood.unpin();'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phUnpin('Mood')] });
  });

  it('reads pin() back as the same write a value assignment makes', async () => {
    await expect(run('placeholders.Mood.pin("Furious");'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Mood', 'Furious')] });
  });

  it('keeps the last of pin, value and unpin, whichever order code calls them', async () => {
    await expect(run('placeholders.Mood.pin("Furious"); placeholders.Mood.unpin();'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phUnpin('Mood')] });
    await expect(run('placeholders.Mood.unpin(); placeholders.Mood.pin("Furious");'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Mood', 'Furious')] });
    await expect(run('placeholders.Mood.pin("Furious"); placeholders.Mood.value = "calm";'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Mood', 'calm')] });
    await expect(run('placeholders.Mood.value = "calm"; placeholders.Mood.pin("Furious");'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Mood', 'Furious')] });
  });

  it('drops a pin() on a name the world has no placeholder for, and reports it', async () => {
    await expect(run('placeholders.Gone.pin("x"); placeholders.Mood.value = "Furious";')).resolves.toEqual({
      value: null, error: null, placeholders: [phWrite('Mood', 'Furious')], unknownPlaceholders: ['Gone'],
    });
  });

  it('fails the run on a pin() argument that is not text, the same way a bad value write does', async () => {
    const result = await run('placeholders.Mood.pin({});');
    expect(result).toMatchObject({ value: null, kind: 'bad-write' });
    expect(result.error).toContain('placeholders.Mood.value must be text');
    expect(result.placeholders).toBeUndefined();
  });

  it('drops a write to a name the world has no placeholder for, and reports it, keeping the other writes', async () => {
    const code = 'placeholders.Nope = "x"; placeholders["Also Nope"] = { value: "y" }; placeholders.Gone.value = "z"; placeholders.Mood.value = "Furious";';
    await expect(run(code)).resolves.toEqual({
      value: null, error: null, placeholders: [phWrite('Mood', 'Furious')], unknownPlaceholders: ['Nope', 'Also Nope', 'Gone'],
    });
  });

  it('reads an unknown name as a placeholder with no text, and a read of it reports nothing', async () => {
    await expect(run('return placeholders.Gone.value === "" && placeholders.Gone.values.length === 0 && !("Gone" in placeholders) ? 1 : 0;'))
      .resolves.toEqual({ value: 1, error: null });
  });

  it('keeps the readers of its writes out of the code’s reach', async () => {
    await expect(run('return typeof __formamorphPlaceholderWrites === "undefined" && typeof __formamorphTraitWrites === "undefined" ? 1 : 0;'))
      .resolves.toEqual({ value: 1, error: null });
  });

  it('fails the run on a value that is not text, discarding every write', async () => {
    const result = await run('self.value = 5; placeholders.Hair.value = "grey"; placeholders.Mood.value = {};');
    expect(result).toMatchObject({ value: null, kind: 'bad-write' });
    expect(result.error).toContain('placeholders.Mood.value must be text');
    expect(result.placeholders).toBeUndefined();
  });

  it('discards the writes of a run that throws after making them', async () => {
    const result = await run('placeholders.Mood.value = "Furious"; throw new Error("late");');
    expect(result).toMatchObject({ value: null, kind: 'throw' });
    expect(result.placeholders).toBeUndefined();
  });
});

describe('executeStatCode traits', () => {
  const stat = makeStat({ id: 'a', max: 1000 });
  const brave: SandboxTrait = { name: 'Brave', enabled: true, acquired: true };
  const timid: SandboxTrait = { name: 'Timid', enabled: false, acquired: true };
  const cursed: SandboxTrait = { name: 'Cursed', enabled: false, acquired: false };
  const run = (code: string, traits: SandboxTrait[] = [brave, timid, cursed]) =>
    executeStatCode(code, [stat], stat, { traits });

  it('reads enabled and acquired for each of the three trait states', async () => {
    const code = 'const t = traits; return [t.Brave, t.Timid, t.Cursed].map(e => (e.enabled ? 2 : 0) + (e.acquired ? 1 : 0)).join("") * 1;';
    await expect(run(code)).resolves.toEqual({ value: 310, error: null });
  });

  it('offers an empty map when the run carries no traits', async () => {
    await expect(run('return Object.keys(traits).length + 1;', [])).resolves.toEqual({ value: 1, error: null });
  });

  it('reads a changed enabled back as a switch', async () => {
    await expect(run('traits.Cursed.enabled = true; traits.Brave.enabled = false;')).resolves.toEqual({
      value: null, error: null, traits: [{ name: 'Brave', enabled: false }, { name: 'Cursed', enabled: true }],
    });
  });

  it('reads every assignment as a switch, even one to the state it read, and a plain read as none', async () => {
    await expect(run('traits.Brave.enabled = true; traits.Timid.enabled = true; traits.Timid.enabled = false; return 1;'))
      .resolves.toEqual({ value: 1, error: null, traits: [{ name: 'Brave', enabled: true }, { name: 'Timid', enabled: false }] });
    await expect(run('return traits.Brave.enabled ? 1 : 0;')).resolves.toEqual({ value: 1, error: null });
  });

  it('takes true or false assigned to the entry itself as a switch', async () => {
    await expect(run('traits.Cursed = true; return 1;'))
      .resolves.toEqual({ value: 1, error: null, traits: [{ name: 'Cursed', enabled: true }] });
  });

  it('keeps acquired as it was, and reports the write', async () => {
    await expect(run('traits.Cursed.acquired = true; return traits.Cursed.acquired ? 0 : 1;'))
      .resolves.toEqual({ value: 1, error: null, acquiredWrites: ['Cursed'] });
  });

  it('drops a switch of a name the world has no trait for, and reports it, keeping the other switches', async () => {
    const code = 'traits.Nope = true; traits["Also Nope"] = { enabled: false }; traits.Gone.enabled = true; traits.Cursed.enabled = true;';
    await expect(run(code)).resolves.toEqual({
      value: null, error: null, traits: [{ name: 'Cursed', enabled: true }], unknownTraits: ['Nope', 'Also Nope', 'Gone'],
    });
  });

  it('reads an unknown name as a trait nobody has, and a read of it reports nothing', async () => {
    await expect(run('return traits.Gone.enabled || traits.Gone.acquired || "Gone" in traits ? 0 : 1;'))
      .resolves.toEqual({ value: 1, error: null });
  });

  it('fails the run on an enabled that is not true or false, discarding every write', async () => {
    const result = await run('traits.Cursed.enabled = true; traits.Brave.enabled = 0;');
    expect(result).toMatchObject({ value: null, kind: 'bad-write' });
    expect(result.error).toContain('traits.Brave.enabled must be true or false');
    expect(result.traits).toBeUndefined();
  });

  it('discards the switches of a run that throws after making them', async () => {
    const result = await run('traits.Cursed.enabled = true; throw new Error("late");');
    expect(result).toMatchObject({ value: null, kind: 'throw' });
    expect(result.traits).toBeUndefined();
  });
});

// An Object reads every value in force at once, so its entry carries a list where a Wildcard carries one
// text. The type `value` reads is the type `pin` takes, and the host fails a run that hands over the other.
describe('executeStatCode by placeholder kind', () => {
  const stat = makeStat({ id: 'a', max: 1000 });
  const [wildcard, object] = phMap([
    { name: 'Mood', value: 'calm', values: ['calm', 'angry'], rolls: ['calm'] },
    { name: 'Hair', value: ['Grey', 'Long'], rolls: ['Grey'] },
  ]);
  const run = (code: string) => executeStatCode(code, [stat], stat, { placeholders: [wildcard, object] });

  it('reads an Object’s value as the list in force and its text as the join', async () => {
    await expect(run('return placeholders.Hair.value.length === 2 && placeholders.Hair.value[1] === "Long"'
      + ' && placeholders.Hair.text === "Grey, Long" ? 1 : 0;')).resolves.toEqual({ value: 1, error: null });
  });

  it('reads a Wildcard’s text as the same one string its value holds', async () => {
    await expect(run('return placeholders.Mood.text === placeholders.Mood.value ? 1 : 0;'))
      .resolves.toEqual({ value: 1, error: null });
  });

  it('lists every authored value on both kinds, the Wildcard’s unrolled ones included', async () => {
    await expect(run('return placeholders.Mood.values.join("|") === "calm|angry"'
      + ' && placeholders.Hair.values.join("|") === "Grey|Long" ? 1 : 0;')).resolves.toEqual({ value: 1, error: null });
  });

  it('pins an Object to the list it was handed', async () => {
    await expect(run('placeholders.Hair.pin(["Grey", "Cropped, Short"]);')).resolves.toEqual({
      value: null, error: null, placeholders: [phWrite('Hair', ['Grey', 'Cropped, Short'])],
    });
  });

  it('pins an Object handed one text as a one-item list', async () => {
    await expect(run('placeholders.Hair.pin("Grey");'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Hair', ['Grey'])] });
  });

  it('follows the pin in text, so a later read of the same run sees the join', async () => {
    await expect(run('placeholders.Hair.pin(["Grey", "Long"]);'
      + ' return placeholders.Hair.text === "Grey, Long" ? 1 : 0;'))
      .resolves.toMatchObject({ value: 1, error: null });
  });

  it('fails the run on a list handed to a Wildcard', async () => {
    const result = await run('placeholders.Mood.pin(["angry"]);');
    expect(result).toMatchObject({ value: null, kind: 'bad-write' });
    expect(result.error).toContain('placeholders.Mood.value must be text');
    expect(result.placeholders).toBeUndefined();
  });

  it('fails the run on a non-text item in an Object’s list', async () => {
    const result = await run('placeholders.Hair.pin(["Grey", {}]);');
    expect(result).toMatchObject({ value: null, kind: 'bad-write' });
    expect(result.error).toContain('placeholders.Hair.value must be a list of text');
  });

  it('fails the run on an object handed to either kind', async () => {
    await expect(run('placeholders.Hair.pin({});')).resolves.toMatchObject({ kind: 'bad-write' });
    await expect(run('placeholders.Mood.pin({});')).resolves.toMatchObject({ kind: 'bad-write' });
  });

  it('releases an Object’s pin with unpin(), whatever the run pinned first', async () => {
    await expect(run('placeholders.Hair.pin(["Grey"]); placeholders.Hair.unpin();'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phUnpin('Hair')] });
  });

  it('takes a list assigned to the entry itself as a list pin', async () => {
    await expect(run('placeholders.Hair = ["Grey", "Long"];'))
      .resolves.toEqual({ value: null, error: null, placeholders: [phWrite('Hair', ['Grey', 'Long'])] });
  });

  it('drops a write to text, which the prompt derives rather than stores', async () => {
    await expect(run('placeholders.Hair.text = "Bald"; return 1;')).resolves.toEqual({ value: 1, error: null });
  });
});

// The map is a tree: an owner node stands for an entity or a dictionary, and a parent carries what it owns
// as members. These are the sandbox-only facts — the paths a world actually produces are the resolver's.
describe('executeStatCode placeholders as a tree', () => {
  const stat = makeStat({ id: 'a', max: 1000 });
  // Molly owns Hair; Hair owns Shade; Shade owns Tone. The world also has its own Hair.
  const map = phMap([
    { name: 'Hair', value: 'world hair' },
    {
      name: 'Molly',
      children: [{
        name: 'Hair',
        value: 'molly hair',
        children: [{ name: 'Shade', value: 'ash', children: [{ name: 'Tone', value: 'warm' }] }],
      }],
    },
  ]);
  const run = (code: string, placeholders = map) => executeStatCode(code, [stat], stat, { placeholders });

  it('reads each path as its own entry, and the bare name as the world’s', async () => {
    const code = 'return placeholders.Hair.value === "world hair"'
      + ' && placeholders.Molly.Hair.value === "molly hair" ? 1 : 0;';
    await expect(run(code)).resolves.toEqual({ value: 1, error: null });
  });

  it('reads a parent’s owned child as a member of the parent at any depth', async () => {
    const code = 'return placeholders.Molly.Hair.Shade.value === "ash"'
      + ' && placeholders.Molly.Hair.Shade.Tone.value === "warm" ? 1 : 0;';
    await expect(run(code)).resolves.toEqual({ value: 1, error: null });
  });

  it('reaches a name that is not an identifier through brackets at any depth', async () => {
    const spaced = phMap([{ name: 'Old Molly', children: [{ name: 'Eye Color', value: 'green' }] }]);
    await expect(run('return placeholders["Old Molly"]["Eye Color"].value === "green" ? 1 : 0;', spaced))
      .resolves.toEqual({ value: 1, error: null });
  });

  it('gives an owner node none of an entry’s members, and lists only its placeholders', async () => {
    const absent = PLACEHOLDER_ENTRY_MEMBERS.map((member) => `!(${JSON.stringify(member)} in placeholders.Molly)`);
    const code = `return Object.keys(placeholders.Molly).join(',') === 'Hair' && ${absent.join(' && ')} ? 1 : 0;`;
    await expect(run(code)).resolves.toEqual({ value: 1, error: null });
  });

  it('gives a child named like a member the member, so the child is unreachable under its parent', async () => {
    const shadowed = phMap([{ name: 'Molly', value: 'hi', children: [{ name: 'value', value: 'child' }] }]);
    // `placeholders.Molly.value` is the parent's own value; nothing under Molly reaches the child.
    const code = 'return placeholders.Molly.value === "hi"'
      + ` && Object.keys(placeholders.Molly).filter((k) => k === 'value').length === 1 ? 1 : 0;`;
    await expect(run(code, shadowed)).resolves.toEqual({ value: 1, error: null });
  });

  it('reports a write through a segment no entry has, by the path that named it', async () => {
    await expect(run('placeholders.Molly.Hiar.pin("x"); return 1;'))
      .resolves.toEqual({ value: 1, error: null, unknownPlaceholders: ['Molly › Hiar'] });
  });

  it('lands a pin through a path on that child alone, leaving the parent and the bare name untouched', async () => {
    const result = await run('placeholders.Molly.Hair.Shade.pin("silver"); return 1;');
    expect(result.placeholders).toEqual([phWrite(['Molly', 'Hair', 'Shade'], 'silver')]);
  });

  it('holds one pin state for an entry two keys reach, whichever one writes it', async () => {
    // One node under two keys, as `persona` and its `entities` entry share one owner node. A write through
    // either has to be one row, against the one placeholder.
    const shared = phMap([{ name: 'Hair', value: 'grey', children: [{ name: 'Shade', value: 'ash' }] }]);
    const both: SandboxPlaceholderNode[] = [...shared, shared[0].children![0]];
    const result = await executeStatCode(
      'placeholders.Shade.pin("one"); placeholders.Hair.Shade.pin("two"); return 1;', [stat], stat,
      { placeholders: both },
    );
    expect(result.placeholders).toEqual([phWrite(['Hair', 'Shade'], 'two')]);
  });
});
