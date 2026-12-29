/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { overlayStatCodeResult, runStatCodeTurn, withPinWrites, type StatCodeTurn } from './statCodeTurn';
import type { StatCodeOwners } from './statCodeTraits';
import type { CodePins, Placeholder, PlaceholderRolls, PlayerStat, Trait, TraitGroup } from '@/types';
import { encodePlaceholderToken, resolvePlaceholders, type PlaceholderPick } from './placeholders';
import { collectPins } from './placeholderPins';
import type { PlaceholderOwners } from './placeholderHomes';
import { phValueId, phValues } from '@/test/placeholderValues';
import { dayAndHour, daypart } from './gameClock';
import { deriveEffectiveStats, setTraitEnabled } from './traitRuntime';
import { applyStatResponse } from './statRequest';
import { boxScripts } from '@/test/scriptFixtures';
import { statCodeTurnOf, type FlatStatCodeTurn } from '@/test/statCodeTurnFixture';
import { onSteppedClock } from '@/test/steppedClock';

const stat = (over: Partial<PlayerStat>): PlayerStat => ({
  id: 'x', name: 'Stat', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [],
  ...over,
});

/** `active` acquired and on, as the only traits the world authors. */
const inForce = (active: Trait[]): StatCodeOwners => ({
  acquired: active, disabledTraitIds: [], appliedValues: {}, world: { traits: active, groups: [] },
});

/** A turn where nothing happened unless a case says so: no asks, no regen, previous equal to now, no traits. */
const turn = (over: Partial<FlatStatCodeTurn> & Pick<FlatStatCodeTurn, 'stats'>): StatCodeTurn => statCodeTurnOf({
  enabled: {}, previous: over.stats, asks: [], regenApplied: {}, clock: {}, ownerTraits: inForce([]),
  statNameOf: (stat) => stat.name, traitNameOf: (trait) => trait.name, ...over,
});

const valueOf = (stats: readonly PlayerStat[], id: string) => stats.find(s => s.id === id)?.value;

describe('runStatCodeTurn', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('sets the value from a number return, as stat code always has', async () => {
    const out = await runStatCodeTurn(turn({ stats: [stat({ id: 'a', scripts: boxScripts({ after: 'return 42;' }) })] }));
    expect(valueOf(out.stats, 'a')).toBe(42);
    expect(out.moved).toEqual(['a']);
  });

  it('sets the value from a self.value write with no return', async () => {
    const out = await runStatCodeTurn(turn({ stats: [stat({ id: 'a', scripts: boxScripts({ after: 'self.value = 7;' }) })] }));
    expect(valueOf(out.stats, 'a')).toBe(7);
    expect(out.moved).toEqual(['a']);
  });

  it('keeps the pipeline result for a value the code leaves alone', async () => {
    const stats = [stat({ id: 'a', value: 63, scripts: boxScripts({ after: 'const seen = self.value;' }) })];
    const out = await runStatCodeTurn(turn({ stats }));
    expect(valueOf(out.stats, 'a')).toBe(63);
    expect(out.moved).toEqual([]);
    expect(out.stats).toBe(stats);
  });

  it('lets code halve an AI gain it reads from delta.ai and previous', async () => {
    // The AI asked +20 onto 50, so the pipeline already shows 70; the code keeps half of the ask.
    const code = 'self.value = self.previous.value + self.delta.ai.value / 2;';
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 70, scripts: boxScripts({ after: code }) })],
      previous: [stat({ id: 'a', value: 50 })],
      asks: [{ id: 'a', value: 20, max: 0 }],
    }));
    expect(valueOf(out.stats, 'a')).toBe(60);
  });

  it('hands code the raw ask, before the flags and the clamp shaped it', async () => {
    // noIncrease blocked the +30 and the pipeline value stayed 50, but the ask itself reaches the code.
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 50, noIncrease: true, scripts: boxScripts({ after: 'return self.delta.ai.value;' }) })],
      asks: [{ id: 'a', value: 30, max: 5 }],
    }));
    expect(valueOf(out.stats, 'a')).toBe(30);
  });

  it('exposes the regen this turn applied', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 55, scripts: boxScripts({ after: 'return self.value - self.delta.regen.value;' }) })],
      regenApplied: { a: 5 },
    }));
    expect(valueOf(out.stats, 'a')).toBe(50);
  });

  it('reads a capped ask as actual short of total, total being the ai and regen asks added up', async () => {
    // 90 with +20 asked and +5 regen against a cap of 100: the range took 15.
    const out = await runStatCodeTurn(turn({
      stats: [
        stat({ id: 'a', name: 'A', value: 100, scripts: boxScripts({ after: 'return self.delta.total.value - self.delta.actual.value;' }) }),
        stat({ id: 'b', name: 'B', max: 1000, scripts: boxScripts({ after: 'const d = stats.A.delta; '
          + 'return d.total.value === d.ai.value + d.regen.value ? d.total.value * 10 + d.actual.value : -1;' }) }),
      ],
      previous: [stat({ id: 'a', name: 'A', value: 90 }), stat({ id: 'b', name: 'B' })],
      asks: [{ id: 'a', value: 20, max: 0 }],
      regenApplied: { a: 5 },
    }));
    expect(valueOf(out.stats, 'a')).toBe(15);
    // B reads A after A's script set 15: a total of 25 and an actual of 15 - 90.
    expect(valueOf(out.stats, 'b')).toBe(175);
  });

  it('keeps an ask a flag zeroed in total, and the loss in total minus actual', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 50, noIncrease: true, scripts: boxScripts({ after: 'return self.delta.total.value * 10 + self.delta.actual.value;' }) })],
      asks: [{ id: 'a', value: 3, max: 0 }],
    }));
    expect(valueOf(out.stats, 'a')).toBe(30);
  });

  it('reads an AI max change that landed in actual.max', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 50, max: 120, scripts: boxScripts({ after: 'return self.delta.actual.max * 2 + self.delta.ai.max;' }) })],
      previous: [stat({ id: 'a', value: 50, max: 100 })],
      asks: [{ id: 'a', value: 0, max: 20 }],
    }));
    expect(valueOf(out.stats, 'a')).toBe(60);
  });

  it('reads a bound a trait moved since turn start in actual.min, and not in total', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 50, min: 10, regen: 3, scripts: boxScripts({ after: 'return self.delta.actual.min * 2 + self.delta.actual.regen + self.delta.total.min;' }) })],
      previous: [stat({ id: 'a', value: 50, min: 0, regen: 0 })],
    }));
    expect(valueOf(out.stats, 'a')).toBe(23);
  });

  it('ignores a write to delta', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 70, scripts: boxScripts({ after: 'self.delta.ai.value = 5; self.delta.actual = { value: 1 }; return self.delta.ai.value + self.delta.actual.value;' }) })],
      previous: [stat({ id: 'a', value: 50 })],
      asks: [{ id: 'a', value: 20, max: 0 }],
    }));
    expect(valueOf(out.stats, 'a')).toBe(40);
  });

  it('matches previous by id, and reads a stat missing from it as unmoved', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [
        stat({ id: 'a', value: 70, max: 120, scripts: boxScripts({ after: 'return self.previous.max;' }) }),
        stat({ id: 'b', value: 30, scripts: boxScripts({ after: 'return self.previous.value + 1;' }) }),
      ],
      previous: [stat({ id: 'a', value: 50, max: 90 })],
    }));
    expect(valueOf(out.stats, 'a')).toBe(90);
    expect(valueOf(out.stats, 'b')).toBe(31);
  });

  it('discards a write when the code throws after making it', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 50, scripts: boxScripts({ after: 'self.value = 9; throw new Error("late");' }) })],
    }));
    expect(valueOf(out.stats, 'a')).toBe(50);
    expect(out.moved).toEqual([]);
  });

  it('discards a write when the code times out after making it', async () => {
    const out = await onSteppedClock(20, () => runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 50, scripts: boxScripts({ after: 'self.value = 9; while (true) {}' }) })],
    })));
    expect(valueOf(out.stats, 'a')).toBe(50);
  });

  it('writes another stat of the same owner beside its own', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [
        stat({ id: 'a', value: 50, scripts: boxScripts({ after: 'stats.B.value = 1; stats.B.max = 1; return 10;' }) }),
        stat({ id: 'b', name: 'B', value: 80 }),
      ],
    }));
    expect(out.stats.find((s) => s.id === 'b')).toMatchObject({ value: 1, max: 1 });
    expect(out.moved).toEqual(['a', 'b']);
    expect(out.boundsChanged).toEqual(['b']);
  });

  it('keeps a disabled stat inert and lists it to every other stat', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [
        stat({ id: 'a', name: 'A', value: 50, scripts: boxScripts({ after: 'return Object.keys(stats).length * 10 + ("Off" in stats ? 1 : 0);' }) }),
        stat({ id: 'off', name: 'Off', value: 5, scripts: boxScripts({ after: 'return 99;' }) }),
      ],
      enabled: { off: false },
    }));
    expect(valueOf(out.stats, 'a')).toBe(21);
    expect(valueOf(out.stats, 'off')).toBe(5);
    expect(out.moved).toEqual(['a']);
  });

  it('reads another stat by name, the last authored winning a shared name and an unknown name reading zero', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [
        stat({ id: 'a', name: 'A', max: 1000, scripts: boxScripts({ after: 'return stats.Health.value + stats["Night Vision"].value + stats.Gone.value;' }) }),
        stat({ id: 'h1', name: 'Health', value: 10 }),
        stat({ id: 'h2', name: 'Health', value: 20 }),
        stat({ id: 'nv', name: 'Night Vision', value: 3 }),
      ],
    }));
    expect(valueOf(out.stats, 'a')).toBe(23);
  });

  it('reads a disabled stat’s value as it stands', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [
        stat({ id: 'a', name: 'A', value: 50, scripts: boxScripts({ after: 'return stats.Off.value;' }) }),
        stat({ id: 'off', name: 'Off', value: 5 }),
      ],
      enabled: { off: false },
    }));
    expect(valueOf(out.stats, 'a')).toBe(5);
    expect(valueOf(out.stats, 'off')).toBe(5);
    expect(out.moved).toEqual(['a']);
  });

  it('reads zero asks on a clock-only run, with the clock still ticking', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 50, max: 1000, scripts: boxScripts({ after: 'return self.delta.ai.value + self.delta.ai.max + clock.deltaHours * 100;' }) })],
      asks: [],
      clock: { deltaHours: 3, elapsedHours: 10 },
    }));
    expect(valueOf(out.stats, 'a')).toBe(300);
  });

  it('gives the same result for the same turn, so a re-roll does not stack', async () => {
    const input = turn({
      stats: [stat({ id: 'a', value: 70, scripts: boxScripts({ after: 'self.value = self.previous.value + self.delta.ai.value / 2;' }) })],
      previous: [stat({ id: 'a', value: 50 })],
      asks: [{ id: 'a', value: 20, max: 0 }],
    });
    const first = await runStatCodeTurn(input);
    const second = await runStatCodeTurn(input);
    expect(valueOf(second.stats, 'a')).toBe(valueOf(first.stats, 'a'));
    expect(valueOf(second.stats, 'a')).toBe(60);
  });
});

