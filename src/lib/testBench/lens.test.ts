import { describe, it, expect } from 'vitest';
import { encodePlaceholderToken, resolvePlaceholders } from '@/lib/placeholders';
import type { ChoiceWorldOption, Entity, GameLocation, Placeholder, Stat, Trait, TraitGroup, Condition } from '@/types';
import { phValueId, phValues } from '@/test/placeholderValues';
import {
  buildLens, describeBrokenPin, lensActiveTraits, lensLocationOptions, lensNoneLabel, lensPersonaOptions, lensStatOverrides, lensWithPersona, resolveLensText,
  EMPTY_LENS, seedLens, type LensWorld,
} from './lens';
import { settledOpeningStats, type OpeningWorld } from './opening';

const hairColor: Placeholder = { id: 'ph-hair', name: 'Hair Color', values: phValues(['ash', 'copper', 'jet']) };
const homeland: Placeholder = { id: 'ph-home', name: 'Homeland', values: phValues(['the Reach']) };

const groups: TraitGroup[] = [
  { id: 'g-origin', name: 'Origin', parentId: null, maxPicks: 1 },
  { id: 'g-gifts', name: 'Gifts', parentId: null },
];

const traits: Trait[] = [
  {
    id: 't-sedge', name: 'Sedge-Born', groupId: 'g-origin', modifiers: [], order: 0,
    placeholderPins: [{ placeholderId: 'ph-hair', value: 'copper' }],
  },
  { id: 't-reach', name: 'Reach-Born', groupId: 'g-origin', modifiers: [], order: 1 },
  { id: 't-keen', name: 'Keen Ear', groupId: 'g-gifts', modifiers: [] },
  { id: 't-loose', name: 'Loose Thread', modifiers: [] },
];

const locations: GameLocation[] = [
  { id: 'loc-market', name: 'The Long Market' },
  { id: 'loc-harbor', name: 'Harbor Steps', isStarting: true },
];

const world = (over: Partial<LensWorld> = {}): LensWorld => ({
  traits,
  traitGroups: groups,
  locations,
  placeholders: [hairColor, homeland],
  stats: [
    { id: 's-tide', name: 'Tide Sense', type: 'number', value: 0, enabledWhen: [{ all: [{ kind: 'trait', id: 't-sedge' }] }] },
    { id: 's-nerve', name: 'Nerve', type: 'number', value: 5 },
  ] as LensWorld['stats'],
  ...over,
});

describe('lens options', () => {
  const wren: Entity = { id: 'e-wren', name: 'Wren', persona: true };
  const sable: Entity = { id: 'e-sable', name: 'Sable', persona: true };
  const newcomer: Entity = { id: 'cp', name: 'Newcomer', customPersona: true };
  const bystander: Entity = { id: 'e-maren', name: 'Maren' };

  it('offers the world’s marked entities as personas, never the Custom Persona or the cast', () => {
    const w = world({ entities: [bystander, wren, newcomer, sable] });
    expect(lensPersonaOptions(w).map((o) => o.id)).toEqual(['e-wren', 'e-sable']);
  });

  it('has no personas to offer in a world with none', () => {
    expect(lensPersonaOptions(world())).toEqual([]);
  });

  it('reads the None row as None, or as the Custom Persona in its place', () => {
    expect(lensNoneLabel(world({ entities: [wren] }))).toBe('None');
    expect(lensNoneLabel(world({ entities: [wren, newcomer] }))).toBe('Newcomer');
  });

  it('lists every location', () => {
    expect(lensLocationOptions(world()).map((o) => o.name)).toEqual(['The Long Market', 'Harbor Steps']);
  });
});

