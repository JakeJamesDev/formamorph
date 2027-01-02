/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { settleInventory } from '@/lib/inventory';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openOutputRun } from '@/lib/outputRun';
import { assembleScriptRun, landScriptRun, replayQuietly, codeStateOf, runScriptRun, worldHolding, type PlaythroughRead, type ScriptRunInput } from './scriptLanding';
import { latestOf, startRunningTurn } from './runningTurn';
import { settleBodyWrites } from './scriptLandingBetweenTurns';
import { asMira, authoredData, instance, lit, livePlaythrough, mira, rook, stat, strength, traitWorld } from '@/test/scriptLandingFixture';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import { bodyFixture } from '@/test/bodyFixture';
import { inPlayOwners } from '@/lib/ownedTraitsInPlay';
import { withPersonaEntry } from '@/lib/persona';
import { clockHours, daypartAt } from '@/lib/gameClock';
import { latestAfter, withLatest } from '@/lib/gateWorld';
import type { StatClock } from '@/lib/statCodeExecutor';
import type { TraitWorld } from '@/lib/traitRuntime';
import type { Body, Condition, Effect, EntityStatValues, Item, ItemInstance, ModifierLedger, PlayerStat, Requirement, Script, Skill, SkillCooldowns, Trait, TraitGroup, WeatherKind, WorldOptionValues } from '@/types';

const YOU = { kind: 'you' } as const;
const moods: TraitGroup = { id: 'moods', name: 'Moods', parentId: null };
const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [] };
const calm: Trait = { id: 'calm', name: 'Calm', groupId: 'moods', modifiers: [] };
/** Its own stat row takes 5 from Strength. */
const weak: Trait = { id: 'weak', name: 'Weak', modifiers: [{ id: 'weak-row', kind: 'stat', statId: 'strength', facet: 'value', amount: -5 }] };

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
  /** The stats entities own. */
  owned?: EntityStatValues;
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
    traits: [bold, calm, weak, target], traitGroups: [moods], entities, items: [blade, gem], skills: [mend],
    mediaList: {
      'm-cap': { id: 'm-cap', name: 'Cap', kind: 'image' as const, data: 'data:cap' },
      rig: { id: 'rig', name: 'Rig', kind: 'layered' as const, layers: [{ id: 'hat', name: 'Hat', variants: [{ mediaId: 'm-cap', requires }] }] },
    },
  };
}
type GateTestWorld = ReturnType<typeof worldOf> & { bodies?: Body[] };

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
  mode?: 'live' | 'replay' | 'quiet';
  /** The reply's sentences: `scripts` then run During AI Output at each one, and the reply lands. */
  sentences?: string[];
  /** The player stops the reply after its last sentence. */
  stopped?: boolean;
}

