/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, runScriptRun, type PlaythroughRead, type ScriptRunInput } from './scriptLanding';
import { latestOf, startRunningTurn } from './runningTurn';
import { settleBodyWrites } from './scriptLandingBetweenTurns';
import { asMira, authoredData, instance, lit, livePlaythrough, mira, rook, stat, strength, traitWorld } from '@/test/scriptLandingFixture';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import { inPlayOwners } from '@/lib/ownedTraitsInPlay';
import { withPersonaEntry } from '@/lib/persona';
import { clockHours, daypartAt } from '@/lib/gameClock';
import { withLatest } from '@/lib/gateWorld';
import type { StatClock } from '@/lib/statCodeExecutor';
import type { TraitWorld } from '@/lib/traitRuntime';
import type { Condition, Effect, Item, ItemInstance, ModifierLedger, PlayerStat, Requirement, Script, Skill, SkillCooldowns, Trait, TraitGroup, WeatherKind, WorldOptionValues } from '@/types';

const YOU = { kind: 'you' } as const;
const moods: TraitGroup = { id: 'moods', name: 'Moods', parentId: null };
const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [] };
const calm: Trait = { id: 'calm', name: 'Calm', groupId: 'moods', modifiers: [] };

/** What each reader reads: the probe stat its answer lands in. */
const READERS = [
  'Available', 'RookAvailable', 'Usable', 'RookUsable', 'Layer', 'Switched', 'RookSwitched', 'Equipped', 'RookEquipped',
] as const;
const probes = READERS.map((name) => stat({ id: name, name }));

/** Every reader, in Scripts below the write. The switch and equip answers are read by the Script below the attempt. */
const READ_SCRIPTS = [
  `stats.Available.value = traits.Target.available ? 1 : 0;
   stats.RookAvailable.value = entities.Rook.traits.Alert.available ? 1 : 0;
   stats.Usable.value = persona.skills[0].usable ? 1 : 0;
   stats.RookUsable.value = entities.Rook.skills[0].usable ? 1 : 0;
   stats.Layer.value = entities.Rook.layers.Hat.variant === 'Cap' ? 1 : 0;`,
  `traits.Target.enabled = true; entities.Rook.traits.Alert.enabled = true;
   persona.items[0].equip(); entities.Rook.items[0].equip();`,
  `stats.Switched.value = traits.Target.enabled ? 1 : 0;
   stats.RookSwitched.value = entities.Rook.traits.Alert.enabled ? 1 : 0;
   stats.Equipped.value = persona.items[0].equipped ? 1 : 0;
   stats.RookEquipped.value = entities.Rook.items[0].equipped ? 1 : 0;`,
];

interface Start {
  stats: PlayerStat[];
  traits: Trait[];
  instances: ItemInstance[];
  options: WorldOptionValues;
  weather: WeatherKind;
  /** The story time the turn started at, and the clock its After the AI batch starts from. */
  gameTime: number;
  clock: StatClock;
  effects?: Effect[];
  copies?: ModifierLedger;
  /** The copies held as the turn's landing began. */
  copiesBefore?: ModifierLedger;
  cooldowns?: SkillCooldowns;
}

const START: Start = {
  stats: [strength(1)], traits: [], options: {}, weather: 'clear', gameTime: 0, clock: { deltaHours: 0, elapsedHours: 0 },
  instances: [instance('c-blade', 'blade'), instance('c-rook-blade', 'blade', { where: { kind: 'entity', id: 'rook' } })],
};