describe('seedLens', () => {
  it('opens on the location the editor has selected', () => {
    expect(seedLens(world(), null, 'loc-market').locationId).toBe('loc-market');
  });

  it('opens on the starting location when the editor has nothing selected', () => {
    expect(seedLens(world(), null, null).locationId).toBe('loc-harbor');
  });

  it('falls back to the first location when no location is flagged as starting', () => {
    const noStart = world({ locations: locations.map((l) => ({ ...l, isStarting: false })) });
    expect(seedLens(noStart, null, null).locationId).toBe('loc-market');
  });

  it('opens a fresh seed on the persona start, as Enter World does, below the editor selection', () => {
    const custom: Entity = { id: 'e-self', name: 'Self', customPersona: true, locations: ['loc-market'] };
    expect(seedLens(world({ entities: [custom] }), null, null).locationId).toBe('loc-market');
    expect(seedLens(world({ entities: [custom] }), null, 'loc-harbor').locationId).toBe('loc-harbor');
  });

  const wren: Entity = { id: 'e-wren', name: 'Wren', persona: true, locations: ['loc-market'] };
  const sable: Entity = { id: 'e-sable', name: 'Sable', persona: true };

  it('keeps a stored selection over both the editor and the starting location', () => {
    const stored = { personaId: 'e-wren', locationId: 'loc-market', locationChosen: true };
    expect(seedLens(world({ entities: [wren] }), stored, 'loc-harbor')).toEqual(stored);
  });

  it('keeps a stored None over the world’s Starting Persona', () => {
    const w = world({ entities: [wren], worldOverview: { startPersona: { source: 'world', entityId: 'e-wren' } } as LensWorld['worldOverview'] });
    expect(seedLens(w, { personaId: null, locationId: null }, null).personaId).toBeNull();
  });

  it('re-seeds only the half the world no longer has', () => {
    const stored = { personaId: 'e-wren', locationId: 'loc-gone', locationChosen: true };
    expect(seedLens(world({ entities: [wren] }), stored, null)).toEqual({ personaId: 'e-wren', locationId: 'loc-market' });
  });

  it('drops a stored persona the world no longer offers', () => {
    expect(seedLens(world({ entities: [sable] }), { personaId: 'e-wren', locationId: null }, null).personaId).toBeNull();
  });

  it('starts a fresh lens on the world’s Starting Persona, then None', () => {
    const startsOn = { startPersona: { source: 'world', entityId: 'e-sable' } } as LensWorld['worldOverview'];
    expect(seedLens(world({ entities: [wren, sable], worldOverview: startsOn }), null, null).personaId).toBe('e-sable');
    expect(seedLens(world({ entities: [wren, sable] }), null, null).personaId).toBeNull();
  });

  it('has nowhere to stand in a world with no locations', () => {
    expect(seedLens(world({ locations: [] }), null, 'loc-market').locationId).toBeNull();
  });
});

describe('lensWithPersona', () => {
  const wren: Entity = { id: 'e-wren', name: 'Wren', persona: true, locations: ['loc-market'] };
  const sable: Entity = { id: 'e-sable', name: 'Sable', persona: true };
  const w = world({ entities: [wren, sable] });

  it('moves the location to the persona’s start', () => {
    expect(lensWithPersona(w, { personaId: null, locationId: 'loc-harbor' }, 'e-wren').locationId).toBe('loc-market');
  });

  it('leaves a location the author picked by hand', () => {
    const state = { personaId: null, locationId: 'loc-harbor', locationChosen: true };
    expect(lensWithPersona(w, state, 'e-wren')).toEqual({ ...state, personaId: 'e-wren' });
  });

  it('stays put for a persona with no location, and for None', () => {
    expect(lensWithPersona(w, { personaId: null, locationId: 'loc-harbor' }, 'e-sable').locationId).toBe('loc-harbor');
    expect(lensWithPersona(w, { personaId: 'e-wren', locationId: 'loc-market' }, null)).toEqual({ personaId: null, locationId: 'loc-market' });
  });

  it('moves the location to the Custom Persona’s start under None', () => {
    const newcomer: Entity = { id: 'cp', name: 'Newcomer', customPersona: true, locations: ['loc-market'] };
    const withCustom = world({ entities: [wren, sable, newcomer] });
    expect(lensWithPersona(withCustom, { personaId: 'e-sable', locationId: 'loc-harbor' }, null).locationId).toBe('loc-market');
  });
});

