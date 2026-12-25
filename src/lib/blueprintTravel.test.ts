// @vitest-environment node
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addCopyToStoredWorld } from './addToStoredWorld';
import { bindLibraryEntity, blueprintBindWorld } from './blueprintTravel';
import { copyValueState } from './blueprints';
import { embedEntityCard } from './entityCard';
import { buildEntityCardData, importCharacterFile, parseEntityCardData } from './entityFile';
import { saveCopyToLibrary } from './librarySources';
import { encodePlaceholderToken } from './placeholders';
import { applyLibraryUpdate, routinePlacesOf, type LibrarySource } from './linkedContent';
import { traitWorldOf, type TraitWorld } from './portableTraits';
import { libraryPersonaIn } from './gameActions/crossWorldLoad';
import EntityStorageService from '@/services/EntityStorageService';
import WorldStorageService from '@/services/WorldStorageService';
import { mergeCardIntoHeld } from './arrivalContent';
import { unresolvedReferences } from './worldReferences';
import { albus, albusWith, BLUEPRINT_GROUP, garb, pinsOf, platePin, trustStats } from '@/test/pinnedBlueprintFixture';
import type { Entity, Placeholder, PlaceholderGroup, PlaceholderValue, Stat, StatGroup, Trait, TraitGroup } from '@/types';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));

const value = (id: string, text: string): PlaceholderValue => ({ id, text });
/** A chip at `id`, placed as `at` was; a rewrite moves the target and keeps the placement. */
const chip = (id: string, at = id) => encodePlaceholderToken({ id, mode: 'world', placementId: `p-${at}` });
const trait = (id: string, name: string): Trait => ({ id, name, modifiers: [] });
/** A trait inside the world's trait Blueprints, where a link's original sits. */
const blueprintTrait = (id: string, name: string): Trait => ({ ...trait(id, name), groupId: 'tg-bp' });

const BLUEPRINTS: PlaceholderGroup = { id: 'g-bp', name: 'Blueprints', parentId: null, system: 'blueprints' };
const TRAIT_BLUEPRINTS: TraitGroup = { id: 'tg-bp', name: 'Blueprints', parentId: null, system: 'blueprints' };
const tone: Placeholder = { id: 'tone', name: 'Tone', values: [value('v-dry', 'dry')] };

/** Home: Class Garb, whose plate nests Crest and whose robe places the world's Tone. */
const homeCrest: Placeholder = { id: 'crest', name: 'Crest', groupId: 'g-bp', values: [value('v-lion', 'a lion'), value('v-hawk', 'a hawk')] };
const homeGarb: Placeholder = {
  id: 'garb', name: 'Class Garb', groupId: 'g-bp',
  values: [value('v-plate', `plate under ${chip('crest')}`), value('v-robe', `a ${chip('tone')} robe`)],
};
const home = {
  placeholders: [tone, homeGarb, homeCrest], placeholderGroups: [BLUEPRINTS],
  traits: [blueprintTrait('w-paladin', 'Paladin')], traitGroups: [TRAIT_BLUEPRINTS],
};
const homeTraits: TraitWorld = { items: [], options: [], traits: home.traits, traitGroups: home.traitGroups, entities: [] };

/** Elsewhere: every placeholder under new ids and new placements. Crest has an eagle in place of the hawk. */
const newTone: Placeholder = { id: 'n-tone', name: 'Tone', values: [value('n-dry', 'dry')] };
const newGarb: Placeholder = {
  id: 'n-garb', name: 'Class Garb', groupId: 'g-bp',
  values: [value('n-plate', `plate under ${chip('n-crest')}`), value('n-robe', `a ${chip('n-tone')} robe`)],
};
const elsewhere = {
  placeholders: [
    newTone, newGarb,
    { id: 'n-crest', name: 'Crest', groupId: 'g-bp', values: [value('n-lion', 'a lion'), value('n-eagle', 'an eagle')] },
  ],
  placeholderGroups: [BLUEPRINTS],
  traits: [blueprintTrait('n-paladin', 'Paladin')], traitGroups: [TRAIT_BLUEPRINTS],
};

