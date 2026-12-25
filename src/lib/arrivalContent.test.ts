// Real export and import; the stubbed canvas is deterministic, as one browser's encoder is.
import { describe, expect, it, vi } from 'vitest';
import type { Dictionary, Entity, Opening } from '@/types';

const webp = vi.hoisted(() => (payload: string): string => {
  const body = new TextEncoder().encode(payload);
  const pad = body.length & 1;
  const bytes = new Uint8Array(20 + body.length + pad);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('RIFF'), 0);
  view.setUint32(4, bytes.length - 8, true);
  bytes.set(new TextEncoder().encode('WEBPVP8 '), 8);
  view.setUint32(16, body.length, true);
  bytes.set(body, 20);
  return `data:image/webp;base64,${btoa(String.fromCharCode(...bytes))}`;
});

vi.mock('./imageOptim', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./imageOptim')>()),
  optimizeToWebpDataUrl: vi.fn(async (url: string) => webp(`encoded:${url}`)),
  measureDataUrl: vi.fn(async () => ({ w: 64, h: 64, bytes: 100 })),
}));
vi.mock('./morphArtCanvas', () => ({ morphCardImage: vi.fn(async (seed: string, name: string) => webp(`art:${seed}:${name}`)) }));

const { exportEntityCard, importCharacterFile, parseEntityCardData, buildEntityCardData } = await import('./entityFile');
const { buildDictionaryFile, parseDictionaryFile } = await import('./dictionaryFile');
const { CARD_OMITTED_FIELDS, mergeCardIntoHeld, sameArrivingContent } = await import('./arrivalContent');

const links = { source: { sourceId: 'listing-e', libraryId: 'lib-1' } };
const fromFile = { kind: 'file', links } as const;

/** The held entity exported, then read back the way the Main Menu reads a file. */
async function exportThenImport(held: Entity) {
  const blob = await exportEntityCard(held, undefined, links);
  return importCharacterFile(new File([blob], 'card.webp', { type: 'image/webp' }));
}

const openings = [
  { id: 'o1', name: 'Hello', text: 'Wren waves.', kind: 'narration' as const },
  { id: 'o2', text: 'Ask about the tide.', kind: 'action' as const },
];
const base: Entity = { id: 'lib-1', name: 'Wren', aiDescription: 'A ferry keeper.' };
const mood = (text: string) => [{ id: 'p1', name: 'mood', values: [{ id: 'v1', text }] }];

const copy = { id: 'p2', name: 'copy', values: [], blueprintId: 'p1' };

describe('sameArrivingContent for an unchanged export', () => {
  it.each<[string, Partial<Entity>]>([
    ['a WebP portrait', { images: [{ data: webp('face') }] }],
    ['a PNG portrait', { images: [{ data: 'data:image/png;base64,UE5H' }] }],
    ['a JPEG portrait', { images: [{ data: 'data:image/jpeg;base64,SlBH' }] }],
    ['no portrait', {}],
    ['a second picture and no other change', { images: [{ data: webp('face') }, { data: webp('back') }] }],
    ['the card art stored as its portrait', { images: [{ data: webp('art:listing-e:Wren') }] }],
    ['openings and their weights', { openings, openingWeights: { o1: 3, o2: 0 } }],
    ['an opening\'s time and weather', { openings: [{ ...openings[0], time: 'night', weather: 'rain' }] }],
    ['the User\'s Default Avatar', { vrmPick: { kind: 'default' } }],
    ['a placeholder', { aiDescription: '{{ph:p1:world:x1}}', placeholders: mood('calm') }],
    ['fields a card cannot carry', { kind: 'unique', strangerName: 'A woman', relationships: [{ targetId: 'x', label: 'friend' }] }],
  ])('reads %s as the same content', async (_case, over) => {
    const held = { ...base, ...over };
    const { entity } = await exportThenImport(held);

    expect(await sameArrivingContent(entity, held, fromFile)).toBe(true);
  });

  it('reads an unchanged dictionary as the same content', async () => {
    const held: Dictionary = { id: 'lib-2', name: 'Lore', entries: [{ id: 'd1', name: 'Tide', key: ['tide'], value: '{{ph:p1:world:x1}}' }], placeholders: mood('calm') };
    const file = parseDictionaryFile(JSON.parse(JSON.stringify(buildDictionaryFile(held, undefined, links))));

    expect(await sameArrivingContent(file, held, fromFile)).toBe(true);
  });
});

