import { describe, it, expect } from 'vitest';
import { APP_VERSION, MIGRATED_IDLE_MINUTES, migrateWorld, migrateSave, isSaveEnvelope, migrateCarriedPlaceholders, migrateEntityMorphBindings } from './version';
import { placeholderWeight } from './placeholders';
import { gateOf, gateStates, worldGateInput } from './traitGates';
import { headingReachesAi } from './groupTree';
import { idsAt, namedPlacesOf, presenceIn, samplePlacement } from './entityPlaces';
import { navigableDestinationEntries, renderEntityRoster } from './locationContext';
import { effectiveDestinations } from './locationGraph';
import type { Connection, Entity, GameLocation, Placeholder, SaveObject, World } from '@/types';
import { PLAYER_START } from '@/types';
import { LEGACY_VRM_ID } from './legacyVrm';
import { codeAt } from '@/test/scriptFixtures';
import { startsOf, applyingRoutine } from '@/lib/entityKind';
import { entityImages } from './entityImages';

// Loose view of a migrated world for assertions (avoids `any`).
type DescItem = {
  playerDescription?: string;
  aiDescription?: string;
  inGameDescription?: string;
  detailedDescription?: string;
};
type MigratedWorld = {
  version?: string;
  customPlayerVRM?: unknown;
  worldOverview: { customPlayerVRM?: unknown; vrmStore?: Record<string, { name: string; file: unknown }>; legacyVrmFallback?: unknown };
  stats?: { name: string; morphBindings?: unknown[] }[];
  entities?: DescItem[];
  locations?: DescItem[];
  dictionary?: unknown[];
  dictionaries?: { id: string; name: string; enabled?: boolean; entries: { id: string; position?: string }[] }[];
};

describe('APP_VERSION', () => {
  it('is a non-empty version string (injected from package.json)', () => {
    expect(typeof APP_VERSION).toBe('string');
    expect(APP_VERSION.length).toBeGreaterThan(0);
  });
});

describe('migrateWorld — entity galleries', () => {
  // The first entity's pictures as play reads them, through the world's Media List.
  const pictures = (world: World) => entityImages(world.entities[0], world.worldOverview.mediaList);
  it('folds a pre-gallery portrait into the gallery', () => {
    const out = migrateWorld({ worldOverview: {}, entities: [{ id: 'e', name: 'Wren', image: 'a' }] });
    expect(pictures(out)).toEqual([{ data: 'a', name: 'Wren 1' }]);
    expect('image' in out.entities[0]).toBe(false);
  });

  it('folds even a world already stamped at the current version, which can still predate the gallery', () => {
    const out = migrateWorld({
      version: APP_VERSION,
      worldOverview: {},
      entities: [{ id: 'e', name: 'Wren', image: 'a' }],
    });
    expect(pictures(out)).toEqual([{ data: 'a', name: 'Wren 1' }]);
  });

  it('wraps each image of a string gallery once, and a second pass changes no byte', () => {
    const once = migrateWorld({ version: APP_VERSION, worldOverview: {}, entities: [{ id: 'e', name: 'Wren', images: ['a', 'b'] }] });
    expect(pictures(once).map((img) => img.data)).toEqual(['a', 'b']);
    expect(JSON.stringify(migrateWorld(JSON.parse(JSON.stringify(once))))).toBe(JSON.stringify(once));
  });

  it('leaves an authored gallery alone, rules and all', () => {
    const images = [{ data: 'a', requires: [{ all: [{ kind: 'trait', id: 'knight' }] }] }, { data: 'b' }];
    const out = migrateWorld({ worldOverview: {}, entities: [{ id: 'e', name: 'Wren', images }] });
    expect(pictures(out).map(({ data, requires }) => ({ data, ...(requires ? { requires } : {}) }))).toEqual(images);
  });
});

describe('migrateWorld — entity-owned location membership (ADR-0003)', () => {
  // A world as 1.x–2.0 stored it: presence listed on each location. `entity` is the pre-audience-split
  // alias, which the description rename never folded, so worlds in the wild still carry it.
  const legacyWorld = () => ({
    worldOverview: {},
    locations: [
      { id: 'bar', name: 'The Bar', entities: ['alice', 'bar-keep'] },
      { id: 'docks', name: 'The Docks', entities: ['bar-keep', 'gull'] },
      { id: 'attic', name: 'The Attic' },
      { id: 'cellar', name: 'The Cellar', entity: ['gull'] },
    ],
    entities: [
      { id: 'alice', name: 'Alice' },
      { id: 'bar-keep', name: 'Bartender' },
      { id: 'gull', name: 'Gull' },
      { id: 'ghost', name: 'Ghost' },
    ],
  });

  /** Every location's roster as the legacy world stated it — read off the fixture, not recomputed. */
  const legacyRosters = (world: ReturnType<typeof legacyWorld>) =>
    Object.fromEntries(world.locations.map((l) => [
      l.id,
      [...((l as { entities?: string[] }).entities ?? []), ...((l as { entity?: string[] }).entity ?? [])].sort(),
    ]));

  const locationsOf = (w: unknown) => (w as { entities: { id: string; locations?: string[] }[] }).entities;
  /** Where each entity of a migrated world can be: its Presence, which carries the old membership (Q1). */
  const presenceOfWorld = (w: unknown) => {
    const world = w as { locations: GameLocation[]; connections?: Connection[] };
    return presenceIn({ locations: world.locations, connections: world.connections ?? [] });
  };
  const rosterAt = (place: string, w: unknown) => idsAt(place, (w as { entities: Entity[] }).entities, presenceOfWorld(w));

  it('inverts every roster onto the entities and strips the location-side lists', () => {
    const out = migrateWorld(legacyWorld()) as unknown as MigratedWorld & {
      locations: Record<string, unknown>[];
      entities: { id: string; locations?: string[] }[];
    };
    const placesOf = presenceOfWorld(out);
    const byId = (id: string) => locationsOf(out).find((e) => e.id === id) as unknown as Entity;
    expect(placesOf(byId('alice'))).toEqual(['bar']);
    expect(placesOf(byId('bar-keep'))).toEqual(['bar', 'docks']);
    expect(placesOf(byId('gull'))).toEqual(['docks', 'cellar']);
    // Each got a kind on the way, so none stores the list it was given.
    for (const id of ['alice', 'bar-keep', 'gull']) expect(byId(id)).not.toHaveProperty('locations');
    // Nobody listed the Ghost, so it gains no field at all.
    expect('locations' in locationsOf(out).find((e) => e.id === 'ghost')!).toBe(false);
    for (const loc of out.locations) {
      expect('entities' in loc).toBe(false);
      expect('entity' in loc).toBe(false);
    }
  });

  it('equivalence: every location rosters exactly who it listed before the flip', () => {
    const before = legacyWorld();
    const after = migrateWorld(before);
    const rosters = legacyRosters(legacyWorld());
    for (const id of Object.keys(rosters)) {
      expect(rosterAt(id, after).sort()).toEqual(rosters[id]);
    }
  });

  it('renders the same roster text the location-owned world fed the AI', () => {
    const after = migrateWorld({
      worldOverview: {},
      locations: [{ id: 'bar', name: 'The Bar', entities: ['alice'] }],
      entities: [{ id: 'alice', name: 'Alice', aiDescription: 'The tenant.' }],
    }) as unknown as { locations: GameLocation[]; entities: Entity[] };
    const bar = after.locations[0];
    const opening = samplePlacement(after.entities, { locations: after.locations, connections: [] }, bar.id);
    expect(renderEntityRoster(idsAt(bar.id, after.entities, opening), after.entities)).toBe('Alice\n  description: The tenant.\n');
  });

  it('migrating twice is identical to migrating once', () => {
    const once = migrateWorld(legacyWorld());
    const twice = migrateWorld(structuredClone(once));
    expect(twice).toEqual(once);
  });

  it('runs on a world already stamped at APP_VERSION (shipped 2.x worlds predate the flip)', () => {
    const out = migrateWorld({ ...legacyWorld(), version: APP_VERSION });
    expect(rosterAt('bar', out)).toEqual(['alice', 'bar-keep']);
  });

  it('drops an id naming no entity rather than carrying the dangle onto the entities', () => {
    const out = migrateWorld({
      worldOverview: {},
      locations: [{ id: 'bar', name: 'The Bar', entities: ['deleted-long-ago', 'alice'] }],
      entities: [{ id: 'alice', name: 'Alice' }],
    }) as unknown as { entities: Entity[] };
    expect(out.entities).toHaveLength(1);
    expect(rosterAt('bar', out)).toEqual(['alice']);
  });

  it('leaves the rosters alone when the world has no entities array to move them to', () => {
    const out = migrateWorld({
      worldOverview: {},
      locations: [{ id: 'bar', name: 'The Bar', entities: ['alice'] }],
    }) as unknown as { locations: { entities?: string[] }[] };
    // Stripping first would destroy the only copy of the membership.
    expect(out.locations[0].entities).toEqual(['alice']);
  });

  it('merges into a membership an author already wrote, without duplicating it', () => {
    const out = migrateWorld({
      worldOverview: {},
      locations: [{ id: 'bar', name: 'The Bar', entities: ['alice'] }],
      entities: [{ id: 'alice', name: 'Alice', locations: ['bar', 'docks'] }],
    }) as unknown as { entities: Entity[] };
    expect(namedPlacesOf(out.entities[0])).toEqual(['bar', 'docks']);
  });
});

