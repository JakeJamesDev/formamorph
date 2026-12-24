import { describe, expect, it } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import {
  castOwnedTraits, emptyEntryDraft, entryDefaults, entryGateInput, libraryCastIds, rekeyOwnedPicks, withLibraryDefaults,
  withLocationPick, withPersonaChoice, withPersonaPick, withSettledEntry, withSettledTraits, type EntryDraft, type EntryTraitWorld,
} from './entryDraft';
import { entryWorldOf } from '@/test/setupWorld';
import { gateOf, gateStates, settle, switchTrait } from './traitGates';
import { cascadeOffInput } from './traitRuntime';
import type { PersonaPickContext } from './personaPick';
import type { Body, Entity, GameLocation, PersonaRef, Trait, TraitGroup, TraitRequirementRow } from '@/types';

const entity = (id: string, locations: string[]): Entity => ({
  id, name: id, playerDescription: '', aiDescription: '', aiSummary: '', persona: true, locations,
});
const place = (id: string, isStarting = false): GameLocation => ({ id, name: id, isStarting });

const context: PersonaPickContext = {
  worldEntities: [entity('keeper', ['inn', 'dock']), entity('drifter', ['road']), entity('hermit', ['cellar']), entity('homeless', [])],
  locations: [place('inn'), place('dock', true), place('road'), place('cellar'), place('gate', true)],
};
const world = (entityId: string): PersonaRef => ({ source: 'world', entityId });
const library = (entityId: string): PersonaRef => ({ source: 'library', entityId });

describe('withPersonaPick', () => {
  it("preselects a world persona's starting location, and the player can still change it", () => {
    const picked = withPersonaPick(emptyEntryDraft(), world('keeper'), context);
    expect(picked).toMatchObject({ persona: world('keeper'), locationId: 'dock' });
    expect(withLocationPick(picked, 'gate').locationId).toBe('gate');
  });

  it('keeps a location the player chose by hand in this step', () => {
    const chosen = withLocationPick(emptyEntryDraft(), 'gate');
    expect(withPersonaPick(chosen, world('keeper'), context).locationId).toBe('gate');
    // Random is a hand choice too.
    expect(withPersonaPick(withLocationPick(emptyEntryDraft(), null), world('keeper'), context).locationId).toBeNull();
  });

  it('keeps the location for a world persona with no locations', () => {
    expect(withPersonaPick(emptyEntryDraft(), world('homeless'), context).locationId).toBeNull();
    const fromKeeper = withPersonaPick(emptyEntryDraft(), world('keeper'), context);
    expect(withPersonaPick(fromKeeper, world('homeless'), context).locationId).toBe('dock');
  });

  it('keeps the location for a library persona and for None', () => {
    const fromKeeper = withPersonaPick(emptyEntryDraft(), world('keeper'), context);
    expect(withPersonaPick(fromKeeper, library('lib'), context).locationId).toBe('dock');
    expect(withPersonaPick(fromKeeper, { source: 'none' }, context).locationId).toBe('dock');
  });

  it("preselects a world persona's first location when none of them is flagged", () => {
    expect(withPersonaPick(emptyEntryDraft(), world('hermit'), context).locationId).toBe('cellar');
    const fromKeeper = withPersonaPick(emptyEntryDraft(), world('keeper'), context);
    expect(withPersonaPick(fromKeeper, world('drifter'), context).locationId).toBe('road');
  });

  it('drops a hand-picked unflagged location on a switch away, and a later persona pick moves it again', () => {
    const hermit = withLocationPick(withPersonaPick(emptyEntryDraft(), world('hermit'), context), 'cellar');
    const homeless = withPersonaPick(hermit, world('homeless'), context);
    expect(homeless).toMatchObject({ locationId: null, locationChosen: false });
    expect(withPersonaPick(homeless, world('drifter'), context)).toMatchObject({ locationId: 'road', locationChosen: false });
    expect(withPersonaPick(hermit, world('keeper'), context).locationId).toBe('dock');
  });

  it('drops a library persona from the added characters', () => {
    const draft = { ...emptyEntryDraft(), entityIds: new Set(['lib', 'other']) };
    expect([...withPersonaPick(draft, library('lib'), context).entityIds]).toEqual(['other']);
  });
});

