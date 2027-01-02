/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 *
 * One Script lands the same way in every mode (Script Landing Order): a table of writes crossed with a turn, a
 * re-roll's replay, the runs between turns and the quiet replay, through the real sandbox and settle.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeStatCode } from '@/lib/statCodeExecutor';
import { assembleScriptRun, codeStateOf, replayQuietly, runScriptRun, worldHolding, type ScriptRunInput } from './scriptLanding';
import { fireSwitchRuns, runItemEventRuns, runPanelCommit, runSkillUseRuns } from './scriptLandingBetweenTurns';
import { fakeScriptLanding, type FakeLanding } from '@/test/scriptLandingFake';
import { authoredData, instance, items as baseItems, livePlaythrough, stat, strength } from '@/test/scriptLandingFixture';
import { latestAfter } from '@/lib/gateWorld';
import { preloadSandbox } from '@/lib/scriptSandbox';
import { actionTotals } from '@/lib/statCodeTurn';
import { heldCopyId } from '@/lib/modifierSettle';
import { liveItemsOf } from '@/lib/playReads';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { AuthoredData, PlaythroughRead, ScriptAssembly } from './scriptLanding';
import type { BodyPick, Currency, Effect, Entity, Item, ItemInstance, ModifierCopy, ModifierLedger, PlayerStat, Skill, Trait } from '@/types';

const fx: Effect = { id: 'fx-poison', name: 'Poisoned', description: '', duration: { kind: 'permanent' }, modifiers: [], tags: ['toxin'] };
const usable = (id: string, name: string, modifiers: Item['modifiers']): Item => ({ id, name, stackable: false, equipRequires: [], modifiers });
const tonic = usable('tonic', 'Tonic', [{ id: 'heal', kind: 'stat', when: 'used', statId: 'health', facet: 'value', amount: 20 }]);
const shape = usable('shape', 'Shape', [{ id: 'form', kind: 'body', when: 'used', pick: { kind: 'body', id: 'serpent' } }]);
/** A use sets Serpent, and its When Used Script sets Humanoid. */
const molt: Item = { ...shape, id: 'molt', name: 'Molt', scripts: [{ id: 'sw-molt', timing: 'used', code: 'persona.body = "Humanoid";' }] };
const ring: Item = {
  ...usable('ring', 'Ring', [{ id: 'grant', kind: 'trait', when: 'equipped', traitId: 'brave' }]), slotRule: { mode: 'either', slotIds: ['hand'] },
};
const tome = usable('tome', 'Tome', []);
const drain: Effect = { ...fx, id: 'fx-drain', name: 'Drained', modifiers: [{ id: 'weak', kind: 'stat', statId: 'health', facet: 'value', amount: -3 }] };
/** Mira's own trait, which her own Health holds. */
const hale: Trait = { id: 'hale', name: 'Hale', modifiers: [], requires: [{ all: [{ kind: 'stat', id: 'health', operator: '>=', value: 5, unit: 'raw' }] }] };
/** Grants Mira's Brave while her own Health holds it. */
const stout: Trait = { ...hale, id: 'stout', name: 'Stout', modifiers: [{ id: 'nerve', kind: 'trait', traitId: 'brave' }] };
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
/** A worn Sash grants Mira's Stout, which grants her Brave. */
const sash: Item = { ...charm, id: 'sash', name: 'Sash', modifiers: [{ id: 'gird', kind: 'trait', when: 'equipped', traitId: 'stout' }] };
/** Lowers Health by 15 at once. */
const sap: Effect = { ...fx, id: 'fx-sap', name: 'Sapped', tags: [], duration: { kind: 'instant' }, modifiers: [{ id: 'sap', kind: 'stat', statId: 'health', facet: 'value', amount: -15 }] };
const fortified: Effect = { ...drain, id: 'fx-fortified', name: 'Fortified', tags: [], modifiers: [{ id: 'fort', kind: 'stat', statId: 'health', facet: 'value', amount: 5 }] };
/** Grants Mira's Cleansed while it lasts. */
const blessed: Effect = { ...fx, id: 'fx-blessed', name: 'Blessed', tags: [], modifiers: [{ id: 'cure', kind: 'trait', traitId: 'cleansed' }] };
/** One Effect per When Applied Again setting. */
const warm: Effect = { ...fx, id: 'fx-warm', name: 'Warm', tags: [], duration: { kind: 'time', hours: 3 } };
const lasting: Effect = { ...warm, id: 'fx-lasting', name: 'Lasting', stackMode: 'extend' };
const heaped: Effect = { ...warm, id: 'fx-heaped', name: 'Heaped', stackMode: 'stack', maxCopies: 1 };
/** Sets the Body to Serpent at once. */
const turned: Effect = { ...fx, id: 'fx-turned', name: 'Turned', tags: [], duration: { kind: 'instant' }, modifiers: [{ id: 'turn', kind: 'body', pick: { kind: 'body', id: 'serpent' } }] };
const effects = [fx, drain, fortified, blessed, sap, warm, lasting, heaped, turned];
const gives = (effectId: string, hours?: number, when: 'used' | 'firstObtain' = 'used'): Item['modifiers'][number] =>
  ({ id: 'gives', kind: 'effect', when, effectId, ...(hours && { duration: { kind: 'time', hours } }) });