describe('runStatCodeTurn timing', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  const seeded = (over: Partial<PlayerStat>): PlayerStat => stat({
    id: 'a', min: 0, max: 100, regen: 0, baseMin: 0, baseMax: 100, baseRegen: 0, ...over,
  });

  it('runs the before box and leaves the after box alone', async () => {
    const out = await runStatCodeTurn(turn({
      timing: 'before',
      stats: [stat({ id: 'a', scripts: boxScripts({ before: 'return 11;', after: 'return 22;' }) })],
    }));
    expect(valueOf(out.stats, 'a')).toBe(11);
  });

  it('runs the after box and leaves the before box alone', async () => {
    const out = await runStatCodeTurn(turn({
      timing: 'after',
      stats: [stat({ id: 'a', scripts: boxScripts({ before: 'return 11;', after: 'return 22;' }) })],
    }));
    expect(valueOf(out.stats, 'a')).toBe(22);
  });

  it('runs the after box when no timing is given, which is what a caller that names none means', async () => {
    const out = await runStatCodeTurn(turn({ stats: [stat({ id: 'a', scripts: boxScripts({ before: 'return 11;', after: 'return 22;' }) })] }));
    expect(valueOf(out.stats, 'a')).toBe(22);
  });

  it('leaves a whitespace-only before box unrun, the stat’s after box included', async () => {
    const stats = [stat({ id: 'a', value: 50, scripts: boxScripts({ before: '  \n ', after: 'return 99;' }) })];
    const out = await runStatCodeTurn(turn({ timing: 'before', stats }));
    expect(out.stats).toBe(stats);
    expect(out.moved).toEqual([]);
  });

  it('reads every delta source as zero in the before box, whatever the turn carries', async () => {
    const code = 'return self.delta.ai.value + self.delta.ai.max + self.delta.regen.value'
      + ' + self.delta.total.value + self.delta.actual.value;';
    const out = await runStatCodeTurn(turn({
      timing: 'before',
      stats: [stat({ id: 'a', value: 70, max: 1000, scripts: boxScripts({ before: code }) })],
      previous: [stat({ id: 'a', value: 50 })],
      asks: [{ id: 'a', value: 20, max: 5 }],
      regenApplied: { a: 5 },
    }));
    expect(valueOf(out.stats, 'a')).toBe(0);
  });

  it('reads previous as self in the before box, whatever the turn carries', async () => {
    // +1 so an unrun box reads 70 and the turn's own previous reads 51; only self-as-previous reads 71.
    const out = await runStatCodeTurn(turn({
      timing: 'before',
      stats: [stat({ id: 'a', value: 70, scripts: boxScripts({ before: 'return self.previous.value + 1;' }) })],
      previous: [stat({ id: 'a', value: 50 })],
    }));
    expect(valueOf(out.stats, 'a')).toBe(71);
  });

  it('still reads the clock in the before box', async () => {
    const out = await runStatCodeTurn(turn({
      timing: 'before',
      stats: [stat({ id: 'a', max: 1000, scripts: boxScripts({ before: 'return clock.elapsedHours;' }) })],
      clock: { deltaHours: 0, elapsedHours: 12 },
    }));
    expect(valueOf(out.stats, 'a')).toBe(12);
  });

  // The game clock's own reading of the turn's end and start hours, so the case holds for any calendar.
  const end = dayAndHour(30);
  const start = dayAndHour(0);
  const CLOCK_READS = `return clock.day === ${end.day} && clock.daypart === '${daypart(end.hour)}'
    && clock.deltaHours === 30 && clock.elapsedHours === 30
    && clock.previous.day === ${start.day} && clock.previous.daypart === '${daypart(start.hour)}' ? 1 : 0;`;

  it.each(['before', 'after'] as const)('reads the turn’s end and start from clock in the %s box', async (timing) => {
    const out = await runStatCodeTurn(turn({
      timing,
      stats: [stat({ id: 'a', value: 50, scripts: boxScripts({ [timing]: CLOCK_READS }) })],
      clock: { deltaHours: 30, elapsedHours: 30 },
    }));
    expect(valueOf(out.stats, 'a')).toBe(1);
  });

  it('reads a turn start that differs from its end, and the turn’s own hours', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'a', max: 1000, scripts: boxScripts({ after: 'return (clock.day - clock.previous.day) * 100 + clock.deltaHours;' }) })],
      clock: { deltaHours: 30, elapsedHours: 30 },
    }));
    expect(valueOf(out.stats, 'a')).toBe(130);
  });

  it('drops a write to any clock field', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({
        id: 'a',
        scripts: boxScripts({ after: `const was = [clock.day, clock.deltaHours, clock.previous.day];
          clock.day = 99; clock.deltaHours = 99; clock.previous = null; clock.extra = 1;
          return clock.day === was[0] && clock.deltaHours === was[1] && clock.previous.day === was[2]
            && clock.extra === undefined ? 1 : 0;` }),
      })],
      clock: { deltaHours: 30, elapsedHours: 30 },
    }));
    expect(valueOf(out.stats, 'a')).toBe(1);
  });

  it('drops a write to clock.previous', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [stat({
        id: 'a',
        scripts: boxScripts({ after: 'const was = [clock.previous.day, clock.previous.daypart]; clock.previous.day = 99; clock.previous.daypart = "x";'
          + ' return clock.previous.day === was[0] && clock.previous.daypart === was[1] ? 1 : 0;' }),
      })],
      clock: { deltaHours: 30, elapsedHours: 30 },
    }));
    expect(valueOf(out.stats, 'a')).toBe(1);
  });

  it('keeps a bound the before box set through an after box that writes none', async () => {
    const before = await runStatCodeTurn(turn({
      timing: 'before',
      stats: [seeded({ scripts: boxScripts({ before: 'self.max = 40;', after: 'return 30;' }) })],
    }));
    expect(before.stats[0].codeDelta).toEqual({ max: -60 });
    const after = await runStatCodeTurn(turn({ timing: 'after', stats: before.stats }));
    expect(after.stats[0].codeDelta).toEqual({ max: -60 });
    expect(after.stats[0]).toMatchObject({ max: 40, value: 30 });
  });

  it('keeps the code delta of a stat that has only a before box, on the after run', async () => {
    const stats = [seeded({ max: 40, codeDelta: { max: -60 }, scripts: boxScripts({ before: 'self.max = 40;' }) })];
    const out = await runStatCodeTurn(turn({ timing: 'after', stats }));
    expect(out.stats).toBe(stats);
  });

  it('keeps the code delta of a stat that has only an after box, on the before run', async () => {
    const stats = [seeded({ max: 40, codeDelta: { max: -60 }, scripts: boxScripts({ after: 'self.max = 40;' }) })];
    const out = await runStatCodeTurn(turn({ timing: 'before', stats }));
    expect(out.stats).toBe(stats);
  });

  it.each(['before', 'after'] as const)('keeps the code delta on the %s run when both boxes are empty', async (timing) => {
    const stats = [seeded({ min: 20, max: 40, codeDelta: { min: 20, max: -60 }, scripts: boxScripts({ before: '  ', after: '' }) })];
    const out = await runStatCodeTurn(turn({ timing, stats }));
    expect(out.stats).toBe(stats);
    expect(out.boundsChanged).toEqual([]);
  });
});