describe('withSettledEntry', () => {
  const sex: TraitGroup = { id: 'sex', name: 'Sex', parentId: null, minPicks: 1, maxPicks: 1 };
  const not = (id: string): TraitRequirementRow => ({ all: [{ kind: 'trait', id, owner: { kind: 'entity', id: 'sadie' }, not: true }] });
  const t = (id: string, extra: Partial<Trait> = {}): Trait => ({ id, name: id, modifiers: [], groupId: 'sex', ...extra });
  const sadie: Entity = { id: 'sadie', name: 'Sadie', traitGroups: [sex], traits: [t('female', { isDefault: true }), t('futa')] };
  // The partner's Futanari and Herm lock while Sadie is Futanari; Herm is her default.
  const rapi: Entity = {
    id: 'rapi', name: 'Rapi', traitGroups: [sex],
    traits: [t('futa', { requires: [not('futa')] }), t('herm', { isDefault: true, requires: [not('futa')] }), t('female')],
  };
  // The other partner's Female locks while Sadie is Female; Futanari is her default, after Male in order.
  const mud: Entity = {
    id: 'mud', name: 'Mud', traitGroups: [sex],
    traits: [t('male'), t('futa', { isDefault: true }), t('female', { requires: [not('female')] })],
  };
  // Wren's group starts empty and is never touched by a lock.
  const wren: Entity = { id: 'wren', name: 'Wren', traitGroups: [sex], traits: [t('female'), t('male')] };
  const w: EntryTraitWorld = entryWorldOf({ traits: [], traitGroups: [], entities: [sadie, rapi, mud, wren], library: [] });
  const flip = (draft: EntryDraft, ownerId: string, traitId: string) =>
    withSettledEntry(draft, switchTrait(entryGateInput(w, draft), ownerId, traitId, cascadeOffInput(draft.cascadeOffTraitIds))!, w);
  const start = (): EntryDraft => ({ ...emptyEntryDraft(), ...entryDefaults(w, { source: 'none' }) });

  it('fills a group a lock emptied: the default when it holds, else the first legal trait', () => {
    const picked = flip(start(), 'rapi', 'futa');
    expect(picked.ownedTraitIds.rapi).toEqual(['futa']);
    const flipped = flip(picked, 'sadie', 'futa');
    expect(flipped.ownedTraitIds.sadie).toEqual(['futa']);
    expect(flipped.ownedTraitIds.rapi).toEqual(['female']);
  });

  it('fills with the default ahead of authored order when its lock holds', () => {
    const picked = flip(flip(start(), 'sadie', 'futa'), 'mud', 'female');
    expect(picked.ownedTraitIds.mud).toEqual(['female']);
    expect(flip(picked, 'sadie', 'female').ownedTraitIds.mud).toEqual(['futa']);
  });

  it("leaves a group no lock emptied for the player to fill", () => {
    expect(flip(flip(start(), 'rapi', 'futa'), 'sadie', 'futa').ownedTraitIds.wren ?? []).toEqual([]);
  });
});