/** One use each, so a second use of one is skipped. */
const vial: Item = { ...usable('vial', 'Vial', [gives('fx-poison')]), uses: 1 };
const dram: Item = { ...tonic, id: 'dram', name: 'Dram', uses: 1 };
const vials = [usable('warmth', 'Warmth', [gives('fx-warm', 5)]), usable('lastingness', 'Lastingness', [gives('fx-lasting', 5)]), usable('heap', 'Heap', [gives('fx-heaped', 5)])];
/** Its first gain gives Warm for one hour. */
const relic = usable('relic', 'Relic', [gives('fx-warm', 1, 'firstObtain')]);
/** Raises the most Health that Mira can have while worn. */
const belt: Item = {
  ...usable('belt', 'Belt', [{ id: 'room', kind: 'stat', when: 'equipped', statId: 'health', facet: 'max', amount: 50 }]), slotRule: { mode: 'either', slotIds: ['hand'] },
};
/** Its When Used Script ends Poisoned. */
const bell: Item = { ...usable('bell', 'Bell', []), scripts: [{ id: 'sw-bell', timing: 'used', code: 'effects.Poisoned.remove(persona);' }] };
const penny: Item = { ...usable('penny', 'Penny', []), stackable: true };
const coin: Currency = { id: 'cur-coin', name: 'Coin', backing: { kind: 'items', items: [{ itemId: 'penny', worth: 1 }] } };
/** Its first gain poisons. */
const idol = usable('idol', 'Idol', [gives('fx-poison', undefined, 'firstObtain')]);
/** One use turns it into the Idol. */
const husk: Item = { ...usable('husk', 'Husk', []), uses: 1, whenEmpty: { kind: 'becomes', itemId: 'idol' } };
/** Its first gain adds Health and grants Mira's Brave. */
const totem = usable('totem', 'Totem', [
  { id: 'heal', kind: 'stat', when: 'firstObtain', statId: 'health', facet: 'value', amount: 20 },
  { id: 'grant', kind: 'trait', when: 'firstObtain', traitId: 'brave' },
]);
/** Holds Fortified while in force. */
const vigil: Trait = { id: 'vigil', name: 'Vigil', modifiers: [{ id: 'guard', kind: 'effect', effectId: 'fx-fortified' }] };
/** Its first gain grants Mira's Vigil. */
const shrine = usable('shrine', 'Shrine', [{ id: 'grant', kind: 'trait', when: 'firstObtain', traitId: 'vigil' }]);
const watch: Trait = { id: 'watch', name: 'Watch', modifiers: [] };
/** Its first gain grants Rook's Watch. */
const token = usable('token', 'Token', [{ id: 'grant', kind: 'trait', when: 'firstObtain', traitId: 'watch' }]);
/** Only a Sage can wear it. */
const robe: Item = { ...usable('robe', 'Robe', []), slotRule: { mode: 'either', slotIds: ['hand'] }, equipRequires: [{ all: [{ kind: 'trait', id: 'sage' }] }] };
/** Only the Bold can wear it. */
const vest: Item = { ...robe, id: 'vest', name: 'Vest', equipRequires: [{ all: [{ kind: 'trait', id: 'bold' }] }] };
/** Its When Used Script turns Bold off. */
const oath: Item = { ...usable('oath', 'Oath', []), scripts: [{ id: 'sw-oath', timing: 'used', code: 'traits.Bold.enabled = false;' }] };
const items: Item[] = [oath, vest, robe, token, shrine, ...baseItems, tonic, shape, ring, tome, chain, charm, sash, vial, dram, ...vials, relic, belt, bell, penny, idol, husk, totem, molt];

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
/** Its switch Script ends Poisoned. */
const cured: Trait = { id: 'cured', name: 'Cured', modifiers: [], scripts: [{ id: 'sw-cured', timing: 'switch', code: 'effects.Poisoned.remove(persona);' }] };
/** Mira's own trait with the same Script. */
const cleansed: Trait = { ...cured, id: 'cleansed', name: 'Cleansed' };
const vested: Trait = { id: 'vested', name: 'Vested', modifiers: [], requires: [{ all: [{ kind: 'item', id: 'vest', status: 'equipped' }] }] };
const worldTraits = [hexed, bold, sage, snake, unringed, meek, cured, vested];
const mira: Entity = { id: 'mira', name: 'Mira', persona: true, traits: [brave, hale, stout, cleansed, vigil], stats: [] };
const health = (value: number, max = 1000) => stat({ id: 'health', name: 'Health', value, max, baseMax: max });
const rook: Entity = { id: 'rook', name: 'Rook', traits: [watch] };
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
  /** The copies Mira holds before the run. */
  copies?: ModifierCopy[];
  /** Mira's Health before the run, over 10 of 1000. */
  health?: { value: number; max?: number };
  /** A turn is running while the Script lands. */
  running?: true;
  /** The Item Instances that play moves to once the run has read its own. */
  moved?: ItemInstance[];
  /** The persona's base Body is Serpent before the run, over the default Humanoid. */
  serpent?: true;
  /** The Scripts after the row's own. */
  next?: string | string[];
}
const ringOn = instance('c-ring', 'ring', { equipped: { slotId: 'hand', order: 1 } });
const poison: ModifierCopy = { copyId: 'p0', origin: { kind: 'effect', effectId: 'fx-poison' }, startedAt: 0, values: {} };
const CARRIED = [instance('c-tonic', 'tonic'), instance('c-ring', 'ring')];

const authored = (code: string, next: string | string[] = []): AuthoredData => {
  const codes = [code, ...[next].flat()];
  const base = authoredData([], {
    stats: [strength(0)], effects, items, traits: worldTraits, statEntities: [{ ...mira, stats: [health(0)] }] as AuthoredData['statEntities'],
    entities: { world: [rook, mira], library: [] },
    scripts: codes.map((each, i) => ({ id: `a${i}`, timing: 'after' as const, code: each })),
    currencies: [coin],
    // The fixture reads only these Skill fields.
    skills: [{ id: 'sk', name: 'Sk', description: '', target: 'self', rows: [], scripts: codes.map((each, i) => ({ id: `u${i}`, timing: 'used', code: each })) }] as unknown as Skill[],
  });
  return { ...base, inventoryWorld: { ...base.inventoryWorld, items } };
};