describe('migrateWorld — entity kind and routine (NPC Schedules migration table)', () => {
  const entitiesOf = (w: unknown) => (w as { entities: Entity[] }).entities;
  const world = (entities: Record<string, unknown>[]) => ({
    worldOverview: {}, locations: [{ id: 'keep', name: 'Keep' }, { id: 'tower', name: 'Tower' }, { id: 'gate', name: 'Gate' }], entities,
  });
  const one = (raw: Record<string, unknown>) => entitiesOf(migrateWorld(world([{ id: 'e', name: 'E', ...raw }])))[0];
  const OLD = ['presence', 'movement'];

  it('makes an entity with no presence and one location a Unique entity with one Start there', () => {
    const e = one({ locations: ['keep'] });
    expect(e).toMatchObject({ kind: 'unique', routines: [{ starts: [{ place: 'keep', weight: 1, schedule: [] }] }] });
    expect(applyingRoutine(e)).not.toHaveProperty('traversable');
    expect(e).not.toHaveProperty('locations');
  });

  it('gives a random-presence entity one weight-1 Start per listed place', () => {
    const e = one({ locations: ['keep', 'tower', 'gate'], presence: 'random' });
    expect(e.kind).toBe('unique');
    expect(startsOf(e).map((s) => [s.place, s.weight, s.schedule])).toEqual([['keep', 1, []], ['tower', 1, []], ['gate', 1, []]]);
    expect(new Set(startsOf(e).map((s) => s.id)).size).toBe(3);
  });

  it('gives Free and Stays Put empty schedules and an empty Traversable list', () => {
    for (const movement of [undefined, 'stays']) {
      const e = one({ locations: ['keep', 'tower'], presence: 'random', ...(movement && { movement }) });
      expect(startsOf(e).every((s) => s.schedule.length === 0)).toBe(true);
      expect(applyingRoutine(e)?.traversable ?? []).toEqual([]);
    }
  });

  it('gives each Start of a Moves Between entity an all-day Wander over the listed places, idle one daypart', () => {
    const e = one({ locations: ['keep', 'tower'], presence: 'random', movement: 'between' });
    for (const start of startsOf(e) ?? []) {
      expect(start.schedule).toEqual([{
        id: expect.any(String), time: 'allDay',
        action: { kind: 'wander', places: [{ place: 'keep', weight: 1 }, { place: 'tower', weight: 1 }], idle: MIGRATED_IDLE_MINUTES },
      }]);
    }
    expect(applyingRoutine(e)?.traversable ?? []).toEqual([]);
    expect(e).not.toHaveProperty('locations');
    expect(namedPlacesOf(e)).toEqual(['keep', 'tower']);
  });

  it('gives a Can Follow Unique entity Traversable = Anywhere', () => {
    expect(applyingRoutine(one({ locations: ['keep'], movement: 'follow' }))?.traversable).toBe('anywhere');
  });

  it('gives no kind to the Custom Persona or an entity with no locations, and drops their old fields', () => {
    const persona = one({ locations: ['keep'], customPersona: true, movement: 'follow' });
    const nowhere = one({ presence: 'random' });
    expect([persona.kind, nowhere.kind]).toEqual([undefined, undefined]);
    expect(OLD.filter((key) => key in persona || key in nowhere)).toEqual([]);
  });

  it('keeps a v3.6.2 Persona-Only entity on its list with no kind, and a second pass changes nothing', () => {
    const rows = [
      { id: 'p', name: 'P', persona: true, personaOnly: true, locations: ['keep', 'tower'] },
      { id: 'q', name: 'Q', persona: true, locations: ['keep', 'tower'] },
    ];
    const once = migrateWorld(world(rows));
    const p = once.entities.find((e) => e.id === 'p')!;
    expect(p.locations).toEqual(['keep', 'tower']);
    expect([p.kind, p.routines]).toEqual([undefined, undefined]);
    // A Playable entity with the same list still converts, so the skip is the Persona-Only mark alone.
    expect(once.entities.find((e) => e.id === 'q')!.kind).toBe('unique');
    expect(migrateWorld(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it('keeps Known In and leaves no entity on the old fields', () => {
    const e = one({ locations: ['keep', 'tower'], presence: 'random', movement: 'between', knownIn: ['keep'] });
    expect(e.knownIn).toEqual(['keep']);
    expect(OLD.filter((key) => key in e)).toEqual([]);
  });

  it('changes nothing on a second run', () => {
    const rows = [
      { id: 'a', name: 'A', locations: ['keep', 'tower'] },
      { id: 'b', name: 'B', locations: ['keep'], movement: 'follow' },
      { id: 'c', name: 'C', locations: ['keep', 'tower'], presence: 'random', movement: 'between' },
      { id: 'd', name: 'D', locations: ['gate'], customPersona: true },
    ];
    const once = migrateWorld(world(rows));
    expect(migrateWorld(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it('drops a stale list from an entity with a kind on load, so its places come from the routine alone (Q32)', () => {
    const e = one({
      kind: 'unique', locations: ['gate'],
      starts: [{ id: 's', place: 'keep', weight: 1, schedule: [{ id: 'r', time: 'allDay', action: { kind: 'stay', place: 'tower' } }] }],
    });
    expect(e).not.toHaveProperty('locations');
    expect(namedPlacesOf(e)).toEqual(['keep', 'tower']);
  });
});

describe('migrateWorld — a released entity with several locations and no presence (Q143–Q151)', () => {
  const PLACES = ['keep', 'tower', 'gate', 'mill'];
  const migrate = (entities: Record<string, unknown>[], places = PLACES) => (migrateWorld({
    worldOverview: {}, locations: places.map((id) => ({ id, name: id })), entities,
  }) as unknown as { entities: Entity[] }).entities;
  const byId = (entities: Entity[], id: string) => entities.find((e) => e.id === id)!;
  const wander = (places: string[]) => [{
    id: expect.any(String), time: 'allDay',
    action: { kind: 'wander', places: places.map((place) => ({ place, weight: 1 })), idle: 240 },
  }];
  // Uses pronouns, so the Generic row can apply.
  const narrator = { id: 'n', name: 'N', pronouns: 'she/her', locations: ['keep'] };

  it('makes a person with a home and a workplace one wandering Unique entity starting at the first', () => {
    const e = byId(migrate([narrator, { id: 'smith', name: 'Smith', pronouns: 'he/him', locations: ['mill', 'gate'] }]), 'smith');
    expect(e).toMatchObject({ kind: 'unique', routines: [{ traversable: ['mill', 'gate'] }] });
    expect(e).not.toHaveProperty('locations');
    expect(startsOf(e)).toEqual([{ id: expect.any(String), place: 'mill', weight: 1, schedule: wander(['mill', 'gate']) }]);
  });

  it('makes a persona-marked entity with several locations the same wandering Unique entity', () => {
    const e = byId(migrate([narrator, { id: 'p', name: 'P', persona: true, locations: ['keep', 'tower'] }]), 'p');
    expect(e).toMatchObject({ kind: 'unique', routines: [{ traversable: ['keep', 'tower'] }] });
    expect(startsOf(e)[0].schedule).toEqual(wander(['keep', 'tower']));
  });

  it('makes an enemy with neither field a Generic entity with one rowless Start per place, in a world that uses pronouns', () => {
    const e = byId(migrate([narrator, { id: 'mimic', name: 'Mimic', locations: ['tower', 'gate'], movement: 'between' }]), 'mimic');
    expect(e).toMatchObject({
      kind: 'generic',
      routines: [{ starts: [{ place: 'tower', weight: 1, schedule: [] }, { place: 'gate', weight: 1, schedule: [] }] }],
    });
    expect(applyingRoutine(e)).not.toHaveProperty('traversable');
    expect(e).not.toHaveProperty('locations');
  });

  it('counts a persona mark as the world using the fields', () => {
    const entities = migrate([{ id: 'p', name: 'P', persona: true, locations: ['keep'] }, { id: 'mimic', name: 'Mimic', locations: ['tower', 'gate'] }]);
    expect(byId(entities, 'mimic').kind).toBe('generic');
  });

  it('counts the Custom Persona as the world using the fields', () => {
    const entities = migrate([{ id: 'me', name: 'Me', customPersona: true }, { id: 'mimic', name: 'Mimic', locations: ['tower', 'gate'] }]);
    expect(byId(entities, 'mimic').kind).toBe('generic');
  });

  it('makes every multi-location entity a wandering Unique entity in a world with no pronouns or persona marks', () => {
    const lists: Record<string, string[]> = { mimic: ['tower', 'gate'], blank: ['mill', 'keep'] };
    const entities = migrate([
      { id: 'mimic', name: 'Mimic', locations: lists.mimic },
      { id: 'blank', name: 'Blank', pronouns: '  ', locations: lists.blank },
    ]);
    for (const e of entities) {
      expect(e.kind).toBe('unique');
      expect(startsOf(e)[0].place).toBe(lists[e.id][0]);
      expect(startsOf(e)[0].schedule).toEqual(wander(lists[e.id]));
      expect(applyingRoutine(e)?.traversable).toEqual(lists[e.id]);
    }
  });

  it('makes an entity with "it" pronouns a Generic entity, and keeps "they/them" a person', () => {
    const entities = migrate([
      narrator,
      { id: 'slime', name: 'Slime', pronouns: ' It/Its ', locations: ['tower', 'gate'] },
      { id: 'crew', name: 'Crew', pronouns: 'they/them', locations: ['keep', 'mill'] },
    ]);
    expect(byId(entities, 'slime')).toMatchObject({ kind: 'generic' });
    expect(namedPlacesOf(byId(entities, 'slime'))).toEqual(['tower', 'gate']);
    expect(byId(entities, 'crew')).toMatchObject({ kind: 'unique', routines: [{ traversable: ['keep', 'mill'] }] });
  });

  it('counts "it" pronouns as the world using the fields', () => {
    const entities = migrate([
      { id: 'golem', name: 'Golem', pronouns: 'it/its', locations: ['keep'] },
      { id: 'mimic', name: 'Mimic', locations: ['tower', 'gate'] },
    ]);
    expect(byId(entities, 'mimic').kind).toBe('generic');
  });

  it('gives a wandering Unique entity that Can Follow Traversable = Anywhere (Q55)', () => {
    const e = byId(migrate([{ id: 'e', name: 'E', locations: ['keep', 'tower'], movement: 'follow' }]), 'e');
    expect(e).toMatchObject({ kind: 'unique', routines: [{ traversable: 'anywhere' }] });
    expect(startsOf(e)[0].schedule).toEqual(wander(['keep', 'tower']));
  });

  it('adds no second Wander for Moves Between', () => {
    const e = byId(migrate([{ id: 'e', name: 'E', locations: ['keep', 'tower'], movement: 'between' }]), 'e');
    expect(startsOf(e)).toHaveLength(1);
    expect(startsOf(e)[0].schedule).toEqual(wander(['keep', 'tower']));
    expect(applyingRoutine(e)?.traversable).toEqual(['keep', 'tower']);
  });

  it('makes a companion listed at every location begin Following from the Player\'s Starting Location', () => {
    const e = byId(migrate([narrator, { id: 'pal', name: 'Pal', locations: [...PLACES, 'gone'], movement: 'stays' }]), 'pal');
    expect(e).toMatchObject({ kind: 'unique', routines: [{ traversable: 'anywhere' }] });
    expect(startsOf(e)).toEqual([{ id: expect.any(String), place: PLAYER_START, weight: 1, schedule: [], beginsFollowing: true }]);
    expect(e).not.toHaveProperty('locations');
  });

  it('makes a person at both locations of a two-location world a follower', () => {
    const e = byId(migrate([{ id: 'host', name: 'Host', pronouns: 'they/them', locations: ['keep', 'tower'] }], ['keep', 'tower']), 'host');
    expect(startsOf(e)).toEqual([{ id: expect.any(String), place: PLAYER_START, weight: 1, schedule: [], beginsFollowing: true }]);
  });

  it('makes no follower in a one-location world, even with a stale id beside it', () => {
    const entities = migrate([
      { id: 'host', name: 'Host', locations: ['keep'] },
      { id: 'stale', name: 'Stale', locations: ['keep', 'gone'] },
    ], ['keep']);
    expect(startsOf(byId(entities, 'host'))).toEqual([{ id: expect.any(String), place: 'keep', weight: 1, schedule: [] }]);
    expect(startsOf(byId(entities, 'stale'))[0]).toMatchObject({ place: 'keep' });
    expect(entities.some((e) => startsOf(e).some((s) => s.beginsFollowing))).toBe(false);
  });

  it('gives random presence a Start per place and never a follower, even at every location', () => {
    const e = byId(migrate([narrator, { id: 'r', name: 'R', presence: 'random', locations: PLACES }]), 'r');
    expect(startsOf(e).map((s) => s.place)).toEqual(PLACES);
    expect(startsOf(e).some((s) => s.beginsFollowing)).toBe(false);
  });

  it('changes nothing on a second run, and leaves a world that already has kinds alone', () => {
    const rows = [
      narrator,
      { id: 'smith', name: 'Smith', pronouns: 'he/him', locations: ['mill', 'gate'] },
      { id: 'mimic', name: 'Mimic', locations: ['tower', 'gate'] },
      { id: 'pal', name: 'Pal', locations: PLACES, movement: 'follow' },
    ];
    const once = migrate(rows);
    expect(migrate(JSON.parse(JSON.stringify(once)))).toEqual(once);
    // Without the narrator the world has no pronouns, yet the kinds already stored stay.
    const withoutNarrator = once.filter((e) => e.id !== 'n');
    expect(migrate(JSON.parse(JSON.stringify(withoutNarrator)))).toEqual(withoutNarrator);
  });
});

describe('migrateWorld — connection records (ADR-0002)', () => {
  // A world as 1.x–2.0 stored it: each location naming the places it connected to. Green and Cottage
  // declare each other; Green→Landing is one-sided; "Nowhere" names no location at all.
  const legacyWorld = () => ({
    worldOverview: {},
    locations: [
      { id: 'green', name: 'Green', parentId: 'hamlet', connections: ['Cottage', 'Eelhouse', 'Landing', 'Nowhere'] },
      { id: 'cottage', name: 'Cottage', parentId: 'hamlet', connections: ['green'] }, // matched case-insensitively
      { id: 'eel', name: 'Eelhouse', parentId: 'hamlet' }, // named by the Green, names nobody back
      { id: 'hamlet', name: 'Hamlet' },
      { id: 'landing', name: 'Landing' },
    ],
    entities: [],
  });

  type WithConnections = { locations: (GameLocation & { connections?: string[] })[]; connections?: Connection[] };
  const migrated = (raw: unknown) => migrateWorld(raw) as unknown as WithConnections;
  const record = (world: WithConnections, a: string, b: string) =>
    world.connections!.find((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));

  /**
   * Effective destinations as the pre-migration union rule computed them: authored names resolved
   * case-insensitively, plus children, plus the containing location and its other children. This is the
   * contract the migration has to preserve, written out rather than borrowed from the code that replaced it.
   */
  const legacyDestinations = (id: string, locations: (GameLocation & { connections?: string[] })[]) => {
    const current = locations.find((l) => l.id === id)!;
    const byLowerName = new Map(locations.map((l) => [l.name.toLowerCase(), l]));
    const out = new Set<string>();
    const add = (loc?: GameLocation) => { if (loc && loc.id !== id) out.add(loc.id); };
    for (const name of current.connections ?? []) add(byLowerName.get(name.toLowerCase().trim()));
    for (const child of locations.filter((l) => (l.parentId ?? null) === id)) add(child);
    const parentId = current.parentId ?? null;
    if (parentId !== null) {
      add(locations.find((l) => l.id === parentId));
      for (const sib of locations.filter((l) => l.id !== id && (l.parentId ?? null) === parentId)) add(sib);
    }
    return [...out].sort();
  };

  it('pair-merges reciprocal declarations into one two-way record', () => {
    const out = migrated(legacyWorld());
    const pair = out.connections!.filter((c) =>
      [c.a, c.b].sort().join('|') === ['green', 'cottage'].sort().join('|'));
    expect(pair).toHaveLength(1);
    expect(pair[0]).toMatchObject({ aToB: {}, bToA: {} });
  });

  it('makes an unmatched declaration a one-way record from the declaring end', () => {
    const out = migrated(legacyWorld());
    const link = record(out, 'green', 'landing')!;
    expect(link).toEqual({ id: expect.any(String), a: 'green', b: 'landing', aToB: {} });
  });

  it('drops a name matching no location and strips every list from the locations', () => {
    const out = migrated(legacyWorld());
    // Green↔Cottage, Green↔Eelhouse and Green→Landing; "Nowhere" contributes none.
    expect(out.connections).toHaveLength(3);
    for (const loc of out.locations) expect('connections' in loc).toBe(false);
  });

  it('records a one-sided declaration between tree-adjacent locations two-way, so neither end loses a trip', () => {
    // Green names its sibling the Cottage; the Cottage names nobody. The record replaces their implicit
    // link, so recording it one-way would strand the Cottage — it could no longer walk back to the Green.
    const out = migrated({
      worldOverview: {},
      locations: [
        { id: 'green', name: 'Green', parentId: 'hamlet', connections: ['Cottage'] },
        { id: 'cottage', name: 'Cottage', parentId: 'hamlet' },
        { id: 'hamlet', name: 'Hamlet' },
      ],
      entities: [],
    });
    expect(out.connections![0]).toMatchObject({ aToB: {}, bToA: {} });
    expect([...effectiveDestinations('cottage', out.locations, out.connections!).keys()].sort())
      .toEqual(['green', 'hamlet']);
  });

  it('equivalence: every location reaches exactly where it reached before the migration', () => {
    const before = legacyWorld();
    const expected = Object.fromEntries(
      before.locations.map((l) => [l.id, legacyDestinations(l.id, before.locations)]),
    );
    const after = migrated(legacyWorld());
    for (const loc of after.locations) {
      expect([...effectiveDestinations(loc.id, after.locations, after.connections ?? []).keys()].sort())
        .toEqual(expected[loc.id]);
    }
  });

  it('migrating twice is identical to migrating once', () => {
    const once = migrateWorld(legacyWorld());
    const twice = migrateWorld(structuredClone(once));
    expect(twice).toEqual(once);
  });

  it('runs on a world already stamped at APP_VERSION (shipped 2.x worlds predate the records)', () => {
    const out = migrated({ ...legacyWorld(), version: APP_VERSION });
    expect(out.connections).toHaveLength(3);
  });

  it('leaves a world with no name lists without a connections array of its own making', () => {
    const out = migrated({
      worldOverview: {},
      locations: [{ id: 'green', name: 'Green' }],
      entities: [],
    });
    expect(out.connections).toBeUndefined();
  });

  it('keeps records an author already authored, appending the migrated ones', () => {
    const authored: Connection = { id: 'existing', a: 'hamlet', b: 'landing', aToB: {}, bToA: {} };
    const out = migrated({ ...legacyWorld(), connections: [authored] });
    expect(out.connections![0]).toEqual(authored);
    expect(out.connections).toHaveLength(4);
  });

  it('ignores a location naming itself, which reached nowhere new', () => {
    const out = migrated({
      worldOverview: {},
      locations: [{ id: 'green', name: 'Green', connections: ['Green'] }],
      entities: [],
    });
    expect(out.connections).toBeUndefined();
  });
});

describe('migrateWorld — Connection legs', () => {
  const locations = [{ id: 'quay', name: 'Quay' }, { id: 'tower', name: 'Tower' }];
  const connectionsOf = (connections: unknown[], version?: string) =>
    (migrateWorld({ worldOverview: {}, locations, entities: [], connections, version }) as unknown as {
      connections: Connection[];
    }).connections;

  it('puts a two-way hint on both legs, so the pair plays as before', () => {
    const [record] = connectionsOf([{ id: 'c1', from: 'quay', to: 'tower', twoWay: true, aiHint: 'up the steps' }]);
    expect(record).toEqual({
      id: 'c1', a: 'quay', b: 'tower', aToB: { hint: 'up the steps' }, bToA: { hint: 'up the steps' },
    });
    expect(navigableDestinationEntries(locations[1], locations, [record])[0].hint).toBe('up the steps');
  });

  it('gives a one-way record one leg, from its old start', () => {
    const [record] = connectionsOf([{ id: 'c1', from: 'tower', to: 'quay', twoWay: false, aiHint: 'down the chute' }]);
    expect(record).toEqual({ id: 'c1', a: 'tower', b: 'quay', aToB: { hint: 'down the chute' } });
  });

  it('stores a blank old hint as no hint', () => {
    const [record] = connectionsOf([{ id: 'c1', from: 'quay', to: 'tower', twoWay: true, aiHint: '  ' }]);
    expect(record).toEqual({ id: 'c1', a: 'quay', b: 'tower', aToB: {}, bToA: {} });
  });

  it('passes a new-shape record through unchanged', () => {
    const current: Connection = { id: 'c1', a: 'quay', b: 'tower', bToA: { hint: 'down' } };
    expect(connectionsOf([current])).toEqual([current]);
  });

  it('normalizes a new-shape record: a blank hint becomes no hint, a malformed leg or end is dropped', () => {
    expect(connectionsOf([
      { id: 'c1', a: 'quay', b: 'tower', aToB: { hint: '  ' }, bToA: 'yes' },
      { id: 'c2', a: 'quay', aToB: {} },
    ])).toEqual([{ id: 'c1', a: 'quay', b: 'tower', aToB: {} }]);
  });

  it('drops a record with no legs', () => {
    expect(connectionsOf([{ id: 'c1', a: 'quay', b: 'tower' }, { id: 'c2', a: 'tower', b: 'quay', aToB: {} }]))
      .toEqual([{ id: 'c2', a: 'tower', b: 'quay', aToB: {} }]);
  });

  it('runs on a world already stamped at APP_VERSION (shipped worlds carry the old shape)', () => {
    const [record] = connectionsOf([{ id: 'c1', from: 'quay', to: 'tower', twoWay: false }], APP_VERSION);
    expect(record).toEqual({ id: 'c1', a: 'quay', b: 'tower', aToB: {} });
  });

  it('migrating twice is identical to migrating once', () => {
    const raw = {
      worldOverview: {}, locations, entities: [],
      connections: [{ id: 'c1', from: 'quay', to: 'tower', twoWay: true, aiHint: 'up' }],
    };
    const once = migrateWorld(raw);
    expect(migrateWorld(structuredClone(once))).toEqual(once);
  });
});

describe('migrateWorld', () => {
  const vrmUrl = 'data:application/octet-stream;base64,Z2xURgIAAAD45iEB';

  it('moves a v1.2 root customPlayerVRM string into the Avatar store and stamps the version', () => {
    const legacy = { worldOverview: { name: 'W' }, customPlayerVRM: vrmUrl, stats: [] };
    const out = migrateWorld(legacy) as unknown as MigratedWorld;
    expect(out.version).toBe(APP_VERSION);
    expect(out.customPlayerVRM).toBeUndefined(); // stray root key removed
    expect(out.worldOverview.customPlayerVRM).toBeUndefined();
    expect(out.worldOverview.vrmStore?.[LEGACY_VRM_ID]?.file).toEqual({ data: vrmUrl, type: 'model/vrm' });
  });

  it('treats an unversioned world without a VRM as legacy and stamps it (no Avatar)', () => {
    const out = migrateWorld({ worldOverview: { name: 'W' } }) as unknown as MigratedWorld;
    expect(out.version).toBe(APP_VERSION);
    expect(out.worldOverview.vrmStore).toBeUndefined();
    expect(out.worldOverview.legacyVrmFallback).toBeUndefined();
  });

  it('passes through a world already at the current version (books preserved)', () => {
    const current = {
      version: APP_VERSION,
      worldOverview: { name: 'W', vrmStore: { a: { name: 'Wren', file: { data: vrmUrl, type: 'model/vrm' } } }, mediaList: {} },
      dictionaries: [{ id: 'b1', name: 'Default', enabled: true, entries: [] }],
    };
    expect(migrateWorld(current)).toEqual(current);
  });

  it('is idempotent', () => {
    const legacy = { worldOverview: { name: 'W' }, customPlayerVRM: vrmUrl };
    const once = migrateWorld(legacy);
    expect(migrateWorld(once)).toEqual(once);
  });

  describe('stat code lookups', () => {
    const stats = [
      { id: 's1', name: 'Health', code: "const self = stats.find(s => s.id === currentStatId);\nreturn stats.find(s => s.name === 'Power').value + self.value;" },
      { id: 's2', name: 'Power', code: 'const me = stats.find(s => s.id === currentStatId);\nreturn me.value;' },
      { id: 's3', name: 'Plain' },
    ];
    const codeOf = (world: unknown) => (world as World).stats.map((s) => codeAt(s));

    it('rewrites every stat’s code in a world from an earlier version', () => {
      expect(codeOf(migrateWorld({ version: '2.14.0', worldOverview: { name: 'W' }, stats }))).toEqual([
        "return stats['Power'].value + self.value;",
        'const me = self;\nreturn me.value;',
        undefined,
      ]);
    });

    it('rewrites an unversioned world', () => {
      expect(codeOf(migrateWorld({ worldOverview: { name: 'W' }, stats }))[1]).toBe('const me = self;\nreturn me.value;');
    });

    // A world saved by v3.1.2 carries APP_VERSION 3.1.2 and may still hold the retired routes.
    it('rewrites a world already at APP_VERSION', () => {
      expect(codeOf(migrateWorld({ version: APP_VERSION, worldOverview: { name: 'W' }, stats }))).toEqual([
        "return stats['Power'].value + self.value;",
        'const me = self;\nreturn me.value;',
        undefined,
      ]);
    });

    it('is idempotent', () => {
      const once = migrateWorld({ version: '2.14.0', worldOverview: { name: 'W' }, stats });
      expect(migrateWorld({ ...once, version: '2.14.0' })).toEqual(once);
    });
  });

  describe('stat code routes', () => {
    const ph = (id: string, name: string, over: Partial<Placeholder> = {}) => ({ id, name, values: [], ...over });
    // The world holds Mood, and Hair › Shade; Molly owns Eyes; the Weather book owns Sky.
    const world = {
      version: APP_VERSION,
      worldOverview: { name: 'W' },
      placeholders: [
        ph('mood', 'Mood'),
        ph('hair', 'Hair', { values: [{ id: 'v1', text: '{{ph:shade:world:p-shade}}' }] }),
        ph('shade', 'Shade', { ownerId: 'hair' }),
      ],
      entities: [{ id: 'molly', name: 'Molly', placeholders: [ph('eyes', 'Eyes')] }],
      dictionaries: [{ id: 'weather', name: 'Weather', enabled: true, entries: [], placeholders: [ph('sky', 'Sky')] }],
      stats: [{
        id: 's1', name: 'Mood Meter',
        beforeCode: "placeholders.Molly.Eyes.pin('green'); placeholders.Shade.pin('ash');",
        code: 'return placeholders.Weather.Sky.text.length + deltaHours + startDay + (currentStatId ? 1 : 0)'
          + " + (placeholders.Eyes.value === 'green' ? 1 : 0);",
      }],
    };
    const scriptsOf = (out: unknown) => (out as World).stats[0].scripts;

    it('rewrites every retired route in both boxes', () => {
      expect(scriptsOf(migrateWorld(world))).toEqual([
        { id: 's1:before', timing: 'before', code: "entities.Molly.placeholders.Eyes.pin('green'); placeholders.Hair.Shade.pin('ash');" },
        {
          id: 's1:after', timing: 'after',
          code: 'return dictionaries.Weather.placeholders.Sky.text.length + clock.deltaHours + clock.previous.day'
            + " + (self.id ? 1 : 0) + (entities.Molly.placeholders.Eyes.value === 'green' ? 1 : 0);",
        },
      ]);
    });

    it('is idempotent', () => {
      const once = migrateWorld(world);
      expect(migrateWorld(once)).toEqual(once);
    });

    it('keeps a stat whose code needs nothing as the same object', () => {
      const plain = { id: 's2', name: 'Plain', scripts: [{ id: 's2:after', timing: 'after', code: 'return clock.day;' }] };
      const out = migrateWorld({ ...world, stats: [plain] }) as unknown as { stats: unknown[] };
      expect(out.stats[0]).toBe(plain);
    });
  });

  it('retypes an upstream `list` stat as a number seeded at its floor', () => {
    const legacy = {
      worldOverview: { name: 'W' },
      stats: [
        { name: 'Pack', type: 'list', min: 2, max: 10, value: [{ id: 'i1', name: 'Rope', description: '', number: 1 }] },
        { name: 'Health', type: 'number', min: 0, max: 100, value: 80 },
      ],
    };
    const out = migrateWorld(legacy) as unknown as { stats: { type: string; value: number }[] };
    expect(out.stats[0]).toMatchObject({ type: 'number', value: 2 });
    expect(out.stats[1]).toMatchObject({ type: 'number', value: 80 }); // numeric stats untouched
  });

  it('auto-binds legacy body stats (Stomach/Fatness/Breastsize) to their morphs', () => {
    const legacy = {
      worldOverview: { name: 'W' },
      stats: [
        { name: 'Stomach' },
        { name: 'Fatness' },
        { name: 'Breastsize' },
        { name: 'Health' },
      ],
    };
    const out = migrateWorld(legacy) as unknown as MigratedWorld;
    expect(out.stats?.map((s) => s.morphBindings)).toEqual([[{ name: 'Belly' }], [{ name: 'Fat' }], [{ name: 'Breasts' }], undefined]);
  });

  it('keeps the bindings a body stat already carries, in the object form', () => {
    const legacy = {
      worldOverview: { name: 'W' },
      stats: [{ name: 'Stomach', morphBindings: ['B_Pear'] }],
    };
    const out = migrateWorld(legacy) as unknown as MigratedWorld;
    expect(out.stats?.[0].morphBindings).toEqual([{ name: 'B_Pear' }]);
  });

  it('renames legacy description keys on entities and locations', () => {
    const out = migrateWorld({
      worldOverview: { name: 'W' },
      entities: [{ inGameDescription: 'p', detailedDescription: 'a' }],
      locations: [{ inGameDescription: 'lp', detailedDescription: 'la' }],
    }) as unknown as MigratedWorld;
    expect(out.entities?.[0]).toEqual({ playerDescription: 'p', aiDescription: 'a' });
    expect(out.locations?.[0]).toEqual({ playerDescription: 'lp', aiDescription: 'la' });
  });

  it("copies a trait's legacy description to both player and AI keys", () => {
    const out = migrateWorld({
      worldOverview: { name: 'W' },
      traits: [{ id: 't', name: 'Brave', description: 'Fearless.', modifiers: [] }],
    }) as unknown as {
      traits?: { playerDescription?: string; aiDescription?: string; description?: string }[];
    };
    // v1.2's single description was read by both player and AI, so both keys inherit it.
    expect(out.traits?.[0]).toMatchObject({ playerDescription: 'Fearless.', aiDescription: 'Fearless.' });
    expect(out.traits?.[0].description).toBeUndefined();
  });

  it('prefers an existing new key and drops the legacy one', () => {
    const out = migrateWorld({
      worldOverview: { name: 'W' },
      entities: [{ inGameDescription: 'old', playerDescription: 'new' }],
    }) as unknown as MigratedWorld;
    expect(out.entities?.[0]).toEqual({ playerDescription: 'new' });
  });

  it('folds a legacy flat dictionary into one "Default" book, positions preserved', () => {
    const out = migrateWorld({
      worldOverview: { name: 'W' },
      dictionary: [
        { id: 'a', name: 'x', key: 'x', value: 'v', position: 'before' },
        { id: 'b', name: 'y', key: 'y', value: 'w' },
      ],
    }) as unknown as MigratedWorld;
    expect(out.dictionary).toBeUndefined();
    expect(out.dictionaries).toHaveLength(1);
    expect(out.dictionaries?.[0]).toMatchObject({ name: 'Default', enabled: true });
    expect(out.dictionaries?.[0].entries.map((e) => e.id)).toEqual(['a', 'b']);
    expect(out.dictionaries?.[0].entries[0].position).toBe('before');
  });

  it('seeds one empty "Default" book when there is no dictionary at all', () => {
    const out = migrateWorld({ worldOverview: { name: 'W' } }) as unknown as MigratedWorld;
    expect(out.dictionaries).toHaveLength(1);
    expect(out.dictionaries?.[0]).toMatchObject({ name: 'Default', enabled: true });
    expect(out.dictionaries?.[0].entries).toEqual([]);
  });

  it('leaves an already-books world untouched and drops a stray flat dictionary', () => {
    const out = migrateWorld({
      version: APP_VERSION,
      worldOverview: { name: 'W' },
      dictionaries: [{ id: 'b1', name: 'Lore', enabled: true, entries: [] }],
      dictionary: [{ id: 'z', name: 'z', key: 'z', value: 'zz' }],
    }) as unknown as MigratedWorld;
    expect(out.dictionary).toBeUndefined();
    expect(out.dictionaries).toEqual([{ id: 'b1', name: 'Lore', enabled: true, entries: [] }]);
  });
});

describe('migrateWorld — pre-rebuild start flag', () => {
  type StartLoc = { id: string; isStarting?: boolean; isStartLocation?: unknown };
  const withLocations = (locations: unknown[], version?: string) =>
    migrateWorld({ ...(version ? { version } : {}), worldOverview: {}, locations }) as unknown as {
      locations: StartLoc[];
    };

  it('promotes every truthy legacy flag to a start candidate and drops the field', () => {
    const out = withLocations([
      { id: 'harbor', isStartLocation: true },
      { id: 'fen', isStartLocation: true },
      { id: 'ridge' },
    ]);
    expect(out.locations.map((l) => l.isStarting)).toEqual([true, true, undefined]);
    expect(out.locations.some((l) => 'isStartLocation' in l)).toBe(false);
  });

  it('drops a falsy legacy flag without making it a candidate', () => {
    const out = withLocations([{ id: 'harbor', isStartLocation: false }, { id: 'fen', isStartLocation: true }]);
    expect(out.locations.map((l) => l.isStarting)).toEqual([undefined, true]);
    expect(out.locations.some((l) => 'isStartLocation' in l)).toBe(false);
  });

  it('keeps the live flag authoritative: leftovers are deleted, not promoted', () => {
    const out = withLocations([
      { id: 'harbor', isStartLocation: true },
      { id: 'fen', isStarting: true },
    ]);
    expect(out.locations.map((l) => l.isStarting)).toEqual([undefined, true]);
    expect(out.locations.some((l) => 'isStartLocation' in l)).toBe(false);
  });

  it('is idempotent — a second run leaves the promoted flags as the first did', () => {
    const once = withLocations([{ id: 'harbor', isStartLocation: true }, { id: 'fen', isStartLocation: true }]);
    const twice = migrateWorld(once) as unknown as { locations: StartLoc[] };
    expect(twice.locations.map((l) => l.isStarting)).toEqual([true, true]);
  });

  it('runs on a world already stamped at APP_VERSION (nothing stripped the flag before now)', () => {
    const out = withLocations([{ id: 'harbor', isStartLocation: true }], APP_VERSION);
    expect(out.locations[0].isStarting).toBe(true);
    expect('isStartLocation' in out.locations[0]).toBe(false);
  });

  it('leaves a world that never carried the flag untouched', () => {
    const locations = [{ id: 'harbor', isStarting: true }, { id: 'fen' }];
    expect(withLocations(locations).locations).toStrictEqual(locations);
  });

  it('survives malformed locations', () => {
    const out = withLocations([null, { id: 'harbor', isStartLocation: true }]);
    expect(out.locations[0]).toBeNull();
    expect(out.locations[1].isStarting).toBe(true);
    expect(() => migrateWorld({ worldOverview: {}, locations: 'nope' })).not.toThrow();
  });
});

describe('migrateWorld — single opening cue to the openings list', () => {
  const CUE = 'I wake in the reed-beds with the tide already climbing.';
  const overviewOf = (worldOverview: Record<string, unknown>, version?: string) =>
    migrateWorld({ ...(version ? { version } : {}), worldOverview }).worldOverview as unknown as Record<string, unknown>;

  it('moves the cue into the list as one Opening Action and removes the old fields', () => {
    const ov = overviewOf({ openingCue: CUE, openingCueEnabled: true }, APP_VERSION);
    expect(ov.openings).toEqual([{ id: expect.any(String), text: CUE, kind: 'action' }]);
    expect(ov.openingsEnabled).toBeUndefined();
    expect('openingCue' in ov).toBe(false);
    expect('openingCueEnabled' in ov).toBe(false);
  });

  it('treats a cue with no switch as on', () => {
    const ov = overviewOf({ openingCue: CUE });
    expect(ov.openings).toHaveLength(1);
    expect(ov.openingsEnabled).toBeUndefined();
  });

  it('keeps a switched-off cue as a row and carries no switch', () => {
    const ov = overviewOf({ openingCue: CUE, openingCueEnabled: false });
    expect(ov.openings).toEqual([{ id: expect.any(String), text: CUE, kind: 'action' }]);
    expect('openingsEnabled' in ov).toBe(false);
    expect('openingCueEnabled' in ov).toBe(false);
  });

  it('adds no row for a blank cue, which opened on the default before', () => {
    const ov = overviewOf({ openingCue: '  ', openingCueEnabled: true });
    expect(ov.openings).toBeUndefined();
    expect('openingCue' in ov).toBe(false);
  });

  it('drops a switched-off blank cue without a trace', () => {
    const ov = overviewOf({ openingCue: '', openingCueEnabled: false });
    expect(ov.openings).toBeUndefined();
    expect('openingsEnabled' in ov).toBe(false);
  });

  it('strips a stored openingsEnabled flag, keeping the rows, and a second run changes nothing', () => {
    const openings = [{ id: 'a', text: CUE, kind: 'action' }];
    const once = migrateWorld({ worldOverview: { openings, openingsEnabled: false } });
    const ov = once.worldOverview as unknown as Record<string, unknown>;
    expect('openingsEnabled' in ov).toBe(false);
    expect(ov.openings).toStrictEqual(openings);
    expect(migrateWorld(structuredClone(once)).worldOverview).toEqual(once.worldOverview);
  });

  it('is idempotent — a second run changes nothing', () => {
    const once = migrateWorld({ worldOverview: { openingCue: CUE, openingCueEnabled: false } });
    const twice = migrateWorld(structuredClone(once));
    expect(twice.worldOverview).toEqual(once.worldOverview);
  });

  it('leaves a world already on the list untouched', () => {
    const openings = [{ id: 'a', text: CUE, kind: 'action' }];
    const ov = overviewOf({ openings, openingWeights: { a: 2 } });
    expect(ov.openings).toStrictEqual(openings);
    expect(ov.openingWeights).toEqual({ a: 2 });
  });
});

describe('migrateWorld — dictionary keyword arrays', () => {
  type KeyedWorld = {
    dictionaries?: { entries: { key: string[]; secondaryKeys?: string[] }[] }[];
  };
  const withEntries = (entries: unknown[], version?: string) =>
    migrateWorld({
      ...(version ? { version } : {}),
      dictionaries: [{ id: 'b1', name: 'Lore', enabled: true, entries }],
    }) as unknown as KeyedWorld;

  it('splits legacy comma-joined keys into arrays', () => {
    const out = withEntries([{ id: 'a', name: 'a', key: 'dragon, wyrm ,, drake', value: 'v' }]);
    expect(out.dictionaries?.[0].entries[0].key).toEqual(['dragon', 'wyrm', 'drake']);
  });

  it('splits legacy secondaryKeys and drops the field when it is empty', () => {
    const [withSec, empty] = withEntries([
      { id: 'a', name: 'a', key: 'a', value: 'v', secondaryKeys: 'ruin,vault' },
      { id: 'b', name: 'b', key: 'b', value: 'v', secondaryKeys: '' },
    ]).dictionaries![0].entries;
    expect(withSec.secondaryKeys).toEqual(['ruin', 'vault']);
    expect('secondaryKeys' in empty).toBe(false);
  });

  it('leaves already-migrated entries untouched (idempotent, commas preserved)', () => {
    const entries = [{ id: 'a', name: 'a', key: ['\\d{2,3}', 'Elizabeth, Queen'], value: 'v' }];
    const once = withEntries(entries);
    const twice = migrateWorld(once) as unknown as KeyedWorld;
    expect(twice.dictionaries?.[0].entries[0].key).toEqual(['\\d{2,3}', 'Elizabeth, Queen']);
  });

  it('runs on a world already stamped at APP_VERSION (shipped 2.x worlds predate the change)', () => {
    const out = withEntries([{ id: 'a', name: 'a', key: 'dragon,wyrm', value: 'v' }], APP_VERSION);
    expect(out.dictionaries?.[0].entries[0].key).toEqual(['dragon', 'wyrm']);
  });

  it('defaults a missing key to []', () => {
    expect(withEntries([{ id: 'a', name: 'a', value: 'v' }]).dictionaries?.[0].entries[0].key).toEqual([]);
  });
});

describe('migrateWorld — placeholder value records', () => {
  const withPlaceholders = (placeholders: unknown[], version?: string) =>
    migrateWorld({ ...(version ? { version } : {}), placeholders }) as unknown as { placeholders?: Placeholder[] };
  const first = (placeholders: unknown[], version?: string) => withPlaceholders(placeholders, version).placeholders![0];

  it('gives every legacy string value a record with a stable id', () => {
    const out = first([{ id: 'p1', name: 'Hair', values: ['Red', 'Blue'] }]);
    expect(out.values.map((v) => v.text)).toEqual(['Red', 'Blue']);
    expect(out.values.map((v) => v.id)).toEqual([expect.any(String), expect.any(String)]);
    expect(out.values[0].id).not.toBe(out.values[1].id);
  });

  it('rekeys the weight map from value text to the id that text was minted under', () => {
    const out = first([{ id: 'p1', name: 'Hair', values: ['Red', 'Blue'], weights: { Red: 3 } }]);
    expect(out.weights).toEqual({ [out.values[0].id]: 3 });
    expect(placeholderWeight(out, out.values[0])).toBe(3);
    expect(placeholderWeight(out, out.values[1])).toBe(1);
  });

  it('drops a weight naming no value — its key space is gone, so nothing could read it again', () => {
    const out = first([{ id: 'p1', name: 'Hair', values: ['Red'], weights: { Red: 2, grog: 5 } }]);
    expect(Object.keys(out.weights ?? {})).toEqual([out.values[0].id]);
  });

  it('removes an emptied weight map rather than storing one that weighs nothing', () => {
    const out = first([{ id: 'p1', name: 'Hair', values: ['Red'], weights: { grog: 5 } }]);
    expect('weights' in out).toBe(false);
  });

  it('leaves an already-converted map alone, dead keys included — that is the Bench’s finding to make', () => {
    // Stripping it here would quietly repair the exact condition `placeholder-weight-unknown-value` reports,
    // so the rule could never fire on a stored world and its Fix could never run.
    const values = [{ id: 'v-red', text: 'Red' }];
    const out = first([{ id: 'p1', name: 'Hair', values, weights: { 'v-red': 2, 'v-gone': 5 } }]);
    expect(out.weights).toEqual({ 'v-red': 2, 'v-gone': 5 });
  });

  it('is idempotent — a second run keeps every id and every weight', () => {
    const once = withPlaceholders([{ id: 'p1', name: 'Hair', values: ['Red', 'Blue'], weights: { Red: 3 } }]);
    const twice = migrateWorld(once) as unknown as { placeholders?: Placeholder[] };
    expect(twice.placeholders).toEqual(once.placeholders);
  });

  it('converts only the strings in a half-converted list, keeping the records already there', () => {
    // Hand-edited world JSON is the only way to reach this, and re-minting the record would orphan its
    // weight. Detected by element type, one value at a time.
    const kept = { id: 'v-kept', text: 'Red' };
    const out = first([{ id: 'p1', name: 'Hair', values: [kept, 'Blue'], weights: { 'v-kept': 3 } }]);
    expect(out.values[0]).toEqual(kept);
    expect(out.values[1].text).toBe('Blue');
    expect(out.weights).toEqual({ 'v-kept': 3 });
  });

  it('runs on a world already stamped at APP_VERSION (shipped 2.x worlds predate the records)', () => {
    expect(first([{ id: 'p1', name: 'Hair', values: ['Red'] }], APP_VERSION).values[0].text).toBe('Red');
  });

  it('leaves a world with no placeholders alone', () => {
    expect('placeholders' in migrateWorld({ version: APP_VERSION })).toBe(false);
  });
});

describe('migrateCarriedPlaceholders', () => {
  it('converts the defs an entity card or a dictionary file carries, which never see migrateWorld', () => {
    const [out] = migrateCarriedPlaceholders([{ id: 'p1', name: 'Hair', values: ['Red'], weights: { Red: 4 } }]);
    expect(out.values[0].text).toBe('Red');
    expect(out.weights).toEqual({ [out.values[0].id]: 4 });
  });

  it('reads anything that is not a list as no defs at all', () => {
    expect(migrateCarriedPlaceholders(undefined)).toEqual([]);
    expect(migrateCarriedPlaceholders('nonsense')).toEqual([]);
  });
});

describe('migrateSave — dictionary keyword arrays', () => {
  // A save carries its own copy of the playthrough's books; they need the same migration as the world's.
  const saveWith = (entries: unknown[], version: string | number = APP_VERSION) =>
    migrateSave({
      version,
      currentState: {},
      stateHistory: [],
      dictionaries: [{ id: 'b1', name: 'Lore', enabled: true, entries }],
    } as unknown as SaveObject) as unknown as { dictionaries?: { entries: { key: string[]; secondaryKeys?: string[] }[] }[] };

  it('splits legacy comma-joined keys in a save-carried book', () => {
    const out = saveWith([{ id: 'a', name: 'a', key: 'dragon, wyrm', value: 'v', secondaryKeys: 'ruin,vault' }]);
    expect(out.dictionaries?.[0].entries[0].key).toEqual(['dragon', 'wyrm']);
    expect(out.dictionaries?.[0].entries[0].secondaryKeys).toEqual(['ruin', 'vault']);
  });

  it('runs on a save already stamped at APP_VERSION', () => {
    expect(saveWith([{ id: 'a', name: 'a', key: 'dragon', value: 'v' }], APP_VERSION)
      .dictionaries?.[0].entries[0].key).toEqual(['dragon']);
  });

  it('leaves a save without dictionaries alone', () => {
    const out = migrateSave({ version: APP_VERSION, currentState: {}, stateHistory: [] } as unknown as SaveObject);
    expect('dictionaries' in out).toBe(false);
  });
});

describe('stat bindings in the object form', () => {
  const linkWorld = () => ({
    version: APP_VERSION,
    worldOverview: { name: 'W' },
    statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    stats: [
      { id: 'hunger', name: 'Hunger', morphBindings: ['Thickness'] },
      { id: 'mass', name: 'Mass', groupId: 'bp', morphBindings: ['Belly', { name: 'Fat', by: -1 }] },
    ],
    entities: [{
      id: 'golem', name: 'Golem', locations: [],
      stats: [{ id: 'cracks', name: 'Cracks', morphBindings: ['Cracks'] }],
      statLinks: [{
        id: 'l1', originalId: 'mass', kind: 'stat', originalName: 'Mass', groupId: null,
        overrides: { mass: { morphBindings: { value: ['Bust'], blueprint: ['Belly'] } } },
      }],
    }],
  });
  type Bound = { morphBindings?: unknown };
  type LinkedWorld = {
    stats: Bound[];
    entities: { stats: Bound[]; statLinks: { overrides: Record<string, { morphBindings: { value: unknown; blueprint: unknown } }> }[] }[];
  };

  it('turns bare names into objects on a current-version world: world stats, entity stats and stat links', () => {
    const out = migrateWorld(linkWorld()) as unknown as LinkedWorld;
    expect(out.stats.map((s) => s.morphBindings)).toEqual([[{ name: 'Thickness' }], [{ name: 'Belly' }, { name: 'Fat', by: -1 }]]);
    expect(out.entities[0].stats[0].morphBindings).toEqual([{ name: 'Cracks' }]);
    expect(out.entities[0].statLinks[0].overrides.mass.morphBindings).toEqual({ value: [{ name: 'Bust' }], blueprint: [{ name: 'Belly' }] });
  });

  it('changes nothing on a second run', () => {
    const once = migrateWorld(linkWorld());
    expect(migrateWorld(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it('turns a library record\'s bare names into objects, and keeps it on a second run', () => {
    const record = linkWorld().entities[0];
    const once = migrateEntityMorphBindings(record) as unknown as LinkedWorld['entities'][number];
    expect(once.stats[0].morphBindings).toEqual([{ name: 'Cracks' }]);
    expect(once.statLinks[0].overrides.mass.morphBindings.value).toEqual([{ name: 'Bust' }]);
    expect(migrateEntityMorphBindings(once)).toBe(once);
  });

  it("turns a save's stat copies into objects, global and each entity's, and keeps them on a second run", () => {
    const snapshot = {
      globalStats: [{ id: 'hunger', value: 5, morphBindings: ['Thickness'] }],
      entityStats: { golem: [{ id: 'cracks', value: 2, morphBindings: ['Cracks'] }] },
    };
    const save = { version: APP_VERSION, currentState: snapshot, stateHistory: [snapshot], messageHistory: [] } as unknown as SaveObject;
    const once = migrateSave(save);
    for (const state of [once.currentState, once.stateHistory[0]]) {
      expect(state.globalStats[0].morphBindings).toEqual([{ name: 'Thickness' }]);
      expect(state.entityStats?.golem[0].morphBindings).toEqual([{ name: 'Cracks' }]);
    }
    expect(migrateSave(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });
});

describe('isSaveEnvelope', () => {
  it('recognizes the flat envelope (legacy v2 or current)', () => {
    expect(isSaveEnvelope({ currentState: {}, stateHistory: [], version: 2 })).toBe(true);
    expect(isSaveEnvelope({ currentState: {}, stateHistory: [], version: APP_VERSION })).toBe(true);
  });

  it('rejects deep-nested legacy and non-objects', () => {
    expect(isSaveEnvelope({ gameStates: [] })).toBe(false);
    expect(isSaveEnvelope(null)).toBe(false);
    expect(isSaveEnvelope('x')).toBe(false);
  });
});

describe('migrateWorld — player setting to persona rules', () => {
  const playable = { id: 'w', name: 'Maren', persona: true };
  const overviewOf = (playerSetting: string, entities: unknown[] = []) =>
    migrateWorld({ version: APP_VERSION, worldOverview: { name: 'W', playerSetting }, entities }).worldOverview as unknown as Record<string, unknown>;

  it('drops Open, which is the absent value', () => {
    const ov = overviewOf('open');
    expect('playerSetting' in ov).toBe(false);
    expect(ov.allowedPersonas).toBeUndefined();
    expect(ov.startPersona).toBeUndefined();
  });

  it('turns Fixed into a start on None', () => {
    const ov = overviewOf('fixed', [playable]);
    expect('playerSetting' in ov).toBe(false);
    expect(ov.allowedPersonas).toBeUndefined();
    expect(ov.startPersona).toEqual({ source: 'none' });
  });

  it('turns Cast into a start on the first persona', () => {
    const ov = overviewOf('cast', [playable]);
    expect('allowedPersonas' in ov).toBe(false);
    expect(ov.startPersona).toEqual({ source: 'world', entityId: 'w' });
  });

  it('keeps a Cast world with no playable entity starting on None, as Cast did', () => {
    const ov = overviewOf('cast');
    expect('allowedPersonas' in ov).toBe(false);
    expect(ov.startPersona).toEqual({ source: 'none' });
  });

  it('is idempotent', () => {
    const once = migrateWorld({ version: APP_VERSION, worldOverview: { playerSetting: 'cast' }, entities: [playable] });
    expect(migrateWorld(JSON.parse(JSON.stringify(once))).worldOverview).toEqual(once.worldOverview);
  });
});

describe('migrateWorld — Allowed Personas dropped', () => {
  const maren = { id: 'm', name: 'Maren', persona: true };
  const tobin = { id: 't', name: 'Tobin', persona: true };
  const custom = { id: 'c', name: 'Wanderer', customPersona: true };
  const overviewOf = (overview: Record<string, unknown>, entities: unknown[] = [maren, tobin]) =>
    migrateWorld({ version: APP_VERSION, worldOverview: { name: 'W', ...overview }, entities }).worldOverview as unknown as Record<string, unknown>;

  it('drops Any and leaves the start alone', () => {
    const ov = overviewOf({ allowedPersonas: 'any', startPersona: { source: 'none' } });
    expect('allowedPersonas' in ov).toBe(false);
    expect(ov.startPersona).toEqual({ source: 'none' });
  });

  it('turns World Only with no start into a start on the first persona, as it started', () => {
    const ov = overviewOf({ allowedPersonas: 'world' });
    expect('allowedPersonas' in ov).toBe(false);
    expect(ov.startPersona).toEqual({ source: 'world', entityId: 'm' });
  });

  it('keeps a World Only start the world offered', () => {
    expect(overviewOf({ allowedPersonas: 'world', startPersona: { source: 'world', entityId: 't' } }).startPersona)
      .toEqual({ source: 'world', entityId: 't' });
    expect(overviewOf({ allowedPersonas: 'world', startPersona: { source: 'none' } }, [maren, custom]).startPersona)
      .toEqual({ source: 'none' });
  });

  it('moves a World Only start it did not offer to the first persona', () => {
    expect(overviewOf({ allowedPersonas: 'world', startPersona: { source: 'none' } }).startPersona)
      .toEqual({ source: 'world', entityId: 'm' });
    expect(overviewOf({ allowedPersonas: 'world', startPersona: { source: 'world', entityId: 'gone' } }).startPersona)
      .toEqual({ source: 'world', entityId: 'm' });
  });

  it('leaves World Only with no persona on the start it had, as it worked like Any', () => {
    expect(overviewOf({ allowedPersonas: 'world' }, []).startPersona).toBeUndefined();
    expect(overviewOf({ allowedPersonas: 'world' }, [custom]).startPersona).toBeUndefined();
  });

  it('is idempotent', () => {
    const once = migrateWorld({ version: APP_VERSION, worldOverview: { allowedPersonas: 'world' }, entities: [maren] });
    expect(migrateWorld(JSON.parse(JSON.stringify(once))).worldOverview).toEqual(once.worldOverview);
  });
});

describe('migrateWorld — exclusive groups to pick counts', () => {
  const raw = () => ({
    version: APP_VERSION,
    traitGroups: [
      { id: 'class', name: 'Class', parentId: null, exclusive: true },
      { id: 'perks', name: 'Perks', parentId: null, exclusive: false },
    ],
    entities: [{ id: 'e', name: 'Maren', traitGroups: [{ id: 'bond', name: 'Bond', parentId: null, exclusive: true }] }],
  });
  const groupsOf = (world: World) => world.traitGroups as unknown as Record<string, unknown>[];
  const ownedOf = (world: World) => world.entities[0].traitGroups as unknown as Record<string, unknown>[];

  it('turns an exclusive world group into a max of one', () => {
    const [cls, perks] = groupsOf(migrateWorld(raw()));
    expect(cls.maxPicks).toBe(1);
    expect('exclusive' in cls).toBe(false);
    expect(perks.maxPicks).toBeUndefined();
    expect('exclusive' in perks).toBe(false);
  });

  it('turns an exclusive entity-owned group into a max of one', () => {
    const [bond] = ownedOf(migrateWorld(raw()));
    expect(bond.maxPicks).toBe(1);
    expect('exclusive' in bond).toBe(false);
  });

  it('is idempotent', () => {
    const once = migrateWorld(raw());
    const twice = migrateWorld(JSON.parse(JSON.stringify(once)));
    expect(twice.traitGroups).toEqual(once.traitGroups);
    expect(twice.entities).toEqual(once.entities);
  });
});

describe('migrateWorld — flat requirements to rows', () => {
  const paladin = { kind: 'trait', id: 'paladin', name: 'Paladin' };
  const orders = { kind: 'group', id: 'orders', bearer: { kind: 'you' } };
  const ownedOrders = { kind: 'group', id: 'orders', owner: { kind: 'you' } };
  const persona = { kind: 'playingAs', id: 'aldric' };
  // A 3.2.x world: flat lists on a world trait, an owned trait and both sides of a link override.
  const raw = () => ({
    version: APP_VERSION,
    traits: [
      { id: 'paladin', name: 'Paladin', modifiers: [], groupId: 'bp' },
      { id: 'smite', name: 'Smite', modifiers: [], groupId: 'bp', requires: [paladin, orders] },
      { id: 'brave', name: 'Brave', modifiers: [] },
    ],
    traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    entities: [{
      id: 'mira', name: 'Mira',
      traits: [{ id: 'vow', name: 'Vow', modifiers: [], requires: [persona] }],
      traitLinks: [{
        id: 'l', originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null,
        overrides: { smite: { requires: { value: [persona], blueprint: [paladin, orders] }, isDefault: { value: true, blueprint: false } } },
      }],
    }],
  });

  it('wraps each flat entry in its own row on world traits', () => {
    const world = migrateWorld(raw());
    expect(world.traits[1].requires).toEqual([{ all: [paladin] }, { all: [ownedOrders] }]);
    expect(world.traits[2].requires).toBeUndefined();
  });

  it('wraps an entity-owned trait and both sides of a link override', () => {
    const [mira] = migrateWorld(raw()).entities;
    expect(mira.traits![0].requires).toEqual([{ all: [persona] }]);
    expect(mira.traitLinks![0].overrides!.smite).toEqual({
      requires: { value: [{ all: [persona] }], blueprint: [{ all: [paladin] }, { all: [ownedOrders] }] },
      isDefault: { value: true, blueprint: false },
    });
  });

  it('leaves rows alone, so a second pass changes nothing', () => {
    const once = migrateWorld(raw());
    const twice = migrateWorld(JSON.parse(JSON.stringify(once)));
    expect(twice.traits).toEqual(once.traits);
    expect(twice.entities).toEqual(once.entities);
    const rows = [{ all: [paladin, ownedOrders] }, { all: [persona] }];
    expect(migrateWorld({ version: APP_VERSION, traits: [{ id: 't', name: 'T', modifiers: [], requires: rows }] }).traits[0].requires).toEqual(rows);
  });

  it('drops an empty row, which could only come from a hand-edited file', () => {
    const requires = [{ all: [] }, { all: [persona] }];
    expect(migrateWorld({ version: APP_VERSION, traits: [{ id: 't', name: 'T', modifiers: [], requires }] }).traits[0].requires)
      .toEqual([{ all: [persona] }]);
  });
});

describe('migrateWorld — requirement bearer key to owner', () => {
  const mira = { kind: 'entity', id: 'mira', name: 'Mira' };
  const onMira = { kind: 'trait', id: 'brave', bearer: mira };
  const onYou = { kind: 'stat', id: 'rage', bearer: { kind: 'you' }, operator: '>=', value: 80, unit: 'raw' };
  const moved = { kind: 'trait', id: 'brave', owner: mira };
  const movedYou = { kind: 'stat', id: 'rage', owner: { kind: 'you' }, operator: '>=', value: 80, unit: 'raw' };
  const persona = { kind: 'playingAs', id: 'mira' };
  // A world from before the rename: the key on a world trait, an owned trait and both link sides.
  const raw = () => ({
    version: APP_VERSION,
    traits: [
      { id: 'smite', name: 'Smite', modifiers: [], groupId: 'bp', requires: [{ all: [onMira, persona] }, { all: [onYou] }] },
      { id: 'flat', name: 'Flat', modifiers: [], requires: [onYou] },
    ],
    traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    entities: [{
      id: 'mira', name: 'Mira',
      traits: [{ id: 'vow', name: 'Vow', modifiers: [], requires: [{ all: [onMira] }] }, { id: 'brave', name: 'Brave', modifiers: [] }],
      traitLinks: [{
        id: 'l', originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null,
        overrides: { smite: { requires: { value: [{ all: [onYou] }], blueprint: [{ all: [onMira, persona] }] } } },
      }],
    }],
  });

  it('loads `bearer` as `owner` with the same value everywhere a Condition is stored', () => {
    const world = migrateWorld(raw());
    expect(world.traits[0].requires).toEqual([{ all: [moved, persona] }, { all: [movedYou] }]);
    expect(world.traits[1].requires).toEqual([{ all: [movedYou] }]);
    const [entity] = world.entities;
    expect(entity.traits![0].requires).toEqual([{ all: [moved] }]);
    expect(entity.traitLinks![0].overrides!.smite.requires)
      .toEqual({ value: [{ all: [movedYou] }], blueprint: [{ all: [moved, persona] }] });
    expect(JSON.stringify(world)).not.toContain('"bearer"');
  });

  it('changes nothing on a second pass', () => {
    const once = migrateWorld(raw());
    expect(migrateWorld(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it('keeps `owner` where a hand-edited file carries both keys', () => {
    const both = { kind: 'trait', id: 'brave', owner: { kind: 'you' }, bearer: mira };
    const world = migrateWorld({ version: APP_VERSION, traits: [{ id: 't', name: 'T', modifiers: [], requires: [{ all: [both] }] }] });
    expect(world.traits[0].requires).toEqual([{ all: [{ kind: 'trait', id: 'brave', owner: { kind: 'you' } }] }]);
  });

  it('gates an old world on the global scope where its file named an owner for a global item (Q10, Q19)', () => {
    // Brave is a root trait, so no one owns it: the stored owner goes and Not Brave reads the global pick.
    const notOnMira = { ...onMira, not: true };
    const world = migrateWorld({ version: APP_VERSION, traits: [
      { id: 'brave', name: 'Brave', modifiers: [] },
      { id: 'smite', name: 'Smite', modifiers: [], requires: [{ all: [notOnMira] }] },
    ], entities: [{ id: 'mira', name: 'Mira' }] });
    expect(world.traits[1].requires).toEqual([{ all: [{ kind: 'trait', id: 'brave', not: true }] }]);
    const input = worldGateInput({ traits: world.traits, groups: [], entities: world.entities }, { source: 'none' }, ['brave']);
    expect(gateOf(gateStates(input), null, 'smite')?.unlocked).toBe(false);
  });
});

describe('migrateWorld — global scope (Q5, Q19)', () => {
  const mira = { kind: 'entity', id: 'mira', name: 'Mira' };
  const onMira = (item: object) => ({ ...item, owner: mira });
  const onYou = (item: object) => ({ ...item, owner: { kind: 'you' } });
  const brave = { kind: 'trait', id: 'brave' };
  const cave = { kind: 'group', id: 'cave' };
  const rage = { kind: 'stat', id: 'rage', operator: '>=', value: 5, unit: 'raw' };
  const grit = { kind: 'stat', id: 'grit', operator: '>=', value: 5, unit: 'raw' };
  const vow = { kind: 'trait', id: 'vow' };
  const row = (...all: object[]) => [{ all }];
  const rows = (id: string) => ({ id, name: id, modifiers: [] });
  // Brave, Cave and Rage are global; Mira owns Vow and her own Grit; Grit is also a world stat.
  const raw = () => ({
    version: APP_VERSION,
    stats: [{ id: 'rage', name: 'Rage' }, { id: 'grit', name: 'Grit' }, { id: 'bp-stat', name: 'Blueprint Stat', groupId: 'sbp' }],
    statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    traitGroups: [{ id: 'cave', name: 'Cave', parentId: null }, { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    traits: [
      { ...rows('brave'), groupId: 'cave', statChanges: [{ statId: 'rage', value: 1, type: 'max', target: 'player' }, { statId: 'rage', value: 2, type: 'max' }],
        statToggles: [{ statId: 'rage', enabled: true, target: 'player' }] },
      { ...rows('smite'), groupId: 'bp' },
      { ...rows('gate'), requires: row(onMira(brave), onYou(cave), onMira(rage), onYou(rage), onMira(grit), onYou(vow)) },
    ],
    entities: [{
      id: 'mira', name: 'Mira', persona: true,
      stats: [{ id: 'grit', name: 'Grit' }],
      images: [{ data: 'a', requires: row(onMira(brave)) }],
      traits: [
        { ...rows('vow'), statChanges: [{ statId: 'grit', value: 1, type: 'starting', target: 'player' }], requires: row(onMira(brave), onMira(vow)) },
      ],
      traitLinks: [{
        id: 'l', originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null,
        overrides: { smite: {
          requires: { value: row(onMira(brave), onMira({ kind: 'trait', id: 'smite' })), blueprint: row(onMira(brave)) },
          statChanges: { value: [{ statId: 'rage', value: 3, type: 'regen', target: 'player' }], blueprint: [{ statId: 'rage', value: 3, type: 'regen', target: 'player' }] },
        } },
      }],
    }],
  });

  it('loads a `player` row target as `global` on world traits, owned traits and link overrides', () => {
    const world = migrateWorld(raw());
    expect(world.traits[0].modifiers).toEqual([
      { id: 'brave:0', kind: 'stat', statId: 'rage', facet: 'max', amount: 1, target: 'global' },
      { id: 'brave:1', kind: 'stat', statId: 'rage', facet: 'max', amount: 2 },
    ]);
    // An "on" toggle on a stat that starts on leaves it ungated, and the toggle leaves the trait.
    expect(world.traits[0]).not.toHaveProperty('statToggles');
    expect(world.stats.find((s) => s.id === 'rage')).not.toHaveProperty('enabledWhen');
    const [mira2] = world.entities;
    expect(mira2.traits![0].modifiers[0]).toMatchObject({ target: 'global' });
    const linkRow = { id: 'smite:0', kind: 'stat', statId: 'rage', facet: 'regen', amount: 3, target: 'global' };
    expect(mira2.traitLinks![0].overrides!.smite.modifiers).toEqual({ value: [linkRow], blueprint: [linkRow] });
    expect(JSON.stringify(world)).not.toContain('"player"');
  });

  it('removes the stored owner from a Condition that names a global item, on traits, links and gallery rules', () => {
    const world = migrateWorld(raw());
    expect(world.traits[2].requires).toEqual(row(brave, cave, rage, rage, onMira(grit), onYou(vow)));
    const [entity] = world.entities;
    expect(entity.traits![0].requires).toEqual(row(brave, onMira(vow)));
    expect(entity.images![0].requires).toEqual(row(brave));
    expect(entity.traitLinks![0].overrides!.smite.requires)
      .toEqual({ value: row(brave, onMira({ kind: 'trait', id: 'smite' })), blueprint: row(brave) });
  });

  it('changes nothing on a second pass', () => {
    const once = migrateWorld(raw());
    expect(migrateWorld(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it('keeps a `you` owner on a stat that the Custom Persona entity holds itself', () => {
    const poise = { kind: 'stat', id: 'poise', operator: '>=', value: 5, unit: 'raw' };
    const world = migrateWorld({
      version: APP_VERSION,
      stats: [{ id: 'poise', name: 'Poise' }],
      traits: [{ ...rows('gate'), requires: row(onYou(poise)) }],
      entities: [{ id: 'blank', name: 'You', customPersona: true, stats: [{ id: 'poise', name: 'Poise' }] }],
    });
    expect(world.traits[0].requires).toEqual(row(onYou(poise)));
  });

  it('reads a world that already says `global` as it is', () => {
    const world = migrateWorld({ version: APP_VERSION, traits: [{ ...rows('t'), statChanges: [{ statId: 'rage', value: 1, type: 'min', target: 'global' }] }] });
    expect(world.traits[0].modifiers).toEqual([{ id: 't:0', kind: 'stat', statId: 'rage', facet: 'min', amount: 1, target: 'global' }]);
  });
});

describe('migrateWorld — links only into Blueprints', () => {
  const link = (id: string, originalId: string, kind: 'trait' | 'group' = 'trait') =>
    ({ id, originalId, kind, originalName: originalId, groupId: null, order: 0, overrides: { [originalId]: { isDefault: { value: true, blueprint: false } } } });
  // A 3.1.0 world: Classes (Paladin) in Blueprints, Brave and Faction (Guard) at the top level.
  const raw = () => ({
    version: APP_VERSION,
    traits: [
      { id: 'paladin', name: 'Paladin', modifiers: [], groupId: 'classes' },
      { id: 'brave', name: 'Brave', modifiers: [], groupId: null },
      { id: 'guard', name: 'Guard', modifiers: [], groupId: 'faction' },
    ],
    traitGroups: [
      { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' },
      { id: 'classes', name: 'Classes', parentId: 'bp' },
      { id: 'faction', name: 'Faction', parentId: null },
    ],
    entities: [
      { id: 'albus', name: 'Albus', traitLinks: [link('l1', 'paladin'), link('l2', 'brave'), link('l3', 'classes', 'group')] },
      { id: 'mira', name: 'Mira', customPersona: true, traitLinks: [link('l4', 'faction', 'group'), link('l5', 'guard')] },
      { id: 'tomas', name: 'Tomas', traitLinks: [link('l6', 'bp', 'group')] },
      { id: 'vex', name: 'Vex' },
    ],
  });
  const linkIds = (world: World) => world.entities.map((e) => e.traitLinks?.map((l) => l.id));

  it('drops each link whose original sits outside Blueprints, overrides and all, and keeps the rest', () => {
    const world = migrateWorld(raw());
    expect(linkIds(world)).toEqual([['l1', 'l3'], undefined, undefined, undefined]);
    expect(world.entities[0].traitLinks?.[0]).toEqual(raw().entities[0].traitLinks![0]);
  });

  it('removes the list outright when no link is left, so the entity stores none', () => {
    const [, mira, tomas, vex] = migrateWorld(raw()).entities;
    expect(mira).not.toHaveProperty('traitLinks');
    expect(tomas).not.toHaveProperty('traitLinks');
    expect(vex).toEqual(raw().entities[3]);
  });

  it('drops every link in a world with no Blueprints group', () => {
    const bare = { ...raw(), traitGroups: raw().traitGroups.filter((g) => g.id !== 'bp') };
    expect(linkIds(migrateWorld(bare))).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('is idempotent', () => {
    const once = migrateWorld(raw());
    expect(migrateWorld(JSON.parse(JSON.stringify(once))).entities).toEqual(once.entities);
  });
});

describe('migrateWorld — entity stats', () => {
  const stat = (id: string) => ({ id, name: id, type: 'number', description: '', min: 0, max: 10, value: 1, regen: 0, descriptors: [] });
  const raw = (entities: unknown[]) => ({ version: APP_VERSION, entities });

  it('leaves an entity with stats, and an entity with none, as they are', () => {
    const entities = [{ id: 'ash', name: 'Ash', stats: [stat('trust'), stat('vigor')] }, { id: 'vex', name: 'Vex' }];
    const out = migrateWorld(raw(entities)).entities;
    expect(out).toEqual(entities);
    expect(out[1]).not.toHaveProperty('stats');
  });

  it('stores an empty or malformed stat list as absent', () => {
    const out = migrateWorld(raw([
      { id: 'a', name: 'A', stats: [] },
      { id: 'b', name: 'B', stats: 'trust' },
      { id: 'c', name: 'C', stats: { trust: 1 } },
    ])).entities;
    for (const entity of out) expect(entity).not.toHaveProperty('stats');
    expect(out.map((e) => e.name)).toEqual(['A', 'B', 'C']);
  });

  it('drops the records of a stat list that are not stats, and keeps the stats around them', () => {
    const [ash] = migrateWorld(raw([{ id: 'ash', name: 'Ash', stats: [stat('trust'), null, 'x', { name: 'No Id' }, stat('vigor')] }])).entities;
    expect(ash.stats?.map((s) => s.id)).toEqual(['trust', 'vigor']);
  });

  it('is idempotent', () => {
    const once = migrateWorld(raw([{ id: 'ash', name: 'Ash', stats: [stat('trust'), null] }, { id: 'b', name: 'B', stats: 3 }]));
    expect(migrateWorld(JSON.parse(JSON.stringify(once))).entities).toEqual(once.entities);
  });
});

describe('migrateWorld — stat groups', () => {
  const group = (id: string) => ({ id, name: id, parentId: null });
  const raw = (extra: Record<string, unknown>) => ({ version: APP_VERSION, ...extra });

  it('leaves a world with no stat groups without the field, for the load to read as an empty list', () => {
    expect(migrateWorld(raw({}))).not.toHaveProperty('statGroups');
  });

  it('stores a malformed list as empty', () => {
    expect(migrateWorld(raw({ statGroups: 'body' })).statGroups).toEqual([]);
    expect(migrateWorld(raw({ statGroups: null })).statGroups).toEqual([]);
  });

  it('keeps the groups a world has, and drops a record that is not a group', () => {
    const out = migrateWorld(raw({ statGroups: [group('a'), null, 'x', { name: 'No Id' }, group('b')] }));
    expect(out.statGroups?.map((g) => g.id)).toEqual(['a', 'b']);
  });

  it('leaves an entity\'s groups as they are, and stores an empty or malformed list as absent', () => {
    const ash = { id: 'ash', name: 'Ash', statGroups: [group('bond')] };
    const out = migrateWorld(raw({
      entities: [ash, { id: 'a', name: 'A', statGroups: [] }, { id: 'b', name: 'B', statGroups: 'bond' }, { id: 'c', name: 'C' }],
    })).entities;
    expect(out[0]).toEqual(ash);
    for (const entity of out.slice(1)) expect(entity).not.toHaveProperty('statGroups');
  });

  it('drops the records of an entity\'s group list that are not groups', () => {
    const [ash] = migrateWorld(raw({ entities: [{ id: 'ash', name: 'Ash', statGroups: [group('bond'), null, { name: 'No Id' }] }] })).entities;
    expect(ash.statGroups?.map((g) => g.id)).toEqual(['bond']);
  });

  it('is idempotent', () => {
    const once = migrateWorld(raw({ statGroups: [group('a'), null], entities: [{ id: 'ash', name: 'Ash', statGroups: 3 }] }));
    expect(migrateWorld(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });
});

describe('migrateWorld — group AI visibility', () => {
  const group = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: id, parentId: null, ...extra });
  const groupsOf = (world: World) => [
    ...(world.traitGroups ?? []), ...(world.statGroups ?? []),
    ...world.entities.flatMap((e) => [...(e.traitGroups ?? []), ...(e.statGroups ?? [])]),
  ];

  it('loads every group of a world from before the toggle with its heading visible to the AI', () => {
    const out = migrateWorld({
      traitGroups: [group('t')], statGroups: [group('s')],
      entities: [{ id: 'ash', name: 'Ash', traitGroups: [group('et')], statGroups: [group('es')] }],
    });
    expect(groupsOf(out).map((g) => [g.id, headingReachesAi(g)])).toEqual([['t', true], ['s', true], ['et', true], ['es', true]]);
  });

  it('keeps a hidden heading hidden through an export and an import', () => {
    const hidden = { aiVisible: false };
    const out = migrateWorld(JSON.parse(JSON.stringify(migrateWorld({
      version: APP_VERSION, traitGroups: [group('t', hidden)], statGroups: [group('s', hidden)],
      entities: [{ id: 'ash', name: 'Ash', traitGroups: [group('et', hidden)], statGroups: [group('es', hidden)] }],
    }))));
    expect(groupsOf(out).map((g) => [g.id, g.aiVisible])).toEqual([['t', false], ['s', false], ['et', false], ['es', false]]);
  });
});

describe('migrateWorld — stat Blueprints and links', () => {
  const raw = (extra: Record<string, unknown>) => ({ version: APP_VERSION, ...extra });
  const link = {
    id: 'l1', originalId: 'trust', kind: 'stat', originalName: 'Trust', groupId: null, order: 0,
    overrides: { trust: { value: { value: 20, blueprint: 5 } } },
  };
  const world = raw({
    stats: [{ id: 'trust', name: 'Trust', type: 'number', description: '', min: 0, max: 50, value: 5, regen: 0, descriptors: [], groupId: 'bp' }],
    statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    entities: [{ id: 'bram', name: 'Bram', statLinks: [link] }],
  });

  it('round-trips the Blueprints group, the links and their overrides through export', () => {
    const once = migrateWorld(world);
    expect(once.statGroups?.[0].system).toBe('blueprints');
    expect(once.entities[0].statLinks).toEqual([link]);
    expect(migrateWorld(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it('drops a record that is not a link, and stores an empty or malformed list as absent', () => {
    const out = migrateWorld(raw({
      entities: [
        { id: 'a', name: 'A', statLinks: [link, null, { id: 'x' }] },
        { id: 'b', name: 'B', statLinks: [] },
        { id: 'c', name: 'C', statLinks: 'trust' },
      ],
    })).entities;
    expect(out[0].statLinks).toEqual([link]);
    for (const entity of out.slice(1)) expect(entity).not.toHaveProperty('statLinks');
  });

  const social = { id: 'social', name: 'Social', parentId: 'bp' };
  const fear = { id: 'fear', name: 'Fear', type: 'number', description: '', min: 0, max: 50, value: 5, regen: 0, descriptors: [], groupId: 'social' };
  const groupLink = { id: 'l2', originalId: 'social', kind: 'group', originalName: 'Social', groupId: null, order: 1 };
  const { stats: worldStats, statGroups: worldGroups } = world as unknown as { stats: unknown[]; statGroups: unknown[] };
  const grouped = (links: unknown[], groups: unknown[] = []) => raw({
    stats: [...worldStats, fear],
    statGroups: [...worldGroups, social, ...groups],
    entities: [{ id: 'bram', name: 'Bram', statLinks: links }],
  });

  it('round-trips a group link through export', () => {
    const once = migrateWorld(grouped([link, groupLink]));
    expect(once.entities[0].statLinks).toEqual([link, groupLink]);
    expect(migrateWorld(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it('keeps one link per original, and folds a link to a stat inside a linked group into the group link', () => {
    const fearLink = { id: 'l3', originalId: 'fear', kind: 'stat', originalName: 'Fear', groupId: null, overrides: { fear: { max: { value: 9, blueprint: 50 } } } };
    const out = migrateWorld(grouped([link, { ...link, id: 'l4' }, fearLink, groupLink])).entities[0].statLinks;
    expect(out).toEqual([link, { ...groupLink, overrides: fearLink.overrides }]);
  });

  it('keeps one Blueprints group, nesting a second under the first', () => {
    const second = { id: 'bp2', name: 'Blueprints', parentId: null, system: 'blueprints' };
    const out = migrateWorld(grouped([], [second])).statGroups!;
    expect(out.filter((g) => g.system === 'blueprints').map((g) => g.id)).toEqual(['bp']);
    expect(out.find((g) => g.id === 'bp2')).toEqual({ id: 'bp2', name: 'Blueprints', parentId: 'bp', order: 2 });
  });
});

describe('migrateWorld — persona start locations', () => {
  it('drops the retired startingLocationId from every entity, and leaves the rest of each alone', () => {
    const raw = {
      version: APP_VERSION,
      entities: [{ id: 'a', name: 'A', persona: true, locations: ['x'], startingLocationId: 'x' }, { id: 'b', name: 'B' }],
    };
    const [a, b] = migrateWorld(raw).entities;
    expect(a).not.toHaveProperty('startingLocationId');
    expect(a).toMatchObject({ id: 'a', name: 'A', persona: true, kind: 'unique', routines: [{ starts: [{ place: 'x' }] }] });
    expect(b).toMatchObject({ id: 'b', name: 'B' });
  });
});
