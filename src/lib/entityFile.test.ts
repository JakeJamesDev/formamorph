import { describe, it, expect } from 'vitest';
import type { BackupBundle } from './backup';
import { buildEntityCardData, parseEntityCardData, importCharacterFile, ENTITY_FILE_KIND } from './entityFile';
import { readLibraryDetails } from './contentAuthor';
import { embedEntityCard, readEntityCard } from './entityCard';
import { PLAYER_NAME } from './builtinPlaceholders';
import { READABLE_FORMATS } from './contentFormat';
import { SELF_ENTITY, adoptOwnedTraits } from './portableTraits';
import type { Entity, Stat } from '@/types';

import { phValues } from '@/test/placeholderValues';
const entity: Entity = {
  id: 'orig-id',
  name: 'Wren',
  type: 'guide',
  playerDescription: 'A quiet marsh guide.',
  aiDescription: 'Wren knows every channel of the fen.',
  aiSummary: 'marsh guide',
  imageTags: 'woman, cloak, reeds',
  images: [{ data: 'data:image/webp;base64,AAAA' }, { data: 'data:image/webp;base64,BBBB' }],
  model: { data: 'data:model', type: 'model/gltf-binary' },
  sound: { data: 'data:sound', type: 'audio/mpeg' },
};

describe('importing a JSON entity file', () => {
  it('points a backup to Restore', async () => {
    const backup: BackupBundle = { formamorphBackup: 1, appVersion: '3.11.1', exportedAt: '2026-09-10T12:00:00.000Z', data: { worlds: [], saves: [], entities: [], dictionaries: [], avatars: [], statTemplates: [], mascots: [], mascotImages: [] } };
    const file = new File([JSON.stringify(backup)], 'formamorph-backup-2026-09-10.json', { type: 'application/json' });
    await expect(importCharacterFile(file)).rejects.toThrow("That's a backup file. Restore it in Settings, on the Data tab.");
  });
});

describe('entity author credits', () => {
  it('keeps a pen name through the card container in library metadata only', async () => {
    const bytes = embedEntityCard(fakeWebp(), JSON.stringify(buildEntityCardData(entity, undefined, {}, { author: 'River Quill' })), { w: 4, h: 4 });
    const file = new File([bytes], 'guide.webp', { type: 'image/webp' });
    Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer });
    const imported = await importCharacterFile(file);
    expect(imported.libraryDetails?.author).toBe('River Quill');
    expect(imported.entity).not.toHaveProperty('author');
  });

  it('accepts older cards and ignores malformed credits', () => {
    expect(buildEntityCardData(entity)).not.toHaveProperty('author');
    for (const author of [undefined, null, 42, {}]) {
      const raw = { ...buildEntityCardData(entity), author };
      expect(readLibraryDetails(raw)).toBeUndefined();
      expect(parseEntityCardData(raw)).not.toHaveProperty('author');
    }
  });
});

// A minimal simple-lossy WebP container to embed into (framing only; the bitstream bytes are arbitrary).
function fakeWebp(): Uint8Array {
  const payload = [1, 2, 3, 4];
  const out = new Uint8Array(12 + 8 + payload.length);
  const view = new DataView(out.buffer);
  const put4 = (s: string, at: number) => { for (let i = 0; i < 4; i++) out[at + i] = s.charCodeAt(i); };
  put4('RIFF', 0);
  view.setUint32(4, out.length - 8, true);
  put4('WEBP', 8);
  put4('VP8 ', 12);
  view.setUint32(16, payload.length, true);
  out.set(payload, 20);
  return out;
}

describe('entity card On Map', () => {
  it.each(['onceMet', 'whenNearby', 'never'] as const)('round-trips %s through a card, bytes included', async (onMap) => {
    const card = buildEntityCardData({ id: 'x', name: 'Bram', onMap });
    expect(card.onMap).toBe(onMap);
    const bytes = embedEntityCard(fakeWebp(), JSON.stringify(card), { w: 4, h: 4 });
    expect(parseEntityCardData(JSON.parse(readEntityCard(bytes)!)).onMap).toBe(onMap);
  });

  it('writes no field for Always or an absent field, and reads an unknown value as no field', () => {
    expect(buildEntityCardData({ id: 'x', name: 'Bram' })).not.toHaveProperty('onMap');
    expect(buildEntityCardData({ id: 'x', name: 'Bram', onMap: 'always' })).not.toHaveProperty('onMap');
    expect(parseEntityCardData({ formamorphKind: 'entity', name: 'X', onMap: 'sometimes' })).not.toHaveProperty('onMap');
  });
});