/** Bare: no placeholder Blueprints group at all. */
const bare = { placeholders: [tone], placeholderGroups: [], traits: [blueprintTrait('b-paladin', 'Paladin')], traitGroups: [TRAIT_BLUEPRINTS] };

/** Mira holds a copy of each, her own text and vow read her garb, and her Paladin link pins the blueprint. */
const mira: Entity = {
  id: 'mira', name: 'Mira', persona: true,
  playerDescription: `Mira wears ${chip('mira-garb')}.`,
  placeholders: [
    {
      id: 'mira-garb', name: 'Class Garb', blueprintId: 'garb', values: [value('v-own', 'a sash')],
      valueOverrides: { 'v-robe': { text: { value: 'a silk robe', blueprint: `a ${chip('tone')} robe` } } },
    },
    { id: 'mira-crest', name: 'Crest', blueprintId: 'crest', values: [], valueOverrides: { 'v-hawk': { removed: true } } },
  ],
  traits: [{
    ...trait('t-vow', 'Vow'),
    placeholderPins: [
      { placeholderId: 'mira-garb', value: 'a silk robe', valueId: 'v-robe' },
      { placeholderId: 'mira-garb', value: 'a sash', valueId: 'v-own' },
    ],
  }],
  traitLinks: [{
    id: 'l-paladin', originalId: 'w-paladin', kind: 'trait', originalName: 'Paladin', groupId: null, order: 1,
    overrides: {
      'w-paladin': {
        isDefault: { value: true, blueprint: false },
        placeholderPins: { value: [{ placeholderId: 'garb', value: homeGarb.values[0].text, valueId: 'v-plate' }], blueprint: [] },
      },
    },
  }],
};

const fakeWebp = (): Uint8Array => {
  const out = new Uint8Array(24);
  const view = new DataView(out.buffer);
  const put4 = (s: string, at: number) => { for (let i = 0; i < 4; i++) out[at + i] = s.charCodeAt(i); };
  put4('RIFF', 0); view.setUint32(4, 16, true); put4('WEBP', 8); put4('VP8 ', 12); view.setUint32(16, 4, true);
  return out;
};

const pool = [...home.placeholders, ...mira.placeholders!];
const cardOf = (e: Entity) => buildEntityCardData(e, pool, {}, undefined, homeTraits);

/** Each way an entity leaves its world and comes back as a carried entity. */
const carriers: [string, (e: Entity) => Promise<Entity>][] = [
  ['the entity file', async (e) => parseEntityCardData(JSON.parse(JSON.stringify(cardOf(e))))],
  ['the character card', async (e) => {
    const bytes = embedEntityCard(fakeWebp(), JSON.stringify(cardOf(e)), { w: 4, h: 4 });
    const file = new File([bytes], 'mira.webp', { type: 'image/webp' });
    Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer });
    return (await importCharacterFile(file)).entity;
  }],
  ['the library', async (e) => ({ ...await EntityStorageService.getEntityData((await saveCopyToLibrary(e, pool, [], undefined, homeTraits)).id), id: 'copy' })],
];

const source: LibrarySource = { id: 'lib-1', name: 'Mira', revision: 'r1', owned: true };
const NO_PLAN = { placeholders: {}, locations: {}, newLocations: [], newPlaceholders: [] };

