/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 *
 * One Script lands the same way in every mode (Script Landing Order): a table of writes crossed with a turn, a
 * re-roll's replay, the runs between turns and the quiet replay, through the real sandbox and settle.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, codeStateOf, replayQuietly, runScriptRun, worldHolding, type ScriptRunInput } from './scriptLanding';
import { fireSwitchRuns, runPanelCommit, runSkillUseRuns } from './scriptLandingBetweenTurns';
import { fakeScriptLanding, type FakeLanding } from '@/test/scriptLandingFake';
import { authoredData, instance, items as baseItems, livePlaythrough, stat, strength } from '@/test/scriptLandingFixture';
import { latestAfter } from '@/lib/gateWorld';
import { preloadSandbox } from '@/lib/scriptSandbox';
import { actionTotals } from '@/lib/statCodeTurn';
import { liveItemsOf } from '@/lib/playReads';
import type { AuthoredData, PlaythroughRead } from './scriptLanding';
import type { Effect, Entity, Item, ItemInstance, PlayerStat, Skill, Trait } from '@/types';

const fx: Effect = { id: 'fx-poison', name: 'Poisoned', description: '', duration: { kind: 'permanent' }, modifiers: [] };
const usable = (id: string, name: string, modifiers: Item['modifiers']): Item => ({ id, name, stackable: false, equipRequires: [], modifiers });
const tonic = usable('tonic', 'Tonic', [{ id: 'heal', kind: 'stat', when: 'used', statId: 'health', facet: 'value', amount: 20 }]);
const shape = usable('shape', 'Shape', [{ id: 'form', kind: 'body', when: 'used', pick: { kind: 'body', id: 'serpent' } }]);
const ring: Item = {
  ...usable('ring', 'Ring', [{ id: 'grant', kind: 'trait', when: 'equipped', traitId: 'brave' }]), slotRule: { mode: 'either', slotIds: ['hand'] },
};
const tome = usable('tome', 'Tome', []);
const drain: Effect = { ...fx, id: 'fx-drain', name: 'Drained', modifiers: [{ id: 'weak', kind: 'stat', statId: 'health', facet: 'value', amount: -3 }] };
/** Mira's own trait, which her own Health holds. */
const hale: Trait = { id: 'hale', name: 'Hale', modifiers: [], requires: [{ all: [{ kind: 'stat', id: 'health', operator: '>=', value: 5, unit: 'raw' }] }] };
/** Takes 3 Health while worn, and comes off once Mira's Health is under 8. */
const chain: Item = {
  ...usable('chain', 'Chain', [{ id: 'weight', kind: 'stat', when: 'equipped', statId: 'health', facet: 'value', amount: -3 }]),
  slotRule: { mode: 'either', slotIds: ['hand'] },
  equipRequires: [{ all: [{ kind: 'stat', id: 'health', operator: '>=', value: 8, unit: 'raw' }] }],
  scripts: [{ id: 'sw-chain', timing: 'unequipped', code: 'stats.Strength.value += 100;' }],
};
/** A worn Charm grants Mira's Hale. */
const charm: Item = {
  ...usable('charm', 'Charm', [{ id: 'bless', kind: 'trait', when: 'equipped', traitId: 'hale' }]), slotRule: { mode: 'either', slotIds: ['hand'] },
};
const items: Item[] = [...baseItems, tonic, shape, ring, tome, chain, charm];

/** Each switch Script adds its own amount to Strength, so Strength counts the runs: Brave 1, Bold 10, Sage 100. */
const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [], scripts: [{ id: 'sw-brave', timing: 'switch', code: 'stats.Strength.value += 1;' }] };
const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [], scripts: [{ id: 'sw-bold', timing: 'switch', code: 'stats.Strength.value += 10;' }] };
const sage: Trait = {
  id: 'sage', name: 'Sage', modifiers: [], requires: [{ all: [{ kind: 'item', id: 'tome', status: 'owned' }] }],
  scripts: [{ id: 'sw-sage', timing: 'switch', code: 'stats.Strength.value += 100;' }],
};
const meek: Trait = { id: 'meek', name: 'Meek', modifiers: [], requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '<', value: 50, unit: 'raw' }] }] };
const snake: Trait = { id: 'snake', name: 'Snake', modifiers: [{ id: 'scales', kind: 'body', pick: { kind: 'body', id: 'serpent' } }] };
const unringed: Trait = { id: 'unringed', name: 'Unringed', modifiers: [], requires: [{ all: [{ kind: 'item', id: 'ring', status: 'equipped', not: true }] }] };
/** Its switch Script applies the Effect that pushes the Chain off. */
const hexed: Trait = { id: 'hexed', name: 'Hexed', modifiers: [], scripts: [{ id: 'sw-hexed', timing: 'switch', code: 'effects.Drained.apply(persona);' }] };
const worldTraits = [hexed, bold, sage, snake, unringed, meek];
const mira: Entity = { id: 'mira', name: 'Mira', persona: true, traits: [brave, hale], stats: [] };
const rook: Entity = { id: 'rook', name: 'Rook', traits: [] };
const health = (value: number) => stat({ id: 'health', name: 'Health', value });
const START = [strength(6)];
/** Health is the persona's own stat, which an item's stat row moves. */
const OWN = () => ({ mira: [health(10)] });