describe('buildEntityCardData', () => {
  it('drops image/model/sound and stamps the three standard fields', () => {
    const card = buildEntityCardData(entity);
    expect(card.formamorphKind).toBe(ENTITY_FILE_KIND);
    expect(Number.isInteger(card.format)).toBe(true);
    expect(typeof card.appVersion).toBe('string');
    expect(card).not.toHaveProperty('version');
    expect(card.name).toBe('Wren');
    expect(card.aiDescription).toBe('Wren knows every channel of the fen.');
    expect(card).not.toHaveProperty('image');
    expect(card).not.toHaveProperty('model');
    expect(card).not.toHaveProperty('sound');
    expect(card).not.toHaveProperty('id');
  });

  it('omits empty optional fields', () => {
    const card = buildEntityCardData({ id: 'x', name: 'Bram' });
    expect(card).not.toHaveProperty('type');
    expect(card).not.toHaveProperty('aiSummary');
    expect(card).not.toHaveProperty('aliases');
    expect(card.name).toBe('Bram');
  });

  it('reads a 3.3.3 card’s stat scripts with diary on the entity entry', () => {
    const stats = [{ id: 's', name: 'Mood', type: 'number', description: '', min: 0, max: 1, regen: 0, descriptors: [],
      scripts: [{ id: 'a', timing: 'after', code: 'diary("Tor", "Hm.");' }] }];
    expect(parseEntityCardData({ formamorphKind: 'entity', name: 'X', stats }).stats![0].scripts![0].code).toBe('entities.Tor.diary("Hm.");');
  });

  it('round-trips aliases, dropping empty/blank ones', () => {
    const card = buildEntityCardData({ id: 'z', name: 'Synthia', aliases: ['Matron', 'Em'] });
    expect(card.aliases).toEqual(['Matron', 'Em']);
    expect(parseEntityCardData(card).aliases).toEqual(['Matron', 'Em']);
    // A card whose aliases are all blank parses to no aliases field at all.
    expect(parseEntityCardData({ formamorphKind: 'entity', name: 'X', aliases: ['  ', ''] })).not.toHaveProperty('aliases');
    expect(buildEntityCardData({ id: 'q', name: 'Y', aliases: [] })).not.toHaveProperty('aliases');
  });

  it('bundles only the shared placeholders the entity actually uses, and reads them back on parse', () => {
    const eye = { id: 'eye', name: 'Eye Color', values: phValues(['Red', 'Blue']) };
    const unused = { id: 'unused', name: 'Weather', values: phValues(['Rain', 'Sun']) };
    const withChip: Entity = { id: 'y', name: 'Guard', aiDescription: 'Eyes: {{ph:eye:world:p1}}.' };
    const card = buildEntityCardData(withChip, [eye, unused]);
    expect(card.sharedPlaceholders).toEqual([eye]); // only the referenced one; `unused` excluded
    expect(card).not.toHaveProperty('placeholders'); // nothing of its own
    // Round-trips onto the parsed entity (which mints a fresh entity id but keeps the carried defs verbatim).
    const parsed = parseEntityCardData(card);
    expect(parsed.sharedPlaceholders).toEqual([eye]);
    expect(parsed.aiDescription).toContain('{{ph:eye:world:p1}}');
  });

  it('bundles the placeholders a name or an alias uses, not only the descriptions', () => {
    const town = { id: 'town', name: 'Town', values: phValues(['Sedge', 'Marrow']) };
    const beast = { id: 'beast', name: 'Beast', values: phValues(['Wolf']) };
    const unused = { id: 'unused', name: 'Weather', values: phValues(['Rain']) };
    // Nothing here has a description — without the name and alias being scanned, the card would carry
    // no defs and its chips would arrive pointing at ids the receiving world never had.
    const named: Entity = {
      id: 'z',
      name: 'Keeper {{ph:town:world:p1}}',
      aliases: ['the {{ph:beast:world:p2}}'],
    };
    const card = buildEntityCardData(named, [town, beast, unused]);
    expect(card.sharedPlaceholders).toEqual([town, beast]);
    expect(parseEntityCardData(card).name).toContain('{{ph:town:world:p1}}');
  });

  it('bundles the placeholders the pronouns use', () => {
    const pair = { id: 'pair', name: 'Pronouns', values: phValues(['she/her', 'he/him']) };
    const unused = { id: 'unused', name: 'Weather', values: phValues(['Rain']) };
    const card = buildEntityCardData({ id: 'p', name: 'Guard', pronouns: '{{ph:pair:world:p1}}' }, [pair, unused]);
    expect(card.sharedPlaceholders).toEqual([pair]);
    expect(parseEntityCardData(card).pronouns).toBe('{{ph:pair:world:p1}}');
  });

  it('writes the entity’s own placeholders as they are, and the shared defs they and its chips reach', () => {
    const weather = { id: 'weather', name: 'Weather', values: phValues(['Rain', 'Sun']) };
    const unused = { id: 'unused', name: 'Season', values: phValues(['Spring']) };
    // Eyes is Molly's own and never placed in her text; its value reaches the shared Weather.
    const eyes = { id: 'eyes', name: 'Eyes', values: phValues(['{{ph:weather:world:v1}} gray']) };
    const molly: Entity = { id: 'm', name: 'Molly', imageTags: 'woman, {{ph:unused:world:p3}}', placeholders: [eyes] };
    const card = buildEntityCardData(molly, [weather, unused, eyes]);
    expect(card.placeholders).toEqual([eyes]);
    expect(card.sharedPlaceholders).toEqual([weather, unused]);
    const parsed = parseEntityCardData(card);
    expect(parsed.placeholders).toEqual([eyes]);
    expect(parsed.sharedPlaceholders).toEqual([weather, unused]);
    // A card written before the split reads its placeholders as owned.
    expect(parseEntityCardData({ formamorphKind: 'entity', name: 'Old', placeholders: [weather] }).placeholders).toEqual([weather]);
  });

  it('carries a shared def only a pin reaches, so the pin still resolves after import', () => {
    const weather = { id: 'weather', name: 'Weather', values: phValues(['Rain', 'Sun']) };
    const unused = { id: 'unused', name: 'Season', values: phValues(['Spring']) };
    const mood = {
      id: 'mood',
      name: 'Mood',
      values: [{ id: 'v:wild', text: 'wild', pins: [{ placeholderId: 'weather', value: 'Rain' }] }],
    };
    // Nothing Molly writes places Weather; only Mood's pin reaches it.
    const molly: Entity = { id: 'm', name: 'Molly', placeholders: [mood] };
    const card = buildEntityCardData(molly, [weather, unused, mood]);
    expect(card.sharedPlaceholders).toEqual([weather]);
    expect(card.placeholders?.[0].values[0].pins).toEqual([{ placeholderId: 'weather', value: 'Rain' }]);
  });

  it('drops the folder reference from every def it carries — folders are the world’s', () => {
    const weather = { id: 'weather', name: 'Weather', values: phValues(['Rain']), groupId: 'sky' };
    const eyes = { id: 'eyes', name: 'Eyes', values: phValues(['gray']), groupId: 'body' };
    const molly: Entity = { id: 'm', name: '{{ph:weather:world:p1}}', placeholders: [eyes] };
    const card = buildEntityCardData(molly, [weather, eyes]);
    expect(card.placeholders?.[0]).not.toHaveProperty('groupId');
    expect(card.sharedPlaceholders?.[0]).not.toHaveProperty('groupId');
    expect(card.sharedPlaceholders?.[0].id).toBe('weather');
  });

  it('reads a library entity’s own pool, owned then shared, when no world pool is given', () => {
    const weather = { id: 'weather', name: 'Weather', values: phValues(['Rain']) };
    const eyes = { id: 'eyes', name: 'Eyes', values: phValues(['gray']) };
    const stored: Entity = { id: 's', name: '{{ph:weather:world:p1}}', placeholders: [eyes], sharedPlaceholders: [weather] };
    const card = buildEntityCardData(stored);
    expect(card.placeholders).toEqual([eyes]);
    expect(card.sharedPlaceholders).toEqual([weather]);
  });
});