/** `carried` imported into a stored world holding `world`, and the entity as it landed. */
async function importInto(
  world: { placeholders: Placeholder[]; placeholderGroups: PlaceholderGroup[]; traits: Trait[]; traitGroups: TraitGroup[]; stats?: Stat[]; statGroups?: StatGroup[] }, carried: Entity,
) {
  await WorldStorageService.storeWorld({
    id: 'w-1', name: 'Target', author: 'Ann',
    data: {
      worldOverview: { name: 'Target' }, stats: (world.stats ?? []) as unknown as unknown[], statGroups: (world.statGroups ?? []) as unknown as unknown[], statUpdates: [], entities: [], dictionaries: [], locations: [],
      traits: world.traits as unknown as unknown[],
      traitGroups: world.traitGroups as unknown as unknown[],
      placeholders: world.placeholders as unknown as unknown[],
      placeholderGroups: world.placeholderGroups as unknown as unknown[],
    },
  });
  const { blueprintChipsDropped } = await addCopyToStoredWorld('w-1', carried, source, NO_PLAN);
  const data = await WorldStorageService.getWorldData('w-1') as { entities: Entity[]; placeholders: Placeholder[] };
  return { entity: data.entities[0], placeholders: data.placeholders, dropped: blueprintChipsDropped };
}

const copyNamed = (e: Entity, name: string) => e.placeholders!.find((p) => p.name === name)!;

afterEach(async () => {
  for (const record of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(record.id);
  for (const id of await WorldStorageService.getWorldIds()) await WorldStorageService.deleteWorld(id);
});

describe('an entity card', () => {
  it('carries the blueprints its copies read, apart from the shared placeholders they reach', () => {
    const card = cardOf(mira);
    expect(card.blueprints!.map((b) => b.id).sort()).toEqual(['crest', 'garb']);
    expect(card.blueprints!.every((b) => b.groupId == null)).toBe(true);
    expect(card.sharedPlaceholders!.map((p) => p.id)).toEqual(['tone']);
  });
});

describe.each(carriers)('copies through %s', (_name, carry) => {
  it('bind by id at home, keeping every override, snapshot and pin', async () => {
    const { entity, placeholders } = await importInto(home, await carry(mira));
    const garb = copyNamed(entity, 'Class Garb');
    expect(garb).toMatchObject({ blueprintId: 'garb', valueOverrides: mira.placeholders![0].valueOverrides });
    expect(copyNamed(entity, 'Crest')).toMatchObject({ blueprintId: 'crest', valueOverrides: { 'v-hawk': { removed: true } } });
    expect(entity).not.toHaveProperty('blueprints');
    expect(entity.playerDescription).toBe(`Mira wears ${chip(garb.id, 'mira-garb')}.`);
    expect(entity.traits![0].placeholderPins).toEqual([
      { placeholderId: garb.id, value: 'a silk robe', valueId: 'v-robe' },
      { placeholderId: garb.id, value: 'a sash', valueId: garb.values[0].id },
    ]);
    expect(entity.traitLinks![0].overrides).toEqual(mira.traitLinks![0].overrides);
    expect(placeholders.map((p) => p.id)).toEqual(['tone', 'garb', 'crest']);
  });

  it('bind by id at home even after the blueprint is renamed', async () => {
    const renamed = { ...home, placeholders: [tone, { ...homeGarb, name: 'Uniform' }, homeCrest] };
    const { entity } = await importInto(renamed, await carry(mira));
    expect(entity.placeholders!.map((p) => p.blueprintId)).toEqual(['garb', 'crest']);
  });

  it('bind by unique name elsewhere, each override and pin following the value that reads the same', async () => {
    const { entity } = await importInto(elsewhere, await carry(mira));
    const garb = copyNamed(entity, 'Class Garb');
    // The robe reads the same through Tone's new id, so its rewording stays, current against the new blueprint.
    expect(garb).toMatchObject({
      blueprintId: 'n-garb',
      valueOverrides: { 'n-robe': { text: { value: 'a silk robe', blueprint: newGarb.values[1].text } } },
    });
    expect(copyValueState(garb, newGarb, 'n-robe').stale).toEqual([]);
    // The hawk has no twin here, so its removal goes.
    expect(copyNamed(entity, 'Crest')).toMatchObject({ blueprintId: 'n-crest' });
    expect(copyNamed(entity, 'Crest')).not.toHaveProperty('valueOverrides');
    expect(entity.traits![0].placeholderPins).toEqual([
      { placeholderId: garb.id, value: 'a silk robe', valueId: 'n-robe' },
      { placeholderId: garb.id, value: 'a sash', valueId: garb.values[0].id },
    ]);
    expect(entity.traitLinks![0].overrides!['n-paladin'].placeholderPins).toEqual({
      value: [{ placeholderId: 'n-garb', value: newGarb.values[0].text, valueId: 'n-plate' }], blueprint: [],
    });
  });

  it('become plain placeholders without their blueprints, every pin at the blueprint moving to them', async () => {
    const { entity, placeholders, dropped } = await importInto(bare, await carry(mira));
    const garb = copyNamed(entity, 'Class Garb');
    const crest = copyNamed(entity, 'Crest');
    expect(garb).not.toHaveProperty('blueprintId');
    expect(garb).not.toHaveProperty('valueOverrides');
    // The values it read: the plate's Crest chip moves to Mira's own Crest, the robe keeps its rewording.
    // Adoption places each owned value anew, so the chip is read by its target.
    expect(garb.values.map((v) => v.text.replace(/:world:[^}]+/g, ''))).toEqual([`plate under {{ph:${crest.id}}}`, 'a silk robe', 'a sash']);
    expect(crest.values.map((v) => v.text)).toEqual(['a lion']);
    const robe = garb.values[1].id;
    expect(entity.traits![0].placeholderPins).toEqual([
      { placeholderId: garb.id, value: 'a silk robe', valueId: robe },
      { placeholderId: garb.id, value: 'a sash', valueId: garb.values[2].id },
    ]);
    expect(entity.traitLinks![0].overrides!['b-paladin'].placeholderPins!.value).toEqual([
      { placeholderId: garb.id, value: homeGarb.values[0].text, valueId: garb.values[0].id },
    ]);
    expect(placeholders.map((p) => p.id)).toEqual(['tone']);
    expect(dropped).toBe(0);
  });
});

