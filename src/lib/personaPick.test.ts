// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  clearDefaultPersona, hasPersonaChoice, locationForPersonaPick, samePersonaRef,
  offeredStartLocations, personaStartLocation, preselectPersona, readDefaultPersona, readWorldPersona,
  rememberWorldPersona, setDefaultPersona, withoutPersona, worldStartPersona, type PersonaChoices,
} from './personaPick';
import type { Entity, EntityStart, GameLocation, PersonaRef } from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import { startWithRow } from '@/test/entityKindFixture';
import { namedPlacesOf } from './entityPlaces';
import { migrateEntityRoutine } from './version';
import { withFirstStarts } from '@/lib/entityKind';
import { oneRoutine } from '@/test/routines';

const lib = (entityId: string): PersonaRef => ({ source: 'library', entityId });
const world = (entityId: string): PersonaRef => ({ source: 'world', entityId });
const NONE: PersonaRef = { source: 'none' };

const choices = (over: Partial<PersonaChoices> = {}): PersonaChoices => ({
  start: undefined,
  remembered: undefined,
  globalDefault: undefined,
  available: { world: [], library: ['a', 'b'] },
  ...over,
});

afterEach(() => localStorage.clear());

// One rule serves the enter-world step and Quick Start: both call preselectPersona with the same inputs.
describe('preselectPersona (step and Quick Start)', () => {
  it.each<[string, Partial<PersonaChoices>, PersonaRef]>([
    ['the remembered pick wins over the global default', { remembered: lib('b'), globalDefault: 'a' }, lib('b')],
    ['a remembered None wins over the global default', { remembered: NONE, globalDefault: 'a' }, NONE],
    ['the global default applies when the world has no pick', { globalDefault: 'a' }, lib('a')],
    ['None applies when nothing is set', {}, NONE],
    ['a remembered pick of a deleted entity falls through to the default', { remembered: lib('gone'), globalDefault: 'a' }, lib('a')],
    ['a deleted default falls through to None', { globalDefault: 'gone' }, NONE],
    ['both deleted fall through to None', { remembered: lib('gone'), globalDefault: 'gone2' }, NONE],
    ['a remembered world pick with no world personas falls through', { remembered: { source: 'world', entityId: 'w' }, globalDefault: 'b' }, lib('b')],
    ['nothing is available: None', { available: { world: [], library: [] }, globalDefault: 'a', remembered: lib('a') }, NONE],
    ['a remembered world pick wins over the global default', { available: { world: ['w'], library: ['a'] }, remembered: world('w'), globalDefault: 'a' }, world('w')],
    ['a remembered world pick the world no longer marks falls through', { available: { world: ['w'], library: ['a'] }, remembered: world('gone'), globalDefault: 'a' }, lib('a')],
    ['world personas alone: None when nothing is remembered', { available: { world: ['w'], library: [] }, globalDefault: 'a' }, NONE],
    ['world personas alone: the remembered world pick', { available: { world: ['w'], library: [] }, remembered: world('w') }, world('w')],
    ['a Custom Persona entity alone: the remembered entry', { available: { world: [], library: [], custom: true }, remembered: { source: 'none', name: 'Ash' } }, { source: 'none', name: 'Ash' }],
    ['a Custom Persona entity beside world personas: the remembered entry', { available: { world: ['w'], library: [], custom: true }, remembered: { source: 'none', name: 'Ash' } }, { source: 'none', name: 'Ash' }],
  ])('%s', (_label, over, expected) => {
    expect(preselectPersona(choices(over))).toEqual(expected);
  });
});