/** A landing over its own store, its reads live from that store, and the runs its lands fire. */
function setUp(code: string, { instances = CARRIED, braveOn, hale: haleOn, traitsOn = [], owned, cascadeOff, running, next, copies, moved, serpent: wasSerpent, health: own }: Setup) {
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
  /** `run`, with `moved` in the store from here on. */
  const thenMoved = (run: ScriptAssembly) => {
    if (moved) ref.fake!.store.set('itemInstances', moved);
    return run;
  };
  const fake = fakeScriptLanding({
    stats: START, instances, effects, items, traits: worldTraits, entities: [rook, mira], skills: world.skills,
    state: { entityStats: own ? { mira: [health(own.value, own.max)] } : OWN(), ...(copies && { modifiers: { mira: copies } }), ...(wasSerpent && { bodies: { base: { '': SERPENT } } }), globalTraits: traitsOn, ...(cascadeOff && { cascadeOffTraitIds: cascadeOff }), ...((braveOn || haleOn) && { ownedTraits: { mira: { chosen: haleOn ? ['hale'] : [], ...(braveOn && { granted: ['brave'] }) } } }),
      ...(owned && { ownedTraits: { mira: owned } }) },
    context: {
      ...(running && { turnRunning: () => true }),
      assemble: (stats, base, timing, clock, traitWorld) => thenMoved(assembleScriptRun(
        world, { ...readOf(stats), source: 'liveBase', base, ...(traitWorld && { worldOverride: traitWorld }) },
        { before: stats, afterAsks: stats, asks: [], clock, timing },
      )),
    },
  });
  ref.fake = fake;
  const runs: Promise<void>[] = [];
  const landing = { ...fake.landing, follow: (run: Promise<void>) => { runs.push(run); } };
  const settled = async () => { for (let i = 0; i < runs.length; i += 1) await runs[i]; };
  const input: ScriptRunInput = { before: START, afterAsks: START, asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after' };
  return { fake, landing, settled, assemble: () => thenMoved(assembleScriptRun(world, readOf(START), input)) };
}

/** The log without the name of the Script that made a change, which differs by mode. */
const unnamed = (log: readonly string[]) => log.map((line) => line.replace(/^Sk: /, '').replace(/\(by (Sk|World · After the AI)\)/, '(by the script)'));

const stateOf = (
  stats: readonly PlayerStat[], own: readonly PlayerStat[] | undefined, globalTraits: readonly Trait[], braveHeld: boolean, instances: readonly ItemInstance[], modifiers: ModifierLedger, body?: unknown,
) => ({
  strength: stats.find((s) => s.id === 'strength')?.value,
  health: own?.find((s) => s.id === 'health')?.value,
  traits: globalTraits.map((t) => t.id).sort(),
  brave: braveHeld,
  items: instances.map((i) => `${i.id}${i.equipped ? '*' : ''}`).sort(),
  effects: Object.values(modifiers).flat().length,
  /** Each timed copy's end and power. */
  ends: Object.values(modifiers).flat().flatMap(({ endsAt, power }) => (endsAt === undefined ? [] : [`${endsAt}h x${power ?? 1}`])),
  body: body ?? null,
});

const holdsBrave = (owned: { mira?: { granted?: string[] } } | undefined) => !!owned?.mira?.granted?.includes('brave');

function landedState(fake: FakeLanding) {
  const state = fake.state();
  return stateOf(
    state.globalStats, state.entityStats.mira, state.globalTraits, holdsBrave(state.ownedTraits), state.itemInstances,
    state.modifiers, state.bodies.base?.[''],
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
    ran!.items!.modifierCopies, ran!.items!.bodies.base?.[''],
  );
}

const probe = { id: 'warm', name: 'Warm', traits: [] };
// Loads the engine and runs one script, so the first row's time is its own.
beforeAll(async () => { await preloadSandbox(false); await executeStatCode(`${drink} ${apply}`, [stat({ id: 'health', name: 'Health' })], null, { entities: [probe], persona: probe, items: [], effects: [{ id: 'poisoned', name: 'Poisoned', description: '', tags: [] }] }); });

// The sandbox reports a failing script on the console; a test asserts the result instead.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Code that calls `verb` on each copy of `item` the persona has. */
const each = (verb: 'use' | 'equip' | 'lose') => (item: string) => `for (const copy of persona.items) if (copy.item === "${item}") copy.${verb}();`;
const takeAll = each('use');
const equipAll = each('equip');
const loseAll = each('lose');
const drink = takeAll('Tonic');
const useShape = takeAll('Shape');
const equipCharm = equipAll('Charm');
const equipSash = equipAll('Sash');
const equipRing = equipAll('Ring');
const apply = 'effects.Poisoned.apply(persona);';
const boldOn = 'traits.Bold.enabled = true;';
const endPoison = 'effects.Poisoned.remove(persona);';
const endToxins = 'persona.removeEffects("toxin");';
const giveIdol = 'items.Idol.give(persona);';
const toHumanoid = 'persona.body = "Humanoid";';
const toSerpent = 'persona.body = "Serpent";';
const boldOff = 'traits.Bold.enabled = false;';
/** Adds 1000 to Strength when the persona still wears something, or 1 when nothing is on. */
const look = 'stats.Strength.value += persona.items.some((copy) => copy.equipped) ? 1000 : 1;';
const HUMANOID: BodyPick = { kind: 'body', id: 'humanoid' };
const SERPENT: BodyPick = { kind: 'body', id: 'serpent' };
const SHAPED: Setup = { instances: [instance('c-shape', 'shape')] };
const takeIdol = 'for (const copy of entities.Rook.items) copy.moveTo(persona);';
/** Each call that brings the Idol, with the Item Instances it starts from and leaves. */
const BRINGS = [
  { verb: 'give', code: giveIdol, instances: [] as ItemInstance[] },
  { verb: 'moveTo', code: takeIdol, instances: [instance('c-idol', 'idol', { where: { kind: 'entity', id: 'rook' } })] },
  { verb: 'a use that turns into it', code: takeAll('Husk'), instances: [instance('c-husk', 'husk')] },
];
const VIAL: Setup = { instances: [instance('c-vial', 'vial')] };
const HELD: Setup = { ...VIAL, copies: [poison] };
/** The Chain worn, its weight already on Mira's 10 Health. */
const CHAINED: Setup = {
  instances: [instance('c-chain', 'chain', { equipped: { slotId: 'hand', order: 1 } })], health: { value: 7 },
  copies: [{ copyId: heldCopyId({ itemId: 'chain', when: 'equipped', instanceId: 'c-chain' }), origin: { kind: 'held', itemId: 'chain', when: 'equipped', instanceId: 'c-chain' }, startedAt: 0, values: { health: -3 }, itemId: 'chain' }],
};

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
    state: { strength: 6, health: 35, effects: 1 }, log: ['Health +5', 'Tonic: Health +20', 'Poisoned started'],
  },
  {
    name: 'a stat, a potion, an Effect and a Body', code: `persona.stats.Health.value = 15; ${drink} ${apply} persona.body = "Serpent";`,
    state: { strength: 6, health: 35, effects: 1, body: { kind: 'body', id: 'serpent' } },
    log: ['Health +5', 'Tonic: Health +20', 'Poisoned started', 'Body: Serpent'],
  },
  {
    name: 'a trait, the ring that grants Brave and an Effect', code: `${boldOn} ${equipRing} ${apply}`,
    state: { strength: 17, traits: ['bold'], brave: true, items: ['c-ring*', 'c-tonic'] },
    quiet: { strength: 16 },
    log: ['Bold: Strength +10', 'Acquired trait: Bold (by the script)', 'Trait switched on: Brave (by Ring)', 'Poisoned started', 'Brave: Strength +1'],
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
    state: { strength: 6, health: 30, effects: 1 }, log: ['Tonic: Health +20', 'Poisoned started'],
  },
  {
    name: 'two potions and no Effect or Body', code: drink, setup: { instances: [instance('c-tonic', 'tonic'), instance('c-tonic2', 'tonic')] },
    state: { strength: 6, health: 50, effects: 0 }, log: ['Tonic: Health +20', 'Tonic: Health +20'],
  },
  {
    name: 'an item that brings the trait\'s requirement', code: `items.Tome.give(persona); traits.Sage.enabled = true; ${apply}`,
    state: { strength: 106, traits: ['sage'], effects: 1 },
    log: ['Sage: Strength +100', 'Acquired trait: Sage (by the script)', 'Poisoned started'],
  },
  {
    name: 'a trait and an unequip of the item it forbids', code: 'traits.Unringed.enabled = true; for (const copy of persona.items) if (copy.item === "Ring") copy.unequip();',
    setup: { instances: [ringOn], braveOn: true },
    state: { strength: 7, traits: ['unringed'], brave: false, items: ['c-ring'] },
    quiet: { strength: 6 },
    log: ['Acquired trait: Unringed (by the script)', 'Trait switched off: Brave (by Ring)', 'Brave: Strength +1'],
  },
  {
    name: 'a trait that requires an equip which another trait allows',
    code: `traits.Bold.enabled = true; ${equipAll('Vest')} traits.Vested.enabled = true;`, setup: { instances: [instance('c-vest', 'vest')] },
    state: { strength: 16, traits: ['bold', 'vested'], items: ['c-vest*'] },
    log: ['Bold: Strength +10', 'Acquired trait: Bold (by the script)', 'Acquired trait: Vested (by the script)'],
  },
  {
    name: 'a trait, the item it requires and an item that requires the trait',
    code: `items.Tome.give(persona); traits.Sage.enabled = true; ${equipAll('Robe')}`, setup: { instances: [instance('c-robe', 'robe')] },
    state: { strength: 106, traits: ['sage'], items: expect.arrayContaining(['c-robe*']) },
    log: ['Sage: Strength +100', 'Acquired trait: Sage (by the script)'],
  },
  {
    name: 'an item whose use sets a Body, under the Script\'s own Body write', code: `${useShape} persona.body = "Humanoid";`,
    setup: { instances: [instance('c-shape', 'shape'), instance('c-ring', 'ring')] },
    state: { strength: 6, body: { kind: 'body', id: 'serpent' } }, log: ['Body: Serpent'],
  },
  ...([['remove', endPoison], ['removeEffects', endToxins]] as const).flatMap(([verb, end]): Row[] => [
    { name: `a vial, then ${verb}`, code: `${takeAll('Vial')} ${end}`, setup: VIAL, state: { effects: 0, items: [] }, log: ['Poisoned started', 'Poisoned ended'] },
    { name: `a vial, then ${verb}, with the Effect held`, code: `${takeAll('Vial')} ${end}`, setup: HELD, state: { effects: 0, items: [] }, log: ['Poisoned ended'] },
    { name: `${verb}, then a vial`, code: `${end} ${takeAll('Vial')}`, setup: VIAL, state: { effects: 1, items: [] }, log: ['Poisoned started'] },
    { name: `${verb}, then a vial, with the Effect held`, code: `${end} ${takeAll('Vial')}`, setup: HELD, state: { effects: 1, items: [] }, log: ['Poisoned ended', 'Poisoned started'] },
  ]),
  // The use lasts 5 hours at power 1; the call lasts 1 hour at power 2.
  ...([
    ['Refresh', 'Warmth', 'Warm', ['1h x2'], ['1h x2']], ['Extend', 'Lastingness', 'Lasting', ['6h x2'], ['1h x2']], ['Stack', 'Heap', 'Heaped', ['1h x2'], ['5h x1']],
  ] as const).flatMap(([mode, item, effect, useFirst, applyFirst]): Row[] => {
    const setup: Setup = { instances: [instance('c-vial', item.toLowerCase())] };
    const call = `effects.${effect}.apply(persona, { hours: 1, power: 2 });`;
    const stacks = mode === 'Stack';
    return [
      { name: `a use, then apply, under ${mode}`, code: `${takeAll(item)} ${call}`, setup, state: { ends: [...useFirst] }, log: [`${effect} started`, ...(stacks ? [`${effect} ended`, `${effect} started`] : [])] },
      {
        name: `apply, then a use, under ${mode}`, code: `${call} ${takeAll(item)}`, setup, state: { ends: [...applyFirst] },
        log: [`${effect} started`, ...(stacks ? [`${effect} ended`, `${effect} started`] : [`${effect} was too weak to apply`])],
      },
    ];
  }),
  {
    name: 'an equal-power apply, then a longer use, under Refresh', code: `effects.Warm.apply(persona, 1); ${takeAll('Warmth')}`, setup: { instances: [instance('c-vial', 'warmth')] },
    state: { ends: ['5h x1'] }, log: ['Warm started'],
  },
  {
    name: 'a vial in one Script and remove in the next', code: takeAll('Vial'), setup: { ...VIAL, next: endPoison },
    state: { effects: 0 }, log: ['Poisoned started', 'Poisoned ended'],
  },
  {
    name: 'remove in one Script and a vial in the next', code: endPoison, setup: { ...HELD, next: takeAll('Vial') },
    state: { effects: 1 }, log: ['Poisoned ended', 'Poisoned started'],
  },
  {
    name: 'a skipped use before an Effect call and a vial', setup: { instances: [instance('c-dram', 'dram'), instance('c-vial', 'vial')], copies: [poison] },
    code: `${takeAll('Dram')} ${takeAll('Dram')} ${endPoison} ${takeAll('Vial')}`,
    state: { health: 30, effects: 1, items: [] }, log: ['Inventory (script) skipped use: no Item Instance c-dram', 'Dram: Health +20', 'Poisoned ended', 'Poisoned started'],
  },
  {
    name: 'a payment in Pennies between a vial and Effect calls', setup: { instances: [instance('c-vial', 'vial'), instance('c-penny', 'penny', { quantity: 2 })], copies: [poison] },
    code: `${endPoison} currencies.Coin.pay(persona, null, 2); ${takeAll('Vial')} ${apply}`,
    state: { effects: 1, items: [] }, log: ['Poisoned ended', 'Poisoned started'],
  },
  {
    name: 'a payment in Pennies before a vial and remove', setup: { instances: [instance('c-vial', 'vial'), instance('c-penny', 'penny', { quantity: 2 })] },
    code: `currencies.Coin.pay(persona, null, 2); ${takeAll('Vial')} ${endPoison}`,
    state: { effects: 0, items: [] }, log: ['Poisoned started', 'Poisoned ended'],
  },
  {
    name: 'a potion, an Effect and then the belt that makes room for it', setup: { instances: [instance('c-tonic', 'tonic'), instance('c-belt', 'belt')], health: { value: 10, max: 20 } },
    code: `${drink} ${apply} ${equipAll('Belt')}`,
    state: { health: 30, effects: 2, items: ['c-belt*', 'c-tonic'] }, log: ['Belt: Max Health +50', 'Tonic: Health +20', 'Poisoned started'],
  },
  {
    name: 'a potion before an Instant Effect', code: `${drink} effects.Sapped.apply(persona);`,
    state: { health: 15 }, log: ['Tonic: Health +20', 'Sapped: Health -15'],
  },
  {
    name: 'a potion after an Instant Effect', code: `effects.Sapped.apply(persona); ${drink}`,
    state: { health: 20 }, log: ['Sapped: Health -10', 'Tonic: Health +20'],
  },
  ...([undefined, 'stats.Strength.value += 1;']).map((next): Row => ({
    name: `an Effect that starts and ends under the Chain${next ? ', with a next Script' : ''}`, setup: { ...CHAINED, ...(next && { next }) },
    code: 'effects.Drained.apply(persona); items.Gem.give(persona); effects.Drained.remove(persona);',
    state: { strength: next ? 7 : 6, health: 7, effects: 1 },
    log: [...(next ? ['Strength +1'] : []), 'Drained started', 'Drained: Health -3', 'Drained ended', 'Drained: Health +3'],
  })),
  {
    name: 'an Effect and an item that push the Chain off before the next Script', setup: { ...CHAINED, next: look },
    code: 'effects.Drained.apply(persona); items.Gem.give(persona);',
    state: { strength: 107, health: 7 },
    // The runs' own stats land first, then the chain's unequip line, then the settle's.
    log: ['Chain: Strength +100', 'Strength +1', 'Unequipped Chain: requirement no longer holds', 'Drained started', 'Drained: Health -3', 'Chain: Health +3'],
  },
  {
    name: 'a timed use and a first gain of one Effect', code: `items.Relic.give(persona); ${takeAll('Warmth')}`, setup: { instances: [instance('c-vial', 'warmth')] },
    state: { ends: ['1h x1'] }, log: ['Warm started'],
  },
  {
    name: 'an item\'s When Used Script that ends what its own Script starts later', setup: { instances: [instance('c-bell', 'bell'), instance('c-vial', 'vial')] },
    code: `${takeAll('Bell')} ${takeAll('Vial')}`, state: { effects: 0 }, log: ['Poisoned started', 'Poisoned ended'],
  },
  {
    name: 'an item\'s When Used Script and a next Script', setup: { instances: [instance('c-bell', 'bell'), instance('c-vial', 'vial')], next: takeAll('Vial') },
    code: `${apply} ${takeAll('Bell')}`, state: { effects: 1 }, log: ['Poisoned started', 'Poisoned ended', 'Poisoned started'],
  },
  {
    name: 'a switch Script and a next Script', setup: { ...VIAL, next: takeAll('Vial') }, code: `traits.Cured.enabled = true; ${apply}`,
    state: { effects: 1 }, log: ['Acquired trait: Cured (by the script)', 'Poisoned started', 'Poisoned ended', 'Poisoned started'],
  },
  {
    name: 'the switch Script of a trait that an Effect grants', setup: VIAL, code: `effects.Blessed.apply(persona); ${takeAll('Vial')}`,
    state: { effects: 1 }, quiet: { effects: 2 }, log: ['Blessed started', 'Trait switched on: Cleansed', 'Poisoned started', 'Poisoned ended'],
  },
  ...BRINGS.flatMap(({ verb, code, instances }): Row[] => [
    { name: `${verb}, then remove`, code: `${code} ${endPoison}`, setup: { instances }, state: { effects: 0 }, log: ['Poisoned started', 'Poisoned ended'] },
    { name: `${verb}, then remove, with the Effect held`, code: `${code} ${endPoison}`, setup: { instances, copies: [poison] }, state: { effects: 0 }, log: ['Poisoned ended'] },
    { name: `remove, then ${verb}`, code: `${endPoison} ${code}`, setup: { instances }, state: { effects: 1 }, log: ['Poisoned started'] },
    { name: `remove, then ${verb}, with the Effect held`, code: `${endPoison} ${code}`, setup: { instances, copies: [poison] }, state: { effects: 1 }, log: ['Poisoned ended', 'Poisoned started'] },
  ]),
  {
    name: 'two gives of one item around remove', code: `${giveIdol} ${endPoison} ${giveIdol}`, setup: { instances: [] },
    state: { effects: 0 }, log: ['Poisoned started', 'Poisoned ended'],
  },
  {
    name: 'an item that one call brings and a later call takes away', code: takeAll('Husk'),
    setup: { instances: [instance('c-husk', 'husk')], next: loseAll('Idol') }, state: { effects: 0, items: [] }, log: [],
  },
  {
    name: 'remove, then a second copy of an item held with no first gain yet', code: `${endPoison} ${giveIdol}`, setup: { instances: [instance('c-idol', 'idol')] },
    state: { effects: 0 }, log: ['Poisoned started', 'Poisoned ended'],
  },
  {
    name: 'a trait from a first gain of an owner with no stats, after an Effect call', code: `${apply} items.Token.give(entities.Rook);`, setup: { instances: [] },
    state: { effects: 1 }, log: ['Poisoned started', 'Trait switched on: Rook\'s Watch (by Token)'],
  },
  {
    name: 'a first gain that no call brought, before remove', code: endPoison, setup: { instances: [instance('c-idol', 'idol')] },
    state: { effects: 0 }, log: ['Poisoned started', 'Poisoned ended'],
  },
  {
    name: 'a first gain whose trait holds an Effect, after an Effect call', code: 'items.Gem.give(persona); effects.Sapped.apply(persona); items.Shrine.give(persona);',
    setup: { instances: [] }, state: { health: 5, effects: 1 },
    log: ['Sapped: Health -10', 'Trait switched on: Vigil (by Shrine)', 'Fortified started', 'Fortified: Health +5'],
  },
  {
    name: 'a first gain with stat and trait rows after an Effect call', code: 'items.Gem.give(persona); effects.Sapped.apply(persona); items.Totem.give(persona);', setup: { instances: [] },
    state: { health: 20, brave: true, strength: 7 },
    quiet: { strength: 6 },
    log: ['Sapped: Health -10', 'Trait switched on: Brave (by Totem)', 'Totem: Health +20', 'Brave: Strength +1'],
  },
  {
    name: 'a first gain with stat and trait rows before an Effect call', code: 'items.Totem.give(persona); effects.Sapped.apply(persona);', setup: { instances: [] },
    state: { health: 15, brave: true, strength: 7 },
    quiet: { strength: 6 },
    log: ['Trait switched on: Brave (by Totem)', 'Totem: Health +20', 'Sapped: Health -15', 'Brave: Strength +1'],
  },
  {
    name: 'an item off under a Body that a later Script overwrites', code: useShape,
    setup: { instances: [instance('c-shape', 'shape'), ringOn], braveOn: true, next: toHumanoid },
    state: { strength: 7, brave: false, items: ['c-ring', 'c-shape'] },
    quiet: { strength: 6 },
    log: ['Trait switched off: Brave (by Ring)', 'Body: Humanoid. Unequipped Ring', 'Brave: Strength +1'],
  },
  {
    name: 'an item that sets a Body, then a later Script\'s Body write', code: useShape, setup: { ...SHAPED, serpent: true, next: toHumanoid },
    state: { body: HUMANOID }, log: ['Body: Humanoid'],
  },
  {
    name: 'a Body write, then a later Script\'s item that sets a Body', code: toHumanoid, setup: { ...SHAPED, next: useShape },
    state: { body: SERPENT }, log: ['Body: Serpent'],
  },
  {
    name: 'a Body write above the Script\'s own item that sets a Body', code: `${toHumanoid} ${useShape}`, setup: SHAPED,
    state: { body: SERPENT }, log: ['Body: Serpent'],
  },
  {
    name: 'a Body write between two uses of an earlier and a later Script', code: useShape,
    setup: { instances: [instance('c-shape', 'shape'), instance('c-shape2', 'shape')], next: [toHumanoid, useShape] },
    state: { body: SERPENT }, log: ['Body: Serpent'],
  },
  {
    name: 'a Body write between a give and the next Script\'s use', code: 'items.Relic.give(persona);',
    setup: { instances: [instance('c-vial', 'warmth')], next: `${toSerpent} ${takeAll('Warmth')}` },
    state: { ends: ['1h x1'], body: SERPENT }, log: ['Warm started', 'Body: Serpent'],
  },
  {
    name: 'a Body write between two Effect calls', code: apply, setup: { next: `${toSerpent} ${endPoison}` },
    state: { effects: 0, body: SERPENT }, log: ['Poisoned started', 'Poisoned ended', 'Body: Serpent'],
  },
  {
    name: 'an Instant Effect that sets a Body, then a later Script\'s Body write', code: 'effects.Turned.apply(persona);',
    setup: { serpent: true, next: toHumanoid }, state: { body: HUMANOID }, log: ['Body: Humanoid'],
  },
  {
    name: 'a Body write above the Script\'s own Instant Effect that sets a Body', code: `${toHumanoid} effects.Turned.apply(persona);`,
    state: { body: SERPENT }, log: ['Body: Serpent'],
  },
  {
    name: 'an item that sets a Body, with a When Used Script that sets another', code: takeAll('Molt'), setup: { instances: [instance('c-molt', 'molt')], serpent: true },
    state: { body: HUMANOID }, log: ['Body: Humanoid'],
  },
  {
    name: 'an Effect that pushes the Chain off before a trait and a last Script', code: 'effects.Drained.apply(persona);', setup: { ...CHAINED, next: [boldOn, look] },
    state: { strength: 117, health: 7, items: ['c-chain'] },
    log: [
      'Bold: Strength +10', 'Chain: Strength +100', 'Strength +1', 'Acquired trait: Bold (by the script)', 'Unequipped Chain: requirement no longer holds',
      'Drained started', 'Drained: Health -3', 'Chain: Health +3',
    ],
  },
  ...([['a Body write', toSerpent], ['an Instant Effect that sets a Body', 'effects.Turned.apply(persona);']] as const).map(([name, body]): Row => ({
    name: `a trait off that takes the Vest off, with ${name} that has no slot for the Ring`, code: `${boldOff} ${body}`,
    setup: { instances: [ringOn, instance('c-vest', 'vest', { equipped: { slotId: 'hand', order: 2 } })], traitsOn: [bold], braveOn: true },
    state: { strength: 17, brave: false, items: ['c-ring', 'c-vest'], body: SERPENT },
    quiet: { strength: 16 },
    log: [
      'Bold: Strength +10', 'Trait switched off: Bold (by the script)', 'Unequipped Vest: requirement no longer holds',
      'Trait switched off: Brave (by Ring)', 'Body: Serpent. Unequipped Ring', 'Brave: Strength +1',
    ],
  })),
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