describe('buildLens under a persona', () => {
  const hardy: Trait = { id: 't-hardy', name: 'Hardy', isDefault: true, modifiers: [], placeholderPins: [{ placeholderId: 'ph-hair', value: 'jet' }] };
  const wren: Entity = { id: 'e-wren', name: 'Wren', persona: true, traits: [hardy] };
  const newcomer: Entity = { id: 'cp', name: 'Newcomer', customPersona: true, traits: [{ ...hardy, id: 't-new', placeholderPins: [{ placeholderId: 'ph-hair', value: 'ash' }] }] };
  const w = () => world({ entities: [wren, newcomer] });

  it('plays the persona’s default traits, and the Custom Persona’s only under None', () => {
    const as = buildLens(w(), { personaId: 'e-wren', locationId: null });
    expect(as.persona?.id).toBe('e-wren');
    expect(lensActiveTraits(w(), as).map((t) => t.id)).toContain('t-hardy');
    expect(lensActiveTraits(w(), as).map((t) => t.id)).not.toContain('t-new');
    const none = buildLens(w(), EMPTY_LENS);
    expect(lensActiveTraits(w(), none).map((t) => t.id)).toContain('t-new');
    expect(lensActiveTraits(w(), none).map((t) => t.id)).not.toContain('t-hardy');
  });

  it('pins through the played persona’s traits', () => {
    expect(buildLens(w(), { personaId: 'e-wren', locationId: null }).pins['ph-hair']).toBe('jet');
    expect(buildLens(w(), EMPTY_LENS).pins['ph-hair']).toBe('ash');
  });

  it('names a stat the persona’s default trait switches on', () => {
    const gate = {
      id: 's-gate', name: 'Gate', type: 'number', value: 1, min: 0, max: 5, enabledWhen: [{ all: [{ kind: 'trait', id: 't-hardy' }] }],
    } as LensWorld['stats'][number];
    const opener: Entity = { ...wren, traits: [{ ...hardy, placeholderPins: [] }] };
    const gated = world({ entities: [opener], stats: [gate] });
    expect(lensStatOverrides(gated, buildLens(gated, { personaId: 'e-wren', locationId: null }))).toEqual([{ stat: 'Gate', enabled: true }]);
  });

  it('reads a persona that is gone as None, and an entity without the mark too', () => {
    expect(buildLens(w(), { personaId: 'e-gone', locationId: null }).persona).toBeNull();
    const cast = world({ entities: [{ id: 'e-maren', name: 'Maren' }] });
    expect(buildLens(cast, { personaId: 'e-maren', locationId: null }).persona).toBeNull();
  });
});

describe('buildLens', () => {
  it('carries the selected PC and location', () => {
    const lens = buildLens(world(), { personaId: null, pickedTraitId: 't-sedge', locationId: 'loc-market' });
    expect(lens.pickedTrait?.name).toBe('Sedge-Born');
    expect(lens.location?.name).toBe('The Long Market');
  });

  it('resolves a PC the world has since lost to none rather than a stale trait', () => {
    expect(buildLens(world(), { personaId: null, pickedTraitId: 't-gone', locationId: null }).pickedTrait).toBeNull();
  });

  it('pins what the PC pins, and nothing when there is no PC', () => {
    expect(buildLens(world(), { personaId: null, pickedTraitId: 't-sedge', locationId: null }).pins).toEqual({ 'ph-hair': 'copper' });
    expect(buildLens(world(), { personaId: null, pickedTraitId: 't-reach', locationId: null }).pins).toEqual({});
    expect(buildLens(world(), { personaId: null, pickedTraitId: null, locationId: null }).pins).toEqual({});
  });

  it('reads the PC’s trait against the stat gates, and names what differs from no PC', () => {
    const off = buildLens(world(), { personaId: null, pickedTraitId: 't-reach', locationId: null });
    expect(off.statEnabled).toEqual({ 's-tide': false, 's-nerve': true });
    const on = buildLens(world(), { personaId: null, pickedTraitId: 't-sedge', locationId: null });
    expect(on.statEnabled['s-tide']).toBe(true);
    expect(lensStatOverrides(world(), on)).toEqual([{ stat: 'Tide Sense', enabled: true }]);
    expect(lensStatOverrides(world(), off)).toEqual([]);
  });
});