// The world's Starting Persona, for the step and Quick Start, with the remembered pick and the global default.
describe('preselectPersona under the Starting Persona', () => {
  const both = { world: ['w1', 'w2'], library: ['a', 'b'] };
  const startNone: PersonaChoices['start'] = { source: 'none' };
  const startW2: PersonaChoices['start'] = { source: 'world', entityId: 'w2' };
  it.each<[string, Partial<PersonaChoices>, PersonaRef]>([
    ['no start: the global default applies', { available: both, globalDefault: 'a' }, lib('a')],
    ['no start: the remembered pick wins', { available: both, remembered: world('w2'), globalDefault: 'a' }, world('w2')],
    ['starts on None: None over the global default', { start: startNone, available: both, globalDefault: 'a' }, NONE],
    ['starts on None: a remembered library pick wins', { start: startNone, available: both, remembered: lib('b'), globalDefault: 'a' }, lib('b')],
    ['starts on None: a remembered pick of a deleted entity falls to None', { start: startNone, available: both, remembered: lib('gone'), globalDefault: 'a' }, NONE],
    ['starts on None: the Custom Persona row', { start: startNone, available: { ...both, custom: true }, globalDefault: 'a' }, NONE],
    ['starts on a world persona, over the global default', { start: startW2, available: both, globalDefault: 'a' }, world('w2')],
    ['a start persona no longer playable falls to the default', { start: startW2, available: { world: ['w1'], library: ['a'] }, globalDefault: 'a' }, lib('a')],
    ['a remembered pick beats the start persona', { start: startW2, available: both, remembered: lib('b') }, lib('b')],
    ['a remembered library pick stays offered beside world personas', { start: startW2, available: both, remembered: lib('a') }, lib('a')],
  ])('%s', (_label, over, expected) => {
    expect(preselectPersona(choices(over))).toEqual(expected);
  });
});

describe('hasPersonaChoice', () => {
  it('needs a persona or the Custom Persona entity: None alone is no choice', () => {
    expect(hasPersonaChoice({ world: [], library: [] })).toBe(false);
    expect(hasPersonaChoice({ world: ['w'], library: [] })).toBe(true);
    expect(hasPersonaChoice({ world: [], library: ['a'] })).toBe(true);
    expect(hasPersonaChoice({ world: [], library: [], custom: 'cp' })).toBe(true);
  });
});

describe('samePersonaRef', () => {
  it('compares picks by source and id, and None picks by their entry', () => {
    expect(samePersonaRef(NONE, NONE)).toBe(true);
    expect(samePersonaRef(NONE, { source: 'none', name: 'Ash' })).toBe(false);
    expect(samePersonaRef({ source: 'none', name: 'Ash', description: '' }, { source: 'none', name: 'Ash' })).toBe(true);
    expect(samePersonaRef(lib('a'), lib('a'))).toBe(true);
    expect(samePersonaRef(lib('a'), world('a'))).toBe(false);
    expect(samePersonaRef(lib('a'), lib('b'))).toBe(false);
  });
});

describe('worldStartPersona', () => {
  it('reads an absent or unknown value as the default', () => {
    expect(worldStartPersona({})).toBeUndefined();
    expect(worldStartPersona({ startPersona: { source: 'world' } as never })).toBeUndefined();
    expect(worldStartPersona({ startPersona: 'none' as never })).toBeUndefined();
  });

  it('reads each value', () => {
    expect(worldStartPersona({ startPersona: { source: 'none' } })).toEqual({ source: 'none' });
    expect(worldStartPersona({ startPersona: { source: 'world', entityId: 'w' } })).toEqual({ source: 'world', entityId: 'w' });
  });
});

const entity = (id: string, locations?: string[]): Entity => ({
  id, name: id, playerDescription: '', aiDescription: '', aiSummary: '', persona: true, locations,
});
const place = (id: string, isStarting = false): GameLocation => ({ id, name: id, description: '', isStarting });
// Flagged: dock, gate. Unflagged: inn, cellar.
const places = [place('inn'), place('dock', true), place('cellar'), place('gate', true)];
const ids = (locations: readonly GameLocation[]) => locations.map((l) => l.id);

describe('personaStartLocation', () => {
  it("takes the first of the entity's locations that is a starting location, in the entity's order", () => {
    expect(personaStartLocation(entity('w', ['inn', 'gate', 'dock']), places)).toBe('gate');
  });

  it('takes the first location when none of them is flagged', () => {
    expect(personaStartLocation(entity('w', ['cellar', 'inn']), places)).toBe('cellar');
  });

  it('skips a location the world no longer has', () => {
    expect(personaStartLocation(entity('w', ['gone', 'inn']), places)).toBe('inn');
    expect(personaStartLocation(entity('w', ['gone']), places)).toBeNull();
  });

  it('gives null for an entity with no locations', () => {
    expect(personaStartLocation(entity('w', []), places)).toBeNull();
    expect(personaStartLocation(entity('w'), places)).toBeNull();
  });
});

