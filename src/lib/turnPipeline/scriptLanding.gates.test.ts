/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, runScriptRun, type PlaythroughRead, type ScriptRunInput } from './scriptLanding';
import { startRunningTurn } from './runningTurn';
import { settleBodyWrites } from './scriptLandingBetweenTurns';
import { asMira, authoredData, instance, lit, livePlaythrough, mira, rook, stat, strength, traitWorld } from '@/test/scriptLandingFixture';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import { inPlayOwners } from '@/lib/ownedTraitsInPlay';
import { withPersonaEntry } from '@/lib/persona';
import type { TraitWorld } from '@/lib/traitRuntime';
import type { Condition, Daypart, Item, ItemInstance, PlayerStat, Requirement, Script, Skill, Trait, TraitGroup, WeatherKind, WorldOptionValues } from '@/types';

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
}

const START: Start = {
  stats: [strength(1)], traits: [], options: {}, weather: 'clear',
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

const gatedWorldOf = (world: GateTestWorld, { instances, options, weather }: Pick<Start, 'instances' | 'options' | 'weather'>): TraitWorld => {
  const entered = [...withPersonaEntry(world.entities, asMira, undefined)];
  return {
    ...traitWorld(instances, world.traits, world.items), groups: world.traitGroups, entities: entered, optionValues: options, weather,
    ...inPlayOwners({ traits: world.traits, traitGroups: world.traitGroups, entities: entered }, asMira, []),
  };
};

interface RunOptions {
  start?: Partial<Start>;
  scripts: string[];
  input?: Partial<ScriptRunInput>;
  mode?: 'live' | 'replay';
  /** The time of day at assembly, and at the turn's end. */
  daypart?: { assembly: Daypart; end: Daypart };
}

/** One After the AI run over `world`, assembled and landed. */
async function play(world: GateTestWorld, { start: over, scripts, input, mode = 'live', daypart }: RunOptions) {
  const start = { ...START, ...over };
  const written: Script[] = scripts.map((code, i) => ({ id: `after${i}`, timing: 'after', code }));
  const stats = [...start.stats, ...probes];
  const base = livePlaythrough(stats, start.instances);
  const assemblyWorld = { ...gatedWorldOf(world, start), ...(daypart && { daypart: daypart.assembly }) };
  const turn = startRunningTurn('live');
  const endWorld = (instances: readonly ItemInstance[], options = start.options) => ({
    ...gatedWorldOf(world, { instances: [...instances], options, weather: turn.reads.weather ?? start.weather }), ...(daypart && { daypart: daypart.end }),
  });
  const inventory = base.inventoryAt()!;
  const settleWorldOf = (gated: TraitWorld) => ({ ...inventory.settleWorldOf(gated), items: world.items });
  const traitState = { ...base.traitState, traits: start.traits };
  const read: PlaythroughRead = {
    ...base,
    code: { ...base.code, chosenTraits: start.traits, codePins: {}, pins: {}, loreToggles: {} },
    traitState, weather: start.weather, worldOptionValues: start.options, optionsNow: () => start.options, gatedWorld: () => assemblyWorld,
    inForceOn: (held) => [...held.acquired],
    inventoryAt: () => ({
      ...inventory, traits: world.traits, items: world.items, world: { ...inventory.world, items: world.items },
      gatedWorld: () => endWorld(start.instances), settleWorldOf, liveTraits: () => traitState,
    }),
  };
  const run = assembleScriptRun(authoredData(written, {
    stats, traits: world.traits, items: world.items, skills: world.skills, mediaList: world.mediaList, weather: { allowed: ['clear', 'storm'] },
    entities: { world: world.entities, library: [] },
  }), read, { before: stats, afterAsks: stats, asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after', ...input });
  const fake = fakeScriptLanding({
    stats, instances: start.instances, traits: world.traits, items: world.items,
    state: { globalTraits: start.traits, worldOptionValues: start.options, weather: start.weather },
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
  | { never: string }
  /** A Script writes it, and gates do not follow it yet. */
  | { pending: string };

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
  time: { pending: 'ticket 04' },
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

describe('a turn that crosses into night', () => {
  it('keeps an item a Script equipped under a Night requirement, while `available` reads the assembly time', async () => {
    const night: Condition = { kind: 'time', dayparts: ['night'] };
    const run = await play(worldOf(night), { scripts: READ_SCRIPTS, daypart: { assembly: 'evening', end: 'night' } });
    expect(run.equipped()).toEqual(['c-blade', 'c-rook-blade']);
    run.settleTurn();
    expect(run.equipped()).toEqual(['c-blade', 'c-rook-blade']);
    expect(run.readings()).toMatchObject({ Available: 0, RookAvailable: 0, Layer: 0, Equipped: 1, RookEquipped: 1 });
  });
});