describe('parseEntityCardData', () => {
  it('regenerates the id on every parse', () => {
    const raw = buildEntityCardData(entity);
    const a = parseEntityCardData(raw);
    const b = parseEntityCardData(raw);
    expect(a.id).not.toBe('orig-id');
    expect(a.id).not.toBe(b.id);
    // Only the carried extras come back; the primary is the card's own pixels, added by the importer.
    expect(a.images).toEqual([{ data: 'data:image/webp;base64,BBBB' }]);
    expect(a.name).toBe('Wren');
    expect(a.imageTags).toBe('woman, cloak, reeds');
  });

  it('rejects world, save, and dictionary payloads with distinct messages', () => {
    expect(() => parseEntityCardData({ formamorphKind: 'world' })).toThrow(/world/i);
    expect(() => parseEntityCardData({ formamorphKind: 'save' })).toThrow(/save/i);
    expect(() => parseEntityCardData({ formamorphKind: 'dictionary' })).toThrow(/dictionary/i);
    expect(() => parseEntityCardData({ foo: 1 })).toThrow(/not an entity card/i);
    expect(() => parseEntityCardData(null)).toThrow();
  });

  it('keeps a `global` row target and a stored owner (Q5, Q19)', () => {
    const owner = { kind: 'entity', id: 'w-ash', name: 'Ash' };
    const card = {
      formamorphKind: 'entity', name: 'Mara',
      traits: [{
        id: 't', name: 'Oath', requires: [{ all: [{ kind: 'trait', id: 'w-brave', owner }] }],
        statChanges: [{ statId: 'rage', value: 1, type: 'max', target: 'global' }, { statId: 'rage', value: 3, type: 'max' }],
      }],
    };
    const parsed = parseEntityCardData(card);
    const row = (n: number, amount: number) => ({ id: `t:${n}`, kind: 'stat', statId: 'rage', facet: 'max', amount });
    expect(parsed.traits![0].modifiers).toEqual([{ ...row(0, 1), target: 'global' }, row(1, 3)]);
    expect(parsed.traits![0].requires).toEqual([{ all: [{ kind: 'trait', id: 'w-brave', owner }] }]);
    expect(parseEntityCardData(JSON.parse(JSON.stringify(buildEntityCardData(parsed)))).traits![0].modifiers[0]).toMatchObject({ target: 'global' });
  });

  it('defaults a missing name', () => {
    expect(parseEntityCardData({ formamorphKind: 'entity' }).name).toBe('Imported Character');
  });
});

describe('embed → read → parse chain', () => {
  it('round-trips the text fields through a WebP card', () => {
    const bytes = embedEntityCard(fakeWebp(), JSON.stringify(buildEntityCardData(entity)), { w: 4, h: 4 });
    const json = readEntityCard(bytes);
    expect(json).not.toBeNull();
    const parsed = parseEntityCardData(JSON.parse(json as string));
    expect(parsed.name).toBe('Wren');
    expect(parsed.aiSummary).toBe('marsh guide');
    expect(parsed.type).toBe('guide');
    expect(parsed.id).not.toBe('orig-id');
  });
});