interface Setup {
  instances?: ItemInstance[];
  /** The persona's Brave already granted, as an equipped ring leaves it. */
  braveOn?: true;
  /** The persona's Hale picked. */
  hale?: true;
  traitsOn?: Trait[];
  /** Mira's lists, over what `braveOn` and `hale` set. */
  owned?: { chosen: string[]; granted?: string[] };
  /** The traits a requirement holds off before the run. */
  cascadeOff?: { owners: Record<string, string[]> };
  /** A turn is running while the Script lands. */
  running?: true;
  /** A second Script, after the row's own. */
  next?: string;
}
const ringOn = instance('c-ring', 'ring', { equipped: { slotId: 'hand', order: 1 } });
const CARRIED = [instance('c-tonic', 'tonic'), instance('c-ring', 'ring')];

const authored = (code: string, next?: string): AuthoredData => {
  const codes = next ? [code, next] : [code];
  const base = authoredData([], {
    stats: [strength(0)], effects: [fx, drain], items, traits: worldTraits, statEntities: [{ ...mira, stats: [health(0)] }] as AuthoredData['statEntities'],
    entities: { world: [rook, mira], library: [] },
    scripts: codes.map((each, i) => ({ id: `a${i}`, timing: 'after' as const, code: each })),
    // The fixture reads only these Skill fields.
    skills: [{ id: 'sk', name: 'Sk', description: '', target: 'self', rows: [], scripts: codes.map((each, i) => ({ id: `u${i}`, timing: 'used', code: each })) }] as unknown as Skill[],
  });
  return { ...base, inventoryWorld: { ...base.inventoryWorld, items } };
};