describe('offeredStartLocations', () => {
  const context = {
    worldEntities: [entity('hermit', ['cellar']), entity('guard', ['gate']), entity('roamer', ['cellar', 'inn']), entity('plain')],
    locations: places,
  };

  it('offers the flagged locations in world order', () => {
    expect(ids(offeredStartLocations(NONE, context))).toEqual(['dock', 'gate']);
    expect(ids(offeredStartLocations(world('plain'), context))).toEqual(['dock', 'gate']);
  });

  it("adds the picked persona's unflagged locations, in world order", () => {
    expect(ids(offeredStartLocations(world('hermit'), context))).toEqual(['dock', 'cellar', 'gate']);
    expect(ids(offeredStartLocations(world('roamer'), context))).toEqual(['inn', 'dock', 'cellar', 'gate']);
    expect(ids(offeredStartLocations(world('guard'), context))).toEqual(['dock', 'gate']);
  });

  it('never adds a location for a library pick that shares a world id', () => {
    expect(ids(offeredStartLocations(lib('hermit'), context))).toEqual(['dock', 'gate']);
  });
});

// A played entity with a kind whose unreleased world still stores every Start and row place as its list (Q5).
describe('a played entity with a kind offers its Starts only', () => {
  const start = startWithRow;
  const played = (id: string, starts: EntityStart[]): Entity =>
    ({ ...withFirstStarts(entity(id), starts), kind: 'unique', locations: namedPlacesOf({ id, kind: 'unique', routines: oneRoutine(starts) }) });
  const context = (...worldEntities: Entity[]) => ({ worldEntities, locations: places });

  it('leaves a row place out of the list', () => {
    const e = played('patrol', [start('s1', 'inn', 'cellar')]);
    expect(e.locations).toEqual(['inn', 'cellar']);
    expect(ids(offeredStartLocations(world('patrol'), context(e)))).toEqual(['inn', 'dock', 'gate']);
  });

  it('offers every Start place, each once, in world order', () => {
    const e = played('two', [start('s1', 'cellar'), start('s2', 'inn'), start('s3', 'cellar')]);
    expect(ids(offeredStartLocations(world('two'), context(e)))).toEqual(['inn', 'dock', 'cellar', 'gate']);
  });

  it("adds nothing for a Start at Player's Starting Location", () => {
    const e = played('follower', [start('s1', PLAYER_START, 'cellar')]);
    expect(ids(offeredStartLocations(world('follower'), context(e)))).toEqual(['dock', 'gate']);
    expect(personaStartLocation(e, places)).toBeNull();
  });

  it("offers every location for a Start at Player's Starting Location when none is flagged", () => {
    const e = played('follower', [start('s1', PLAYER_START, 'cellar')]);
    const unflagged = places.map((l) => ({ ...l, isStarting: false }));
    expect(ids(offeredStartLocations(world('follower'), { worldEntities: [e], locations: unflagged }))).toEqual(['inn', 'dock', 'cellar', 'gate']);
    expect(personaStartLocation(e, unflagged)).toBeNull();
  });

  it("preselects a named Start place over one at Player's Starting Location", () => {
    const e = played('mixed', [start('s1', PLAYER_START), start('s2', 'cellar')]);
    expect(ids(offeredStartLocations(world('mixed'), context(e)))).toEqual(['dock', 'cellar', 'gate']);
    expect(personaStartLocation(e, places)).toBe('cellar');
  });

  it('offers the place of each Start of a Generic entity', () => {
    const e: Entity = { ...played('crowd', [start('s1', 'cellar', 'inn'), start('s2', 'gate')]), kind: 'generic' };
    expect(ids(offeredStartLocations(world('crowd'), context(e)))).toEqual(['dock', 'cellar', 'gate']);
    expect(personaStartLocation(e, places)).toBe('gate');
  });

  it('preselects the first Start place that is a starting location, in Start order', () => {
    const e = played('mixed', [start('s1', 'cellar', 'dock'), start('s2', 'gate'), start('s3', 'dock')]);
    expect(personaStartLocation(e, places)).toBe('gate');
  });

  it('preselects the first Start place when none is a starting location', () => {
    const e = played('indoors', [start('s1', 'cellar'), start('s2', 'inn')]);
    expect(personaStartLocation(e, places)).toBe('cellar');
  });

  it('skips a Start place the world no longer has', () => {
    const e = played('stale', [start('s1', 'gone'), start('s2', 'cellar')]);
    expect(personaStartLocation(e, places)).toBe('cellar');
    expect(ids(offeredStartLocations(world('stale'), context(e)))).toEqual(['dock', 'cellar', 'gate']);
  });

  it("keeps a kindless entity's own locations", () => {
    const kindless = entity('old', ['inn', 'cellar']);
    expect(ids(offeredStartLocations(world('old'), context(kindless)))).toEqual(['inn', 'dock', 'cellar', 'gate']);
    expect(personaStartLocation(kindless, places)).toBe('inn');
  });

  it("offers the Custom Persona's list under None and under a library persona, preselecting its first start", () => {
    // A loaded world's Custom Persona: migration gives it no kind, and its list names the places it starts at.
    const custom = migrateEntityRoutine({ ...entity('newcomer', ['cellar', 'inn']), customPersona: true });
    expect(custom.kind).toBeUndefined();
    const withCustom = context(custom, played('patrol', [start('s1', 'gate', 'inn')]));
    for (const ref of [NONE, lib('a')]) {
      expect(ids(offeredStartLocations(ref, withCustom))).toEqual(['inn', 'dock', 'cellar', 'gate']);
      expect(locationForPersonaPick({ ref, current: null, locationChosen: false, ...withCustom })).toEqual({ locationId: 'cellar', locationChosen: false });
    }
    // A world persona pick leaves the Custom Persona's list out.
    expect(ids(offeredStartLocations(world('patrol'), withCustom))).toEqual(['dock', 'gate']);
  });

  it('keeps a hand-picked location that the Custom Persona still offers, and drops one it does not', () => {
    const custom = { ...entity('newcomer', ['cellar']), customPersona: true };
    const withCustom = context(custom, played('patrol', [start('s1', 'inn')]));
    expect(locationForPersonaPick({ ref: NONE, current: 'cellar', locationChosen: true, ...withCustom })).toEqual({ locationId: 'cellar', locationChosen: true });
    expect(locationForPersonaPick({ ref: NONE, current: 'inn', locationChosen: true, ...withCustom })).toEqual({ locationId: 'cellar', locationChosen: false });
  });

  it('keeps a hand-picked location through a persona change while the new pick still offers it', () => {
    const persona = entity('hermit', ['cellar']);
    const custom = { ...entity('newcomer', ['cellar']), customPersona: true };
    const withBoth = context(persona, custom);
    expect(locationForPersonaPick({ ref: world('hermit'), current: 'cellar', locationChosen: true, ...withBoth })).toEqual({ locationId: 'cellar', locationChosen: true });
    expect(locationForPersonaPick({ ref: NONE, current: 'cellar', locationChosen: true, ...withBoth })).toEqual({ locationId: 'cellar', locationChosen: true });
  });

  it('keeps a hand pick that a gate closes, and drops one the new persona does not list at all (D8)', () => {
    const withBoth = context(entity('hermit', ['cellar']), entity('other', ['inn']));
    const pick = (current: string, locationChosen: boolean, ...open: string[]) =>
      locationForPersonaPick({ ref: world('hermit'), current, locationChosen, ...withBoth, openIds: new Set(open) });
    // The closed Gate stays picked; the persona's own start does not replace it.
    expect(pick('gate', true, 'dock', 'cellar')).toEqual({ locationId: 'gate', locationChosen: true });
    // The same Gate as a preselect gives way to the persona's own open start.
    expect(pick('gate', false, 'dock', 'cellar')).toEqual({ locationId: 'cellar', locationChosen: false });
    // An own start that is closed counts as none.
    expect(pick('gate', false, 'dock')).toEqual({ locationId: 'gate', locationChosen: false });
    // The Inn belongs to the other persona only.
    expect(pick('inn', true, 'dock', 'cellar', 'inn')).toEqual({ locationId: 'cellar', locationChosen: false });
    expect(pick('inn', true, 'dock')).toEqual({ locationId: null, locationChosen: false });
  });

  it('offers only the flagged locations for a Persona-Only entity or Custom Persona with an empty list', () => {
    const custom = { ...entity('newcomer', []), customPersona: true };
    const only = entity('only', []);
    const withBoth = context(custom, only);
    expect(ids(offeredStartLocations(NONE, withBoth))).toEqual(['dock', 'gate']);
    expect(ids(offeredStartLocations(world('only'), withBoth))).toEqual(['dock', 'gate']);
    expect(locationForPersonaPick({ ref: NONE, current: null, locationChosen: false, ...withBoth }).locationId).toBeNull();
  });

  it("lists a Persona-Only world persona's flagged and listed locations, preselecting its first flagged start", () => {
    const only = entity('only', ['cellar', 'gate']);
    const withOnly = context(only);
    expect(ids(offeredStartLocations(world('only'), withOnly))).toEqual(['dock', 'cellar', 'gate']);
    expect(locationForPersonaPick({ ref: world('only'), current: null, locationChosen: false, ...withOnly }).locationId).toBe('gate');
  });
});