describe('pins from every source', () => {
  // The market pins hair to jet; Nerve at its start of 5 sits in the ≤ 10 band, which pins hair to ash.
  const layered = (over: Partial<LensWorld> = {}): LensWorld => world({
    locations: [{ ...locations[0], placeholderPins: [{ placeholderId: 'ph-hair', value: 'jet' }] }, locations[1]],
    stats: [
      { id: 's-tide', name: 'Tide Sense', type: 'number', value: 0, enabledWhen: [{ all: [{ kind: 'trait', id: 't-sedge' }] }] },
      {
        id: 's-nerve', name: 'Nerve', type: 'number', value: 5, min: 0, max: 100,
        descriptors: [{ id: 'd-low', threshold: 10, description: 'Rattled', placeholderPins: [{ placeholderId: 'ph-hair', value: 'ash' }] }],
      },
    ] as LensWorld['stats'],
    ...over,
  });

  it('layers the PC, the location and the starting band, and marks the band’s pin as the one in force', () => {
    const lens = buildLens(layered(), { personaId: null, pickedTraitId: 't-sedge', locationId: 'loc-market' });
    expect(lens.pins).toEqual({ 'ph-hair': 'ash' });
    expect(lens.pinLayers.map((l) => [l.label, l.value, l.wins])).toEqual([
      ['Trait: Sedge-Born', 'copper', false],
      ['Location: The Long Market', 'jet', false],
      ['Nerve ≤ 10', 'ash', true],
    ]);
  });

  it('lets the location win once the lens stands where the band no longer applies', () => {
    const calm = layered({
      stats: [{ id: 's-nerve', name: 'Nerve', type: 'number', value: 50, min: 0, max: 100, descriptors: [
        { id: 'd-low', threshold: 10, description: 'Rattled', placeholderPins: [{ placeholderId: 'ph-hair', value: 'ash' }] },
      ] }] as LensWorld['stats'],
    });
    const lens = buildLens(calm, { personaId: null, pickedTraitId: 't-sedge', locationId: 'loc-market' });
    expect(lens.pins).toEqual({ 'ph-hair': 'jet' });
    expect(lens.pinLayers.find((l) => l.wins)?.label).toBe('Location: The Long Market');
  });

  it('reads the band the PC’s own stat changes land the start in, as a fresh game would', () => {
    const shaken = layered({
      traits: [{ ...traits[0], modifiers: [{ id: 'r0', kind: 'stat', statId: 's-nerve', facet: 'value', amount: 40 }] }, ...traits.slice(1)],
      stats: [{ id: 's-nerve', name: 'Nerve', type: 'number', value: 5, min: 0, max: 100, descriptors: [
        { id: 'd-low', threshold: 10, description: 'Rattled', placeholderPins: [{ placeholderId: 'ph-hair', value: 'ash' }] },
      ] }] as LensWorld['stats'],
    });
    // 5 + 40 = 45 leaves the ≤ 10 band, so the band pins nothing and the PC's own pin stands.
    expect(buildLens(shaken, { personaId: null, pickedTraitId: 't-sedge', locationId: null }).pins).toEqual({ 'ph-hair': 'copper' });
  });

  it('applies a default trait’s pin with no PC picked, since every playthrough carries it', () => {
    const w = world({ traits: [...traits, { id: 't-fen', name: 'Fen Blood', isDefault: true, modifiers: [],
      placeholderPins: [{ placeholderId: 'ph-home', value: 'the Fen' }] }] });
    expect(buildLens(w, { personaId: null, pickedTraitId: null, locationId: null }).pins).toEqual({ 'ph-home': 'the Fen' });
  });
});

describe('pins from owned traits', () => {
  // Ash's default Tamed pins hair to jet; Wild, its exclusive sibling, is not a default.
  const ash = (over: Partial<Trait> = {}): LensWorld['entities'] => [{
    id: 'ash', name: 'Ash',
    traitGroups: [{ id: 'g-bond', name: 'Bond', parentId: null, maxPicks: 1 }],
    traits: [
      { id: 't-tamed', name: 'Tamed', groupId: 'g-bond', modifiers: [], isDefault: true,
        placeholderPins: [{ placeholderId: 'ph-hair', value: 'jet' }], ...over },
      { id: 't-wild', name: 'Wild', groupId: 'g-bond', modifiers: [], placeholderPins: [{ placeholderId: 'ph-hair', value: 'ash' }] },
    ],
  }];

  it('lays a cast entity’s owned default in the world-level pins, under the player’s (Q17, Q18)', () => {
    const lens = buildLens(world({ entities: ash() }), { personaId: null, pickedTraitId: null, locationId: null });
    expect(lens.pins).toEqual({ 'ph-hair': 'jet' });
    expect(buildLens(world({ entities: ash() }), { personaId: null, pickedTraitId: 't-sedge', locationId: null }).pinLayers.map((l) => [l.label, l.wins]))
      .toEqual([["Trait: Ash's Tamed", false], ['Trait: Sedge-Born', true]]);
  });

  it('lays a cast entity’s own stat band at its start value', () => {
    const banded = ash()!.map((e) => ({ ...e, traits: [], stats: [{
      id: 's-trust', name: 'Trust', type: 'number' as const, description: '', regen: 0, value: 5, min: 0, max: 100, descriptors: [
      { id: 'd-low', threshold: 10, description: 'Wary', placeholderPins: [{ placeholderId: 'ph-hair', value: 'ash' }] },
    ] }] })) as LensWorld['entities'];
    const lens = buildLens(world({ entities: banded }), { personaId: null, pickedTraitId: null, locationId: null });
    expect(lens.pins).toEqual({ 'ph-hair': 'ash' });
    expect(lens.pinLayers.map((l) => [l.label, l.wins])).toEqual([["Ash's Trust ≤ 10", true]]);
  });

  describe('a blueprint pin', () => {
    // Sedge-Born pins Hair Color, the blueprint, to its "copper" value by id.
    const byId = { placeholderId: 'ph-hair', valueId: phValueId('copper'), value: 'copper' };
    const copy: Placeholder = {
      id: 'cp-hair', name: 'Hair Color', values: [], blueprintId: 'ph-hair',
      valueOverrides: { [phValueId('copper')]: { text: { value: 'rust', blueprint: 'copper' } } },
    };
    const owner = (over: Partial<Entity>): Entity => ({ id: 'cp', name: 'Newcomer', placeholders: [copy], ...over });
    const w = (entities: Entity[]) => world({ traits: [{ ...traits[0], placeholderPins: [byId] }, ...traits.slice(1)], entities });
    const lens = (entities: Entity[]) => buildLens(w(entities), { personaId: null, pickedTraitId: 't-sedge', locationId: null });

    it('traces to the Custom Persona entity’s copy under None, valued as the copy rewords it, labeled with the trait', () => {
      const traced = lens([owner({ customPersona: true })]);
      expect(traced.pins).toEqual({ 'cp-hair': 'rust' });
      expect(traced.pinLayers.map((l) => [l.label, l.wins])).toEqual([['Trait: Sedge-Born', true]]);
      expect(traced.brokenPins).toEqual([]);
    });

    it('reads the blueprint itself with no marked entity, whoever else holds a copy', () => {
      expect(lens([]).pins).toEqual({ 'ph-hair': 'copper' });
      expect(lens([owner({ persona: true })]).pins).toEqual({ 'ph-hair': 'copper' });
    });

    it('lays nothing for a value the Custom Persona entity’s copy removed', () => {
      const removed = { ...copy, valueOverrides: { [phValueId('copper')]: { removed: true as const } } };
      expect(lens([owner({ customPersona: true, placeholders: [removed] })]).pins).toEqual({});
    });
  });
});