describe('owned trait picks in the draft', () => {
  const trait = (id: string, extra: Partial<Trait> = {}): Trait => ({ id, name: id, modifiers: [], ...extra });
  const ash: Entity = {
    id: 'ash', name: 'Ash', persona: true,
    traits: [
      trait('tamed', { isDefault: true }), trait('scarred'), trait('guard', { requires: [{ all: [{ kind: 'playingAs', id: 'ash' }] }] }),
      trait('crest', { isDefault: true, requires: [{ all: [{ kind: 'playingAs', id: 'ash' }] }] }),
    ],
  };
  const bob: Entity = { id: 'bob', name: 'Bob', persona: true };
  const wren: Entity = { id: 'wren', name: 'Wren', traits: [trait('brave', { isDefault: true })] };
  const castWorld = (library: Entity[] = []): EntryTraitWorld => entryWorldOf({
    traits: [trait('paladin', { isDefault: true })], traitGroups: [], entities: [ash, bob], library,
  });
  const repick = (draft: EntryDraft, ref: PersonaRef, w = castWorld()) =>
    withSettledTraits({ ...draft, persona: ref }, settle(entryGateInput(w, { ...draft, persona: ref }), cascadeOffInput(draft.cascadeOffTraitIds)));
  const toggle = (draft: EntryDraft, ownerId: string, traitId: string) =>
    withSettledTraits(draft, switchTrait(entryGateInput(castWorld(), draft), ownerId, traitId, cascadeOffInput(draft.cascadeOffTraitIds))!);

  // Q18: the setup screen's clause reads a Condition on the persona as "you", whoever is played.
  it('reads a Condition on the persona as "you" whether a world persona or no one is played', () => {
    const knight: Entity = { id: 'knight', name: 'Knight', traits: [trait('squire', { requires: [{ all: [{ kind: 'trait', id: 'tamed', owner: { kind: 'you' } }] }] })] };
    const condition = (persona: PersonaRef) =>
      gateOf(gateStates(entryGateInput(castWorld([knight]), { ...emptyEntryDraft(), persona })), 'knight', 'squire')!.rows[0].conditions[0];
    expect(condition(world('ash'))).toMatchObject({ clause: 'you have tamed' });
    expect(condition({ source: 'none' })).toMatchObject({ clause: 'you have tamed' });
  });

  it("preselects every owner's defaults, the world's and each entity's, settled under the persona", () => {
    const asAsh = entryDefaults(castWorld([wren]), world('ash'));
    expect(asAsh.traitIds).toEqual(['paladin']);
    expect(asAsh.ownedTraitIds).toEqual({ ash: ['tamed', 'crest'], wren: ['brave'] });
    expect(entryDefaults(castWorld([wren]), world('bob')).ownedTraitIds.ash).toEqual(['tamed']);
  });

  it("keeps an entity's picks when the player switches persona and back, a gated pick included", () => {
    let draft: EntryDraft = { ...emptyEntryDraft(), persona: world('ash'), ownedTraitIds: { ash: ['tamed', 'scarred', 'guard'] } };
    draft = repick(draft, world('bob'));
    expect(draft.ownedTraitIds.ash).toEqual(['tamed', 'scarred']);
    draft = repick(draft, world('ash'));
    expect(draft.ownedTraitIds.ash).toEqual(['tamed', 'scarred', 'guard']);
    expect(draft.cascadeOffTraitIds.owners?.ash).toEqual([]);
  });

  it('turns a "playing as" owned trait off when the persona changes, and keeps it to return', () => {
    const draft: EntryDraft = { ...emptyEntryDraft(), persona: world('ash'), ownedTraitIds: { ash: ['tamed', 'guard'] } };
    const result = settle(entryGateInput(castWorld(), { ...draft, persona: world('bob') }));
    expect(result.turnedOff).toEqual([{ ownerId: 'ash', traitId: 'guard' }]);
    const next = withSettledTraits(draft, result);
    expect(next.ownedTraitIds.ash).toEqual(['tamed']);
    expect(next.cascadeOffTraitIds.owners?.ash).toEqual(['guard']);
  });

  it('never brings back a trait the player switched off by hand', () => {
    let draft: EntryDraft = { ...emptyEntryDraft(), persona: world('ash'), ownedTraitIds: { ash: ['tamed', 'guard'] } };
    draft = toggle(draft, 'ash', 'guard');
    draft = repick(repick(draft, world('bob')), world('ash'));
    expect(draft.ownedTraitIds.ash).toEqual(['tamed']);
  });

  it('keeps the picks of a library persona that left the cast, and starts the game without them', () => {
    const draft: EntryDraft = { ...emptyEntryDraft(), persona: library('wren'), ownedTraitIds: { wren: ['brave'], ash: ['tamed'] } };
    const none = repick(draft, { source: 'none' }, castWorld());
    expect(none.ownedTraitIds.wren).toEqual(['brave']);
    expect(castOwnedTraits(none, castWorld())).toEqual({ ash: ['tamed'] });
    expect(castOwnedTraits(none, castWorld([wren]))).toEqual({ ash: ['tamed'], wren: ['brave'] });
  });

  it('starts the game with no entry for an owner with nothing picked', () => {
    const draft: EntryDraft = { ...emptyEntryDraft(), ownedTraitIds: { ash: [] } };
    expect(castOwnedTraits(draft, castWorld())).toEqual({});
  });
});