describe('runStatCodeTurn stat code names', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  const beast: Placeholder = { id: 'beast', name: 'Beast', values: phValues(['Wolf', 'Bear']) };
  const CHIPPED = encodePlaceholderToken({ id: 'beast', mode: 'world', placementId: 'p1' }) + ' Power';

  /** One chip-named stat running `code` in a save that rolled `rolled`. */
  const run = (code: string, rolled: string) =>
    runStatCodeTurn(turn({
      stats: [stat({ id: 'a', name: CHIPPED, value: 40, scripts: boxScripts({ after: code }) })],
      placeholders: { placeholders: [beast], rolls: { world: { beast: rolled } } },
    })).then((out) => valueOf(out.stats, 'a'));

  it('keys the stat on its code name in every playthrough', async () => {
    const code = 'return stats["Beast Power"].value + 1;';
    await expect(run(code, 'Wolf')).resolves.toBe(41);
    await expect(run(code, 'Bear')).resolves.toBe(41);
  });

  it('hands self the same entry the code name reaches', async () => {
    await expect(run('return self === stats["Beast Power"] ? 1 : 0;', 'Wolf')).resolves.toBe(1);
    await expect(run('return self.name === "Beast Power" ? 1 : 0;', 'Bear')).resolves.toBe(1);
  });

  it('names previous by the code name too', async () => {
    await expect(run('return self.previous.name === "Beast Power" ? 1 : 0;', 'Wolf')).resolves.toBe(1);
  });

  it('reads the rolled spelling as a blank entry, in the playthrough that rolled it', async () => {
    await expect(run('return stats["Wolf Power"].value + 1;', 'Wolf')).resolves.toBe(1);
  });
});

describe('runStatCodeTurn trait code names', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  const beast: Placeholder = { id: 'beast', name: 'Beast', values: phValues(['Wolf', 'Bear']) };
  const CHIPPED = encodePlaceholderToken({ id: 'beast', mode: 'world', placementId: 'p1' }) + ' Fury';
  const fury: Trait = { id: 'fury', name: CHIPPED, modifiers: [] };
  const calm: Trait = { id: 'calm', name: 'Calm', modifiers: [] };
  const rolled = (roll: string) => ({ placeholders: [beast], rolls: { world: { beast: roll } } });

  /** One stat running `code` over a world holding the chip-named trait, in a save that rolled `roll`. */
  const run = (code: string, roll: string) =>
    runStatCodeTurn(turn({
      stats: [stat({ id: 'a', name: 'Anchor', value: 40, scripts: boxScripts({ after: code }) })],
      ownerTraits: { acquired: [], disabledTraitIds: [], appliedValues: {}, world: { traits: [fury, calm], groups: [] } },
      traitNameOf: (trait) => resolvePlaceholders(trait.name, rolled(roll)),
      placeholders: rolled(roll),
    }));

  it('switches the trait by its code name in every playthrough', async () => {
    const code = 'traits["Beast Fury"].enabled = true;';
    expect((await run(code, 'Wolf')).traits?.acquired.map((t) => t.id)).toEqual(['fury']);
    expect((await run(code, 'Bear')).traits?.acquired.map((t) => t.id)).toEqual(['fury']);
  });

  it('reads the rolled spelling as a name the world does not have', async () => {
    expect((await run('traits["Wolf Fury"].enabled = true;', 'Wolf')).traits).toBeUndefined();
  });

  it('writes the log line under the rolled text the player reads', async () => {
    const out = await run('traits["Beast Fury"].enabled = true;', 'Wolf');
    expect(out.traits?.log).toEqual(['Acquired trait: Wolf Fury (by Anchor)']);
  });

  it('leaves a chip-free trait reached and logged by its own name', async () => {
    const out = await run('traits.Calm.enabled = true;', 'Wolf');
    expect(out.traits?.acquired.map((t) => t.id)).toEqual(['calm']);
    expect(out.traits?.log).toEqual(['Acquired trait: Calm (by Anchor)']);
  });
});