describe('importing a character card from a newer Formamorph', () => {
  const cardFile = (data: object) =>
    new File([embedEntityCard(fakeWebp(), JSON.stringify(data), { w: 4, h: 4 })], 'Wren.webp', { type: 'image/webp' });

  it('refuses a card in a newer format', async () => {
    const newer = { ...buildEntityCardData(entity), format: READABLE_FORMATS.entity + 1 };
    await expect(importCharacterFile(cardFile(newer))).rejects.toThrow('This entity requires a Formamorph update.');
  });

  it("opens a newer app's card whose shape this app reads, and a released card with only `version`", async () => {
    const { formamorphKind, name } = buildEntityCardData(entity);
    expect((await importCharacterFile(cardFile({ ...buildEntityCardData(entity), appVersion: '9.0.0' }))).entity.name).toBe('Wren');
    expect((await importCharacterFile(cardFile({ formamorphKind, version: '3.9.0', name }))).entity.name).toBe('Wren');
  });
});

describe('a character card’s Persona mark and pronouns', () => {
  const persona: Entity = { ...entity, persona: true, pronouns: 'she/her' };

  it('travel through a WebP card and come back on the import', () => {
    const bytes = embedEntityCard(fakeWebp(), JSON.stringify(buildEntityCardData(persona)), { w: 4, h: 4 });
    const parsed = parseEntityCardData(JSON.parse(readEntityCard(bytes) as string));
    expect(parsed.persona).toBe(true);
    expect(parsed.pronouns).toBe('she/her');
  });

  it('are left off a card for an entity without them', () => {
    const card = buildEntityCardData({ ...entity, persona: false, pronouns: '' });
    expect(card).not.toHaveProperty('persona');
    expect(card).not.toHaveProperty('pronouns');
    expect(parseEntityCardData(card)).not.toHaveProperty('persona');
    expect(parseEntityCardData(card)).not.toHaveProperty('pronouns');
  });

  it('drop junk values rather than import them', () => {
    const parsed = parseEntityCardData({ formamorphKind: 'entity', name: 'X', persona: 'yes', pronouns: 7 });
    expect(parsed).not.toHaveProperty('persona');
    expect(parsed).not.toHaveProperty('pronouns');
  });
});

/**
 * Listing tags on a character card.
 *
 * The card payload is an allowlist, not a spread — a field nobody adds to it is silently dropped on
 * export, which is exactly how somebody loses their tags by round-tripping a character through a file.
 */
describe('a character card’s tags', () => {
  it('travels with the card', () => {
    const built = buildEntityCardData({ ...entity, tags: ['npc', 'guide'] });

    expect(built.tags).toEqual(['npc', 'guide']);
    expect(parseEntityCardData(built).tags).toEqual(['npc', 'guide']);
  });

  it('is left off entirely when there are none', () => {
    // Absent rather than an empty array, like every other optional field on the card.
    expect(buildEntityCardData(entity)).not.toHaveProperty('tags');
    expect(parseEntityCardData(buildEntityCardData(entity))).not.toHaveProperty('tags');
  });

  it('stays separate from the image tags', () => {
    // `imageTags` is a booru string for the generator; these are what the catalog filters on. Reading one
    // as the other would tag a character with its own portrait prompt.
    const built = buildEntityCardData({ ...entity, tags: ['npc'] });

    expect(built.imageTags).toBe('woman, cloak, reeds');
    expect(built.tags).toEqual(['npc']);
  });

  it('drops junk in the list rather than importing it', () => {
    const parsed = parseEntityCardData({
      formamorphKind: ENTITY_FILE_KIND, version: '2.8.0', name: 'Wren',
      tags: ['npc', 7, '', null, '  '],
    });

    expect(parsed.tags).toEqual(['npc']);
  });
});