describe('a pin at a value the bound blueprint lacks', () => {
  it('goes, and a trait left with no pins stores none', async () => {
    const hawk: Trait = { ...trait('t-hawk', 'Hawk Sigil'), placeholderPins: [{ placeholderId: 'mira-crest', value: 'a hawk', valueId: 'v-hawk' }] };
    const { entity } = await importInto(elsewhere, await carriers[0][1]({ ...mira, traits: [...mira.traits!, hawk] }));
    expect(entity.traits!.find((t) => t.name === 'Hawk Sigil')).not.toHaveProperty('placeholderPins');
  });
});

describe('a copy whose blueprint name two world blueprints carry', () => {
  it('binds to neither and turns plain', async () => {
    const twice = { ...elsewhere, placeholders: [...elsewhere.placeholders, { ...newGarb, id: 'n-garb-2' }] };
    const { entity } = await importInto(twice, await carriers[0][1](mira));
    expect(copyNamed(entity, 'Class Garb')).not.toHaveProperty('blueprintId');
    expect(copyNamed(entity, 'Crest').blueprintId).toBe('n-crest');
  });
});

describe('a copy that turns plain beside one that binds', () => {
  it('moves its chip at the bound blueprint to the entity’s copy of it', async () => {
    const half = { placeholders: [tone, homeCrest], placeholderGroups: [BLUEPRINTS], traits: [], traitGroups: [TRAIT_BLUEPRINTS] };
    const { entity } = await importInto(half, parseEntityCardData(JSON.parse(JSON.stringify(cardOf(mira)))));
    const crest = copyNamed(entity, 'Crest');
    expect(crest.blueprintId).toBe('crest');
    expect(copyNamed(entity, 'Class Garb').values[0].text.replace(/:world:[^}]+/g, '')).toBe(`plate under {{ph:${crest.id}}}`);
  });
});

