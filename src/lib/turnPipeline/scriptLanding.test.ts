/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, type InventoryReads, type PlaythroughRead, type PreTurnCodeState, type AuthoredData } from './scriptLanding';
import { runStatCodeTurn, type SandboxState } from '@/lib/statCodeTurn';
import { inPlayOwners } from '@/lib/ownedTraitsInPlay';
import { withPersonaEntry } from '@/lib/persona';
import { silentPrompts } from '@/lib/scriptPrompts';
import type { TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import { bodyFixture } from '@/test/bodyFixture';
import type { Entity, Item, ItemInstance, PersonaRef, PlayerStat, Script, Slot, Trait, TraitRequirementRow } from '@/types';

const stat = (over: Partial<PlayerStat>): PlayerStat => ({
  id: 'x', name: 'Stat', type: 'number', description: '', min: 0, max: 1000, value: 0, regen: 0, descriptors: [],
  baseMin: 0, baseMax: 1000, baseRegen: 0, ...over,
});
const strength = (value: number) => stat({ id: 'strength', name: 'Strength', value });

const mira: Entity = { id: 'mira', name: 'Mira', persona: true, traits: [] };
const rook: Entity = { id: 'rook', name: 'Rook', traits: [] };
const asMira: PersonaRef = { source: 'world', entityId: 'mira' };
const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [] };

const needs = (statId: string, value: number): TraitRequirementRow[] =>
  [{ all: [{ kind: 'stat', id: statId, operator: '>=', value, unit: 'raw' }] }];
const hand: Slot = { id: 'hand', name: 'Hand' };
const humanoid = bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand' }] });
const sword: Item = {
  id: 'sword', name: 'Strong Sword', stackable: false, modifiers: [], equipRequires: needs('strength', 5), slotRule: { mode: 'either', slotIds: ['hand'] },
};
const gem: Item = { id: 'gem', name: 'Gem', stackable: false, modifiers: [], equipRequires: [] };
const items = [sword, gem];
const instance = (id: string, itemId: string, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, where: { kind: 'you' }, quantity: 1, visibility: 'visible', ...over });
const worn = instance('c-sword', 'sword', { equipped: { slotId: 'hand', order: 1 } });

const scripts = (...codes: string[]): Script[] => codes.map((code, i) => ({ id: `after${i}`, timing: 'after', code }));

const traitWorld = (instances: readonly ItemInstance[]): TraitWorld => {
  const entered = [...withPersonaEntry([rook, mira], asMira, undefined)];
  return {
    traits: [bold], groups: [], entities: entered, persona: asMira, items, itemInstances: instances,
    ...inPlayOwners({ traits: [bold], traitGroups: [], entities: entered }, asMira, []),
  };
};

const authoredData = (worldScripts: Script[] = []): AuthoredData => ({
  traits: [bold], stats: [strength(0)], statEntities: [], entities: { world: [rook, mira], library: [] },
  scripts: worldScripts, scriptTab: { scripts: worldScripts, stats: [], statGroups: [], traits: [], traitGroups: [], entities: [], placeholders: [] },
  placeholders: { placeholders: [], rolls: {} }, locations: [], connections: [], mediaList: undefined, music: undefined, weather: undefined,
  items, slots: [hand], effects: undefined, currencies: [], placements: [],
  inventoryWorld: { items, slots: [hand], bodies: [humanoid], entities: [] },
});

const held = (instances: readonly ItemInstance[]) => ({ instances, effects: {}, modifierCopies: {}, bodies: { base: {} } });

/** The live playthrough: one source of truth for every live read, so two reads of it differ only by source. */
function livePlaythrough(stats: PlayerStat[], instances: readonly ItemInstance[]) {
  const traitState: TraitRuntimeState = { stats, traits: [], disabledTraitIds: [], appliedValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {} };
  const gatedWorld = () => traitWorld(instances);
  const inventory: InventoryReads = {
    traits: [bold], world: { items, slots: [hand], bodies: [humanoid], entities: [] }, items, effects: undefined, persona: asMira, gameTime: 0,
    gatedWorld, settleWorldOf: (world) => ({ items, traits: world, bodies: { items, slots: [hand], bodies: [humanoid], entities: [] } }),
    liveTraits: () => traitState, liveItems: () => held(instances), effectTime: () => null,
  };
  const read: PlaythroughRead = {
    source: 'live',
    statEnabled: {}, entityStats: {},
    code: {
      codePins: { mood: 'calm' }, loreToggles: { lore: { enabled: false } }, mediaOverrides: {}, pins: { mood: 'calm' },
      chosenTraits: [], disabledTraitIds: [], appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, statTraits: [],
    },
    liveItems: held(instances), traitState,
    location: { id: 'dock', name: 'Dock' } as PlaythroughRead['location'], // The run reads only the id and the name.
    weather: 'rain', inSceneIds: ['rook'], metIds: ['rook'],
    memories: [], notes: 'Rook owes me.', turn: { action: 'wait', number: 3, narration: '', choices: [] }, opening: null,
    // No one placed: the places are not under test.
    places: { positions: {}, genericPositions: {}, followers: [], waiting: [], routineNow: {} } as unknown as PlaythroughRead['places'],
    generics: undefined, effectNow: 0, discovered: [], worldOptionValues: {}, persona: asMira,
    optionsNow: () => ({}), gatedWorld,
    // Each Code Pin as the world pin of its id; no owner copies, so the binders pass through.
    pinsFor: (codePins) => {
      const world = Object.fromEntries(Object.entries(codePins).map(([id, value]) => [id, String(value)]));
      return { world, of: () => world, bind: (trait: Trait) => trait, copies: () => () => undefined } as unknown as ReturnType<PlaythroughRead['pinsFor']>;
    },
    inForceOn: (traits) => [...traits.acquired], entityInForceUnder: () => () => [], entityOwnersOf: () => [], libraryIn: () => [],
    resolvePH: (text) => text, resolveFor: (_pins, text) => text, resolveEntityText: (_e, text) => text, resolveEntityFor: (_p, _e, text) => text,
    resolveTraitText: (_t, text) => text, prompts: () => silentPrompts,
    inventoryAt: () => inventory,
  };
  return read;
}