/** A world whose every gate reads `condition`: a global and an owned trait, a Skill of each holder, a Layer and an item. */
function worldOf(condition: Condition) {
  const requires: Requirement[] = [{ all: [condition] }];
  const target: Trait = { id: 'target', name: 'Target', modifiers: [], requires };
  const alert: Trait = { id: 'alert', name: 'Alert', modifiers: [], requires };
  const blade: Item = {
    id: 'blade', name: 'Blade', stackable: false, modifiers: [], equipRequires: requires, slotRule: { mode: 'either', slotIds: ['hand'] },
  };
  const gem: Item = { id: 'gem', name: 'Gem', stackable: false, modifiers: [], equipRequires: [] };
  const mend: Skill = { id: 'mend', name: 'Mend', description: '', target: 'one', rows: [], requires };
  const entities = [{ ...rook, traits: [alert], skills: ['mend'], images: [{ mediaId: 'rig' }] }, { ...mira, skills: ['mend'] }];
  return {
    traits: [bold, calm, target], traitGroups: [moods], entities, items: [blade, gem], skills: [mend],
    mediaList: {
      'm-cap': { id: 'm-cap', name: 'Cap', kind: 'image' as const, data: 'data:cap' },
      rig: { id: 'rig', name: 'Rig', kind: 'layered' as const, layers: [{ id: 'hat', name: 'Hat', variants: [{ mediaId: 'm-cap', requires }] }] },
    },
  };
}
type GateTestWorld = ReturnType<typeof worldOf>;

const gatedWorldOf = (world: GateTestWorld, { instances, options, weather, gameTime }: Pick<Start, 'instances' | 'options' | 'weather' | 'gameTime'>): TraitWorld => {
  const entered = [...withPersonaEntry(world.entities, asMira, undefined)];
  return {
    ...traitWorld(instances, world.traits, world.items), groups: world.traitGroups, entities: entered, optionValues: options, weather, daypart: daypartAt(gameTime),
    ...inPlayOwners({ traits: world.traits, traitGroups: world.traitGroups, entities: entered }, asMira, []),
  };
};

interface RunOptions {
  start?: Partial<Start>;
  scripts: string[];
  input?: Partial<ScriptRunInput>;
  mode?: 'live' | 'replay';
}

/** One After the AI run over `world`, assembled and landed. */
async function play(world: GateTestWorld, { start: over, scripts, input, mode = 'live' }: RunOptions) {
  const start = { ...START, ...over };
  const written: Script[] = scripts.map((code, i) => ({ id: `after${i}`, timing: 'after', code }));
  const stats = [...start.stats, ...probes];
  const base = livePlaythrough(stats, start.instances);
  const assemblyWorld = gatedWorldOf(world, start);
  const turn = startRunningTurn('live');
  // As the Turn Landing sets it ahead of the batch.
  turn.reads.clock = clockHours(start.clock);
  const endWorld = (instances: readonly ItemInstance[], options = start.options) =>
    withLatest(gatedWorldOf(world, { ...start, instances: [...instances], options }), latestOf(turn));
  const liveItems = { ...base.liveItems, modifierCopies: start.copies ?? {} };
  const inventory = base.inventoryAt()!;
  const settleWorldOf = (gated: TraitWorld) => ({ ...inventory.settleWorldOf(gated), items: world.items });
  const traitState = { ...base.traitState, traits: start.traits };
  const read: PlaythroughRead = {
    ...base,
    code: { ...base.code, chosenTraits: start.traits, codePins: {}, pins: {}, loreToggles: {} },
    traitState, liveItems, copiesBefore: start.copiesBefore, skillCooldowns: start.cooldowns ?? {}, weather: start.weather, worldOptionValues: start.options, optionsNow: () => start.options, gatedWorld: () => assemblyWorld,
    inForceOn: (held) => [...held.acquired],
    inventoryAt: () => ({
      ...inventory, traits: world.traits, items: world.items, world: { ...inventory.world, items: world.items },
      gatedWorld: () => endWorld(start.instances), settleWorldOf, liveTraits: () => traitState, liveItems: () => liveItems,
    }),
  };
  const run = assembleScriptRun(authoredData(written, {
    stats, traits: world.traits, items: world.items, skills: world.skills, mediaList: world.mediaList, effects: start.effects, weather: { allowed: ['clear', 'storm'] },
    entities: { world: world.entities, library: [] },
  }), read, { before: stats, afterAsks: stats, asks: [], clock: start.clock, timing: 'after', ...input });
  const fake = fakeScriptLanding({
    stats, instances: start.instances, traits: world.traits, items: world.items,
    effects: start.effects, state: { gameTime: start.gameTime, modifiers: start.copies ?? {}, globalTraits: start.traits, worldOptionValues: start.options, weather: start.weather },
    context: { runningTurn: () => turn },
  });
  const reads = fake.landing.reads;
  const landing = {
    ...fake.landing,
    reads: (state: Parameters<typeof reads>[0]) => ({
      ...reads(state),
      gatedWorld: () => endWorld(state.itemInstances, state.worldOptionValues),
      inventoryReads: (effectTime: () => number | null) => ({
        ...reads(state).inventoryReads(effectTime), gatedWorld: () => endWorld(state.itemInstances, state.worldOptionValues), settleWorldOf,
      }),
      settleWorldOf,
    }),
  };
  await runScriptRun(landing, run, { mode });
  /** The turn's own settle of items and traits, over the landed state. */
  const settleTurn = () => fake.landing.target.land((step) => settleBodyWrites(landing, step, fake.landing.port.startTotals()));
  const readings = () => Object.fromEntries(fake.state().globalStats.flatMap((s) => (
    (READERS as readonly string[]).includes(s.name) ? [[s.name, s.value]] : []
  )));
  const equipped = () => fake.state().itemInstances.filter((c) => c.equipped).map((c) => c.id);
  return { fake, run, readings, equipped, settleTurn };
}