describe('locationForPersonaPick', () => {
  const entities = [
    entity('w', ['inn', 'dock']), entity('homeless'),
    entity('hermit', ['cellar']), entity('guard', ['gate', 'dock']),
  ];
  const pick = (ref: PersonaRef, current: string | null, locationChosen = false) =>
    locationForPersonaPick({ ref, current, locationChosen, worldEntities: entities, locations: places });

  it("moves the location to the world persona's first starting location", () => {
    expect(pick(world('w'), null)).toEqual({ locationId: 'dock', locationChosen: false });
    expect(pick(world('w'), 'gate').locationId).toBe('dock');
    expect(pick(world('guard'), null).locationId).toBe('gate');
  });

  it("moves to the persona's first location when none of them is flagged", () => {
    expect(pick(world('hermit'), 'gate').locationId).toBe('cellar');
  });

  it('keeps a location the player chose by hand', () => {
    expect(pick(world('w'), 'gate', true)).toEqual({ locationId: 'gate', locationChosen: true });
    expect(pick(world('hermit'), null, true).locationId).toBeNull();
  });

  it('keeps the location for a library persona and for None', () => {
    expect(pick(lib('a'), 'gate').locationId).toBe('gate');
    expect(pick(NONE, null).locationId).toBeNull();
  });

  it('keeps the location for a world persona with no locations', () => {
    expect(pick(world('homeless'), 'gate').locationId).toBe('gate');
    expect(pick(world('homeless'), null).locationId).toBeNull();
  });

  it("drops a location the new pick's list lacks, to that persona's own start", () => {
    expect(pick(world('w'), 'cellar')).toEqual({ locationId: 'dock', locationChosen: false });
    expect(pick(world('homeless'), 'cellar')).toEqual({ locationId: null, locationChosen: false });
    expect(pick(NONE, 'cellar')).toEqual({ locationId: null, locationChosen: false });
  });

  it('drops a hand-picked unflagged location too, and clears the hand pick', () => {
    expect(pick(world('guard'), 'cellar', true)).toEqual({ locationId: 'gate', locationChosen: false });
    expect(pick(lib('a'), 'cellar', true)).toEqual({ locationId: null, locationChosen: false });
  });

  it("keeps a hand-picked unflagged location that is the persona's own", () => {
    expect(pick(world('hermit'), 'cellar', true)).toEqual({ locationId: 'cellar', locationChosen: true });
    expect(pick(world('w'), 'inn', true)).toEqual({ locationId: 'inn', locationChosen: true });
  });
});