describe('sameArrivingContent for a change', () => {
  it.each<[string, Partial<Entity>, Partial<Entity>]>([
    ['a placeholder value', { aiDescription: '{{ph:p1:world:x1}}', placeholders: mood('calm') }, { placeholders: mood('furious') }],
    ['a shared placeholder value', { aiDescription: '{{ph:p1:world:x1}}', sharedPlaceholders: mood('calm') }, { sharedPlaceholders: mood('furious') }],
    ['a blueprint value', { blueprints: mood('calm'), placeholders: [copy] }, { blueprints: mood('furious') }],
    ['the portrait', { images: [{ data: webp('face') }] }, { images: [{ data: webp('mask') }] }],
    ['a portrait where the held one has none', {}, { images: [{ data: webp('face') }] }],
    ['an opening weight', { openings, openingWeights: { o1: 3 } }, { openingWeights: { o1: 4 } }],
    ['the Avatar pick', {}, { vrmPick: { kind: 'default' } }],
  ])('reads %s as different', async (_case, over, change) => {
    const held = { ...base, ...over };
    const { entity } = await exportThenImport(held);

    expect(await sameArrivingContent({ ...entity, ...change }, held, fromFile)).toBe(false);
  });

  it.each<[string, Partial<Opening>]>([
    ['time', { time: 'morning' }],
    ['weather', { weather: 'snow' }],
  ])('reads a card with another opening %s as different', async (_field, change) => {
    const start: Opening = { ...openings[0], time: 'night', weather: 'rain' };
    const { entity } = await exportThenImport({ ...base, openings: [{ ...start, ...change }] });

    expect(await sameArrivingContent(entity, { ...base, openings: [start] }, fromFile)).toBe(false);
  });

  it('reads a listing that restores a field a card drops as different', async () => {
    const held = { ...base };

    expect(await sameArrivingContent({ ...base, strangerName: 'A woman' }, held, { kind: 'listing' })).toBe(false);
    expect(await sameArrivingContent({ ...base, id: 'listing-content' }, held, { kind: 'listing' })).toBe(true);
  });

  it('answers different when the held picture cannot be read', async () => {
    const held = { ...base, images: [{ data: 'https://unreachable.invalid/face.webp' }] };
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await sameArrivingContent(base, held, fromFile)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
      quiet.mockRestore();
    }
  });
});