describe('a character card’s openings', () => {
  const withOpenings: Entity = {
    id: 'w',
    name: 'Wren',
    openings: [
      { id: 'o1', text: 'Wren waves from the jetty.', kind: 'narration' },
      { id: 'o2', text: 'I call out to Wren.', kind: 'action' },
    ],
    openingWeights: { o2: 3 },
  };

  it('come back in order under fresh ids, with the weights re-keyed', () => {
    const bytes = embedEntityCard(fakeWebp(), JSON.stringify(buildEntityCardData(withOpenings)), { w: 4, h: 4 });
    const parsed = parseEntityCardData(JSON.parse(readEntityCard(bytes) as string));
    const openings = parsed.openings ?? [];
    expect(openings.map((o) => [o.text, o.kind])).toEqual([
      ['Wren waves from the jetty.', 'narration'],
      ['I call out to Wren.', 'action'],
    ]);
    expect(openings.map((o) => o.id)).not.toContain('o1');
    expect(openings.map((o) => o.id)).not.toContain('o2');
    expect(parsed.openingWeights).toEqual({ [openings[1].id]: 3 });
  });

  it('keep each opening’s Self mark through a card round trip', () => {
    const entity: Entity = {
      id: 'w',
      name: 'Wren',
      openings: [
        { id: 'o1', text: 'I wake on the jetty.', kind: 'narration', self: true },
        { id: 'o2', text: 'Wren waves.', kind: 'narration' },
      ],
    };
    const bytes = embedEntityCard(fakeWebp(), JSON.stringify(buildEntityCardData(entity)), { w: 4, h: 4 });
    const openings = parseEntityCardData(JSON.parse(readEntityCard(bytes) as string)).openings ?? [];
    expect(openings.map((o) => [o.text, o.self === true])).toEqual([
      ['I wake on the jetty.', true],
      ['Wren waves.', false],
    ]);
    expect(openings[1]).not.toHaveProperty('self');
  });

  it('keep the stored user macro through a card round trip', () => {
    const entity: Entity = { id: 'w', name: 'Wren', openings: [{ id: 'o1', text: `Wren greets ${PLAYER_NAME.token}.`, kind: 'narration' }] };
    const bytes = embedEntityCard(fakeWebp(), JSON.stringify(buildEntityCardData(entity)), { w: 4, h: 4 });
    expect(parseEntityCardData(JSON.parse(readEntityCard(bytes) as string)).openings?.[0].text).toBe('Wren greets {{user}}.');
  });

  it('carry the shared placeholders an opening’s chips use', () => {
    const town = { id: 'town', name: 'Town', values: phValues(['Sedge']) };
    const unused = { id: 'unused', name: 'Weather', values: phValues(['Rain']) };
    const card = buildEntityCardData(
      { id: 'w', name: 'Wren', openings: [{ id: 'o1', text: 'Dawn in {{ph:town:world:p1}}.', kind: 'narration' }] },
      [town, unused],
    );
    expect(card.sharedPlaceholders).toEqual([town]);
  });

  it('are left off a card for an entity with none', () => {
    const card = buildEntityCardData({ id: 'q', name: 'Plain', openings: [] });
    expect(card).not.toHaveProperty('openings');
    expect(card).not.toHaveProperty('openingWeights');
  });

  it('are absent, with no error, on a card written before openings', () => {
    const parsed = parseEntityCardData({ formamorphKind: 'entity', name: 'Old' });
    expect(parsed).not.toHaveProperty('openings');
    expect(parsed).not.toHaveProperty('openingWeights');
  });

  it('drop junk rows rather than import them', () => {
    const parsed = parseEntityCardData({
      formamorphKind: 'entity',
      name: 'X',
      openings: [null, { text: 5 }, { id: 'a', text: 'Kept.', kind: 'bogus' }],
      openingWeights: 'heavy',
    });
    expect(parsed.openings?.map((o) => [o.text, o.kind])).toEqual([['Kept.', 'action']]);
    expect(parsed).not.toHaveProperty('openingWeights');
  });

  it('keep a known time and weather, and drop an unknown one', () => {
    const openings = [
      { id: 'a', text: 'Kept.', kind: 'narration', time: 'night', weather: 'rain' },
      { id: 'b', text: 'Plain.', kind: 'narration', time: 'teatime', weather: 7 },
    ];
    const parsed = parseEntityCardData({ formamorphKind: 'entity', name: 'X', openings }).openings!;
    expect(parsed[0]).toMatchObject({ time: 'night', weather: 'rain' });
    expect(parsed[1]).not.toHaveProperty('time');
    expect(parsed[1]).not.toHaveProperty('weather');
  });
});

/** Owned stats on a character card: stats, stat groups and stat links travel; a link names its Blueprint. */
describe('a character card’s owned stats', () => {
  const trust: Stat = { id: 'trust', name: 'Trust', type: 'number', description: '', min: 0, max: 50, value: 5, regen: 0, descriptors: [], groupId: 'bp' };
  const origin = { stats: [trust], statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const }] };
  const mood: Stat = { id: 'mood', name: 'Mood', type: 'number', description: '', min: 0, max: 10, value: 3, regen: 1, descriptors: [] };
  const ash: Entity = {
    id: 'ash', name: 'Ash',
    stats: [mood],
    statGroups: [{ id: 'g-feel', name: 'Feelings', parentId: null }],
    statLinks: [{ id: 'l1', originalId: 'trust', kind: 'stat', originalName: 'Old Name', groupId: null, overrides: { trust: { value: { value: 9, blueprint: 5 } } } }],
  };
  const roundTrip = (card: unknown) => parseEntityCardData(JSON.parse(JSON.stringify(card)));

  it('carries the owned stats, groups and links through the card, naming each link’s Blueprint', () => {
    const parsed = roundTrip(buildEntityCardData(ash, undefined, {}, undefined, { items: [], options: [], traits: [], traitGroups: [], entities: [ash], ...origin }));
    expect(parsed.stats).toEqual(ash.stats);
    expect(parsed.statGroups).toEqual(ash.statGroups);
    expect(parsed.statLinks).toEqual([{ ...ash.statLinks![0], originalName: 'Trust' }]);
  });

  it('adds to a world whose Blueprint has other ids by binding the link to the one carrying its name', () => {
    const parsed = roundTrip(buildEntityCardData(ash, undefined, {}, undefined, { items: [], options: [], traits: [], traitGroups: [], entities: [ash], ...origin }));
    const world = { items: [], options: [], traits: [], traitGroups: [], entities: [], stats: [{ ...trust, id: 'n-trust' }], statGroups: origin.statGroups };
    const added = adoptOwnedTraits(parsed, world);
    expect(added.statLinks![0]).toMatchObject({ originalId: 'n-trust', overrides: { 'n-trust': ash.statLinks![0].overrides!.trust } });
    expect(added.stats).toEqual(ash.stats);
  });

  it('fills a card that carries no stats with none', () => {
    const parsed = roundTrip(buildEntityCardData({ id: 'x', name: 'X' }));
    expect(parsed).not.toHaveProperty('stats');
    expect(parsed).not.toHaveProperty('statGroups');
    expect(parsed).not.toHaveProperty('statLinks');
  });

  it('keeps each list to the records it can hold and drops a malformed one', () => {
    const parsed = parseEntityCardData({
      formamorphKind: 'entity', name: 'X',
      stats: [mood, null, 'x', { name: 'No Id' }],
      statGroups: 'feelings',
      statLinks: [ash.statLinks![0], { id: 'no-original' }],
    });
    expect(parsed.stats).toEqual([mood]);
    expect(parsed).not.toHaveProperty('statGroups');
    expect(parsed.statLinks).toEqual([ash.statLinks![0]]);
  });
});