describe('a trait that an Effect call puts under its requirement and the next one brings back', () => {
  it.each(MODES)('does not switch in %s', async (mode) => {
    const code = 'effects.Drained.apply(persona); items.Gem.give(persona); effects.Drained.remove(persona);';
    const ran = await land(mode, code, { hale: true, health: { value: 7 } });
    expect(ran.state.health).toBe(7);
    expect(ran.log).toEqual(['Drained started', 'Drained: Health -3', 'Drained ended', 'Drained: Health +3']);
    expect(ran.fake.state().cascadeOffTraitIds.owners?.mira ?? []).toEqual([]);
    expect(ran.fake.state().traitCascade).toBeNull();
  });

  const sashOn = instance('c-sash', 'sash', { equipped: { slotId: 'hand', order: 1 } });
  const grantedBrave: Setup = { owned: { chosen: [], granted: ['stout', 'brave'] }, health: { value: 7 } };
  it.each(MODES.flatMap((mode) => [
    { mode, by: 'an Effect that ends', code: 'effects.Drained.apply(persona); items.Gem.give(persona); effects.Drained.remove(persona);', setup: { ...grantedBrave, instances: [sashOn] }, health: 7 },
    { mode, by: 'a potion', code: `effects.Drained.apply(persona); ${takeAll('Dram')}`, setup: { ...grantedBrave, instances: [sashOn, instance('c-dram', 'dram')] }, health: 24 },
  ]))('keeps what it grants through a dip closed by $by in $mode', async ({ mode, code, setup, health: left }) => {
    const ran = await land(mode, code, setup);
    expect(ran.state).toMatchObject({ health: left, brave: true, strength: 6 });
    expect(ran.log.filter((line) => line.includes('Brave'))).toEqual([]);
  });

  it.each(MODES)('takes what it grants when the last call leaves it locked in %s', async (mode) => {
    const ran = await land(mode, 'effects.Drained.apply(persona); items.Gem.give(persona); effects.Warm.apply(persona);', { ...grantedBrave, instances: [sashOn] });
    expect(ran.state).toMatchObject({ health: 4, brave: false });
    expect(ran.log.filter((line) => /Brave|Stout/.test(line))).toEqual(['Trait switched off: Stout', 'Trait switched off: Brave (by Stout)', 'Brave: Strength +1']);
  });

  it.each(MODES)('gives what it grants once when the last call opens it in %s', async (mode) => {
    const ran = await land(mode, `${equipSash} effects.Fortified.apply(persona);`, { instances: [instance('c-sash', 'sash')], health: { value: 3 } });
    expect(ran.state).toMatchObject({ health: 8, brave: true, strength: 7 });
    expect(ran.log.filter((line) => /Brave|Stout/.test(line))).toEqual(['Trait switched on: Stout', 'Trait switched on: Brave (by Stout)', 'Brave: Strength +1']);
  });

  it.each(MODES.flatMap((mode) => [
    { mode, name: 'waits when a peak between two calls opens it', code: `effects.Fortified.apply(persona); ${equipCharm} effects.Fortified.remove(persona);`, lines: [] },
    { mode, name: 'switches on once when the last call opens it', code: `${equipCharm} effects.Fortified.apply(persona);`, lines: ['Hale'] },
  ]))('$name, granted by a worn item, in $mode', async ({ mode, code, lines }) => {
    const ran = await land(mode, code, { instances: [instance('c-charm', 'charm')], health: { value: 3 } });
    expect(ran.log.filter((line) => line.includes('Hale'))).toHaveLength(lines.length);
    const { granted, grantedOff = [] } = ran.fake.state().ownedTraits.mira;
    expect({ granted, waits: grantedOff.length > 0 }).toEqual({ granted: ['hale'], waits: !lines.length });
  });
});