describe('withoutPersona', () => {
  it('drops the library persona from the added characters', () => {
    expect([...withoutPersona(new Set(['a', 'c']), lib('a'))]).toEqual(['c']);
  });

  it('keeps every character for None and for a world persona', () => {
    expect([...withoutPersona(new Set(['a']), NONE)]).toEqual(['a']);
    expect([...withoutPersona(new Set(['a']), { source: 'world', entityId: 'a' })]).toEqual(['a']);
  });
});

describe('device-local persona memory', () => {
  it('remembers each world pick on its own, None included', () => {
    rememberWorldPersona('w1', lib('a'));
    rememberWorldPersona('w2', NONE);
    expect(readWorldPersona('w1')).toEqual(lib('a'));
    expect(readWorldPersona('w2')).toEqual(NONE);
    expect(readWorldPersona('w3')).toBeUndefined();
  });

  it('reads a corrupt remembered pick as no pick', () => {
    localStorage.setItem('FORMAMORPH_worldPersona', JSON.stringify({ w1: { source: 'library' } }));
    expect(readWorldPersona('w1')).toBeUndefined();
  });

  it('sets and clears the global default', () => {
    expect(readDefaultPersona()).toBeUndefined();
    setDefaultPersona('a');
    expect(readDefaultPersona()).toBe('a');
    clearDefaultPersona();
    expect(readDefaultPersona()).toBeUndefined();
  });
});