/** A landing over its own store, its reads live from that store, and the runs its lands fire. */
function setUp(code: string, { instances = CARRIED, braveOn, hale: haleOn, traitsOn = [], owned, cascadeOff, running, next }: Setup) {
  const world = authored(code, next);
  const ref: { fake?: FakeLanding } = {};
  const readOf = (stats: PlayerStat[]): PlaythroughRead => {
    const fake = ref.fake!;
    const state = fake.state();
    const reads = () => fake.landing.reads(fake.state());
    const read = livePlaythrough(stats, state.itemInstances);
    return {
      ...read, liveItems: liveItemsOf(state), traitState: reads().traitState(), gatedWorld: () => reads().gatedWorld(),
      code: { ...read.code, chosenTraits: state.globalTraits, ownedTraits: state.ownedTraits }, entityStats: state.entityStats,
      entityOwnersOf: (values) => Object.entries(values).map(([id, own]) => ({ id, stats: [...own], enabled: {} })),
      inventoryAt: () => reads().inventoryReads(() => null),
    };
  };
  const fake = fakeScriptLanding({
    stats: START, instances, effects: [fx, drain], items, traits: worldTraits, entities: [rook, mira], skills: world.skills,
    state: { entityStats: OWN(), globalTraits: traitsOn, ...(cascadeOff && { cascadeOffTraitIds: cascadeOff }), ...((braveOn || haleOn) && { ownedTraits: { mira: { chosen: haleOn ? ['hale'] : [], ...(braveOn && { granted: ['brave'] }) } } }),
      ...(owned && { ownedTraits: { mira: owned } }) },
    context: {
      ...(running && { turnRunning: () => true }),
      assemble: (stats, base, timing, clock, traitWorld) => assembleScriptRun(
        world, { ...readOf(stats), source: 'liveBase', base, ...(traitWorld && { worldOverride: traitWorld }) },
        { before: stats, afterAsks: stats, asks: [], clock, timing },
      ),
    },
  });
  ref.fake = fake;
  const runs: Promise<void>[] = [];
  const landing = { ...fake.landing, follow: (run: Promise<void>) => { runs.push(run); } };
  const settled = async () => { for (let i = 0; i < runs.length; i += 1) await runs[i]; };
  const input: ScriptRunInput = { before: START, afterAsks: START, asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after' };
  return { fake, landing, settled, assemble: () => assembleScriptRun(world, readOf(START), input) };
}

/** The log without the name of the Script that made a change, which differs by mode. */
const unnamed = (log: readonly string[]) => log.map((line) => line.replace(/^Sk: /, '').replace(/\(by (Sk|World · After the AI)\)/, '(by the script)'));

const stateOf = (
  stats: readonly PlayerStat[], own: readonly PlayerStat[] | undefined, globalTraits: readonly Trait[], braveHeld: boolean, instances: readonly ItemInstance[], copies: number, body?: unknown,
) => ({
  strength: stats.find((s) => s.id === 'strength')?.value,
  health: own?.find((s) => s.id === 'health')?.value,
  traits: globalTraits.map((t) => t.id).sort(),
  brave: braveHeld,
  items: instances.map((i) => `${i.id}${i.equipped ? '*' : ''}`).sort(),
  effects: copies,
  body: body ?? null,
});

const holdsBrave = (owned: { mira?: { granted?: string[] } } | undefined) => !!owned?.mira?.granted?.includes('brave');

function landedState(fake: FakeLanding) {
  const state = fake.state();
  return stateOf(
    state.globalStats, state.entityStats.mira, state.globalTraits, holdsBrave(state.ownedTraits), state.itemInstances,
    Object.values(state.modifiers).flat().length, state.bodies.base?.[''],
  );
}

type Mode = 'turn' | 'replay' | 'betweenTurns';
const MODES: Mode[] = ['turn', 'replay', 'betweenTurns'];

async function run(mode: Mode, { landing, settled, assemble }: ReturnType<typeof setUp>) {
  if (mode === 'betweenTurns') {
    await runSkillUseRuns(landing, [{ user: { kind: 'you' }, skillId: 'sk', targets: [{ kind: 'you' }], hit: true }], 'story', actionTotals(() => {}));
  } else await runScriptRun(landing, assemble(), { mode: mode === 'turn' ? 'live' : 'replay' });
  await settled();
}

async function land(mode: Mode, code: string, setup: Setup) {
  const built = setUp(code, setup);
  const { fake } = built;
  await run(mode, built);
  return { state: landedState(fake), log: unnamed(fake.log), fake };
}

async function quietly(code: string, setup: Setup) {
  const { fake, landing, assemble } = setUp(code, setup);
  const state = fake.state();
  const reads = landing.reads(state);
  const over = codeStateOf(reads.traitState(), state);
  const ran = await replayQuietly(landing, assemble(), {
    over,
    held: {
      items: liveItemsOf(state), runtimeItems: [], now: 0,
      settleWorld: (held, wrote) => reads.settleWorldOf(worldHolding(reads.gatedWorld(), held, latestAfter({}, wrote))),
    },
  });
  const left = ran!.left ?? over;
  return stateOf(
    left.globalStats!, left.entityStats?.mira, left.globalTraits!, holdsBrave(left.ownedTraits), ran!.items!.instances,
    Object.values(ran!.items!.modifierCopies).flat().length, ran!.items!.bodies.base?.[''],
  );
}

// Loads the engine ahead of the first run, as play does ahead of the first turn.
beforeAll(async () => { await preloadSandbox(false); });

// The sandbox reports a failing script on the console; a test asserts the result instead.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const drink = 'for (const copy of persona.items) if (copy.item === "Tonic") copy.use();';
const useShape = 'for (const copy of persona.items) if (copy.item === "Shape") copy.use();';
const equipRing = 'for (const copy of persona.items) if (copy.item === "Ring") copy.equip();';
const apply = 'effects.Poisoned.apply(persona);';
const boldOn = 'traits.Bold.enabled = true;';

interface Row {
  name: string;
  code: string;
  setup?: Setup;
  state: Partial<ReturnType<typeof stateOf>>;
  log: string[];
  /** What the quiet replay leaves out: what a settle-fired switch Script writes (Script Chain Gates G3). */
  quiet?: Partial<ReturnType<typeof stateOf>>;
}

const ROWS: Row[] = [
  {
    name: 'a stat, a potion and an Effect', code: `persona.stats.Health.value = 15; ${drink} ${apply}`,
    state: { strength: 6, health: 35, effects: 1 }, log: ['Health +5', 'Poisoned started', 'Tonic: Health +20'],
  },
  {
    name: 'a stat, a potion, an Effect and a Body', code: `persona.stats.Health.value = 15; ${drink} ${apply} persona.body = "Serpent";`,
    state: { strength: 6, health: 35, effects: 1, body: { kind: 'body', id: 'serpent' } },
    log: ['Health +5', 'Poisoned started', 'Tonic: Health +20', 'Body: Serpent'],
  },
  {
    name: 'a trait, the ring that grants Brave and an Effect', code: `${boldOn} ${equipRing} ${apply}`,
    state: { strength: 17, traits: ['bold'], brave: true, items: ['c-ring*', 'c-tonic'] },
    quiet: { strength: 16 },
    log: ['Bold: Strength +10', 'Acquired trait: Bold (by the script)', 'Poisoned started', 'Trait switched on: Brave (by Ring)', 'Brave: Strength +1'],
  },
  {
    name: 'a trait and a Body with no slot for the ring', code: `${boldOn} persona.body = "Serpent";`,
    setup: { instances: [instance('c-tonic', 'tonic'), ringOn], braveOn: true },
    state: { strength: 17, traits: ['bold'], brave: false, items: ['c-ring', 'c-tonic'] },
    quiet: { strength: 16 },
    log: ['Bold: Strength +10', 'Acquired trait: Bold (by the script)', 'Trait switched off: Brave (by Ring)', 'Body: Serpent. Unequipped Ring', 'Brave: Strength +1'],
  },
  {
    name: 'a potion and an Effect', code: `${drink} ${apply}`,
    state: { strength: 6, health: 30, effects: 1 }, log: ['Poisoned started', 'Tonic: Health +20'],
  },
  {
    name: 'two potions and no Effect or Body', code: drink, setup: { instances: [instance('c-tonic', 'tonic'), instance('c-tonic2', 'tonic')] },
    state: { strength: 6, health: 50, effects: 0 }, log: ['Tonic: Health +20', 'Tonic: Health +20'],
  },
  {
    name: 'an item that brings the trait\'s requirement', code: `items.Tome.give(persona); traits.Sage.enabled = true; ${apply}`,
    // The chain settles traits before it applies the Script's item calls, so it logs Sage off and the settle logs it on.
    state: { strength: 106, traits: ['sage'], effects: 1 },
    log: ['Sage: Strength +100', 'Acquired trait: Sage (by the script)', 'Trait switched off: Sage (by the script)', 'Trait switched on: Sage', 'Poisoned started'],
  },
  {
    name: 'an item whose use sets a Body, under the Script\'s own Body write', code: `${useShape} persona.body = "Humanoid";`,
    setup: { instances: [instance('c-shape', 'shape'), instance('c-ring', 'ring')] },
    state: { strength: 6, body: { kind: 'body', id: 'serpent' } }, log: ['Body: Serpent'],
  },
];

describe.each(ROWS)('writes of $name', ({ code, setup = {}, state, log, quiet }) => {
  it.each(MODES)('land in %s', async (mode) => {
    const ran = await land(mode, code, setup);
    expect(ran.state).toMatchObject(state);
    expect(ran.log).toEqual(log);
  });

  it('land in the quiet replay', async () => {
    expect(await quietly(code, setup)).toMatchObject({ ...state, ...quiet });
  });
});

describe('the settle a run needs', () => {
  it('runs in full between turns for a trait-only run with a Body row', async () => {
    const ran = await land('betweenTurns', 'traits.Snake.enabled = true;', { instances: [ringOn], braveOn: true });
    expect(ran.state.items).toEqual(['c-ring']);
  });

  it('waits for the commit while a turn runs, for a run with no item, Effect or Body write', async () => {
    const ran = await land('turn', 'traits.Snake.enabled = true;', { instances: [ringOn], braveOn: true });
    expect(ran.state.items).toEqual(['c-ring*']);
  });
});

describe('a misfit item while a turn runs', () => {
  const worn: Setup = { instances: [ringOn, instance('c-tonic', 'tonic')], braveOn: true };

  it('stays on for a run between turns that only switches a trait', async () => {
    const ran = await land('betweenTurns', 'traits.Snake.enabled = true;', { ...worn, running: true });
    expect(ran.state.items).toEqual(['c-ring*', 'c-tonic']);
  });
});

describe('an item a switch run pushes off', () => {
  it('fires its When Unequipped Script once', async () => {
    const worn = instance('c-chain', 'chain', { equipped: { slotId: 'hand', order: 1 } });
    const { fake, landing, settled } = setUp('', { instances: [worn] });
    const from = landing.reads(fake.state()).traitState();
    const to = { ...from, traits: [...from.traits, hexed] };
    await fireSwitchRuns(landing, from, to, landing.reads(fake.state()).gatedWorld(), actionTotals(() => {}));
    await settled();
    expect(fake.state().globalStats.find((st) => st.id === 'strength')?.value).toBe(106);
    expect(fake.state().itemInstances[0]?.equipped).toBeUndefined();
  });
});

describe('the Traits banner', () => {
  const unringedOn: Setup = { traitsOn: [unringed] };

  it.each(MODES)('names a script for a Script\'s equip in %s', async (mode) => {
    const built = setUp(equipRing, unringedOn);
    const { fake } = built;
    // Brave's switch run lands after the equip and clears the banner, so the test keeps every banner shown.
    const shown: unknown[] = [];
    fake.store.subscribe(() => {
      const banner = fake.state().traitCascade;
      if (banner && banner !== shown.at(-1)) shown.push(banner);
    });
    await run(mode, built);
    expect(shown).toEqual([{ off: ['Unringed'], because: { kind: 'script' } }]);
  });

  const bannerIn = async (mode: Mode, code: string, setup: Setup) => (await land(mode, code, setup)).fake.state().traitCascade;

  it.each(MODES)('names a trait a stat write turned off in %s', async (mode) => {
    expect(await bannerIn(mode, 'stats.Strength.value = 90;', { traitsOn: [meek] })).toEqual({ off: ['Meek'], because: { kind: 'script' } });
  });

  it.each(MODES)('names no trait that comes back in the same run in %s', async (mode) => {
    const lose = 'for (const copy of persona.items) if (copy.item === "Tome") copy.lose();';
    const ran = await land(mode, lose, { instances: [instance('c-tome', 'tome')], traitsOn: [sage], next: 'items.Tome.give(persona);' });
    expect(ran.log).toContain('Trait switched off: Sage');
    expect(ran.state.traits).toEqual(['sage']);
    expect(ran.state.items).not.toContain('c-tome');
    expect(ran.fake.state().traitCascade).toBeNull();
  });

  it.each(MODES)('names a trait that the Script turned on and then off in %s', async (mode) => {
    const setup: Setup = { instances: [instance('c-tome', 'tome')], next: 'for (const copy of persona.items) if (copy.item === "Tome") copy.lose();' };
    const ran = await land(mode, 'traits.Sage.enabled = true;', setup);
    expect(ran.state.traits).toEqual(['sage']);
    expect(ran.fake.state().disabledTraitIds).toContain('sage');
    expect(ran.fake.state().traitCascade).toEqual({ off: ['Sage'], because: { kind: 'script' } });
  });

  it.each(MODES)('names an owned trait a stat write turned off in %s', async (mode) => {
    expect(await bannerIn(mode, 'persona.stats.Health.value = 1;', { hale: true })).toEqual({ off: ['Hale'], because: { kind: 'script' } });
  });

  it.each(MODES)('names a granted trait a stat write turned off in %s', async (mode) => {
    const worn = instance('c-charm', 'charm', { equipped: { slotId: 'hand', order: 1 } });
    const setup: Setup = { instances: [worn], owned: { chosen: [], granted: ['hale'] } };
    expect(await bannerIn(mode, 'persona.stats.Health.value = 1;', setup)).toEqual({ off: ['Hale'], because: { kind: 'script' } });
  });

  it.each(MODES)('names no trait that was off before the run in %s', async (mode) => {
    const setup: Setup = { owned: { chosen: [] }, cascadeOff: { owners: { mira: ['hale'] } } };
    expect(await bannerIn(mode, 'persona.stats.Health.value = 1;', setup)).toBeNull();
  });

  it.each(MODES)('clears a settle banner for a trait that comes back in a later pass in %s', async (mode) => {
    const worn = instance('c-chain', 'chain', { equipped: { slotId: 'hand', order: 1 } });
    const ran = await land(mode, 'effects.Drained.apply(persona);', { instances: [worn], hale: true });
    expect(ran.state.items).toEqual(['c-chain']);
    expect(ran.log).toContain('Trait switched on: Hale');
    // Its When Unequipped Script ran once.
    expect(ran.state.strength).toBe(106);
    expect(ran.fake.state().traitCascade).toBeNull();
  });

  it('names an item change for the player\'s own equip', async () => {
    const { fake, landing } = setUp('', unringedOn);
    const before = fake.state().itemInstances;
    await runPanelCommit(landing, actionTotals(() => {}), [], [ringOn], before, [], []);
    expect(fake.state().traitCascade).toEqual({ off: ['Unringed'], because: { kind: 'itemChange' } });
  });
});