describe('the player owner', () => {
  // Blueprints: Classes (Paladin pins Hair Color by value id, Wizard) and a default Warded pinning Homeland.
  const blueprints: TraitGroup[] = [
    { id: 'g-blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' },
    { id: 'g-classes', name: 'Classes', parentId: 'g-blueprints', maxPicks: 1 },
  ];
  const blueprinted: Trait[] = [
    {
      id: 't-paladin', name: 'Paladin', groupId: 'g-classes', modifiers: [], order: 0, isDefault: true,
      placeholderPins: [{ placeholderId: 'ph-hair', valueId: phValueId('ash'), value: 'ash' }],
    },
    { id: 't-wizard', name: 'Wizard', groupId: 'g-classes', modifiers: [], order: 1 },
    {
      id: 't-warded', name: 'Warded', groupId: 'g-blueprints', modifiers: [], isDefault: true,
      placeholderPins: [{ placeholderId: 'ph-home', value: 'the Reach' }],
    },
  ];
  const link = (id: string, originalId: string, kind: 'trait' | 'group', extra = {}) =>
    ({ id, originalId, kind, originalName: originalId, groupId: null, ...extra });
  const withBlueprints = (over: Partial<LensWorld> = {}) =>
    world({ traits: [...traits, ...blueprinted], traitGroups: [...groups, ...blueprints], ...over });
  const active = (w: LensWorld, pickedTraitId: string | null = null) =>
    lensActiveTraits(w, buildLens(w, { personaId: null, pickedTraitId, locationId: null })).map((t) => t.id);

  it('caps the defaults at each group’s max, first in authored order, as a new game does', () => {
    const twoGifts = groups.map((g) => (g.id === 'g-gifts' ? { ...g, maxPicks: 2 } : g));
    const gifts = ['t-keen', 't-sharp', 't-quick'].map((id, order): Trait => ({ id, name: id, groupId: 'g-gifts', modifiers: [], order, isDefault: true }));
    expect(active(world({ traits: gifts, traitGroups: twoGifts }))).toEqual(['t-keen', 't-sharp']);
  });

  it('leaves Blueprints out: no PC from its groups, no default, no pin', () => {
    const w = withBlueprints();
    expect(active(w)).toEqual([]);
    expect(buildLens(w, { personaId: null, pickedTraitId: null, locationId: null }).pins).toEqual({});
  });

  it('adds the Custom Persona entity’s links as the None player: their PCs, defaults and pins', () => {
    const newcomer: Entity = { id: 'cp', name: 'Newcomer', customPersona: true, traitLinks: [
      link('cp-classes', 'g-classes', 'group', { overrides: { 't-paladin': { placeholderPins: {
        value: [{ placeholderId: 'ph-hair', value: 'jet' }], blueprint: [],
      } } } }),
      link('cp-warded', 't-warded', 'trait'),
    ] };
    const w = withBlueprints({ entities: [newcomer] });
    expect(active(w)).toEqual(['t-paladin', 't-warded']);
    expect(buildLens(w, { personaId: null, pickedTraitId: null, locationId: null }).pins).toEqual({ 'ph-hair': 'jet', 'ph-home': 'the Reach' });
    // Picking Wizard retires Paladin, its exclusive sibling in the linked group.
    expect(active(w, 't-wizard')).toEqual(['t-wizard', 't-warded']);
  });

  it('reads a Custom Persona entity link’s own default-on over the original’s', () => {
    const newcomer: Entity = { id: 'cp', name: 'Newcomer', customPersona: true, traitLinks: [
      link('cp-warded', 't-warded', 'trait', { overrides: { 't-warded': { isDefault: { value: false, blueprint: true } } } }),
    ] };
    expect(active(withBlueprints({ entities: [newcomer] }))).toEqual([]);
  });
});