describe('a chip at a blueprint that neither binds nor has a copy', () => {
  it('is dropped and counted', async () => {
    // Mira without her Crest copy: the card still carries Crest, and her sash names it too.
    const lone: Entity = { ...mira, placeholders: [{ ...mira.placeholders![0], values: [value('v-own', `a sash with ${chip('crest')}`)] }] };
    const card = { ...cardOf(lone), blueprints: [homeGarb, homeCrest] };
    const { entity, dropped } = await importInto(bare, parseEntityCardData(JSON.parse(JSON.stringify(card))));
    expect(copyNamed(entity, 'Class Garb').values.map((v) => v.text)).toEqual(['plate under ', 'a silk robe', 'a sash with ']);
    expect(dropped).toBe(2);
  });
});

describe('a library update', () => {
  it('binds the source revision’s copies to the world holding the linked copy', async () => {
    const data = await carriers[2][1](mira);
    const linked: Entity = { id: 'mira-here', name: 'Mira', link: { libraryId: 'lib-1', sourceRevision: 'r0' } };
    const { item } = applyLibraryUpdate(linked, data, { ...source, data }, elsewhere.placeholders, routinePlacesOf([]), traitWorldOf({ ...elsewhere, items: [], options: [] }));
    expect(item).not.toHaveProperty('blueprints');
    expect(item.placeholders!.map((p) => p.blueprintId)).toEqual(['n-garb', 'n-crest']);
  });
});

describe('a library persona at play', () => {
  const world = (w: typeof elsewhere) => ({ traits: w.traits, traitGroups: w.traitGroups, entities: [], items: [], options: [], ...blueprintBindWorld(w) });

  it('binds its copies and links to the world it enters', async () => {
    const there = bindLibraryEntity(await carriers[2][1](mira), world(elsewhere));
    expect(copyNamed(there, 'Class Garb').blueprintId).toBe('n-garb');
    expect(there.traitLinks![0].originalId).toBe('n-paladin');
  });

  it('reads a copy with no blueprint there as a plain placeholder', async () => {
    const garb = copyNamed(bindLibraryEntity(await carriers[2][1](mira), world(bare)), 'Class Garb');
    expect(garb).not.toHaveProperty('blueprintId');
    expect(garb.values.map((v) => v.text)).toEqual([`plate under ${chip('mira-crest', 'crest')}`, 'a silk robe', 'a sash']);
  });
});

describe('a carried entity’s own stats, stat groups and stat links', () => {
  const band = (id: string, description: string, extra = {}) => ({ id, threshold: 50, description, ...extra });
  const keeper: Entity = {
    ...mira,
    stats: [{
      id: 's', name: `Own ${chip('crest')}`, type: 'number', description: '', min: 0, max: 100, regen: 0,
      descriptors: [band('b', chip('crest'), { placeholderPins: [{ placeholderId: 'crest', value: 'a lion', valueId: 'v-lion' }] })],
    }],
    statGroups: [{ id: 'sg', name: chip('crest'), parentId: null }],
    statLinks: [{
      id: 'sl', originalId: 'o', kind: 'stat', originalName: 'Trust', groupId: null,
      overrides: { o: {
        description: { value: chip('crest'), blueprint: chip('crest') },
        descriptors: {
          value: [band('lb', '', { placeholderPins: [{ placeholderId: 'crest', value: 'a lion', valueId: 'v-lion' }] })],
          blueprint: [],
        },
      } },
    }],
    blueprints: [homeGarb, homeCrest],
  };
  const read = (e: Entity) => ({
    name: e.stats![0].name,
    band: e.stats![0].descriptors![0].description,
    pin: e.stats![0].descriptors![0].placeholderPins![0],
    group: e.statGroups![0].name,
    override: e.statLinks![0].overrides!.o.description,
    linkPin: e.statLinks![0].overrides!.o.descriptors!.value[0].placeholderPins![0],
  });

  it('moves them to the world blueprint bound by name', () => {
    const got = read(bindLibraryEntity(keeper, { ...homeTraits, ...blueprintBindWorld(elsewhere) }));
    const pinned = { placeholderId: 'n-crest', value: 'a lion', valueId: 'n-lion' };
    expect(got).toEqual({
      name: `Own ${chip('n-crest', 'crest')}`, band: chip('n-crest', 'crest'), pin: pinned, group: chip('n-crest', 'crest'),
      override: { value: chip('n-crest', 'crest'), blueprint: chip('n-crest', 'crest') }, linkPin: pinned,
    });
  });

  it('drops a chip and a pin whose blueprint binds nowhere', () => {
    const gone: Placeholder = { id: 'ghost', name: 'Ghost', values: [value('v-g', 'boo')] };
    const haunted: Entity = {
      ...keeper,
      blueprints: [homeGarb, homeCrest, gone],
      stats: [{ ...keeper.stats![0], name: `Own ${chip('ghost')}`, descriptors: [band('b', '', { placeholderPins: [{ placeholderId: 'ghost', value: 'boo' }] })] }],
    };
    const got = bindLibraryEntity(haunted, { ...homeTraits, ...blueprintBindWorld(elsewhere) });
    expect(got.stats![0].name).toBe('Own ');
    expect(got.stats![0].descriptors![0]).not.toHaveProperty('placeholderPins');
  });

  it('moves them to the plain copy where the world has no such blueprint', () => {
    const got = read(bindLibraryEntity(keeper, { ...homeTraits, ...blueprintBindWorld(bare) }));
    expect(got.name).toBe(`Own ${chip('mira-crest', 'crest')}`);
    expect(got.group).toBe(chip('mira-crest', 'crest'));
    expect(got.linkPin.placeholderId).toBe('mira-crest');
  });
});