describe('library entities in the cast', () => {
  const trait = (id: string, extra: Partial<Trait> = {}): Trait => ({ id, name: id, modifiers: [], ...extra });
  const wren: Entity = { id: 'wren', name: 'Wren', traits: [trait('brave', { isDefault: true }), trait('shy')] };
  const moss: Entity = { id: 'moss', name: 'Moss', traits: [trait('calm', { isDefault: true })] };
  const castWorld = (library: Entity[]): EntryTraitWorld => entryWorldOf({ traits: [], traitGroups: [], entities: [], library });

  it('lists the library persona first, then the added characters in the order picked', () => {
    const draft = { ...emptyEntryDraft(), persona: library('wren'), entityIds: new Set(['moss', 'wren', 'fern']) };
    expect(libraryCastIds(draft)).toEqual(['wren', 'moss', 'fern']);
    expect(libraryCastIds({ ...draft, persona: world('ash') })).toEqual(['moss', 'wren', 'fern']);
  });

  it('preselects the defaults of a library entity once it joins the cast', () => {
    const draft = withLibraryDefaults({ ...emptyEntryDraft(), ownedTraitIds: { wren: ['shy'] } }, castWorld([wren, moss]));
    expect(draft.ownedTraitIds).toEqual({ wren: ['shy'], moss: ['calm'] });
  });

  it("leaves a library default off when the player's trait it requires is not picked", () => {
    const knight: Entity = {
      id: 'knight', name: 'Knight',
      traits: [trait('crest', { isDefault: true, requires: [{ all: [{ kind: 'trait', id: 'paladin', owner: { kind: 'you' } }] }] })],
    };
    const w: EntryTraitWorld = entryWorldOf({ traits: [trait('paladin', { isDefault: true })], traitGroups: [], entities: [], library: [knight] });
    expect(withLibraryDefaults({ ...emptyEntryDraft(), traitIds: ['paladin'] }, w).ownedTraitIds.knight).toEqual(['crest']);
    const unpicked = withLibraryDefaults(emptyEntryDraft(), w);
    expect(unpicked.ownedTraitIds.knight).toEqual([]);
    expect(unpicked.cascadeOffTraitIds.owners?.knight).toEqual(['crest']);
  });

  it('changes nothing when every library entity already has picks', () => {
    const draft = { ...emptyEntryDraft(), ownedTraitIds: { wren: [] } };
    expect(withLibraryDefaults(draft, castWorld([wren]))).toBe(draft);
  });

  it("re-keys an added character's picks to its copy's id", () => {
    expect(rekeyOwnedPicks({ wren: ['brave'], ash: ['tamed'] }, new Map([['wren', 'copy-1']])))
      .toEqual({ 'copy-1': ['brave'], ash: ['tamed'] });
  });
});