describe('runStatCodeTurn placeholders', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  const ph = (id: string, name: string, texts: string[], over: Partial<Placeholder> = {}): Placeholder => ({
    id, name, values: phValues(texts), ...over,
  });
  const mood = ph('mood', 'Mood', ['calm', 'angry', 'sad']);

  /** One stat running `code`, over `placeholders` with `rolls` and `pins`. */
  const run = (code: string, placeholders: Placeholder[], rolls: PlaceholderRolls = {}, extra: { pins?: Record<string, string>; pick?: PlaceholderPick } = {}) =>
    runStatCodeTurn(turn({
      stats: [stat({ id: 'a', value: 0, scripts: boxScripts({ after: code }) })],
      placeholders: { placeholders, rolls, ...extra },
    })).then((out) => valueOf(out.stats, 'a'));

  it('reads a placeholder’s current value under the playthrough’s roll', async () => {
    const code = 'return { calm: 1, angry: 2, sad: 3 }[placeholders.Mood.value];';
    await expect(run(code, [mood], { world: { mood: 'angry' } })).resolves.toBe(2);
  });

  it('reads a pin over the roll', async () => {
    const code = 'return { calm: 1, angry: 2, sad: 3 }[placeholders.Mood.value];';
    await expect(run(code, [mood], { world: { mood: 'angry' } }, { pins: { mood: 'sad' } })).resolves.toBe(3);
  });

  it('lists every authored value as text, benched values and chip values included', async () => {
    const name = ph('name', 'Name', ['Ada']);
    const chip = encodePlaceholderToken({ id: 'name', mode: 'world', placementId: 'p1' });
    const benched = ph('mood', 'Mood', ['calm', chip], { weights: { [phValueId('calm')]: 0 } });
    const code = 'return placeholders.Mood.values.join("|") === "calm|Ada" ? 1 : 0;';
    await expect(run(code, [benched, name])).resolves.toBe(1);
  });

  it('draws roll() with the author’s weights', async () => {
    const weighted = ph('mood', 'Mood', ['calm', 'angry'], { weights: { [phValueId('calm')]: 3 } });
    const code = 'return { calm: 1, angry: 2 }[placeholders.Mood.roll()];';
    // 0.6 of the weights 3:1 falls on calm; an even draw would fall on angry.
    vi.spyOn(Math, 'random').mockReturnValue(0.6);
    await expect(run(code, [weighted])).resolves.toBe(1);
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    await expect(run(code, [weighted])).resolves.toBe(2);
  });

  it('never rolls a benched value', async () => {
    const weighted = ph('mood', 'Mood', ['calm', 'angry'], { weights: { [phValueId('calm')]: 0 } });
    const code = 'let n = 0; for (let i = 0; i < 200; i++) if (placeholders.Mood.roll() === "calm") n++; return n + 10;';
    // Offset from the stat's 0, so a run that failed outright cannot pass as zero draws.
    await expect(run(code, [weighted], { world: { mood: 'angry' } })).resolves.toBe(10);
  });

  it('rolls a chip value as its resolved chain', async () => {
    const name = ph('name', 'Name', ['Ada']);
    const chip = encodePlaceholderToken({ id: 'name', mode: 'world', placementId: 'p1' });
    // The draw falls on the first value, the chip.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await expect(run('return placeholders.Who.roll() === "Ada" ? 1 : 0;', [ph('who', 'Who', [chip, 'Bo']), name]))
      .resolves.toBe(1);
  });

  it('persists neither a roll() nor a read of an unrolled placeholder', async () => {
    const rolls: PlaceholderRolls = { world: {} };
    const code = 'placeholders.Mood.roll(); const seen = placeholders.Mood.value; return 1;';
    await expect(run(code, [mood], rolls)).resolves.toBe(1);
    expect(rolls).toEqual({ world: {} });
  });

  it('reads a placeholder with no values as empty text, and rolls it as empty text', async () => {
    const code = 'const e = placeholders.Empty; return e.value === "" && e.values.length === 0 && e.roll() === "" ? 1 : 0;';
    await expect(run(code, [ph('empty', 'Empty', [])])).resolves.toBe(1);
  });

  it('reaches a name that is not an identifier with bracket syntax', async () => {
    const eyes = ph('eyes', 'Eye Color', ['green']);
    await expect(run('return placeholders["Eye Color"].value === "green" ? 1 : 0;', [eyes])).resolves.toBe(1);
  });

  it('reads an unknown name as a placeholder with no text, so a write to it is dropped rather than thrown', async () => {
    await expect(run('return placeholders.Nope.value === "" ? 1 : 0;', [mood])).resolves.toBe(1);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(run('placeholders.Nope.value = "x"; return 1;', [mood])).resolves.toBe(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Nope'));
    warn.mockRestore();
  });

  it('lets the last authored of two same-named placeholders win', async () => {
    const first = ph('m1', 'Mood', ['calm']);
    const last = ph('m2', 'Mood', ['angry']);
    await expect(run('return placeholders.Mood.value === "angry" && placeholders.Mood.roll() === "angry" ? 1 : 0;', [first, last]))
      .resolves.toBe(1);
  });

  it('offers an empty map when the turn carries no placeholders', async () => {
    const out = await runStatCodeTurn(turn({ stats: [stat({ id: 'a', value: 0, scripts: boxScripts({ after: 'return Object.keys(placeholders).length + 1;' }) })] }));
    expect(valueOf(out.stats, 'a')).toBe(1);
  });
});

describe('runStatCodeTurn placeholder writes', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  const mood: Placeholder = { id: 'mood', name: 'Mood', values: phValues(['calm', 'angry', 'sad']) };
  const rolls: PlaceholderRolls = { world: { mood: 'calm' } };
  /** Stats running `codes` in order, over Mood rolled calm and the Code Pins already in force. */
  const run = (codes: string[], { placeholders = [mood], codePins = {} }: { placeholders?: Placeholder[]; codePins?: CodePins } = {}) =>
    runStatCodeTurn(turn({
      stats: codes.map((code, i) => stat({ id: `s${i}`, value: 0, scripts: boxScripts({ after: code }) })),
      placeholders: { placeholders, rolls, pins: collectPins({ traits: [], placeholders, rolls, codePins }), codePins },
    }));
  const chip = encodePlaceholderToken({ id: 'mood', mode: 'world', placementId: 'p' });
  /** The narration text the next prompt sends, under the Code Pins a turn leaves. */
  const nextPrompt = (codePins: CodePins) =>
    resolvePlaceholders(`She is ${chip}.`, { placeholders: [mood], rolls, pins: collectPins({ traits: [], placeholders: [mood], rolls, codePins }) });

  it('turns a value write into a Code Pin the next prompt reads', async () => {
    const { pinWrites } = await run(['placeholders.Mood.value = "angry";']);
    expect(pinWrites).toEqual({ mood: 'angry' });
    expect(nextPrompt(withPinWrites({}, pinWrites))).toBe('She is angry.');
  });

  it('turns a pin() call into the same Code Pin a value write makes', async () => {
    const { pinWrites } = await run(['placeholders.Mood.pin("angry");']);
    expect(pinWrites).toEqual({ mood: 'angry' });
    expect(nextPrompt(withPinWrites({}, pinWrites))).toBe('She is angry.');
  });

  it('pins text that is not on the authored list', async () => {
    const { pinWrites } = await run(['placeholders.Mood.value = "incandescent";']);
    expect(nextPrompt(withPinWrites({}, pinWrites))).toBe('She is incandescent.');
  });

  it('takes a bare string assigned to the entry as a value write', async () => {
    await expect(run(['placeholders.Mood = "sad";'])).resolves.toMatchObject({ pinWrites: { mood: 'sad' } });
  });

  it('drops and reports a write to a name no placeholder has, keeping the run’s other writes', async () => {
    const { pinWrites, stats } = await run(['placeholders.Nope = "x"; placeholders.Mood.value = "sad"; return 7;']);
    expect(pinWrites).toEqual({ mood: 'sad' });
    expect(valueOf(stats, 's0')).toBe(7);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Nope'));
  });

  it('applies two stats’ writes to one placeholder in stat order, the last winning', async () => {
    const angry = 'placeholders.Mood.value = "angry";';
    const sad = 'placeholders.Mood.value = "sad";';
    await expect(run([sad, angry])).resolves.toMatchObject({ pinWrites: { mood: 'angry' } });
    await expect(run([angry, sad])).resolves.toMatchObject({ pinWrites: { mood: 'sad' } });
  });

  it('lets the later stat win with the text the placeholder started the run at', async () => {
    const angry = 'placeholders.Mood.value = "angry";';
    const calm = 'placeholders.Mood.value = "calm";';
    await expect(run([angry, calm])).resolves.toMatchObject({ pinWrites: { mood: 'calm' } });
  });

  it('pins a written text that an authored pin already shows, so it outlasts that pin', async () => {
    const band = stat({ id: 'band', value: 10, descriptors: [{ id: 'low', threshold: 50, description: 'low', placeholderPins: [{ placeholderId: 'mood', value: 'angry' }] }] });
    const pins = collectPins({ traits: [], stats: [band], placeholders: [mood], rolls });
    const out = await runStatCodeTurn(turn({
      stats: [band, stat({ id: 's0', value: 0, scripts: boxScripts({ after: 'placeholders.Mood.value = "angry";' }) })],
      placeholders: { placeholders: [mood], rolls, pins },
    }));
    expect(out.pinWrites).toEqual({ mood: 'angry' });
  });

  it('holds a Code Pin across turns while code writes the same text again', async () => {
    const pins = { mood: 'angry' };
    const { pinWrites } = await run(['placeholders.Mood.value = "angry";'], { codePins: pins });
    expect(withPinWrites(pins, pinWrites)).toBe(pins);
  });

  it('releases a Code Pin on unpin(), bringing the Roll back', async () => {
    const { pinWrites } = await run(['placeholders.Mood.unpin();'], { codePins: { mood: 'angry' } });
    expect(pinWrites).toEqual({ mood: null });
    expect(nextPrompt(withPinWrites({ mood: 'angry' }, pinWrites))).toBe('She is calm.');
  });

  it('leaves the Code Pins alone when unpin() hits a placeholder code never pinned', async () => {
    const pins = { other: 'x' };
    const { pinWrites } = await run(['placeholders.Mood.unpin();']);
    expect(withPinWrites(pins, pinWrites)).toBe(pins);
  });

  it('pins the last authored of two same-named placeholders', async () => {
    const twin: Placeholder = { id: 'mood-2', name: 'Mood', values: phValues(['calm']) };
    await expect(run(['placeholders.Mood.value = "sad";'], { placeholders: [mood, twin] }))
      .resolves.toMatchObject({ pinWrites: { 'mood-2': 'sad' } });
  });

  it('discards the writes of a run that fails, and of a disabled stat', async () => {
    await expect(run(['placeholders.Mood.value = "sad"; throw new Error("late");'])).resolves.toMatchObject({ pinWrites: {} });
    const out = await runStatCodeTurn(turn({
      stats: [stat({ id: 'off', value: 0, scripts: boxScripts({ after: 'placeholders.Mood.value = "sad";' }) })],
      enabled: { off: false },
      placeholders: { placeholders: [mood], rolls },
    }));
    expect(out.pinWrites).toEqual({});
  });
});