describe('a persona trait picked as the lens PC (Q33)', () => {
  const stat = (id: string, over: Record<string, unknown> = {}) =>
    ({ id, name: id, type: 'number', value: 10, min: 0, max: 100, ...over });
  const knight: Trait = { id: 't-knight', name: 'Knight', groupId: 'cg', order: 0, modifiers: [{ id: 'r0', kind: 'stat', statId: 's-hp', facet: 'value', amount: 5 }] };
  const envoy: Trait = {
    id: 't-envoy', name: 'Envoy', groupId: 'cg', order: 1,
    modifiers: [{ id: 'r0', kind: 'stat', statId: 's-hp', facet: 'value', amount: 3, target: 'global' }],
  };
  const warden: Trait = { id: 't-warden', name: 'Warden', groupId: 'cg', order: 2, modifiers: [] };
  // The Custom Persona entity owns the class group; `ownStats` are the stats it owns.
  const personaWorld = (ownStats: unknown[]): LensWorld => world({
    stats: [stat('s-hp'), stat('s-gate', { enabledWhen: [{ all: [{ kind: 'trait', id: 't-warden' }] }] })] as LensWorld['stats'],
    entities: [{
      id: 'cp', name: 'Newcomer', customPersona: true, stats: ownStats,
      traitGroups: [{ id: 'cg', name: 'Class', parentId: null, maxPicks: 1 }], traits: [knight, envoy, warden],
    } as Entity],
  });
  const asPc = (w: LensWorld, id: string) => buildLens(w, { personaId: null, pickedTraitId: id, locationId: null });
  const hpOf = (w: LensWorld, id: string) => settledOpeningStats(w as OpeningWorld, asPc(w, id)).find((s) => s.id === 's-hp')?.value;

  it('moves the persona’s own stat, not the global stat with the same id', () => {
    expect(hpOf(personaWorld([stat('s-hp', { value: 20 })]), 't-knight')).toBe(10);
  });

  it('reaches the global stat when the persona owns no stat with that id (Q30)', () => {
    expect(hpOf(personaWorld([]), 't-knight')).toBe(15);
  });

  it('moves the global stat through a Global row, whatever the persona owns', () => {
    expect(hpOf(personaWorld([stat('s-hp', { value: 20 })]), 't-envoy')).toBe(13);
  });

  // The global stat's gate is the global holder's, whatever stats the persona owns.
  it('switches a global stat gated on the persona trait on when that trait is picked', () => {
    expect(asPc(personaWorld([stat('s-gate')]), 't-warden').statEnabled['s-gate']).toBe(true);
    expect(asPc(personaWorld([]), 't-warden').statEnabled['s-gate']).toBe(true);
    expect(asPc(personaWorld([]), 't-knight').statEnabled['s-gate']).toBe(false);
  });
});