/** The state the turn was sent from: other pins, lore, traits and Item Instances than live play holds now. */
const preTurn: PreTurnCodeState = {
  codePins: { mood: 'angry' }, loreToggles: {}, mediaOverrides: {}, globalTraits: [bold], disabledTraitIds: [], appliedTraitValues: {},
  cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
};

const input = { before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after' as const };

/** The state fields the read-point table gives a pre-turn source: every other field reads live under any source. */
const BASE_SOURCED = [
  'enabled', 'gateStats', 'owners', 'itemInstances', 'loreToggles', 'media', 'effects', 'bodies',
  'ownerTraits.acquired', 'ownerTraits.disabledTraitIds', 'ownerTraits.appliedValues', 'ownerTraits.cascadeOffTraitIds', 'ownerTraits.ownedTraits',
  'ownerTraits.world', 'placeholders.pins', 'placeholders.codePins',
];

/** Each field of `a` whose value, as data, differs from `b`'s, one level into the owner and placeholder blocks. */
function differingFields(a: SandboxState, b: SandboxState): string[] {
  const json = (value: unknown) => JSON.stringify(value) ?? 'undefined';
  const out: string[] = [];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof SandboxState>;
  for (const key of keys) {
    if (key === 'ownerTraits' || key === 'placeholders') {
      const inner = (value: unknown) => (value ?? {}) as Record<string, unknown>;
      for (const sub of new Set([...Object.keys(inner(a[key])), ...Object.keys(inner(b[key]))])) {
        if (json(inner(a[key])[sub]) !== json(inner(b[key])[sub])) out.push(`${key}.${sub}`);
      }
    } else if (json(a[key]) !== json(b[key])) out.push(key);
  }
  return out.sort();
}

// The sandbox reports a failing script on the console; a test asserts the result instead.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the playthrough read', () => {
  it('a pre-turn read differs from a live read only in the fields the read-point table gives a pre-turn source', () => {
    const live = livePlaythrough([strength(6)], [worn]);
    const sentItems = held([]);
    const sentGates = { player: new Set(['strength']), sent: { global: new Set(['strength']), owners: {} } };
    const fromLive = assembleScriptRun(authoredData(), live, input);
    const fromPreTurn = assembleScriptRun(authoredData(), {
      ...live, source: 'preTurn', base: preTurn, items: sentItems, gates: sentGates, optionValues: { mode: 'hard' },
    }, input);
    const differing = differingFields(fromPreTurn.turn.state, fromLive.turn.state);
    expect(differing.filter((field) => !BASE_SOURCED.includes(field))).toEqual([]);
    expect(differing).toEqual([
      'enabled', 'gateStats', 'itemInstances', 'loreToggles', 'ownerTraits.acquired', 'ownerTraits.world', 'placeholders.codePins', 'placeholders.pins',
    ]);
    expect(fromPreTurn.turn.state.placeholders?.pins).toEqual({ mood: 'angry' });
    expect(fromLive.turn.state.placeholders?.pins).toEqual({ mood: 'calm' });
    // The live-only reads stay live under a pre-turn source.
    expect(fromPreTurn.turn.state.weather?.current).toBe('rain');
    expect(fromPreTurn.turn.state.notes).toBe('Rook owes me.');
  });

  it('live state passed as the base reads as a pre-turn read of the same values does', () => {
    const live = livePlaythrough([strength(6)], [worn]);
    const asBase = (source: PlaythroughRead['source']) => assembleScriptRun(authoredData(), { ...live, source, base: preTurn }, input).turn.state;
    expect(differingFields(asBase('liveBase'), asBase('preTurn'))).toEqual([]);
  });
});

describe('the inventory step', () => {
  it('settles a script’s inventory write, so a stat write that breaks an equip requirement unequips the item', async () => {
    const live = livePlaythrough([strength(6)], [worn]);
    const { turn } = assembleScriptRun(authoredData(scripts('stats.Strength.value = 4; items.Gem.give(persona);')), live, input);
    const out = await runStatCodeTurn(turn);
    const sword = out.items?.instances.find((c) => c.id === 'c-sword');
    expect(sword?.equipped).toBeUndefined();
    expect(out.worldWrites?.inventory?.filter((op) => op.kind === 'unequip')).toEqual([{ kind: 'unequip', instanceId: 'c-sword' }]);
  });

  it('leaves the item equipped while the requirement holds', async () => {
    const live = livePlaythrough([strength(6)], [worn]);
    const { turn } = assembleScriptRun(authoredData(scripts('stats.Strength.value = 5; items.Gem.give(persona);')), live, input);
    const out = await runStatCodeTurn(turn);
    expect(out.items?.instances.find((c) => c.id === 'c-sword')?.equipped).toBeDefined();
  });
});