describe('a library persona picked before it loads', () => {
  // The Custom Persona starts in the cellar, which only the loaded persona's `brawn` trait closes or opens.
  const self: Entity = {
    id: 'self', name: 'Self', playerDescription: '', aiDescription: '', aiSummary: '', customPersona: true, locations: ['cellar'],
  };
  const brawn: Trait = {
    id: 'brawn', name: 'brawn', isDefault: true, modifiers: [{ id: 'm', kind: 'stat', statId: 'strength', facet: 'value', amount: 5 }],
  };
  const brute: Entity = { id: 'brute', name: 'Brute', traits: [brawn] };
  const squire: Entity = { id: 'squire', name: 'Squire' };
  const castWorld = (library: Entity[], operator: '>=' | '<' = '>='): EntryTraitWorld => entryWorldOf({
    traits: [], traitGroups: [], entities: [self], library,
    stats: [{ id: 'strength', name: 'Strength', type: 'number', description: '', min: 0, max: 100, value: 5, regen: 0, descriptors: [] }],
    locations: [
      place('harbor', true), place('hill', true),
      { ...place('cellar'), enabledWhen: [{ all: [{ kind: 'stat', id: 'strength', operator, value: 8, unit: 'raw' }] }] },
    ],
  });
  const pick = (draft: EntryDraft, id: string, operator?: '>=' | '<') => {
    const w = castWorld([], operator);
    return withPersonaChoice(draft, w, library(id), { worldEntities: w.entities, locations: w.locations });
  };

  it('judges the start once the persona joins', () => {
    expect(withLibraryDefaults(pick(emptyEntryDraft(), 'brute'), castWorld([brute])).locationId).toBe('cellar');
  });

  it('reads the default picks, not the picks made earlier in the visit (Q9)', () => {
    const draft = { ...emptyEntryDraft(), ownedTraitIds: { brute: [] } };
    expect(withLibraryDefaults(pick(draft, 'brute'), castWorld([brute])).locationId).toBe('cellar');
  });

  it('judges a Preset persona pick from the start before the loading one', () => {
    const picked = pick({ ...emptyEntryDraft(), locationId: 'hill' }, 'brute', '<');
    const w = castWorld([], '<');
    // A persona row that picks the Custom Persona, whose own start is open here.
    const next = withPersonaPick(picked, { source: 'none' }, { worldEntities: w.entities, locations: w.locations, openIds: new Set(['harbor', 'hill']) });
    expect(next.locationId).toBe('hill');
    expect(next.startPending).toBeUndefined();
  });

  it.each(['harbor', null])('keeps %s picked by hand while the persona loads (D8)', (hand) => {
    const picked = withLocationPick(pick(emptyEntryDraft(), 'brute'), hand);
    expect(withLibraryDefaults(picked, castWorld([brute]))).toMatchObject({ locationId: hand, locationChosen: true });
  });

  it('leaves an earlier preselected start when the loaded persona closes its own (D8)', () => {
    const before = { ...emptyEntryDraft(), locationId: 'hill' };
    // Without the persona's trait the cellar reads as open.
    const picked = pick(before, 'brute', '<');
    expect(picked.locationId).toBe('cellar');
    expect(withLibraryDefaults(picked, castWorld([brute], '<')).locationId).toBe('hill');
    // A second pick made while the first still loads judges from the same place.
    const again = pick(picked, 'other', '<');
    expect(withLibraryDefaults(again, castWorld([{ ...brute, id: 'other' }], '<')).locationId).toBe('hill');
  });

  it('waits through an added character that loads first', () => {
    const picked = pick(emptyEntryDraft(), 'brute');
    const early = withLibraryDefaults(picked, castWorld([squire]));
    expect(early.locationId).toBeNull();
    expect(withLibraryDefaults(early, castWorld([brute, squire])).locationId).toBe('cellar');
  });

  it('judges once for each pick', () => {
    const joined = withLibraryDefaults(pick(emptyEntryDraft(), 'brute'), castWorld([brute]));
    const moved = { ...joined, locationId: 'hill' };
    expect(withLibraryDefaults(moved, castWorld([brute, squire])).locationId).toBe('hill');
  });
});

describe('Blueprints at Enter World', () => {
  it('never starts a trait under Blueprints, while a default root trait starts on', () => {
    const traits: Trait[] = [
      { id: 'paladin', name: 'Paladin', modifiers: [], groupId: 'classes', isDefault: true },
      { id: 'brave', name: 'Brave', modifiers: [], groupId: null, isDefault: true },
    ];
    const lists: EntryTraitWorld = entryWorldOf({
      traits,
      traitGroups: [
        { id: 'blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' },
        { id: 'classes', name: 'Classes', parentId: 'blueprints' },
      ],
      entities: [], library: [],
    });
    expect(entryDefaults(lists, { source: 'none' }).traitIds).toEqual(['brave']);
  });
});

describe('entryGateInput — starting equips', () => {
  // Q51: an item Condition at Enter World reads an Equipped placement as equipped, under the Body rules.
  it('reads an Equipped placement as equipped, and one the Body refuses as carried', () => {
    const curse: Trait = { id: 'curse', name: 'Curse', modifiers: [], requires: [{ all: [{ kind: 'item', id: 'ring', status: 'equipped' }] }] };
    const unlocked = (bodies: Body[]) => gateOf(gateStates(entryGateInput(entryWorldOf({
      traits: [curse], traitGroups: [], entities: [], library: [],
      items: [{ id: 'ring', name: 'Ring', slotRule: { mode: 'either', slotIds: ['finger'] }, modifiers: [], equipRequires: [] }],
      placements: [{ id: 'p1', where: { kind: 'you' }, quantity: 1, equipped: true, source: { kind: 'item', itemId: 'ring' } }],
      slots: [{ id: 'finger', name: 'Finger' }], bodies,
    }), emptyEntryDraft())), null, 'curse')?.unlocked;
    expect(unlocked([bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'finger' }] })])).toBe(true);
    expect(unlocked([bodyFixture({ id: 'dog', name: 'Dog', entries: [] })])).toBe(false);
  });
});