/** Owned traits on a character card: the card names what a Condition points at outside the entity. */
describe('a character card’s owned traits', () => {
  const tamer: Entity = {
    id: 'ash', name: 'Ash', persona: true,
    traitGroups: [{ id: 'g-bond', name: 'Bond', parentId: null, maxPicks: 1 }],
    traits: [
      { id: 't-tamed', name: 'Tamed', groupId: 'g-bond', modifiers: [], isDefault: true },
      {
        id: 't-oath', name: 'Oath', modifiers: [],
        requires: [
          { all: [{ kind: 'trait', id: 't-tamed' }, { kind: 'trait', id: 'w-paladin' }] },
          { all: [{ kind: 'playingAs', id: 'ash' }] },
        ],
      },
    ],
  };
  const origin = { items: [], options: [], traits: [{ id: 'w-paladin', name: 'Paladin', modifiers: [] }], traitGroups: [], entities: [tamer] };
  const roundTrip = (card: unknown) => parseEntityCardData(JSON.parse(JSON.stringify(card)));

  it('keeps inward ids and outward names through the card', () => {
    const parsed = roundTrip(buildEntityCardData(tamer, undefined, {}, undefined, origin));
    expect(parsed.traitGroups).toEqual(tamer.traitGroups);
    expect(parsed.traits!.map((t) => t.id)).toEqual(['t-tamed', 't-oath']);
    expect(parsed.traits![0].isDefault).toBe(true);
    expect(parsed.traits![1].requires).toEqual([
      { all: [{ kind: 'trait', id: 't-tamed' }, { kind: 'trait', id: 'w-paladin', name: 'Paladin' }] },
      { all: [{ kind: 'playingAs', id: SELF_ENTITY, name: 'Ash' }] },
    ]);
  });

  it('keeps a group hidden from the AI hidden through the card', () => {
    const hidden = { ...tamer, traitGroups: [{ ...tamer.traitGroups![0], aiVisible: false }] };
    const parsed = roundTrip(buildEntityCardData(hidden, undefined, {}, undefined, { ...origin, entities: [hidden] }));
    expect(parsed.traitGroups).toEqual(hidden.traitGroups);
  });

  it('binds on import to the one trait in the new world carrying the name', () => {
    const parsed = roundTrip(buildEntityCardData(tamer, undefined, {}, undefined, origin));
    const world = { items: [], options: [], traits: [{ id: 'n-paladin', name: 'Paladin', modifiers: [] }], traitGroups: [], entities: [] };
    const adopted = adoptOwnedTraits(parsed, world);
    expect(adopted.traits![1].requires).toEqual([
      { all: [{ kind: 'trait', id: 't-tamed' }, { kind: 'trait', id: 'n-paladin', name: 'Paladin' }] },
      { all: [{ kind: 'playingAs', id: parsed.id, name: 'Ash' }] },
    ]);
  });

  it('reads a card that stores the flat list as one row per entry, on owned traits and link overrides', () => {
    const paladin = { kind: 'trait', id: 'w-paladin', name: 'Paladin' };
    const parsed = parseEntityCardData({
      formamorphKind: 'entity', name: 'Old',
      traits: [{ id: 'o', name: 'Oath', modifiers: [], requires: [paladin, { kind: 'playingAs', id: 'ash' }] }],
      traitLinks: [{
        id: 'l', originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null,
        overrides: { smite: { requires: { value: [paladin], blueprint: [] } } },
      }],
    });
    expect(parsed.traits![0].requires).toEqual([{ all: [paladin] }, { all: [{ kind: 'playingAs', id: 'ash' }] }]);
    expect(parsed.traitLinks![0].overrides!.smite.requires).toEqual({ value: [{ all: [paladin] }], blueprint: [] });
  });

  it('reads stat effects as stored (Q9) and drops junk rows', () => {
    const parsed = parseEntityCardData({
      formamorphKind: 'entity', name: 'X',
      traits: [
        {
          id: 'a', name: 'A',
          modifiers: [{ id: 'r0', kind: 'stat', statId: 's', facet: 'min', amount: 5 }, { id: 'r1', kind: 'stat', statId: 7, facet: 'min', amount: 1 }, { id: 'r2', kind: 'stat', statId: 's', facet: 'sideways', amount: 1 }],
          statToggles: [{ statId: 's', enabled: true }, { statId: 's' }],
        },
        { id: 7, name: 'B' }, 'junk',
        { id: 'c', name: 'C', requires: [{ kind: 'weird', id: 'x' }, { all: [{ kind: 'weird' }] }, { all: [null, { kind: 'group', id: 'g' }] }] },
      ],
      traitGroups: [{ id: 'g', name: 'G', parentId: 5 }, null],
    });
    expect(parsed.traits).toEqual([
      // The card holds no stat `s`, so its toggle drops (spec ruling Q5).
      { id: 'a', name: 'A', modifiers: [{ id: 'r0', kind: 'stat', statId: 's', facet: 'min', amount: 5 }] },
      { id: 'c', name: 'C', modifiers: [], requires: [{ all: [{ kind: 'group', id: 'g' }] }] },
    ]);
    expect(parsed.traitGroups).toEqual([{ id: 'g', name: 'G', parentId: null }]);
  });

  it("keeps a Regen row's unit, and drops a unit that is unknown or on another facet", () => {
    const row = (id: string, facet: string, regenUnit?: string) => ({ id, kind: 'stat', statId: 's', facet, amount: -300, ...(regenUnit && { regenUnit }) });
    const parsed = parseEntityCardData({
      formamorphKind: 'entity', name: 'X',
      traits: [{ id: 'a', name: 'A', modifiers: [row('r0', 'regen', 'minutes'), row('r1', 'regen', 'fortnights'), row('r2', 'max', 'days')] }],
    });
    expect(parsed.traits![0].modifiers).toEqual([row('r0', 'regen', 'minutes'), row('r1', 'regen'), row('r2', 'max')]);
  });

  it('carries a Grant Skill row with its raw Skill id, on an own trait and on both sides of a Link override', () => {
    const grant = (skillId: string) => ({ id: skillId, kind: 'skill' as const, skillId });
    const granting: Entity = {
      id: 'wren', name: 'Wren', traits: [{ id: 'mage', name: 'Mage', modifiers: [grant('fireball')] }],
      traitLinks: [{
        id: 'l', originalId: 'w', kind: 'trait', originalName: 'W', groupId: null,
        overrides: { w: { modifiers: { value: [grant('smite')], blueprint: [grant('hex')] } } },
      }],
    };
    const card = JSON.parse(JSON.stringify(buildEntityCardData(granting, undefined, {}, undefined, { items: [], options: [], traits: [{ id: 'w', name: 'W', modifiers: [] }], traitGroups: [], entities: [granting] })));
    const parsed = parseEntityCardData(card);
    expect(parsed.traits![0].modifiers).toEqual([grant('fireball')]);
    expect(parsed.traitLinks![0].overrides!.w.modifiers).toEqual({ value: [grant('smite')], blueprint: [grant('hex')] });
    const junk = { formamorphKind: 'entity', name: 'X', traits: [{ id: 'a', name: 'A', modifiers: [{ id: 'g', kind: 'skill', skillId: 3 }] }] };
    expect(parseEntityCardData(junk).traits![0].modifiers).toEqual([]);
  });

  it('reads trait and Apply Effect rows and drops their junk', () => {
    const parsed = parseEntityCardData({
      formamorphKind: 'entity', name: 'X',
      traits: [{
        id: 'a', name: 'A',
        modifiers: [
          { id: 'r0', kind: 'trait', traitId: 'b' }, { id: 'r1', kind: 'trait', traitId: 3 },
          { id: 'r2', kind: 'effect', effectId: 'e', power: 2 }, { id: 'r3', kind: 'effect', effectId: 'e', power: -1 }, { id: 'r4', kind: 'effect' },
        ],
      }],
    });
    expect(parsed.traits![0].modifiers).toEqual([
      { id: 'r0', kind: 'trait', traitId: 'b' }, { id: 'r2', kind: 'effect', effectId: 'e', power: 2 }, { id: 'r3', kind: 'effect', effectId: 'e' },
    ]);
  });

  it('carries the entity’s Skill ids as they are, known to the receiving world or not', () => {
    const card = JSON.parse(JSON.stringify(buildEntityCardData({ ...entity, skills: ['drain', 'gone'] })));
    expect(card.skills).toEqual(['drain', 'gone']);
    expect(parseEntityCardData(card).skills).toEqual(['drain', 'gone']);
    expect(buildEntityCardData(entity)).not.toHaveProperty('skills');
    expect(parseEntityCardData({ formamorphKind: 'entity', name: 'X', skills: 'drain' })).not.toHaveProperty('skills');
  });

  it('are absent, with no error, on a card written before owned traits', () => {
    expect(buildEntityCardData(entity)).not.toHaveProperty('traits');
    const parsed = parseEntityCardData({ formamorphKind: 'entity', name: 'Old' });
    expect(parsed).not.toHaveProperty('traits');
    expect(parsed).not.toHaveProperty('traitGroups');
  });
});