// Three words, one meaning each: `values` is what the author wrote, `value` is what is in force — typed by
// the placeholder's kind — and `text` is what the prompt sees. A turn is the seam that proves all three,
// because the same run that reads them writes the pin the next turn reads back.
describe('runStatCodeTurn placeholders by kind', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  const mood: Placeholder = { id: 'mood', name: 'Mood', values: phValues(['calm', 'angry']) };
  // Benched on the Wildcard, so `values` and a draw can be told apart.
  const moodBenched: Placeholder = { ...mood, weights: { [phValueId('angry')]: 0 } };
  const hair: Placeholder = { id: 'hair', name: 'Hair', values: phValues(['Grey', 'Long']), roll: false };
  const rolls: PlaceholderRolls = { world: { mood: 'calm' } };
  const chip = encodePlaceholderToken({ id: 'hair', mode: 'world', placementId: 'p' });

  /** One turn of `code`, over `placeholders`, under the Code Pins already in force. */
  const run = (code: string, placeholders: Placeholder[], codePins: CodePins = {}) =>
    runStatCodeTurn(turn({
      stats: [stat({ id: 's0', value: 0, scripts: boxScripts({ after: code }) })],
      placeholders: { placeholders, rolls, pins: collectPins({ traits: [], placeholders, rolls, codePins }), codePins },
    }));
  /** The narration text the next prompt sends for Hair, under the Code Pins a turn leaves. */
  const nextPrompt = (codePins: CodePins, placeholders: Placeholder[] = [hair]) =>
    resolvePlaceholders(`Her hair is ${chip}.`, {
      placeholders, rolls, pins: collectPins({ traits: [], placeholders, rolls, codePins }),
    });

  it('lists every authored value on both kinds, the benched one included', async () => {
    const out = await run(
      'return placeholders.Mood.values.join("|") === "calm|angry"'
      + ' && placeholders.Hair.values.join("|") === "Grey|Long" ? 1 : 0;',
      [moodBenched, hair],
    );
    expect(valueOf(out.stats, 's0')).toBe(1);
  });

  it('reads a Wildcard as one text and an Object as the drawable list, with text as the join', async () => {
    const out = await run(
      'return placeholders.Mood.value === "calm" && placeholders.Mood.text === "calm"'
      + ' && placeholders.Hair.value.join("|") === "Grey|Long" && placeholders.Hair.text === "Grey, Long" ? 1 : 0;',
      [mood, hair],
    );
    expect(valueOf(out.stats, 's0')).toBe(1);
  });

  it('matches an Object’s text against the prompt’s own text for the same placement', async () => {
    const out = await run('return placeholders.Hair.text === "Grey, Long" ? 1 : 0;', [hair]);
    expect(valueOf(out.stats, 's0')).toBe(1);
    expect(nextPrompt({})).toBe('Her hair is Grey, Long.');
  });

  it('lands a list pin as a list Code Pin the next prompt joins', async () => {
    const { pinWrites } = await run('placeholders.Hair.pin(["Cropped, Short", "Silver"]);', [hair]);
    expect(pinWrites).toEqual({ hair: ['Cropped, Short', 'Silver'] });
    expect(nextPrompt(withPinWrites({}, pinWrites))).toBe('Her hair is Cropped, Short, Silver.');
  });

  it('reads a pinned list back through value exactly, a comma inside a value included', async () => {
    const pinned = withPinWrites({}, (await run('placeholders.Hair.pin(["Cropped, Short", "Silver"]);', [hair])).pinWrites);
    const out = await run(
      'return placeholders.Hair.value.length === 2 && placeholders.Hair.value[0] === "Cropped, Short"'
      + ' && placeholders.Hair.text === "Cropped, Short, Silver" ? 1 : 0;',
      [hair], pinned,
    );
    expect(valueOf(out.stats, 's0')).toBe(1);
  });

  it('pins an Object handed one text as a one-item list, which the prompt shows alone', async () => {
    const { pinWrites } = await run('placeholders.Hair.pin("Grey");', [hair]);
    expect(pinWrites).toEqual({ hair: ['Grey'] });
    expect(nextPrompt(withPinWrites({}, pinWrites))).toBe('Her hair is Grey.');
  });

  it('restores every drawable value on unpin(), through value and through the prompt', async () => {
    const pinned = withPinWrites({}, (await run('placeholders.Hair.pin(["Silver"]);', [hair])).pinWrites);
    const { pinWrites } = await run('placeholders.Hair.unpin();', [hair], pinned);
    const released = withPinWrites(pinned, pinWrites);
    expect(released).toEqual({});
    const out = await run('return placeholders.Hair.value.join("|") === "Grey|Long" ? 1 : 0;', [hair], released);
    expect(valueOf(out.stats, 's0')).toBe(1);
    expect(nextPrompt(released)).toBe('Her hair is Grey, Long.');
  });

  it('keeps a Wildcard’s pin a string, and fails the run on a list handed to one', async () => {
    const { pinWrites } = await run('placeholders.Mood.pin("furious");', [mood]);
    expect(pinWrites).toEqual({ mood: 'furious' });
    await expect(run('placeholders.Mood.pin(["furious"]);', [mood])).resolves.toMatchObject({ pinWrites: {} });
  });

  it('mints no new Code Pins when a run rewrites the list already pinned', async () => {
    const pins: CodePins = { hair: ['Grey', 'Long'] };
    const { pinWrites } = await run('placeholders.Hair.pin(["Grey", "Long"]);', [hair], pins);
    expect(withPinWrites(pins, pinWrites)).toBe(pins);
  });

  it('reads an Object pinned to one text by another source as that one text', async () => {
    const band = stat({
      id: 'band',
      value: 10,
      descriptors: [{ id: 'low', threshold: 50, description: 'low', placeholderPins: [{ placeholderId: 'hair', value: 'Shorn' }] }],
    });
    const out = await runStatCodeTurn(turn({
      stats: [band, stat({ id: 's0', value: 0, scripts: boxScripts({ after: 'return placeholders.Hair.value.join("|") === "Shorn" && placeholders.Hair.text === "Shorn" ? 1 : 0;' }) })],
      placeholders: { placeholders: [hair], rolls, pins: collectPins({ traits: [], stats: [band], placeholders: [hair], rolls }) },
    }));
    expect(valueOf(out.stats, 's0')).toBe(1);
  });
});