describe('broken pins', () => {
  const pinning = (value: string, placeholderId = 'ph-hair'): LensWorld => world({
    traits: [{ ...traits[0], placeholderPins: [{ placeholderId, value }] }, ...traits.slice(1)],
  });

  it('surfaces a broken pin on the lens location, naming the source', () => {
    const w = world({ locations: [{ ...locations[0], placeholderPins: [{ placeholderId: 'ph-gone', value: 'jet' }] }, locations[1]] });
    const [broken] = buildLens(w, { personaId: null, pickedTraitId: null, locationId: 'loc-market' }).brokenPins;
    expect(broken).toMatchObject({ placeholderId: 'ph-gone', value: 'jet', source: 'Location: The Long Market' });
    expect(describeBrokenPin(broken)).toBe('“Location: The Long Market” pins a placeholder that doesn’t exist, so “jet” is never applied.');
    expect(buildLens(w, { personaId: null, pickedTraitId: null, locationId: 'loc-harbor' }).brokenPins).toEqual([]);
  });

  it('says nothing about a pin the placeholder offers', () => {
    expect(buildLens(pinning('ash'), { personaId: null, pickedTraitId: 't-sedge', locationId: null }).brokenPins).toEqual([]);
  });

  // An off-list pin is the feature — a trait forcing a shade nobody else rolls — so the lens applies it
  // exactly as play does and stays quiet.
  it('says nothing about a pin naming a value the placeholder does not offer', () => {
    const lens = buildLens(pinning('teal'), { personaId: null, pickedTraitId: 't-sedge', locationId: null });
    expect(lens.brokenPins).toEqual([]);
    expect(lens.pins).toEqual({ 'ph-hair': 'teal' });
  });

  it('surfaces a pin naming a placeholder that is gone', () => {
    const [broken] = buildLens(pinning('copper', 'ph-deleted'), { personaId: null, pickedTraitId: 't-sedge', locationId: null })
      .brokenPins;
    expect(broken).toMatchObject({ placeholderId: 'ph-deleted', value: 'copper' });
    expect(describeBrokenPin(broken)).toContain('doesn’t exist');
  });
});

describe('resolveLensText', () => {
  const chip = (id: string, mode = 'world') => `{{ph:${id}:${mode}:p1}}`;
  const placeholders = [hairColor, homeland];

  it('uses the pinned value', () => {
    const pins = buildLens(world(), { personaId: null, pickedTraitId: 't-sedge', locationId: null }).pins;
    expect(resolveLensText(`Her ${chip('ph-hair')} hair.`, placeholders, pins)).toBe('Her copper hair.');
  });

  it('leaves an unpinned Wildcard as its options, since the value is a roll at play time', () => {
    expect(resolveLensText(`Her ${chip('ph-hair')} hair.`, placeholders, {})).toBe('Her {ash|copper|jet} hair.');
  });

  it('still reads a Variable as its one value', () => {
    expect(resolveLensText(`From ${chip('ph-home')}.`, placeholders, {})).toBe('From the Reach.');
  });

  it('resolves a Unique chip through the pin too — a pin is a fact about the character', () => {
    const pins = buildLens(world(), { personaId: null, pickedTraitId: 't-sedge', locationId: null }).pins;
    expect(resolveLensText(chip('ph-hair', 'unique'), placeholders, pins)).toBe('copper');
  });

  it('shows nothing for a chip whose placeholder the world does not have, pinned or not', () => {
    expect(resolveLensText(`[${chip('ph-gone')}]`, placeholders, { 'ph-gone': 'copper' })).toBe('[]');
  });

  // The bar the whole lens is measured against: what an author is shown must be what that character's turn
  // would render. Both sides run the game's own resolver, so a divergence here is a real divergence.
  it('matches what a playthrough as that PC renders', () => {
    const pins = buildLens(world(), { personaId: null, pickedTraitId: 't-sedge', locationId: null }).pins;
    const text = `Her ${chip('ph-hair')} hair, from ${chip('ph-home')}.`;
    const played = resolvePlaceholders(text, {
      placeholders,
      rolls: { world: {}, unique: {} },
      pins,
      pick: () => 'jet', // the roll an unpinned Wildcard would take
    });
    expect(played).toBe('Her copper hair, from the Reach.');
    expect(resolveLensText(text, placeholders, pins)).toBe(played);
  });

  it('leaves the roll to the playthrough — an unpinned chip is not fixed by the lens', () => {
    const rolled = resolvePlaceholders(`Her ${chip('ph-hair')} hair.`, {
      placeholders,
      rolls: { world: {}, unique: {} },
      pins: buildLens(world(), { personaId: null, pickedTraitId: 't-reach', locationId: null }).pins,
      pick: () => 'jet',
    });
    expect(rolled).toBe('Her jet hair.');
  });
});