describe('Item Instances that move while a run waits', () => {
  const found = instance('c-found', 'gem');
  it.each(MODES.flatMap((mode) => [
    { mode, name: 'remove, then a vial', code: `${endPoison} ${takeAll('Vial')}`, effects: 1 },
    { mode, name: 'a vial, then remove', code: `${takeAll('Vial')} ${endPoison}`, effects: 0 },
  ]))('keep the order of $name in $mode', async ({ mode, code, effects: left }) => {
    const built = setUp(code, { ...HELD, moved: [...HELD.instances!, found] });
    await run(mode, built);
    expect(landedState(built.fake)).toMatchObject({ effects: left, items: ['c-found'] });
  });

  it.each(MODES.flatMap((mode) => [
    { mode, name: 'remove, then give', code: `${endPoison} ${giveIdol}`, effects: 1 },
    { mode, name: 'give, then remove', code: `${giveIdol} ${endPoison}`, effects: 0 },
  ]))('keep a first gain at its call for $name in $mode', async ({ mode, code, effects: left }) => {
    const built = setUp(code, { instances: [], copies: [poison], moved: [found] });
    await run(mode, built);
    expect(landedState(built.fake).effects).toBe(left);
    expect(landedState(built.fake).items).toContain('c-found');
  });
});

describe('a Body write when Item Instances moved while the run waited', () => {
  const found = instance('c-found', 'gem');
  it.each(MODES.flatMap((mode) => [
    { mode, name: 'after an item', code: useShape, next: toHumanoid, body: HUMANOID },
    { mode, name: 'before an item', code: toHumanoid, next: useShape, body: SERPENT },
  ]))('keeps its place $name in $mode', async ({ mode, code, next, body }) => {
    const built = setUp(code, { ...SHAPED, next, moved: [...SHAPED.instances!, found] });
    await run(mode, built);
    expect(landedState(built.fake)).toMatchObject({ body, items: ['c-found', 'c-shape'] });
  });
});