describe('runStatCodeTurn bound writes', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  /** A stat as a playthrough carries it: bases seeded, AI delta booked, bounds derived from them. */
  const seeded = (over: Partial<PlayerStat>): PlayerStat => stat({
    id: 'a', min: 0, max: 100, regen: 0, baseMin: 0, baseMax: 100, baseRegen: 0, ...over,
  });
  const only = (out: { stats: readonly PlayerStat[] }) => out.stats[0];
  const raiseCap: Trait = { id: 't', name: 'Robust', modifiers: [{ id: 'r0', kind: 'stat', statId: 'a', facet: 'max', amount: 20 }] };
  const boost: Trait = {
    id: 'b', name: 'Boost',
    modifiers: [{ id: 'r0', kind: 'stat', statId: 'a', facet: 'max', amount: 20 }, { id: 'r1', kind: 'stat', statId: 'a', facet: 'min', amount: 5 }, { id: 'r2', kind: 'stat', statId: 'a', facet: 'regen', amount: 2 }],
  };
  const boostWorld = { traits: [boost], groups: [] };
  /** The player holds `boost`, switched off. */
  const boostHeld: StatCodeOwners = { acquired: [boost], disabledTraitIds: [boost.id], appliedValues: {}, world: boostWorld };
  const boundsOf = (s: PlayerStat) => ({ min: s.min, max: s.max, regen: s.regen });

  it.each([
    ['min', 'self.min = 10;', { min: 10 }, { min: 10 }],
    ['max', 'self.max = 80;', { max: 80 }, { max: -20 }],
    ['regen', 'self.regen = 3;', { regen: 3 }, { regen: 3 }],
  ] as const)('lands a self.%s write as the effective bound, its difference in the code delta', async (_field, code, bound, delta) => {
    const out = await runStatCodeTurn(turn({ stats: [seeded({ scripts: boxScripts({ after: code }) })] }));
    expect(only(out)).toMatchObject(bound);
    expect(only(out).codeDelta).toEqual(delta);
    expect(out.boundsChanged).toEqual(['a']);
    expect(out.moved).toEqual([]);
  });

  it.each([
    ['min', 'self.min = 12; traits.Boost.enabled = true;', { min: 12, max: 120, regen: 2 }],
    ['max', 'self.max = 20; traits.Boost.enabled = true;', { min: 5, max: 20, regen: 2 }],
    ['regen', 'self.regen = 7; traits.Boost.enabled = true;', { min: 5, max: 120, regen: 7 }],
  ] as const)('derives the written %s after the run, whatever its own trait switch moved', async (_field, code, bounds) => {
    const out = await runStatCodeTurn(turn({ stats: [seeded({ scripts: boxScripts({ after: code }) })], ownerTraits: boostHeld }));
    expect(out.traits?.disabledTraitIds).toEqual([]);
    expect(boundsOf(only(out))).toEqual(bounds);
  });

  it('lands a bound write equal to the run’s starting number over its own trait switch', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [seeded({ scripts: boxScripts({ after: 'self.max = 100; traits.Boost.enabled = true;' }) })], ownerTraits: boostHeld,
    }));
    expect(boundsOf(only(out))).toEqual({ min: 5, max: 100, regen: 2 });
    expect(only(out).codeDelta).toEqual({ max: -20 });
  });

  it.each([
    ['min', 'self.min = 12;', { min: 17, max: 120, regen: 2 }, { min: 12, max: 100, regen: 0 }],
    ['max', 'self.max = 20;', { min: 5, max: 40, regen: 2 }, { min: 0, max: 20, regen: 0 }],
    ['regen', 'self.regen = 7;', { min: 5, max: 120, regen: 9 }, { min: 0, max: 100, regen: 7 }],
  ] as const)('moves a code-set %s by a trait switched on, then off, on later turns', async (_field, code, on, off) => {
    const ran = only(await runStatCodeTurn(turn({ stats: [seeded({ value: 10, scripts: boxScripts({ after: code }) })] })));
    const held = { stats: [ran], traits: [boost], disabledTraitIds: [boost.id], appliedValues: {} };
    const switchedOn = setTraitEnabled(held, boost.id, true, boostWorld).state;
    expect(boundsOf(switchedOn.stats[0])).toEqual(on);
    const switchedOff = setTraitEnabled(switchedOn, boost.id, false, boostWorld).state;
    expect(boundsOf(switchedOff.stats[0])).toEqual(off);
  });

  it('adds a later AI max change to the code-set max, and keeps it through the next derive', async () => {
    const ran = only(await runStatCodeTurn(turn({ stats: [seeded({ value: 10, scripts: boxScripts({ after: 'self.max = 20;' }) })] })));
    const [asked] = applyStatResponse([ran], {
      requestId: '', diagnostics: [], updates: [{ ownerId: null, id: ran.id, name: ran.name, value: 0, max: 15 }],
    }, new Set([ran.id])).stats;
    expect(asked.max).toBe(35);
    expect(deriveEffectiveStats([asked], [])[0].max).toBe(35);
  });

  it('books a later code write as a new difference from the layers under it', async () => {
    const first = await runStatCodeTurn(turn({ stats: [seeded({ scripts: boxScripts({ after: 'self.max = 20;' }) })] }));
    const second = await runStatCodeTurn(turn({ stats: [{ ...only(first), scripts: boxScripts({ after: 'self.max = 90;' }) }], ownerTraits: inForce([raiseCap]) }));
    expect(only(second).max).toBe(90);
    expect(only(second).codeDelta).toEqual({ max: -30 });
  });

  it.each(['value', 'min', 'max', 'regen'])('fails the run on null written to self.%s, discarding every write', async (field) => {
    const other = field === 'value' ? 'self.max = 60;' : 'self.value = 10;';
    const stats = [seeded({ value: 50, scripts: boxScripts({ after: `${other} self.${field} = null;` }) })];
    const out = await runStatCodeTurn(turn({ stats }));
    expect(out.stats).toBe(stats);
    expect(out.boundsChanged).toEqual([]);
  });

  it('leaves a bound the code did not write to the pipeline, and a code delta it did not rewrite in place', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [seeded({ min: 5, codeDelta: { min: 5 }, regen: 2, baseRegen: 2, scripts: boxScripts({ after: 'self.max = 80;' }) })],
    }));
    expect(only(out)).toMatchObject({ min: 5, max: 80, regen: 2 });
    expect(only(out).codeDelta).toEqual({ min: 5, max: -20 });
  });

  it('clamps a value write in the same run to the range it just wrote', async () => {
    const out = await runStatCodeTurn(turn({ stats: [seeded({ value: 50, scripts: boxScripts({ after: 'self.max = 30; self.value = 90;' }) })] }));
    expect(only(out)).toMatchObject({ max: 30, value: 30 });
    expect(out.moved).toEqual(['a']);
  });

  it('settles an untouched value into a range the code shrank', async () => {
    const out = await runStatCodeTurn(turn({ stats: [seeded({ value: 70, scripts: boxScripts({ after: 'self.max = 40;' }) })] }));
    expect(only(out)).toMatchObject({ max: 40, value: 40 });
    expect(out.moved).toEqual(['a']);
  });

  it('keeps the active traits under a bound the code did not write', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [seeded({ max: 120, scripts: boxScripts({ after: 'self.min = 10;' }) })],
      ownerTraits: inForce([raiseCap]),
    }));
    expect(only(out)).toMatchObject({ min: 10, max: 120 });
  });

  it("derives an entity owner's bounds without the player's traits in force", async () => {
    const stats = [seeded({ scripts: boxScripts({ after: 'self.min = 10;' }) })];
    const out = await runStatCodeTurn(turn({
      stats, ownerTraits: inForce([raiseCap]),
      owners: [{ id: 'bram', stats, enabled: {}, previous: stats, regenApplied: {} }],
    }));
    expect(only(out)).toMatchObject({ min: 10, max: 120 });
    expect(only(out.owners!.bram)).toMatchObject({ min: 10, max: 100 });
  });

  it('keeps the code delta of a stat with empty code', async () => {
    const stats = [seeded({
      value: 30, min: 20, max: 40, regen: 5, baseMax: 115, codeDelta: { min: 20, max: -75, regen: 5 }, scripts: boxScripts({ after: '  ' }),
    })];
    expect((await runStatCodeTurn(turn({ stats }))).stats).toBe(stats);
  });

  it('keeps the code delta of a disabled stat, whose code never runs', async () => {
    const stats = [seeded({ max: 40, codeDelta: { max: -60 }, scripts: boxScripts({ after: '' }) })];
    const out = await runStatCodeTurn(turn({ stats, enabled: { a: false } }));
    expect(out.stats).toBe(stats);
  });

  it('discards a bound write when the code throws after making it', async () => {
    const stats = [seeded({ scripts: boxScripts({ after: 'self.max = 30; throw new Error("late");' }) })];
    const out = await runStatCodeTurn(turn({ stats }));
    expect(out.stats).toBe(stats);
    expect(out.boundsChanged).toEqual([]);
  });

  it('writes nothing for code that sets a bound to the number it already has', async () => {
    const stats = [seeded({ value: 30, max: 40, codeDelta: { max: -60 }, scripts: boxScripts({ after: 'self.max = 40;' }) })];
    expect((await runStatCodeTurn(turn({ stats }))).stats).toBe(stats);
  });
});