const all = (value: number) => Object.fromEntries(READERS.map((name) => [name, value]));

type Row =
  /** A Script can move what the Condition reads. */
  | { condition: Condition; write: string; inPlace: Partial<Start> }
  | { never: string };

/** One row per Condition kind, so a new kind fails to compile until it has one. */
const ROWS: Record<Condition['kind'], Row> = {
  stat: {
    condition: { kind: 'stat', id: 'strength', owner: YOU, operator: '>=', value: 5, unit: 'raw' },
    write: 'stats.Strength.value = 9;', inPlace: { stats: [strength(9)] },
  },
  trait: {
    condition: { kind: 'trait', id: 'bold', owner: YOU },
    write: 'traits.Bold.enabled = true;', inPlace: { traits: [bold] },
  },
  group: {
    condition: { kind: 'group', id: 'moods', owner: YOU },
    write: 'traits.Calm.enabled = true;', inPlace: { traits: [calm] },
  },
  item: {
    condition: { kind: 'item', id: 'gem', owner: YOU, status: 'owned' },
    write: 'items.Gem.give(persona);', inPlace: { instances: [...START.instances, instance('c-gem', 'gem')] },
  },
  option: {
    condition: { kind: 'option', id: lit.id },
    write: 'options["Lanterns Lit"] = true;', inPlace: { options: { [lit.id]: true } },
  },
  playingAs: { never: 'no Script changes the persona' },
  opening: { never: 'the Opening is drawn before any Script runs' },
  weather: {
    condition: { kind: 'weather', kinds: ['storm'] },
    write: 'world.weather = "storm";', inPlace: { weather: 'storm' },
  },
  // From 08:00 to 23:00.
  time: {
    condition: { kind: 'time', dayparts: ['night'] },
    write: 'clock.advance(900);', inPlace: { clock: { deltaHours: 0, elapsedHours: 15 } },
  },
};

const MOVED = Object.entries(ROWS).flatMap(([kind, row]) => ('write' in row ? [{ kind, ...row }] : []));

// The sandbox reports a failing script on the console; a test asserts the result instead.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe.each(['live', 'replay'] as const)('a write every reader below it takes (%s)', (mode) => {
  it.each(MOVED)('reads a $kind write as if the value had been there from the start', async ({ condition, write, inPlace }) => {
    const world = worldOf(condition);
    const written = await play(world, { mode, scripts: [write, ...READ_SCRIPTS] });
    expect(written.readings()).toEqual(all(1));
    expect(written.equipped()).toEqual(['c-blade', 'c-rook-blade']);
    expect(written.fake.log.join('\n')).not.toMatch(/switched off|Unequipped/);
    // The turn's own settle leaves the allowed equips and switches.
    written.settleTurn();
    expect(written.equipped()).toEqual(['c-blade', 'c-rook-blade']);
    // Control: the value in place from the start, and no write.
    const control = await play(world, { mode, start: inPlace, scripts: ['', ...READ_SCRIPTS] });
    expect(control.readings()).toEqual(all(1));
    // Without either, every reader refuses, so each one reads the Condition.
    expect((await play(world, { mode, scripts: ['', ...READ_SCRIPTS] })).readings()).toEqual(all(0));
  });
});