describe('mergeCardIntoHeld', () => {
  const gated = (openingId: string) => [{ all: [{ kind: 'opening' as const, openings: [{ ownerId: 'lib-1', openingId }] }] }];
  const routine = {
    id: 'r1', name: 'Routine 1', requires: gated('o2'),
    starts: [{ id: 's1', place: 'loc-1', weight: 1, schedule: [] }],
  };

  it('keeps every field a card cannot carry', async () => {
    const omitted: Partial<Entity> = {
      personaOnly: true, strangerName: 'A woman', strangerDescription: 'Hooded.', kind: 'unique', routines: [routine],
      relationships: [{ targetId: 'x', label: 'friend' }], knownIn: 'nowhere', locationRefs: [{ id: 'loc-1', name: 'Dock' }],
    };
    const held = { ...base, ...omitted };
    const { entity, openingIds } = await exportThenImport(held);

    const merged = await mergeCardIntoHeld({ ...entity, aiDescription: 'Changed.' }, held, { links, openingIds });

    expect(merged).toMatchObject({ ...omitted, id: 'lib-1', aiDescription: 'Changed.' });
  });

  it('keeps the held opening ids, by the carried id and then by identical content', async () => {
    const held = { ...base, openings, openingWeights: { o1: 3 }, routines: [routine] };
    const sent = [
      { ...openings[0], text: 'Wren bows.' },
      { ...openings[1], id: 'elsewhere' },
      { id: 'o9', text: 'Something new.', kind: 'action' as const },
    ];
    const { entity, openingIds } = await exportThenImport({ ...base, openings: sent, openingWeights: { o1: 3, o9: 2 } });

    const merged = await mergeCardIntoHeld(entity, held, { links, openingIds });
    const ids = merged.openings!.map((o) => o.id);

    expect(ids.slice(0, 2)).toEqual(['o1', 'o2']);
    expect(['o1', 'o2']).not.toContain(ids[2]);
    expect(merged.openingWeights).toEqual({ o1: 3, [ids[2]]: 2 });
    // The kept Routine Condition names an opening the merged entity still has.
    expect(ids).toContain((merged.routines![0].requires![0].all[0] as { openings: { openingId: string }[] }).openings[0].openingId);
  });

  it('brings an opening\'s time and weather with the card', async () => {
    const held: Entity = { ...base, openings: [{ ...openings[0], time: 'night', weather: 'rain' }] };
    const { entity, openingIds } = await exportThenImport({ ...held, aiDescription: 'Changed.' });

    expect((await mergeCardIntoHeld(entity, held, { links, openingIds })).openings).toEqual(held.openings);
  });

  it('matches openings that differ only by time or weather to their own held ids', async () => {
    const held: Entity = { ...base, openings: [
      { ...openings[0], id: 'night', time: 'night' }, { ...openings[0], id: 'dawn', time: 'dawn' },
      { ...openings[0], id: 'rain', weather: 'rain' }, { ...openings[0], id: 'snow', weather: 'snow' },
    ] };
    const sent = [...held.openings!].reverse().map((opening, i) => ({ ...opening, id: `other-${i}` }));
    const { entity, openingIds } = await exportThenImport({ ...base, openings: sent });

    const merged = await mergeCardIntoHeld(entity, held, { links, openingIds });

    expect(merged.openings!.map((o) => o.id)).toEqual(['snow', 'rain', 'dawn', 'night']);
  });

  it('keeps no portrait when the card picture is the drawn art, whatever the held one is', async () => {
    const { entity } = await exportThenImport(base);

    expect((await mergeCardIntoHeld(entity, { ...base, images: [{ data: webp('face') }] }, { links })).images).toBeUndefined();
  });

  it('keeps no portrait when the art was read before the picture was resized', async () => {
    const { entity } = await exportThenImport(base);
    const resized = { ...entity, images: [{ data: webp('smaller') }] };
    const held = { ...base, images: [{ data: webp('face') }] };

    expect((await mergeCardIntoHeld(resized, held, { links, artPortrait: true })).images).toBeUndefined();
    expect(await sameArrivingContent(resized, base, { ...fromFile, artPortrait: true })).toBe(true);
  });

  it('keeps the blueprint behind a placeholder copy only a kept field uses', async () => {
    const held = { ...base, strangerName: '{{ph:p2:world:x1}}', placeholders: [copy], blueprints: mood('calm') };
    const { entity, openingIds } = await exportThenImport(base);

    const merged = await mergeCardIntoHeld(entity, held, { links, openingIds });

    expect(merged.placeholders).toEqual([copy]);
    expect(merged.blueprints).toEqual(mood('calm'));
  });

  it('keeps the card picture when nothing names the art seed', async () => {
    const { entity } = await exportThenImport(base);

    expect((await mergeCardIntoHeld(entity, base, { links: {} })).images).toHaveLength(1);
  });

  it('keeps a placeholder only a kept field uses', async () => {
    const held = { ...base, strangerName: '{{ph:p1:world:x1}}', sharedPlaceholders: mood('calm') };
    // Another copy of the item, whose file never named the placeholder.
    const { entity, openingIds } = await exportThenImport(base);

    const merged = await mergeCardIntoHeld(entity, held, { links, openingIds });

    expect(merged.sharedPlaceholders).toEqual(mood('calm'));
  });
});