describe('runStatCodeTurn traits', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  const seeded = (over: Partial<PlayerStat>): PlayerStat => stat({
    min: 0, max: 100, regen: 0, baseMin: 0, baseMax: 100, baseRegen: 0, ...over,
  });
  const group: TraitGroup = { id: 'g', name: 'Origin', parentId: null, maxPicks: 1 };
  // Brave is acquired and on, Timid acquired and off, Cursed never acquired; Brave and Cursed share a group.
  const brave: Trait = { id: 'brave', name: 'Brave', groupId: 'g', modifiers: [{ id: 'r0', kind: 'stat', statId: 'h', facet: 'value', amount: 10 }] };
  const timid: Trait = { id: 'timid', name: 'Timid', modifiers: [{ id: 'r0', kind: 'stat', statId: 'h', facet: 'value', amount: -20 }] };
  const cursed: Trait = { id: 'cursed', name: 'Cursed', groupId: 'g', modifiers: [{ id: 'r0', kind: 'stat', statId: 'h', facet: 'max', amount: 50 }] };
  const world = { traits: [brave, timid, cursed], groups: [group] };
  const held = (over: Partial<StatCodeOwners> = {}): StatCodeOwners => ({
    acquired: [brave, timid], disabledTraitIds: ['timid'], appliedValues: { brave: { h: 10 }, timid: { h: 20 } }, world, ...over,
  });
  /** Health at 60 under Brave, plus one stat per piece of code, in order. */
  const run = (codes: string[], traits: StatCodeOwners = held()) =>
    runStatCodeTurn(turn({
      stats: [seeded({ id: 'h', name: 'Health', value: 60 }), ...codes.map((code, i) => seeded({ id: `s${i}`, name: `S${i}`, scripts: boxScripts({ after: code }) }))],
      ownerTraits: traits,
    }));
  const health = (out: { stats: readonly PlayerStat[] }) => out.stats.find((s) => s.id === 'h')!;

  it('reads enabled and acquired for an enabled, a switched-off, and an unacquired trait', async () => {
    const code = 'return [traits.Brave, traits.Timid, traits.Cursed].map(e => (e.enabled ? 2 : 0) + (e.acquired ? 1 : 0)).join("") * 1;';
    const out = await runStatCodeTurn(turn({ stats: [seeded({ id: 'a', max: 1000, scripts: boxScripts({ after: code }) })], ownerTraits: held() }));
    expect(valueOf(out.stats, 'a')).toBe(310);
  });

  it('re-enables an acquired trait, reversing the movement its switch-off recorded', async () => {
    const out = await run(['traits.Timid.enabled = true;']);
    expect(out.traits).toMatchObject({ disabledTraitIds: [] });
    expect(health(out).value).toBe(40);
    expect(out.traits?.log).toEqual(['Trait switched on: Timid (by S0)']);
  });

  it.each([[false], [true]])('acquires an unacquired trait on switch-on, Player Can Toggle In Game %s', async (playerToggle) => {
    const out = await run(['traits.Cursed.enabled = true;'], held({ world: { ...world, traits: [brave, timid, { ...cursed, playerToggle }] } }));
    expect(out.traits?.acquired.map((t) => t.id)).toEqual(['brave', 'timid', 'cursed']);
    expect(health(out).max).toBe(150);
  });

  it('switches an acquired trait off, handing back what it moved', async () => {
    const out = await run(['traits.Brave.enabled = false;']);
    expect(out.traits).toMatchObject({ disabledTraitIds: ['timid', 'brave'], log: ['Trait switched off: Brave (by S0)'] });
    expect(health(out).value).toBe(50);
  });

  it('does nothing for a switch-off of a trait the player never acquired', async () => {
    const out = await run(['traits.Cursed.enabled = false; traits.Cursed = false;']);
    expect(out.traits).toBeUndefined();
    expect(health(out).value).toBe(60);
  });

  it('retires an exclusive sibling on a code switch-on and logs both, attributed to the stat', async () => {
    const out = await run(['traits.Cursed.enabled = true;']);
    expect(out.traits?.disabledTraitIds).toContain('brave');
    expect(out.traits?.log).toEqual(['Trait switched off: Brave (by S0)', 'Acquired trait: Cursed (by S0)']);
    expect(health(out)).toMatchObject({ max: 150, value: 50 });
  });

  it('lands the switch after its script: the next stat reads the post-switch traits and bounds', async () => {
    const out = await run([
      'traits.Cursed.enabled = true;',
      'return (traits.Cursed.enabled ? 1 : 0) + stats.Health.max / 10;',
    ]);
    // 1 + 150 / 10.
    expect(valueOf(out.stats, 's1')).toBe(16);
    expect(health(out).max).toBe(150);
  });

  it('lands a bound the code wrote this run over the bound its trait switch moved', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [seeded({ id: 'h', name: 'Health', value: 60, scripts: boxScripts({ after: 'traits.Cursed.enabled = true; self.max = 80;' }) })],
      ownerTraits: held(),
    }));
    // Cursed lifts the layers under code to 150, so the delta holds the rest.
    expect(health(out)).toMatchObject({ max: 80, codeDelta: { max: -70 } });
  });

  it('applies each stat’s switch of one trait in turn, a switch to the state it holds doing nothing', async () => {
    const off = 'traits.Brave.enabled = false;';
    const on = 'traits.Brave.enabled = true;';
    const twice = await run([off, off]);
    expect(twice.traits?.log).toEqual(['Trait switched off: Brave (by S0)']);
    expect(health(twice).value).toBe(50);
    await expect(run([on, off])).resolves.toMatchObject({ traits: { log: ['Trait switched off: Brave (by S1)'] } });
    // Brave goes off, then the later stat brings it back on.
    const keptOn = await run([off, on]);
    expect(keptOn.traits?.log).toEqual(['Trait switched off: Brave (by S0)', 'Trait switched on: Brave (by S1)']);
    expect(health(keptOn).value).toBe(60);
  });

  it('applies switches of different traits in stat order', async () => {
    const braveFirst = await run(['traits.Brave.enabled = false;', 'traits.Cursed.enabled = true;']);
    expect(braveFirst.traits?.log).toEqual(['Trait switched off: Brave (by S0)', 'Acquired trait: Cursed (by S1)']);
    // Cursed retires Brave first, which leaves the later switch-off nothing to do.
    const cursedFirst = await run(['traits.Cursed.enabled = true;', 'traits.Brave.enabled = false;']);
    expect(cursedFirst.traits?.log).toEqual(['Trait switched off: Brave (by S0)', 'Acquired trait: Cursed (by S0)']);
  });

  it('lands a later stat’s switch after the earlier stat’s, so it wins an exclusive group', async () => {
    const blessed: Trait = { id: 'blessed', name: 'Blessed', groupId: 'g', modifiers: [] };
    const traits = held({ world: { ...world, traits: [brave, timid, cursed, blessed] } });
    // Alone, the first stat's two switch-ons land in map order and Blessed retires Cursed.
    const out = await run(['traits.Cursed.enabled = true; traits.Blessed.enabled = true;', 'traits.Cursed.enabled = true;'], traits);
    expect(out.traits?.disabledTraitIds).toContain('blessed');
    expect(out.traits?.disabledTraitIds).not.toContain('cursed');
  });

  it('clamps a value the code wrote into the range its trait switch left', async () => {
    const frail: Trait = { id: 'frail', name: 'Frail', modifiers: [{ id: 'r0', kind: 'stat', statId: 'h', facet: 'max', amount: -50 }] };
    const out = await runStatCodeTurn(turn({
      stats: [seeded({ id: 'h', name: 'Health', value: 60, scripts: boxScripts({ after: 'traits.Frail.enabled = true; self.value = 90;' }) })],
      ownerTraits: held({ world: { ...world, traits: [brave, timid, cursed, frail] } }),
    }));
    expect(health(out)).toMatchObject({ max: 50, value: 50 });
  });

  it('drops and reports a switch of an unknown name and a write to acquired, keeping the run’s other writes', async () => {
    const out = await run(['traits.Nope.enabled = true; traits.Cursed.acquired = true; traits.Timid.enabled = true; return 7;']);
    expect(out.traits?.log).toEqual(['Trait switched on: Timid (by S0)']);
    expect(valueOf(out.stats, 's0')).toBe(7);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Nope'));
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Cursed'));
  });

  it('discards the switches of a run that fails, and of a disabled stat', async () => {
    expect((await run(['traits.Timid.enabled = true; throw new Error("late");'])).traits).toBeUndefined();
    const out = await runStatCodeTurn(turn({
      stats: [seeded({ id: 'h', value: 60 }), seeded({ id: 'off', scripts: boxScripts({ after: 'traits.Timid.enabled = true;' }) })],
      enabled: { off: false },
      ownerTraits: held(),
    }));
    expect(out.traits).toBeUndefined();
  });

  it('logs a switch under the name the player reads, and still reaches the trait by its code name', async () => {
    const out = await runStatCodeTurn(turn({
      stats: [seeded({ id: 'h', name: 'Health', value: 60 }), seeded({ id: 's0', name: 'S0', scripts: boxScripts({ after: 'traits.Brave.enabled = false;' }) })],
      ownerTraits: held(),
      traitNameOf: (t) => t.name.toUpperCase(),
    }));
    expect(out.traits?.log).toEqual(['Trait switched off: BRAVE (by S0)']);
  });

  it('hands back the owned trait a code switch cascaded off', async () => {
    // Ash's Loyal needs the player's Brave, so switching Brave off in code turns Loyal off too.
    const loyal: Trait = { id: 'loyal', name: 'Loyal', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'brave', owner: { kind: 'you' } }] }] };
    const ash = { id: 'ash', name: 'Ash', traits: [loyal], groups: [] };
    const out = await run(['traits.Brave.enabled = false;'], held({
      ownedTraits: { ash: { chosen: ['loyal'] } },
      world: { ...world, entities: [], global: { traits: world.traits, groups: world.groups }, owners: [ash] },
    }));
    expect(out.traits?.log).toEqual(['Trait switched off: Brave (by S0)', "Trait switched off: Ash's Loyal (by S0)"]);
    expect(out.traits?.ownedTraits).toEqual({ ash: { chosen: ['loyal'], disabled: ['loyal'] } });
    expect(out.traits?.cascadeOffTraitIds).toEqual({ owners: { ash: ['loyal'] } });
  });

  it('carries a switch onto the latest stats, re-derived under the traits now in force', async () => {
    const result = await run(['traits.Cursed.enabled = true;']);
    // An AI max ask landed on the latest Health while the run was in flight.
    const latest = [seeded({ id: 'h', value: 60, max: 110, baseMax: 110 }), seeded({ id: 's0' })];
    expect(overlayStatCodeResult(latest, result, [brave])[0]).toMatchObject({ max: 160, value: 50 });
  });
});