describe('a starvation loss the turn has not landed', () => {
  const healthAt = (value: number): Condition => ({ kind: 'stat', id: 'health', owner: YOU, operator: '>=', value, unit: 'raw' });
  const needsHealth = healthAt(50);
  const starving = (hunger: number, regen = 0) => {
    const stats = [stat({ id: 'health', name: 'Health', value: 55, max: 100, regen }), stat({ id: 'hunger', name: 'Hunger', value: hunger })];
    return {
      start: { stats: [...stats, stat({ id: 'Seen', name: 'Seen' })] },
      input: { clock: { deltaHours: 2, elapsedHours: 0 }, thresholdStats: { global: stats, played: [] } },
    };
  };
  const scripts = [...READ_SCRIPTS, 'stats.Seen.value = stats.Health.value;'];
  const seen = (run: Awaited<ReturnType<typeof play>>) => run.fake.state().globalStats.find((s) => s.id === 'Seen')?.value;

  it('refuses every reader, and stats still show the value before the loss', async () => {
    const hungry = await play(worldOf(needsHealth), { ...starving(0), scripts });
    expect(hungry.readings()).toEqual(all(0));
    expect(seen(hungry)).toBe(55);
    // Control: fed, the same Health passes every reader.
    expect((await play(worldOf(needsHealth), { ...starving(100), scripts })).readings()).toEqual(all(1));
  });

  // 55, plus 2 hours of regen at 1, less the loss of 10, is 47.
  it.each([[46, 1], [48, 0]])('counts the regen beside the loss for every reader, at a requirement of %i', async (value, passes) => {
    const run = await play(worldOf(healthAt(value)), { ...starving(0, 1), scripts: ['stats.Seen.value = 1;', ...READ_SCRIPTS] });
    expect(run.readings()).toEqual(all(passes));
  });

  it('takes no loss from a value a Script above wrote, which the turn keeps', async () => {
    const run = await play(worldOf(healthAt(55)), { ...starving(0), scripts: ['stats.Health.value = 60;', ...READ_SCRIPTS] });
    expect(run.readings()).toEqual(all(1));
  });
});

describe('the time a turn’s length sets', () => {
  const night: Condition = { kind: 'time', dayparts: ['night'] };
  const evening: Condition = { kind: 'time', dayparts: ['evening'] };
  const seen = stat({ id: 'Seen', name: 'Seen' });
  const DAYPART = 'stats.Seen.value = clock.daypart === "night" ? 1 : 2;';
  const from = { ...START, stats: [...START.stats, seen], gameTime: 10, clock: { deltaHours: 8, elapsedHours: 18 } };
  const seenOf = (run: Awaited<ReturnType<typeof play>>) => run.fake.state().globalStats.find((s) => s.id === 'Seen')?.value;

  it.each(['live', 'replay'] as const)('gives every reader the turn’s end when no Script advances time (%s)', async (mode) => {
    // The turn runs from 18:00 to 02:00.
    const run = await play(worldOf(night), { mode, start: from, scripts: [DAYPART, ...READ_SCRIPTS] });
    expect(seenOf(run)).toBe(1);
    expect(run.readings()).toEqual(all(1));
    run.settleTurn();
    expect(run.equipped()).toEqual(['c-blade', 'c-rook-blade']);
    // Control: a requirement for the time the turn started at fails every reader.
    expect((await play(worldOf(evening), { mode, start: from, scripts: ['', ...READ_SCRIPTS] })).readings()).toEqual(all(0));
  });

  it.each(['live', 'replay'] as const)('follows a short advance back from the measured end (%s)', async (mode) => {
    const scripts = ['clock.advance(30);', DAYPART, ...READ_SCRIPTS];
    const run = await play(worldOf(evening), { mode, start: from, scripts });
    expect(seenOf(run)).toBe(2);
    expect(run.readings()).toEqual(all(1));
    expect((await play(worldOf(night), { mode, start: from, scripts })).readings()).toEqual(all(0));
  });

  it.each(['live', 'replay'] as const)('meets a night requirement at 22:30, half an hour into a turn measured from 22:00 to 06:00 (%s)', async (mode) => {
    const start = { ...from, gameTime: 14, clock: { deltaHours: 8, elapsedHours: 22 } };
    expect((await play(worldOf(night), { mode, start, scripts: ['clock.advance(30);', ...READ_SCRIPTS] })).readings()).toEqual(all(1));
    expect((await play(worldOf(night), { mode, start, scripts: ['', ...READ_SCRIPTS] })).readings()).toEqual(all(0));
  });
});