/** One After the AI run over `world`, assembled and landed. */
async function play(world: GateTestWorld, { start: over, scripts, input, mode = 'live', sentences, stopped }: RunOptions) {
  const start = { ...START, ...over };
  const timing = sentences ? 'output' : 'after';
  const written: Script[] = scripts.map((code, i) => ({ id: `${timing}${i}`, timing, code }));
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
  const settleWorldOf = (gated: TraitWorld) => {
    const from = inventory.settleWorldOf(gated);
    return { ...from, items: world.items, ...(world.bodies && { bodies: { ...from.bodies!, items: world.items, bodies: world.bodies } }) };
  };
  const owned = start.owned ?? {};
  const traitState = { ...base.traitState, traits: start.traits, entityStats: owned };
  const read: PlaythroughRead = {
    ...base,
    code: { ...base.code, chosenTraits: start.traits, codePins: {}, pins: {}, loreToggles: {} },
    traitState, liveItems, copiesBefore: start.copiesBefore, skillCooldowns: start.cooldowns ?? {}, weather: start.weather, worldOptionValues: start.options, optionsNow: () => start.options, gatedWorld: () => assemblyWorld,
    inForceOn: (held) => [...held.acquired], entityStats: owned,
    entityOwnersOf: (values) => Object.entries(values).map(([id, list]) => ({ id, stats: [...list], enabled: {} })),
    inventoryAt: () => ({
      ...inventory, traits: world.traits, items: world.items, world: { ...inventory.world, items: world.items, ...(world.bodies && { bodies: world.bodies }) },
      gatedWorld: () => endWorld(start.instances), settleWorldOf, liveTraits: () => traitState, liveItems: () => liveItems,
    }),
  };
  const run = assembleScriptRun(authoredData(written, {
    stats, traits: world.traits, items: world.items, skills: world.skills, mediaList: world.mediaList, effects: start.effects, weather: { allowed: ['clear', 'storm'] },
    entities: { world: world.entities, library: [] },
    ...(world.bodies && { inventoryWorld: { items: world.items, slots: [{ id: 'hand', name: 'Hand' }], bodies: world.bodies, entities: [] } }),
    statEntities: Object.entries(owned).map(([id, list]) => ({ id, name: id, stats: list })),
  }), read, { before: stats, afterAsks: stats, asks: [], clock: start.clock, timing, ...input });
  const fake = fakeScriptLanding({
    stats, instances: start.instances, traits: world.traits, items: world.items,
    effects: start.effects, state: { gameTime: start.gameTime, modifiers: start.copies ?? {}, globalTraits: start.traits, entityStats: owned, worldOptionValues: start.options, weather: start.weather },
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
  /** What the player's state held after the last sentence, before the reply landed. */
  let streaming: Record<string, unknown> | null = null;
  const reply = async (list: string[]) => {
    const output = openOutputRun(run.turn)!;
    for (const [index, sentence] of list.entries()) await output.rewrite(sentence, { index, full: list.join(' '), earlier: list.slice(0, index) });
    streaming = { runs: fake.state().globalStats.find((s) => s.id === 'Runs')?.value, lines: fake.log.length };
    if (stopped) output.listener({ type: 'retract', hadPartial: true });
    const result = await output.landing();
    return result && landScriptRun(landing, run, result, { mode: mode as 'live' | 'replay' });
  };
  /** A Regenerate Choices run: the same chain, replayed quietly and landed nowhere. */
  const quietly = async () => (await replayQuietly(landing, run, {
    over: codeStateOf(traitState, { codePins: {}, loreToggles: {}, mediaOverrides: {} }),
    // As Turn Replay builds it: the settle reads what the run wrote.
    held: {
      items: liveItems, runtimeItems: [], now: start.gameTime,
      settleWorld: (items, wrote) => settleWorldOf(worldHolding(gatedWorldOf(world, start), items, latestAfter(latestOf(turn), wrote))),
    },
  }))!;
  const replayed = mode === 'quiet' ? await quietly() : null;
  const quiet = replayed?.result ?? null;
  const landed = quiet ? null : sentences ? await reply(sentences) : await runScriptRun(landing, run, { mode: mode as 'live' | 'replay' });
  /** The turn's own settle of items and traits, over the landed state. */
  const settleTurn = () => fake.landing.target.land((step) => settleBodyWrites(landing, step, fake.landing.port.startTotals()));
  const readings = () => Object.fromEntries((quiet?.stats ?? fake.state().globalStats).flatMap((s) => (
    (READERS as readonly string[]).includes(s.name) ? [[s.name, s.value]] : []
  )));
  const equipped = () => (replayed?.items?.instances ?? fake.state().itemInstances).filter((c) => c.equipped).map((c) => c.id);
  const ownedValue = (entityId: string, name: string) => (fake.state().entityStats as EntityStatValues)[entityId]?.find((each) => each.name === name)?.value;
  return { fake, run: landed, quiet, readings, equipped, ownedValue, settleTurn, streaming: () => streaming };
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

describe.each(['live', 'replay', 'quiet'] as const)('a write every reader below it takes (%s)', (mode) => {
  it.each(MOVED)('reads a $kind write as if the value had been there from the start', async ({ condition, write, inPlace }) => {
    const world = worldOf(condition);
    const written = await play(world, { mode, scripts: [write, ...READ_SCRIPTS] });
    expect(written.readings()).toEqual(all(1));
    expect(written.equipped()).toEqual(['c-blade', 'c-rook-blade']);
    expect(written.fake.log.join('\n')).not.toMatch(/switched off|Unequipped/);
    if (mode === 'quiet') return; // A quiet replay lands nothing, so the controls below have nothing to compare.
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

  /** `starving`, with Health and Hunger owned by the character the player plays. */
  const starvingCharacter = (hunger: number) => {
    const stats = starving(hunger).input.thresholdStats.global;
    return {
      start: { stats: [stat({ id: 'Seen', name: 'Seen' })], owned: { mira: stats } },
      input: { clock: { deltaHours: 2, elapsedHours: 0 }, thresholdStats: { global: [], played: [{ id: 'mira', stats }] } },
    };
  };

  it('refuses every reader over the loss on a Health the played character owns', async () => {
    const hungry = await play(worldOf(healthAt(50)), { ...starvingCharacter(0), scripts: READ_SCRIPTS });
    expect(hungry.readings()).toEqual(all(0));
    // Control: fed, the same Health passes every reader.
    expect((await play(worldOf(healthAt(50)), { ...starvingCharacter(100), scripts: READ_SCRIPTS })).readings()).toEqual(all(1));
  });

  // 55 less the loss of 10 is 45. The blade’s bonus of 2 makes 47.
  it.each([[44, 1], [46, 0]])('gives every reader the same answer while an equipped item’s Health bonus waits, at a requirement of %i', async (value, passes) => {
    const world = worldOf(healthAt(value));
    const items = world.items.map((item): Item => (item.id === 'blade' ? {
      ...item, equipRequires: [], modifiers: [{ id: 'vigor', kind: 'stat', statId: 'health', facet: 'value', amount: 2, when: 'equipped' }],
    } : item));
    const { start, input } = starvingCharacter(0);
    const run = await play({ ...world, items }, {
      start: { ...start, traits: [targetOf(world)] }, input, scripts: ['persona.items[0].equip();', READ_SCRIPTS[0], READ_SCRIPTS[2]],
    });
    expect(run.readings()).toMatchObject({ Available: passes, Usable: passes, Layer: passes, Switched: passes });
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

/** A write that breaks a met requirement, and one that meets it again. */
const BROKEN: { kind: string; condition: Condition; start: Partial<Start>; write: string; restore: string }[] = [
  { kind: 'trait', condition: { kind: 'trait', id: 'bold', owner: YOU }, start: { traits: [bold] }, write: 'traits.Bold.enabled = false;', restore: 'traits.Bold.enabled = true;' },
  { kind: 'group', condition: { kind: 'group', id: 'moods', owner: YOU }, start: { traits: [calm] }, write: 'traits.Calm.enabled = false;', restore: 'traits.Calm.enabled = true;' },
  {
    kind: 'stat', condition: { kind: 'stat', id: 'strength', owner: YOU, operator: '>=', value: 5, unit: 'raw' }, start: { stats: [strength(9)] },
    write: 'stats.Strength.value = 1;', restore: 'stats.Strength.value = 9;',
  },
  {
    kind: 'trait stat row', condition: { kind: 'stat', id: 'strength', owner: YOU, operator: '>=', value: 5, unit: 'raw' }, start: { stats: [strength(9)] },
    write: 'traits.Weak.enabled = true;', restore: 'traits.Weak.enabled = false;',
  },
  { kind: 'option', condition: { kind: 'option', id: lit.id }, start: { options: { [lit.id]: true } }, write: 'options["Lanterns Lit"] = false;', restore: 'options["Lanterns Lit"] = true;' },
  {
    kind: 'item', condition: { kind: 'item', id: 'gem', owner: YOU, status: 'owned' }, start: { instances: [...START.instances, instance('c-gem', 'gem')] },
    write: 'items.Gem.instances[0].lose();', restore: 'items.Gem.give(persona);',
  },
  { kind: 'weather', condition: { kind: 'weather', kinds: ['storm'] }, start: { weather: 'storm' }, write: 'world.weather = "clear";', restore: 'world.weather = "storm";' },
  // From 08:00 to 23:00, then on to 09:00.
  { kind: 'time', condition: { kind: 'time', dayparts: ['morning'] }, start: {}, write: 'clock.advance(900);', restore: 'clock.advance(600);' },
];

/** `worldOf`, its global target trait running `code` at each switch, and `mode` on it. */
function switchingWorld(condition: Condition, code: string, mode?: Trait['mode']) {
  const world = worldOf(condition);
  const traits = world.traits.map((trait): Trait => (trait.id === 'target' ? { ...trait, mode, scripts: [{ id: 'on-switch', timing: 'switch', code }] } : trait));
  return { ...world, traits };
}

const RUNS = stat({ id: 'Runs', name: 'Runs', max: 9999, baseMax: 9999 });
const TALLY = 'stats.Runs.value += trait.enabled ? 100 : 1;';
const valueOf = (run: Awaited<ReturnType<typeof play>>, id: string) => (run.quiet?.stats ?? run.fake.state().globalStats).find((s) => s.id === id)?.value;
const targetOf = (world: GateTestWorld) => world.traits.find((t) => t.id === 'target')!;
const lines = (run: Awaited<ReturnType<typeof play>>, pattern: RegExp) => run.fake.log.filter((line) => pattern.test(line));

describe.each(['live', 'replay', 'quiet'] as const)('a write that breaks a requirement settles the trait before the next Script (%s)', (mode) => {
  it.each(BROKEN)('turns it off after a $kind write, and returns it when the requirement holds again', async ({ condition, start, write, restore }) => {
    const world = switchingWorld(condition, TALLY);
    const run = await play(world, {
      mode,
      start: { ...start, traits: [...start.traits ?? [], targetOf(world)], stats: [...start.stats ?? START.stats, RUNS] },
      scripts: [
        write, 'stats.Available.value = traits.Target.available ? 2 : 1; stats.Switched.value = traits.Target.enabled ? 2 : 1;',
        restore, 'stats.Usable.value = traits.Target.available ? 2 : 1; stats.Layer.value = traits.Target.enabled ? 2 : 1;',
      ],
    });
    expect(run.readings()).toMatchObject({ Available: 1, Switched: 1, Usable: 2, Layer: 2 });
    expect(valueOf(run, 'Runs')).toBe(101);
    expect(vi.mocked(console.error).mock.calls).toEqual([]);
    // A quiet replay writes no log.
    if (mode !== 'quiet') expect(lines(run, /trait.*Target/i)).toHaveLength(2);
  });
});

const strong: Condition = { kind: 'stat', id: 'strength', owner: YOU, operator: '>=', value: 5, unit: 'raw' };

it('settles the traits by themselves: gives Regenerate Choices the same trait and the same switch run', async () => {
  const world = switchingWorld(strong, TALLY);
  const run = await play(world, {
    mode: 'quiet', start: { traits: [targetOf(world)], stats: [strength(9), RUNS] },
    input: { before: [strength(9), RUNS, ...probes], afterAsks: [strength(1), RUNS, ...probes] },
    scripts: ['stats.Switched.value = traits.Target.enabled ? 2 : 1;'],
  });
  const stats = Object.fromEntries(run.quiet!.stats.map((s) => [s.id, s.value]));
  expect(stats).toMatchObject({ Switched: 1, Runs: 1 });
  expect(run.quiet!.traits?.disabledTraitIds).toContain('target');
});

describe.each(['live', 'replay'] as const)('the traits settle by themselves (%s)', (mode) => {
  it('turns a trait off and runs its Scripts before the first Script, over the AI’s stat change', async () => {
    const world = switchingWorld(strong, `${TALLY} clock.advance(60);`);
    const run = await play(world, {
      mode,
      start: { traits: [targetOf(world)], stats: [strength(9), RUNS] },
      input: { before: [strength(9), RUNS, ...probes], afterAsks: [strength(1), RUNS, ...probes] },
      scripts: ['stats.Switched.value = traits.Target.enabled ? 2 : 1; stats.Usable.value = stats.Runs.value; stats.Layer.value = clock.elapsedHours * 60;'],
    });
    expect(run.readings()).toMatchObject({ Switched: 1, Usable: 1, Layer: 60 });
    // The commit lands the minutes once.
    expect(run.run?.world?.minutes).toBe(60);
  });

  it('reads a switch Script’s clock advance in the next Script, and lands the minutes once', async () => {
    const world = switchingWorld(strong, 'clock.advance(60);');
    const run = await play(world, {
      mode, start: { traits: [targetOf(world)], stats: [strength(9), RUNS] },
      scripts: ['stats.Strength.value = 1;', 'stats.Layer.value = clock.elapsedHours * 60;'],
    });
    expect(run.readings()).toMatchObject({ Layer: 60 });
    expect(run.run?.world?.minutes).toBe(60);
  });

  it('turns on an Automatic trait that a Script’s write allows, before the next Script', async () => {
    const world = switchingWorld(strong, TALLY, 'alwaysOn');
    const run = await play(world, {
      mode, start: { stats: [strength(1), RUNS] },
      scripts: ['stats.Strength.value = 9;', 'stats.Switched.value = traits.Target.enabled ? 2 : 1; stats.Usable.value = stats.Runs.value;'],
    });
    expect(run.readings()).toMatchObject({ Switched: 2, Usable: 100 });
  });

  it('turns off a trait whose own switch Script breaks its requirement, once', async () => {
    const world = switchingWorld(strong, `${TALLY} if (trait.enabled) stats.Strength.value = 1;`);
    const run = await play(world, {
      mode, start: { stats: [strength(9), RUNS] },
      scripts: ['traits.Target.enabled = true;', 'stats.Switched.value = traits.Target.enabled ? 2 : 1;'],
    });
    expect(run.readings()).toMatchObject({ Switched: 1 });
    expect(valueOf(run, 'Runs')).toBe(101);
    expect(lines(run, /switched off.*Target|Target.*switched off/i)).toHaveLength(1);
  });

  it('stops two traits that switch each other at the depth cap, with a warning', async () => {
    const calmed: Condition = { kind: 'stat', id: 'strength', owner: YOU, operator: '<', value: 5, unit: 'raw' };
    const base = switchingWorld(strong, `${TALLY} if (trait.enabled) stats.Strength.value = 1;`, 'alwaysOn');
    const other: Trait = {
      id: 'other', name: 'Other', mode: 'alwaysOn', modifiers: [], requires: [{ all: [calmed] }],
      scripts: [{ id: 'other-switch', timing: 'switch', code: 'if (trait.enabled) stats.Strength.value = 9;' }],
    };
    const world = { ...base, traits: [...base.traits, other] };
    const run = await play(world, { mode, start: { stats: [strength(1), RUNS] }, scripts: ['stats.Strength.value = 9;'] });
    expect(vi.mocked(console.warn).mock.calls.flat().join('\n')).toContain('Trait switches nested past');
    expect(run.run).not.toBeNull();
  });
});

describe('a trait a During AI Output sentence breaks', () => {
  const sentences = ['The blow lands.', 'She reels.'];
  const script = 'if (narration.index === 0) stats.Strength.value = 1; else stats.Switched.value = traits.Target.enabled ? 2 : 1;';

  it('reads off in the next sentence, and runs its switch Script only when the reply lands', async () => {
    const world = switchingWorld(strong, TALLY);
    const run = await play(world, { start: { traits: [targetOf(world)], stats: [strength(9), RUNS] }, scripts: [script], sentences });
    expect(run.readings()).toMatchObject({ Switched: 1 });
    expect(run.streaming()).toEqual({ runs: 0, lines: 0 });
    expect(valueOf(run, 'Runs')).toBe(1);
    expect(lines(run, /switched off.*Target|Target.*switched off/i)).toHaveLength(1);
  });
});

const worn = { equipped: { slotId: 'hand', order: 1 } };
const WORN = [instance('c-blade', 'blade', worn), instance('c-rook-blade', 'blade', { where: { kind: 'entity', id: 'rook' }, ...worn })];
const OFF = stat({ id: 'Off', name: 'Off', max: 9999, baseMax: 9999 });
const SEEN = stat({ id: 'Seen', name: 'Seen', max: 9999, baseMax: 9999 });
/** Each blade's When Unequipped counts itself in Off. */
const COUNT_OFF = 'stats.Off.value += 1;';
/** Whether each holder's blade reads equipped: 2 for on, 1 for off. */
const WORN_READ = 'stats.Equipped.value = persona.items[0].equipped ? 2 : 1; stats.RookEquipped.value = entities.Rook.items[0].equipped ? 2 : 1;';
const OFF_BOTH = { Equipped: 1, RookEquipped: 1 };
const ON_BOTH = { Equipped: 2, RookEquipped: 2 };

/** `world` with `code` as the blade's When Unequipped. */
function counting<W extends GateTestWorld>(world: W, code = COUNT_OFF): W {
  const items = world.items.map((item): Item => (item.id === 'blade' ? { ...item, scripts: [{ id: 'off', timing: 'unequipped', code }] } : item));
  return { ...world, items };
}

/** The blades worn beside whatever else `start` holds. */
const wearing = (instances: ItemInstance[] = []) => [...WORN, ...instances.filter((i) => !WORN.some((w) => w.id === i.id))];

describe.each(['live', 'replay', 'quiet'] as const)('a write that breaks an equip requirement takes the item off before the next Script (%s)', (mode) => {
  it.each(BROKEN)('takes it off after a $kind write, runs When Unequipped, and leaves it off', async ({ condition, start, write, restore }) => {
    const run = await play(counting(worldOf(condition)), {
      mode,
      start: { ...start, instances: wearing(start.instances), stats: [...start.stats ?? START.stats, OFF, SEEN] },
      scripts: [write, `${WORN_READ} stats.Seen.value = stats.Off.value;`, restore, 'stats.Usable.value = persona.items[0].equipped ? 2 : 1;'],
    });
    expect(run.readings()).toMatchObject({ ...OFF_BOTH, Usable: 1 });
    expect(valueOf(run, 'Seen')).toBe(2);
    expect(valueOf(run, 'Off')).toBe(2);
    expect(vi.mocked(console.error).mock.calls).toEqual([]);
    if (mode === 'quiet') return;
    run.settleTurn();
    expect(run.equipped()).toEqual([]);
    expect(lines(run, /Unequipped .*Blade|Blade.* unequipped/i)).toHaveLength(2);
  });

  it.runIf(mode !== 'quiet')('runs When Unequipped once for a reply whose Script also moves an item', async () => {
    const run = await play(counting(worldOf(strong)), {
      mode, start: { stats: [strength(9), OFF], instances: wearing() }, sentences: ['One.'], scripts: ['items.Gem.give(persona); stats.Strength.value = 1;'],
    });
    expect(run.equipped()).toEqual([]);
    expect(valueOf(run, 'Off')).toBe(2);
  });

  it('takes off the item a trait held up, turns off the trait it held up, then that trait’s item', async () => {
    const requires = (condition: Condition): Requirement[] => [{ all: [condition] }];
    const base = worldOf(strong);
    // No item Script, so only the settle itself can take off the second item.
    const world = {
      ...base,
      traits: base.traits.map((t): Trait => {
        if (t.id === 'calm') return { ...t, requires: requires({ kind: 'option', id: lit.id }) };
        return t.id === 'target' ? { ...t, requires: requires({ kind: 'item', id: 'blade', owner: YOU, status: 'equipped' }) } : t;
      }),
      items: [
        ...base.items.map((item): Item => (item.id === 'blade' ? { ...item, equipRequires: requires({ kind: 'trait', id: 'calm', owner: YOU }) } : item)),
        { id: 'hook', name: 'Hook', stackable: false, modifiers: [], equipRequires: requires({ kind: 'trait', id: 'target', owner: YOU }), slotRule: { mode: 'either', slotIds: ['hand'] } } satisfies Item,
      ],
      bodies: [bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand', capacity: 2 }] })],
    };
    const run = await play(world, {
      mode,
      start: {
        traits: [calm, targetOf(world)], options: { [lit.id]: true }, stats: [strength(1), OFF],
        instances: [WORN[0], instance('c-hook', 'hook', { equipped: { slotId: 'hand', order: 2 } })],
      },
      scripts: [
        'options["Lanterns Lit"] = false;',
        `stats.Available.value = traits.Calm.enabled ? 2 : 1; stats.Equipped.value = persona.items[0].equipped ? 2 : 1;
         stats.Switched.value = traits.Target.enabled ? 2 : 1; stats.Layer.value = persona.items[1].equipped ? 2 : 1;`,
      ],
    });
    expect(run.readings()).toMatchObject({ Available: 1, Equipped: 1, Switched: 1, Layer: 1 });
    expect(run.equipped()).toEqual([]);
  });

  it('takes it off for the AI’s stat change before the first Script, and a Script that restores the stat is too late', async () => {
    const run = await play(counting(worldOf(strong)), {
      mode,
      start: { instances: WORN, stats: [strength(9), OFF, SEEN] },
      input: { before: [strength(9), OFF, SEEN, ...probes], afterAsks: [strength(1), OFF, SEEN, ...probes] },
      scripts: [`stats.Seen.value = stats.Off.value; ${WORN_READ}`, 'stats.Strength.value = 9;', 'stats.Usable.value = persona.items[0].equipped ? 2 : 1;'],
    });
    expect(run.readings()).toMatchObject({ ...OFF_BOTH, Usable: 1 });
    expect(valueOf(run, 'Seen')).toBe(2);
    expect(valueOf(run, 'Off')).toBe(2);
  });

  it('takes it off for the turn’s end time before the first Script', async () => {
    const morning: Condition = { kind: 'time', dayparts: ['morning'] };
    const from = { instances: WORN, stats: [strength(1), OFF, SEEN], gameTime: 10, clock: { deltaHours: 8, elapsedHours: 18 } };
    const run = await play(counting(worldOf(morning)), { mode, start: from, scripts: [`stats.Seen.value = stats.Off.value; ${WORN_READ}`] });
    expect(run.readings()).toMatchObject(OFF_BOTH);
    expect(valueOf(run, 'Seen')).toBe(2);
  });
});

describe('the unequips of the turn’s own settle', () => {
  it.each(['live', 'replay'] as const)('wait for that settle with no After the AI Script (%s)', async (mode) => {
    const run = await play(counting(worldOf(strong)), {
      mode, start: { instances: WORN, stats: [strength(9), OFF] },
      input: { before: [strength(9), OFF, ...probes], afterAsks: [strength(1), OFF, ...probes] }, scripts: [],
    });
    expect(run.equipped()).toEqual(['c-blade', 'c-rook-blade']);
    // The Turn Landing lays the response's change before the turn's settle reads it.
    run.fake.store.set('globalStats', [strength(1), OFF]);
    run.settleTurn();
    expect(run.equipped()).toEqual([]);
  });
});

describe.each(['live', 'replay', 'quiet'] as const)('a misfit item beside a broken requirement (%s)', (mode) => {
  it('takes off only the broken one before the commit', async () => {
    const base = worldOf(strong);
    const world = {
      ...base,
      traits: base.traits.map((t): Trait => (t.id === 'bold' ? { ...t, modifiers: [{ id: 'coils', kind: 'body', pick: { kind: 'body', id: 'serpent' } }] } : t)),
      items: [
        ...base.items.map((item): Item => (item.id === 'blade' ? { ...item, equipRequires: [] } : item)),
        { id: 'hook', name: 'Hook', stackable: false, modifiers: [], equipRequires: [{ all: [strong] }], slotRule: { mode: 'either', slotIds: ['hand'] } } satisfies Item,
      ],
      bodies: [
        bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand', capacity: 2 }] }),
        bodyFixture({ id: 'serpent', name: 'Serpent', entries: [] }),
      ],
    };
    const run = await play(world, {
      mode,
      start: { instances: [WORN[0], instance('c-hook', 'hook', { equipped: { slotId: 'hand', order: 2 } })], stats: [strength(9)] },
      scripts: ['traits.Bold.enabled = true; stats.Strength.value = 1;', 'stats.Equipped.value = persona.items[0].equipped ? 2 : 1;'],
    });
    expect(run.readings()).toMatchObject({ Equipped: 2 });
    expect(run.equipped()).toEqual(['c-blade']);
  });
});

describe.each(['live', 'replay'] as const)('what an unequip between Scripts leaves to the commit (%s)', (mode) => {
  const serpent = bodyFixture({ id: 'serpent', name: 'Serpent', entries: [] });
  const humanoid = bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand', capacity: 2 }] });
  const READ = 'stats.Seen.value = persona.body.name === "Serpent" ? 2 : 1; stats.Equipped.value = persona.items[0].equipped ? 2 : 1;';

  it('keeps a misfit item on when a trait with a Body row turns on, and takes it off at the commit', async () => {
    const base = worldOf(strong);
    const world = counting({
      ...base, bodies: [humanoid, serpent],
      traits: base.traits.map((t): Trait => (t.id === 'bold' ? { ...t, modifiers: [{ id: 'coils', kind: 'body', pick: { kind: 'body', id: 'serpent' } }] } : t)),
    });
    const run = await play(world, { mode, start: { instances: [WORN[0]], stats: [strength(9), OFF, SEEN] }, scripts: ['traits.Bold.enabled = true;', READ] });
    // `body` takes a trait's Body at a settle only (Script Run Order Q65), so it agrees with the item still on.
    expect(run.readings()).toMatchObject({ Equipped: 2 });
    expect(valueOf(run, 'Seen')).toBe(1);
    expect(run.equipped()).toEqual(['c-blade']);
    run.settleTurn();
    expect(run.equipped()).toEqual([]);
  });

  it('keeps a misfit item on after a Script writes only the Body, until the landing', async () => {
    const world = counting({ ...worldOf(strong), bodies: [humanoid, serpent] });
    const run = await play(world, { mode, start: { instances: [WORN[0]], stats: [strength(9), OFF, SEEN] }, scripts: ['persona.body = "Serpent";', READ] });
    expect(run.readings()).toMatchObject({ Equipped: 2 });
    expect(valueOf(run, 'Seen')).toBe(2);
    expect(run.equipped()).toEqual([]);
    expect(lines(run, /Unequipped Blade/)).toHaveLength(1);
  });

  /** `items` with `worn` equipped and their bonuses already applied to the Persona's stats, as a committed turn leaves them. */
  const committed = (worn: ItemInstance[], items: Item[], stats: PlayerStat[]) => {
    const held = settleInventory({
      instances: worn, traits: { stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats: { mira: stats } }, ledger: undefined,
    }, { items, traits: traitWorld(worn, [], items) });
    return { instances: worn, stats: [OFF], owned: held.traits.entityStats, copies: held.modifiers };
  };
  const bonus = (statId: string, amount: number): Item['modifiers'] => [{ id: `${statId}-bonus`, kind: 'stat', statId, facet: 'value', amount, when: 'equipped' }];

  it('keeps an unequipped item’s stat effect until the commit', async () => {
    const world = worldOf(strong);
    const items = world.items.map((item): Item => (item.id === 'blade' ? { ...item, modifiers: bonus('Seen', 2) } : item));
    const run = await play({ ...world, items }, {
      mode, start: committed([WORN[0]], items, [strength(9), { ...SEEN, value: 7 }]),
      scripts: ['persona.stats.Strength.value = 1;', 'stats.Usable.value = persona.stats.Seen.value; stats.Equipped.value = persona.items[0].equipped ? 2 : 1;'],
    });
    expect(run.readings()).toMatchObject({ Equipped: 1, Usable: 9 });
    run.settleTurn();
    expect(run.ownedValue('mira', 'Seen')).toBe(7);
  });

  it('counts an item effect still waiting for the commit after a Script takes that item off', async () => {
    const world = worldOf(strong);
    const ring: Item = { ...world.items.find((i) => i.id === 'blade')!, id: 'ring', name: 'Ring', equipRequires: [], modifiers: bonus('strength', 5) };
    const items = [...world.items, ring];
    const worn = [WORN[0], instance('c-ring', 'ring', { equipped: { slotId: 'hand', order: 2 } })];
    const run = await play({ ...world, items }, {
      mode, start: committed(worn, items, [strength(7)]),
      scripts: ['persona.items[1].unequip();', 'persona.stats.Strength.value -= 3;', 'stats.Equipped.value = persona.items[0].equipped ? 2 : 1;'],
    });
    expect(run.readings()).toMatchObject({ Equipped: 1 });
  });

  describe('an item’s stat bonus that a Script’s item write brings or ends', () => {
    /** The blade needs Strength 5, and a belt beside it gives 5. */
    const belted = (held: ItemInstance[], strengthNow: number) => {
      const world = worldOf(strong);
      const belt: Item = { ...world.items.find((i) => i.id === 'blade')!, id: 'belt', name: 'Belt', equipRequires: [], modifiers: bonus('strength', 5) };
      const items = [...world.items, belt];
      return { world: { ...world, items, bodies: [humanoid] }, start: committed(held, items, [strength(strengthNow)]) };
    };
    /** Equipped is 2 while the blade is worn. The stats and the trait's `available` read beside it. */
    const READ_BLADE = `stats.Equipped.value = persona.items[0].equipped ? 2 : 1; stats.Usable.value = persona.stats.Strength.value;
      stats.Available.value = traits.Target.available ? 2 : 1;`;

    const inBag = [instance('c-blade', 'blade'), instance('c-belt', 'belt')];

    it('is what the equip needs', async () => {
      const { world, start } = belted(inBag, 1);
      const run = await play(world, { mode, start, scripts: ['persona.items[0].equip();', READ_BLADE] });
      expect(run.readings()).toMatchObject({ Equipped: 1 });
    });

    it('counts for an equip in the next Script, while stats and available wait', async () => {
      const { world, start } = belted(inBag, 1);
      const run = await play(world, { mode, start, scripts: ['persona.items[1].equip();', 'persona.items[0].equip();', READ_BLADE] });
      expect(run.readings()).toMatchObject({ Equipped: 2, Usable: 1, Available: 1 });
      run.settleTurn();
      expect(run.equipped()).toEqual(['c-blade', 'c-belt']);
      expect(run.ownedValue('mira', 'Strength')).toBe(6);
    });

    it('counts for a trait the item grants too, while the trait still reads off', async () => {
      const made = worldOf({ kind: 'trait', id: 'bold', owner: YOU });
      const belt: Item = {
        ...made.items.find((i) => i.id === 'blade')!, id: 'belt', name: 'Belt', equipRequires: [], modifiers: [{ id: 'grant', kind: 'trait', traitId: 'bold', when: 'equipped' }],
      };
      const world = {
        ...made, items: [...made.items, belt], bodies: [humanoid], traits: made.traits.filter((t) => t.id !== 'bold'),
        entities: made.entities.map((e) => (e.id === 'mira' ? { ...e, traits: [bold] } : e)),
      };
      const run = await play(world, {
        mode, start: committed(inBag, world.items, [strength(1)]),
        scripts: ['persona.items[1].equip();', 'persona.items[0].equip();', `${READ_BLADE} stats.Switched.value = persona.traits.Bold.enabled ? 2 : 1;`],
      });
      expect(run.readings()).toMatchObject({ Equipped: 2, Switched: 1, Available: 1 });
      run.settleTurn();
      expect(run.equipped()).toEqual(['c-blade', 'c-belt']);
    });

    it('takes off the item that needed it before the next Script, while stats and available still have it', async () => {
      const { world, start } = belted([WORN[0], instance('c-belt', 'belt', { equipped: { slotId: 'hand', order: 2 } })], 1);
      const run = await play(world, { mode, start, scripts: ['persona.items[1].unequip();', READ_BLADE] });
      expect(run.readings()).toMatchObject({ Equipped: 1, Usable: 6, Available: 2 });
      run.settleTurn();
      expect(run.equipped()).toEqual([]);
      expect(run.ownedValue('mira', 'Strength')).toBe(1);
    });
  });
});

describe('the caps on unequips', () => {
  it('stops a Script that equips the item again after each unequip, with a warning', async () => {
    const world = worldOf(strong);
    const items = world.items.map((item): Item => (item.id === 'blade' ? {
      ...item,
      scripts: [
        { id: 'off', timing: 'unequipped', code: 'stats.Off.value += 1; stats.Strength.value = 9; persona.items[0].equip();' },
        { id: 'on', timing: 'equipped', code: 'stats.Strength.value = 1;' },
      ],
    } : item));
    const run = await play({ ...world, items }, { start: { instances: [WORN[0]], stats: [strength(9), OFF] }, scripts: ['stats.Strength.value = 1;'] });
    expect(run.run).not.toBeNull();
    expect(lines(run, /nested past 3 levels/)).not.toEqual([]);
    expect(valueOf(run, 'Off')).toBeLessThanOrEqual(3);
  });

  it('stops a long cascade at the round cap, and a later settle takes off the rest', async () => {
    const base = worldOf(strong);
    const link = (i: number): Item => ({
      id: `link${i}`, name: `Link ${i}`, stackable: false, modifiers: [], slotRule: { mode: 'either', slotIds: ['hand'] },
      equipRequires: [{ all: [i ? { kind: 'item', id: `link${i - 1}`, owner: YOU, status: 'equipped' } : strong] }],
    });
    // The last link first, so that no pass takes off two in turn. The cap's last pass counts and takes nothing off.
    const order = Array.from({ length: 12 }, (_, i) => 11 - i);
    const world = { ...base, items: [...base.items, ...order.map(link)], bodies: [bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand', capacity: 12 }] })] };
    const run = await play(world, {
      start: { instances: order.map((i) => instance(`c-link${i}`, `link${i}`, { equipped: { slotId: 'hand', order: i + 1 } })), stats: [strength(9), SEEN] },
      scripts: ['stats.Strength.value = 1;', 'stats.Seen.value = persona.items.filter((item) => item.equipped).length;'],
    });
    expect(valueOf(run, 'Seen')).toBe(3);
    expect(lines(run, /settle stopped after 10 passes/i)).toHaveLength(1);
    run.settleTurn();
    expect(run.equipped()).toEqual([]);
  });
});

describe('an equip requirement a During AI Output sentence breaks', () => {
  const sentences = ['The blow lands.', 'She reels.'];
  const script = `if (narration.index === 0) stats.Strength.value = 1; else { ${WORN_READ} stats.Seen.value = stats.Off.value; }`;

  it('applies nothing from the settle when the player stops the reply', async () => {
    const world = switchingWorld(strong, TALLY);
    const run = await play(counting(world), {
      start: { instances: WORN, traits: [targetOf(world)], stats: [strength(9), OFF, RUNS] }, scripts: ['stats.Strength.value = 1;'], sentences, stopped: true,
    });
    expect(run.run).toBeNull();
    expect(run.equipped()).toEqual(['c-blade', 'c-rook-blade']);
    expect(run.fake.state().disabledTraitIds).toEqual([]);
    expect([valueOf(run, 'Off'), valueOf(run, 'Runs'), run.fake.log]).toEqual([0, 0, []]);
  });

  it('keeps the item on until the reply lands', async () => {
    const run = await play(counting(worldOf(strong)), { start: { instances: WORN, stats: [strength(9), OFF, SEEN] }, scripts: [script], sentences });
    expect(run.readings()).toMatchObject(ON_BOTH);
    expect(valueOf(run, 'Seen')).toBe(0);
    expect(run.streaming()).toEqual({ runs: undefined, lines: 0 });
    expect(run.equipped()).toEqual([]);
    expect(valueOf(run, 'Off')).toBe(2);
  });
});