describe('lens option names', () => {
  const chipHair = encodePlaceholderToken({ id: 'ph-hair', mode: 'world', placementId: 'pl-1' });
  const chipHome = encodePlaceholderToken({ id: 'ph-home', mode: 'world', placementId: 'pl-2' });

  const uniqueHome = (placementId: string) => encodePlaceholderToken({ id: 'ph-home', mode: 'unique', placementId });

  it('names a location by its chip, never by its token or by a value', () => {
    const w = world({ locations: [{ id: 'l1', name: `The ${chipHome} Market` }] });
    expect(lensLocationOptions(w)[0].name).toBe('The {Homeland} Market');
  });

  it('letters two Unique placements the way the editor list does, entities first', () => {
    const w = world({
      entities: [{ id: 'e1', name: uniqueHome('pl-e') }],
      locations: [{ id: 'l1', name: uniqueHome('pl-l') }],
    });
    expect(lensLocationOptions(w)[0].name).toBe('Homeland (B)');
  });

  it('names a PC by its chip rather than under its own pins, and labels its group heading', () => {
    const w = world({
      entities: [{ id: 'e-wren', name: `${chipHair} Wren`, persona: true }, { id: 'cp', name: `${chipHome} Newcomer`, customPersona: true }],
    });
    expect(lensPersonaOptions(w)[0].name).toBe('{Hair Color} Wren');
    expect(lensNoneLabel(w)).toBe('{Homeland} Newcomer');
  });

  it('marks a chip whose placeholder is gone, as the editor list does, rather than reading as untitled', () => {
    const gone = encodePlaceholderToken({ id: 'ph-gone', mode: 'world', placementId: 'pl-3' });
    expect(lensLocationOptions(world({ locations: [{ id: 'l1', name: gone }] }))[0].name).toBe('?');
    expect(lensLocationOptions(world({ locations: [{ id: 'l1', name: '' }] }))[0].name).toBe('Untitled location');
  });
});

describe('broken pin text', () => {
  it('describes the chips in the pin’s value rather than printing their tokens', () => {
    const chipHome = encodePlaceholderToken({ id: 'ph-home', mode: 'world', placementId: 'pl-2' });
    const w = world({
      traits: [
        { ...traits[0], placeholderPins: [{ placeholderId: 'ph-gone', value: `${chipHome} born` }] },
        ...traits.slice(1),
      ],
    });
    const [pin] = buildLens(w, { personaId: null, pickedTraitId: 't-sedge', locationId: null }).brokenPins;
    expect(pin.value).toBe(`${chipHome} born`);
    expect(describeBrokenPin(pin)).toContain('“the Reach born”');
  });
});

describe('stat gates under the lens', () => {
  const gated = (...all: Condition[]): Stat =>
    ({ id: 's-gated', name: 'Gated', type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [], enabledWhen: [{ all }] });
  const diff: ChoiceWorldOption = {
    id: 'diff', name: 'Difficulty', type: 'choice', shownToPlayer: true, midGame: true, default: 'easy',
    values: [{ id: 'easy', name: 'Easy' }, { id: 'hard', name: 'Hard' }],
  };
  const gatedWorld = (stat: Stat) => world({ stats: [stat], options: [diff] });
  const enabledUnder = (w: LensWorld, over: Partial<Parameters<typeof buildLens>[1]> = {}) =>
    buildLens(w, { personaId: null, pickedTraitId: null, locationId: null, ...over }).statEnabled['s-gated'];

  it('is off with no pick and on when the gating trait is picked', () => {
    const w = gatedWorld(gated({ kind: 'trait', id: 't-keen' }));
    expect(enabledUnder(w)).toBe(false);
    expect(enabledUnder(w, { pickedTraitId: 't-reach' })).toBe(false);
    expect(enabledUnder(w, { pickedTraitId: 't-keen' })).toBe(true);
  });

  it('follows the lens’s Option value, its default when unset', () => {
    const w = gatedWorld(gated({ kind: 'option', id: 'diff', valueId: 'hard' }));
    expect(enabledUnder(w)).toBe(false);
    expect(enabledUnder(w, { optionValues: { diff: 'easy' } })).toBe(false);
    expect(enabledUnder(w, { optionValues: { diff: 'hard' } })).toBe(true);
  });

  it('holds a Condition the lens can’t answer, so a Requirement of only an Opening Condition stays on', () => {
    const w = gatedWorld(gated({ kind: 'opening', openings: [{ ownerId: null, openingId: 'north' }] }));
    expect(enabledUnder(w)).toBe(true);
    // Beside a Condition it answers, the Requirement turns on that one alone.
    const both = gatedWorld(gated({ kind: 'opening', openings: [{ ownerId: null, openingId: 'north' }] }, { kind: 'trait', id: 't-keen' }));
    expect(enabledUnder(both)).toBe(false);
    expect(enabledUnder(both, { pickedTraitId: 't-keen' })).toBe(true);
  });

  it('keeps a stat whose only row is an empty Opening list off', () => {
    const w = gatedWorld(gated({ kind: 'opening', openings: [] }));
    expect(enabledUnder(w)).toBe(false);
    expect(enabledUnder(w, { pickedTraitId: 't-keen', optionValues: { diff: 'hard' } })).toBe(false);
  });
});