/**
 * A path reaches the placeholder the editor shows, and a pin through it lands on that one alone. Driven as a
 * turn drives it: the world goes in, the Code Pins come out, and the next prompt reads them.
 */
describe('runStatCodeTurn placeholder paths', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  /** A value that is exactly one chip — what nests one placeholder under another. */
  const holds = (id: string) => [{ id: `v:${id}`, text: encodePlaceholderToken({ id, mode: 'world', placementId: `p-${id}` }) }];

  // The world's Hair holds Shade. Molly owns a Hair of her own.
  const worldHair: Placeholder = { id: 'world-hair', name: 'Hair', values: holds('shade') };
  const shade: Placeholder = { id: 'shade', name: 'Shade', values: phValues(['ash']), ownerId: 'world-hair' };
  const mollyHair: Placeholder = { id: 'molly-hair', name: 'Hair', values: phValues(['red']) };
  const probe: Placeholder = { id: 'probe', name: 'Probe', values: phValues(['unset']) };
  const list = [worldHair, shade, mollyHair, probe];
  const owners: PlaceholderOwners = new Map([['molly-hair', { kind: 'entity', id: 'e-molly', name: 'Molly' }]]);

  // `null` means no owner index at all, which an explicit `undefined` could not say: a default parameter
  // takes over for that.
  const run = (code: string, placeholders = list, owned: PlaceholderOwners | null = owners) =>
    runStatCodeTurn(turn({
      stats: [stat({ id: 's0', value: 0, scripts: boxScripts({ after: code }) })],
      placeholders: { placeholders, owners: owned ?? undefined, rolls: { world: {} } },
    }));

  it('reads a held row by its path, and a bare name as the world’s own row', async () => {
    const { pinWrites } = await run('placeholders.Probe.pin([placeholders.Hair.Shade.value, placeholders.Hair.value].join("|"));');
    expect(pinWrites).toEqual({ probe: 'ash|ash' });
  });

  it('lands a pin through a path on that placeholder alone', async () => {
    const { pinWrites } = await run('placeholders.Hair.Shade.pin("silver");');
    expect(pinWrites).toEqual({ shade: 'silver' });
  });

  it('reaches no held or owned row by a bare name or an owner name', async () => {
    // An unknown name is a blank entry, so nothing hangs below it.
    const out = await run('const blank = placeholders.Shade.value === "" && placeholders.Molly.Hair === undefined;'
      + ' placeholders.Shade.pin("x"); return blank ? 1 : 0;');
    expect(out.pinWrites).toEqual({});
    expect(out.stats[0].value).toBe(1);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Shade'));
  });

  it('lands a bare name on the world’s own row, not on an owned one', async () => {
    const { pinWrites } = await run('placeholders.Hair.pin("shorn");');
    expect(pinWrites).toEqual({ 'world-hair': 'shorn' });
  });

  it('resolves a parent through the pin a path laid on its child, so the next prompt reads it', async () => {
    const { pinWrites } = await run('placeholders.Hair.Shade.pin("silver");');
    const chip = encodePlaceholderToken({ id: 'world-hair', mode: 'world', placementId: 'p-read' });
    const pins = collectPins({ traits: [], placeholders: list, rolls: { world: {} }, codePins: withPinWrites({}, pinWrites) });
    // The world's Hair is nothing but its Shade, so a pin on the child is what the parent reads as.
    expect(resolvePlaceholders(`Her hair is ${chip}.`, { placeholders: list, rolls: { world: {} }, pins })).toBe('Her hair is silver.');
  });

  it('reports a write through a segment no entry has, by the path that named it', async () => {
    const { pinWrites } = await run('placeholders.Hair.Shaed.pin("x"); placeholders.Probe.pin("seen");');
    expect(pinWrites).toEqual({ probe: 'seen' });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Hair › Shaed'));
  });

  it('reads every unheld placeholder as the world’s own where no owner index is given', async () => {
    // The play site always has one; a caller that leaves it out gets the flat map, the later Hair winning.
    const { pinWrites } = await run('placeholders.Hair.pin("shorn");', list, null);
    expect(pinWrites).toEqual({ 'molly-hair': 'shorn' });
  });
});

describe('overlayStatCodeResult', () => {
  const seeded = (over: Partial<PlayerStat>): PlayerStat => stat({
    id: 'a', min: 0, max: 100, baseMin: 0, baseMax: 100, baseRegen: 0, ...over,
  });

  it('carries a code delta onto the latest stat, re-derived from its own bases', async () => {
    const result = await runStatCodeTurn(turn({ stats: [seeded({ value: 50, scripts: boxScripts({ after: 'self.min = 10;' }) })] }));
    // An AI max ask landed on the latest copy while the run was in flight.
    const [latest] = overlayStatCodeResult([seeded({ value: 70, max: 120, baseMax: 120 })], result, []);
    expect(latest).toMatchObject({ min: 10, max: 120, value: 70, codeDelta: { min: 10 } });
  });

  it('carries only the value the code moved, and leaves an untouched stat as it is', async () => {
    const result = await runStatCodeTurn(turn({
      stats: [seeded({ value: 50, scripts: boxScripts({ after: 'return 20;' }) }), seeded({ id: 'b', value: 50 })],
    }));
    const latest = [seeded({ value: 45 }), seeded({ id: 'b', value: 44 })];
    const out = overlayStatCodeResult(latest, result, []);
    expect(out[0].value).toBe(20);
    expect(out[1]).toBe(latest[1]);
  });

  it('keeps the latest value of a stat whose bounds alone changed, settled into the new range', async () => {
    const result = await runStatCodeTurn(turn({ stats: [seeded({ value: 30, scripts: boxScripts({ after: 'self.max = 60;' }) })] }));
    expect(overlayStatCodeResult([seeded({ value: 90 })], result, [])[0]).toMatchObject({ max: 60, value: 60 });
    expect(overlayStatCodeResult([seeded({ value: 25 })], result, [])[0]).toMatchObject({ max: 60, value: 25 });
  });
});