describe('a character card’s trait mode, scripts and avatar pins', () => {
  const smiteScripts = [{ id: 'ls', name: 'Strike', timing: 'before', code: 'return 1;', order: 2 }] as const;
  const shaper: Entity = {
    id: 'ash', name: 'Ash',
    traits: [{
      id: 't-wolf', name: 'Wolf', modifiers: [], mode: 'hidden',
      scripts: [{ id: 'sc', name: 'Howl', timing: 'after', code: 'return 2;', order: 1 }, { id: 'sd', timing: 'start', code: '' }],
      morphPins: [{ name: 'Ears', value: 0.8 }],
      colorPins: [{ channel: 'eye', color: '#ffaa00' }, { channel: 'hair', color: '#222222' }],
    }],
    traitLinks: [{
      id: 'l', originalId: 'w-smite', kind: 'trait', originalName: 'Smite', groupId: null,
      overrides: { 'w-smite': { scripts: { value: [...smiteScripts], blueprint: [] } } },
    }],
  };
  const origin = { items: [], options: [], traits: [{ id: 'w-smite', name: 'Smite', modifiers: [] }], traitGroups: [], entities: [shaper] };
  const card = (traits: unknown[], traitLinks: unknown[] = []) => parseEntityCardData({ formamorphKind: 'entity', name: 'X', traits, traitLinks });

  it('keeps each field through an export and an import', () => {
    const parsed = parseEntityCardData(JSON.parse(JSON.stringify(buildEntityCardData(shaper, undefined, {}, undefined, origin))));
    expect(parsed.traits).toEqual(shaper.traits);
    expect(parsed.traitLinks![0].overrides).toEqual(shaper.traitLinks![0].overrides);
  });

  it('drops a field or an element with a wrong shape and imports the rest of the trait', () => {
    const parsed = card([
      {
        id: 'a', name: 'A', modifiers: [], mode: 'sometimes',
        scripts: [{ id: 's', timing: 'after', code: 'x;' }, { id: 's2', timing: 'gained', code: 'x;' }, { id: '', timing: 'after', code: 'x;' }, { id: 's3', timing: 'after' }, { id: 's4', timing: 'start', code: 'y;', name: 3, order: 'first' }],
        morphPins: [{ name: 'Ears', value: 1 }, { name: '', value: 1 }, { name: 'Tail', value: Infinity }, { name: 'Horn' }],
        colorPins: [{ channel: 'skin', color: '#00ff00' }, { channel: 'skin', color: '#0000ff' }, { channel: 'fur', color: '#000000' }, { channel: 'eye', color: 'red' }],
        aiDescription: 'kept',
      },
      { id: 'b', name: 'B', modifiers: [], mode: 'alwaysOn', scripts: 'none', morphPins: [{ name: 7, value: 1 }], colorPins: {} },
    ], [{
      id: 'l', originalId: 'o', kind: 'trait', originalName: 'O', groupId: null,
      overrides: { o: { scripts: { value: [{ id: 'z', timing: 'output', code: 'z;' }, 'junk'], blueprint: [] } }, p: { scripts: { value: [], blueprint: 'junk' } } },
    }]);
    expect(parsed.traits).toEqual([
      {
        id: 'a', name: 'A', modifiers: [], aiDescription: 'kept',
        scripts: [{ id: 's', timing: 'after', code: 'x;' }, { id: 's4', timing: 'start', code: 'y;' }],
        morphPins: [{ name: 'Ears', value: 1 }],
        colorPins: [{ channel: 'skin', color: '#00ff00' }],
      },
      { id: 'b', name: 'B', modifiers: [], mode: 'alwaysOn' },
    ]);
    expect(parsed.traitLinks![0].overrides).toEqual({ o: { scripts: { value: [{ id: 'z', timing: 'output', code: 'z;' }], blueprint: [] } } });
  });

  it('rewrites old script text on a trait and on a link scripts override, as on a stat', () => {
    const old = { id: 's', timing: 'after', code: 'diary("Tor", "Hm.");' };
    const parsed = card([{ id: 'a', name: 'A', modifiers: [], scripts: [old] }], [{
      id: 'l', originalId: 'o', kind: 'trait', originalName: 'O', groupId: null,
      overrides: { o: { scripts: { value: [old], blueprint: [old] } } },
    }]);
    const current = 'entities.Tor.diary("Hm.");';
    expect(parsed.traits![0].scripts![0].code).toBe(current);
    expect(parsed.traitLinks![0].overrides!.o.scripts).toEqual({ value: [{ ...old, code: current }], blueprint: [{ ...old, code: current }] });
  });
});

describe('Not Conditions on a character card', () => {
  it('carries the Not flag on owned traits and link overrides, and drops a flag that is not true', () => {
    const not = { kind: 'trait', id: 'w-paladin', name: 'Paladin', not: true } as const;
    const parsed = parseEntityCardData(JSON.parse(JSON.stringify({
      formamorphKind: 'entity', name: 'Rebel',
      traits: [{
        id: 'o', name: 'Oath', modifiers: [],
        requires: [{ all: [not, { kind: 'playingAs', id: 'ash', not: true }] }, { all: [{ kind: 'group', id: 'g', not: 'yes' }] }],
      }],
      traitLinks: [{
        id: 'l', originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null,
        overrides: { smite: { requires: { value: [{ all: [not] }], blueprint: [] } } },
      }],
    })));
    expect(parsed.traits![0].requires).toEqual([
      { all: [not, { kind: 'playingAs', id: 'ash', not: true }] },
      { all: [{ kind: 'group', id: 'g' }] },
    ]);
    expect(parsed.traitLinks![0].overrides!.smite.requires).toEqual({ value: [{ all: [not] }], blueprint: [] });
  });
});