describe('an automatic unequip before the Item Instances move', () => {
  it.each(MODES)('stays off when a later Script lifts the stat again in %s', async (mode) => {
    const built = setUp('persona.stats.Health.value = 3;', {
      ...CHAINED, next: 'persona.stats.Health.value = 30; items.Gem.give(persona);', moved: [...CHAINED.instances!, instance('c-found', 'gem')],
    });
    await run(mode, built);
    expect(landedState(built.fake).items).toContain('c-chain');
  });
});

describe('a trait whose requirement the same Script takes away', () => {
  it.each(MODES)('turns off once when the Script takes the item away in %s', async (mode) => {
    const ran = await land(mode, `traits.Sage.enabled = true; ${loseAll('Tome')}`, { instances: [instance('c-tome', 'tome')] });
    expect(ran.fake.state().disabledTraitIds).toContain('sage');
    expect(ran.log.filter((line) => line.includes('trait'))).toHaveLength(1);
    expect(ran.log.filter((line) => line.includes('switched off: Sage'))).toHaveLength(1);
    expect(ran.fake.state().traitCascade).toEqual({ off: ['Sage'], because: { kind: 'script' } });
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

describe('an item whose requirement an item Script breaks between turns', () => {
  it('logs the unequip', async () => {
    const worn = instance('c-vest', 'vest', { equipped: { slotId: 'hand', order: 1 } });
    const { fake, landing, settled } = setUp('', { instances: [worn, instance('c-oath', 'oath')], traitsOn: [bold] });
    const used: ItemScriptEvent = { timing: 'used', itemId: 'oath', instanceId: 'c-oath', where: { kind: 'you' }, quantity: 1, by: 'player' };
    await runItemEventRuns(landing, [used], actionTotals(() => {}));
    await settled();
    expect(landedState(fake).items).toEqual(['c-oath', 'c-vest']);
    expect(fake.log).toContain('Unequipped Vest: requirement no longer holds');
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
    const ran = await land(mode, loseAll('Tome'), { instances: [instance('c-tome', 'tome')], traitsOn: [sage], next: 'items.Tome.give(persona);' });
    expect(ran.log).toContain('Trait switched off: Sage');
    expect(ran.state.traits).toEqual(['sage']);
    expect(ran.state.items).not.toContain('c-tome');
    expect(ran.fake.state().traitCascade).toBeNull();
  });

  it.each(MODES)('names a trait that the Script turned on and then off in %s', async (mode) => {
    const setup: Setup = { instances: [instance('c-tome', 'tome')], next: loseAll('Tome') };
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

  it.each(MODES)('stays after the player\'s own equip when a Script changes only a stat in %s', async (mode) => {
    const built = setUp('stats.Strength.value += 1;', unringedOn);
    const { fake, landing, settled } = built;
    await runPanelCommit(landing, actionTotals(() => {}), [], [ringOn], fake.state().itemInstances, [], []);
    await settled();
    await run(mode, built);
    expect(unnamed(fake.log)).toContain('Strength +1');
    expect(fake.state().traitCascade).toEqual({ off: ['Unringed'], because: { kind: 'itemChange' } });
  });
});