describe('mergeCardIntoHeld and a kept field’s Pins', () => {
  it('keeps the placeholders a kept field reaches through a value’s Pin and that Pin’s text', async () => {
    const ph = (id: string, values: { text: string; pins?: { placeholderId: string; value: string }[] }[]) =>
      ({ id, name: id, values: values.map((v, i) => ({ id: `${id}-${i}`, ...v })) });
    const held: Entity = {
      ...base, strangerName: '{{ph:p1:world:x1}}',
      sharedPlaceholders: [
        ph('p1', [{ text: 'masked', pins: [{ placeholderId: 'p2', value: '{{ph:p3:world:x3}}' }] }]),
        ph('p2', [{ text: 'calm' }]), ph('p3', [{ text: 'tide' }]), ph('p4', [{ text: 'unused' }]),
      ],
    };
    const { entity, openingIds } = await exportThenImport(held);

    const merged = await mergeCardIntoHeld(entity, held, { links, openingIds });

    expect(merged.sharedPlaceholders?.map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('keeps what a kept Copy’s reworded value names when the card no longer has the Copy', async () => {
    const reworded = {
      id: 'p1', name: 'garb', blueprintId: 'bp', values: [],
      valueOverrides: { v: { text: { value: '{{ph:p2:world:x2}}', blueprint: 'robe' } } },
    };
    const held: Entity = {
      ...base, strangerName: '{{ph:p1:world:x1}}', placeholders: [reworded],
      sharedPlaceholders: [{ id: 'p2', name: 'cloth', values: [{ id: 'v2', text: 'wool' }] }],
    };
    const { entity, openingIds } = await exportThenImport(base);

    const merged = await mergeCardIntoHeld(entity, held, { links, openingIds });

    expect(merged.sharedPlaceholders?.map((p) => p.id)).toEqual(['p2']);
  });
});

describe('the fields a card cannot carry', () => {
  it('together with the card cover every entity field', () => {
    // `Required` fails typecheck for a new field; this test then fails until the card or the list covers it.
    const full: Required<Entity> = {
      id: 'lib-1', name: 'Wren', aliases: ['W'], pronouns: 'they/them', quoteColor: 'blue', persona: true, personaOnly: true,
      customPersona: true, body: { kind: 'default' } as unknown as Required<Entity>['body'], type: 'person',
      strangerName: 'A woman', strangerDescription: 'Hooded.', playerDescription: 'p', aiDescription: '{{ph:p3:world:x2}}', aiSummary: 's',
      images: [{ data: webp('face') }], tags: ['t'], imageTags: 'i', sound: { data: 'data:audio/mp3;base64,AA', type: 'audio/mp3' },
      model: { data: 'data:model;base64,AA', type: 'model' }, vrmPick: { kind: 'default' }, locations: ['loc-1'],
      enabledWhen: [{ all: [{ kind: 'playingAs', id: 'x' }] }], kind: 'unique', routines: [], knownIn: 'nowhere', onMap: 'never',
      relationships: [{ targetId: 'x', label: 'friend' }], skills: ['sk-1'], groupId: 'g', order: 1,
      placeholders: [copy], openings, openingWeights: { o1: 2 },
      traits: [{ id: 't1', name: 'T', modifiers: [] }], traitGroups: [{ id: 'tg', name: 'G', parentId: null }],
      traitLinks: [{ id: 'tl', originalId: 'o', originalName: 'O', kind: 'trait', groupId: null }],
      traitPlacement: { groupId: null, order: 0 },
      stats: [{ id: 'st', name: 'S' } as unknown as Required<Entity>['stats'][number]],
      statGroups: [{ id: 'sg', name: 'G' } as unknown as Required<Entity>['statGroups'][number]],
      statLinks: [{ id: 'sl', originalId: 'o', originalName: 'O', kind: 'stat', groupId: null } as unknown as Required<Entity>['statLinks'][number]],
      statPlacement: { groupId: null, order: 0 },
      sharedPlaceholders: [{ id: 'p3', name: 'sky', values: [] }], blueprints: mood('calm'), locationRefs: [{ id: 'loc-1', name: 'Dock' }],
      link: {},
    };
    // The card's text holds the Avatar pick, which import adopts apart from the parsed entity.
    const card = buildEntityCardData(full, [...full.placeholders, ...full.sharedPlaceholders]);
    const read = parseEntityCardData(JSON.parse(JSON.stringify(card)), webp('face'));
    const carried = new Set([...Object.keys(read), ...(card.vrmPick ? ['vrmPick'] : [])]);
    // A parsed card has a fresh id, so the held one is kept.
    carried.delete('id');
    const omitted = new Set<string>(CARD_OMITTED_FIELDS);

    expect(Object.keys(full).filter((field) => !carried.has(field) && !omitted.has(field))).toEqual([]);
    expect(CARD_OMITTED_FIELDS.filter((field) => carried.has(field))).toEqual([]);
  });
});