describe.each(['live', 'replay'] as const)('the hours a Script reads after an advance (%s)', (mode) => {
  const boon: Effect = { id: 'boon', name: 'Boon', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [] };
  const ward: Effect = { ...boon, id: 'ward', name: 'Ward' };
  const copy = (effectId: string, startedAt: number, endsAt: number) => ({ copyId: effectId, origin: { kind: 'effect' as const, effectId }, startedAt, endsAt, values: {} });
  const HOURS = ['Clock', 'Usable', 'Cooldown', 'RookCooldown', 'Older', 'New', 'RookNew'];
  /** Each reader's answer, in minutes. */
  const READ = `
    const left = (rows, name) => Math.round((rows.find((row) => row.name === name)?.hoursLeft ?? 0) * 60);
    stats.Clock.value = Math.round(clock.elapsedHours * 60);
    stats.Usable.value = persona.skills[0].usable ? 1 : 0;
    stats.Cooldown.value = left(persona.skills, 'Mend'); stats.RookCooldown.value = left(entities.Rook.skills, 'Mend');
    stats.Older.value = left(persona.effects, 'Ward');
    stats.New.value = left(persona.effects, 'Boon'); stats.RookNew.value = left(entities.Rook.effects, 'Boon');`;
  /** A turn from hour 14 (22:00) to 22 with Mend ready at 20 for Rook and at `ready` for the player. Ward runs from before
   *  the turn to hour 40, and the story gave both a two-hour Boon at the turn's end. */
  const read = async (scripts: string[], ready = 34) => {
    const older = { mira: [copy('ward', 5, 40)] };
    const run = await play(worldOf({ kind: 'time', dayparts: ['night', 'dawn', 'morning', 'midday', 'afternoon', 'evening'] }), {
      mode, scripts: [...scripts, READ],
      start: {
        stats: HOURS.map((name) => stat({ id: name, name, max: 9999, baseMax: 9999 })), gameTime: 14, clock: { deltaHours: 8, elapsedHours: 22 },
        effects: [boon, ward], copies: { mira: [...older.mira, copy('boon', 22, 24)], rook: [copy('boon', 22, 24)] }, copiesBefore: older,
        cooldowns: { mira: { mend: ready }, rook: { mend: 20 } },
      },
    });
    return Object.fromEntries(run.fake.state().globalStats.flatMap((s) => (HOURS.includes(s.id) ? [[s.id, s.value]] : [])));
  };

  it('reads the turn’s end when none advances', async () => {
    expect(await read([''])).toEqual({ Clock: 1320, Usable: 0, Cooldown: 720, RookCooldown: 0, Older: 1080, New: 120, RookNew: 120 });
  });

  it('gains hours back when a short advance replaces the measured time, and keeps a new Effect’s own', async () => {
    expect(await read(['clock.advance(30);'])).toEqual({ Clock: 870, Usable: 0, Cooldown: 1170, RookCooldown: 330, Older: 1530, New: 120, RookNew: 120 });
  });

  it('adds a second advance to the first, and a cooldown it passes is over', async () => {
    expect(await read(['clock.advance(720);', 'clock.advance(780);'], 38)).toEqual({ Clock: 2340, Usable: 1, Cooldown: 0, RookCooldown: 0, Older: 60, New: 120, RookNew: 120 });
  });
});