describe('a Blueprint that only a band Pin names', () => {
  const groups = [BLUEPRINT_GROUP];
  const stored = (placeholders: Placeholder[]) => ({ placeholders, placeholderGroups: groups, traits: [], traitGroups: [], ...trustStats });
  const origin = (...placeholders: Placeholder[]): TraitWorld => ({
    items: [], options: [], traits: [], traitGroups: [], entities: [], blueprints: placeholders.filter((p) => p.groupId === 'g-bp'),
  });
  const cardFrom = (e: Entity, placeholders: Placeholder[] = [garb]) =>
    buildEntityCardData(e, [...placeholders, ...(e.placeholders ?? [])], {}, undefined, origin(...placeholders));
  const read = (e: Entity, placeholders: Placeholder[] = [garb]) => parseEntityCardData(JSON.parse(JSON.stringify(cardFrom(e, placeholders))));
  const otherGarb: Placeholder = { id: 'n-garb', name: 'Garb', groupId: 'g-bp', values: [value('n-mail', 'mail'), value('n-plate', 'plate')] };
  const bound = { placeholderId: 'n-garb', value: 'plate', valueId: 'n-plate' };

  it('is carried as a Blueprint, not as a shared placeholder', () => {
    const card = cardFrom(albus);
    expect(card.blueprints!.map((b) => b.id)).toEqual(['garb']);
    expect(card).not.toHaveProperty('sharedPlaceholders');
  });

  it('is carried when only the Override’s snapshot pins it', () => {
    expect(cardFrom(albusWith([], [platePin])).blueprints!.map((b) => b.id)).toEqual(['garb']);
  });

  it('leaves a Pin at an ordinary placeholder in the shared list', () => {
    const card = cardFrom(albusWith([{ placeholderId: 'tone', value: 'dry', valueId: 'v-dry' }]), [garb, tone]);
    expect(card.sharedPlaceholders!.map((p) => p.id)).toEqual(['tone']);
    expect(card).not.toHaveProperty('blueprints');
  });

  it('loses its Pin in a world with no such Blueprint, and nothing is added', async () => {
    const { entity, placeholders } = await importInto(stored([]), read(albus));
    expect(pinsOf(entity)).toEqual([]);
    expect(placeholders).toEqual([]);
  });

  it('has its Pin moved to the world’s Blueprint of that name', async () => {
    const { entity, placeholders } = await importInto(stored([otherGarb]), read(albus));
    expect(pinsOf(entity)).toEqual([bound]);
    expect(placeholders.map((p) => p.id)).toEqual(['n-garb']);
  });

  it('keeps its Pin where the world has the same Blueprint', async () => {
    const { entity, placeholders } = await importInto(stored([garb]), read(albus));
    expect(pinsOf(entity)).toEqual([platePin]);
    expect(placeholders.map((p) => p.id)).toEqual(['garb']);
  });

  it('has its Pin moved to the world’s Blueprint when the character also has a Copy of it', async () => {
    const copied: Entity = { ...albus, placeholders: [{ id: 'albus-garb', name: 'Garb', blueprintId: 'garb', values: [] }] };
    const { entity } = await importInto(stored([otherGarb]), read(copied));
    expect(pinsOf(entity)).toEqual([bound]);
  });

  it('loses a Pin at a value the world’s Blueprint lacks', async () => {
    const lacking: Placeholder = { ...otherGarb, values: [value('n-mail', 'mail')] };
    const { entity, placeholders } = await importInto(stored([lacking]), read(albus));
    expect(pinsOf(entity)).toEqual([]);
    expect(placeholders.map((p) => p.id)).toEqual(['n-garb']);
  });

  /** Garb pins Crest and places Tone; Crest places Garb back. */
  const crest: Placeholder = { id: 'crest', name: 'Crest', groupId: 'g-bp', values: [value('v-lion', `a lion on ${chip('garb')}`)] };
  const nested: Placeholder = {
    ...garb,
    values: [{ ...value('v-plate', 'plate'), pins: [{ placeholderId: 'crest', value: crest.values[0].text, valueId: 'v-lion' }] }, value('v-robe', `${chip('tone')} robe`)],
  };
  const deep = [nested, crest, tone];

  it('carries the Blueprints it reaches as Blueprints, and the shared placeholders they use as shared', () => {
    const card = cardFrom(albus, deep);
    expect(card.blueprints!.map((b) => b.id)).toEqual(['garb', 'crest']);
    expect(card.sharedPlaceholders!.map((p) => p.id)).toEqual(['tone']);
  });

  it('reaches a Blueprint through a chip as through a Pin', () => {
    const chipped: Placeholder = { ...garb, values: [value('v-plate', `plate with ${chip('crest')}`)] };
    expect(cardFrom(albus, [chipped, { ...crest, values: [value('v-lion', 'a lion')] }]).blueprints!.map((b) => b.id)).toEqual(['garb', 'crest']);
  });

  it.each([['drops its Pin', []], ['binds its Pin', [otherGarb]]])('adds no shared placeholder only it uses where the import %s', async (_how, world) => {
    const { entity, placeholders } = await importInto(stored(world), read(albus, deep));
    expect(placeholders.map((p) => p.name)).toEqual(world.map((p) => p.name));
    expect(entity).not.toHaveProperty('blueprints');
  });

  it('adds a shared placeholder the character’s own text also uses', async () => {
    const spoken: Entity = { ...albus, playerDescription: chip('tone') };
    const { placeholders } = await importInto(stored([]), read(spoken, deep));
    expect(placeholders.map((p) => p.name)).toEqual(['Tone']);
  });

  it('adds a shared placeholder that a Copy which turns plain also uses', async () => {
    const hat: Placeholder = { id: 'hat', name: 'Hat', groupId: 'g-bp', values: [] };
    const capped: Entity = { ...albus, placeholders: [{ id: 'albus-hat', name: 'Hat', blueprintId: 'hat', values: [value('v-cap', `${chip('tone')} cap`)] }] };
    const { placeholders } = await importInto(stored([]), read(capped, [...deep, hat]));
    expect(placeholders.map((p) => p.name)).toEqual(['Tone']);
  });

  const robePin = { placeholderId: 'garb', value: `${chip('tone')} robe`, valueId: 'v-robe' };

  it.each([['drops', []], ['binds', [otherGarb]]])('adds no shared placeholder that the pinned value places, where the import %s the Pin', async (_how, world) => {
    const { placeholders } = await importInto(stored(world), read(albusWith([robePin]), deep));
    expect(placeholders.map((p) => p.name)).toEqual(world.map((p) => p.name));
    expect(unresolvedReferences(read(albusWith([robePin]), deep), { placeholders: [], locations: [] })).toEqual([]);
  });

  it('carries a Blueprint that only a Pin’s own text places as a Blueprint', () => {
    const stale = { ...platePin, value: `plate with ${chip('crest')}` };
    const card = cardFrom(albusWith([stale]), [garb, { ...crest, values: [value('v-lion', 'a lion')] }]);
    expect(card.blueprints!.map((b) => b.id)).toEqual(['garb', 'crest']);
    expect(card).not.toHaveProperty('sharedPlaceholders');
  });

  it('asks about no shared placeholder the import will not add', () => {
    expect(unresolvedReferences(read(albus, deep), { placeholders: [], locations: [] })).toEqual([]);
  });

  const inLibrary = async () => {
    const saved = await saveCopyToLibrary(albus, [garb], [], undefined, origin(garb));
    return { ...await EntityStorageService.getEntityData(saved.id), id: 'copy' } as Entity;
  };

  it.each([['drops the Pin', [], []], ['moves the Pin to the world’s Blueprint', [otherGarb], [bound]]])('%s on a library update', async (_how, world, pins) => {
    const sourceData = await inLibrary();
    const { item, toAdd } = applyLibraryUpdate(
      { id: 'held', name: 'Albus' } as Entity, sourceData, source, world, routinePlacesOf([]), origin(...world),
    );
    expect(pinsOf(item)).toEqual(pins);
    expect(toAdd).toEqual([]);
  });

  it.each([['drops the Pin', [], []], ['moves the Pin to the world’s Blueprint', [otherGarb], [bound]]])('%s for a library Persona at play', async (_how, world, pins) => {
    const played = { ...trustStats, worldPlaceholders: world, placeholderGroups: groups } as unknown as Parameters<typeof libraryPersonaIn>[1];
    expect(pinsOf(libraryPersonaIn(await inLibrary(), played))).toEqual(pins);
  });

  it('stays a Blueprint through a library character’s second export', async () => {
    const again = buildEntityCardData(await inLibrary());
    expect(again.blueprints!.map((b) => b.id)).toEqual(['garb']);
    expect(again).not.toHaveProperty('sharedPlaceholders');
  });

  it('stays through a card replacement that keeps the linked stat', async () => {
    const held = await inLibrary();
    const arriving = parseEntityCardData(JSON.parse(JSON.stringify(buildEntityCardData(held))));
    const merged = await mergeCardIntoHeld(arriving, held, { links: {} });
    expect(merged.blueprints!.map((b) => b.id)).toEqual(['garb']);
    expect(pinsOf(merged)).toEqual([platePin]);
  });

  it('binds its Pin on a library update', async () => {
    const data = await inLibrary();
    const linked: Entity = { id: 'albus-here', name: 'Albus', link: { libraryId: 'lib-1', sourceRevision: 'r0' } };
    const { item } = applyLibraryUpdate(linked, data, { ...source, data }, [otherGarb], routinePlacesOf([]), traitWorldOf({ ...stored([otherGarb]), items: [], options: [] }));
    expect(pinsOf(item)).toEqual([bound]);
    expect(item).not.toHaveProperty('blueprints');
  });

  it('binds its Pin for a library Persona at play', async () => {
    const world = { traits: [], traitGroups: [], entities: [], items: [], options: [], ...trustStats, ...blueprintBindWorld(stored([otherGarb])) };
    expect(pinsOf(bindLibraryEntity(await inLibrary(), world))).toEqual([bound]);
  });
});
