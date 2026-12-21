// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  commitArrival, heldState, judgeArrival, settleArrival,
  type Arrival, type OpenArrival,
} from './libraryArrival';
import { NEWER_CONTENT_ERROR, READABLE_FORMATS, stampContent } from './contentFormat';
import { buildDictionaryFile } from './dictionaryFile';
import { buildEntityCardData } from './entityFile';
import { LIBRARIES, libraryItemData, libraryLines, type LibraryKind, type ListingOrigin } from './librarySources';
import { libraryRevision, type LinkableContent } from './linkedContent';
import { STORE_TARGETS } from './backupRestore';
import type { IdRecord } from './backupIndex';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import type { CommunityLink, Dictionary, Entity, LibraryDetails } from '@/types';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));

const KINDS = ['entity', 'dictionary'] as const;

const origin: ListingOrigin = {
  kind: 'listing', sourceId: 'listing-1', name: 'Sedge', sourceUpdatedAt: 'T9', authorId: 'u-ann', authorName: 'ann',
};

/** Published content, which carries the publisher's own id. */
const content = (kind: LibraryKind, text: string, over: object = {}): LinkableContent => ({
  id: 'from-the-publisher', name: 'Sedge',
  ...(kind === 'entity' ? { aiDescription: text } : { entries: [{ id: 'd1', name: 'Tide', key: ['tide'], value: text }] }),
  ...over,
} as unknown as Entity | Dictionary);

const OLD = '2026-01-01T00:00:00.000Z';
type Held = CommunityLink & { libraryDetails?: LibraryDetails; data?: object };

/** Write a held record as a backup restore does: as it is, format stamp included. */
async function hold(kind: LibraryKind, text: string, { data, ...fields }: Held = {}): Promise<void> {
  const target = STORE_TARGETS[kind === 'entity' ? 'entities' : 'dictionaries'];
  const db = await target.open();
  try {
    await target.write(db, [{
      id: 'held', name: 'Sedge', createdAt: OLD, sourceId: 'listing-1', downloadedAt: OLD, sourceUpdatedAt: 'T1', dirty: false,
      libraryDetails: { author: 'ann' }, ...fields, data: { ...content(kind, text), id: 'held', ...data },
    } as IdRecord]);
  } finally {
    db.close();
  }
}

const rows = (kind: LibraryKind) => LIBRARIES[kind].list();
const remove = (kind: LibraryKind, id: string) => (
  kind === 'entity' ? EntityStorageService.deleteEntity(id) : DictionaryStorageService.deleteDictionary(id));

const textOf = async (kind: LibraryKind, id: string) => {
  const data = await libraryItemData(kind, id);
  return data && ('entries' in data ? data.entries[0].value : data.aiDescription);
};

/** The arrival as one a commit takes; a locked one fails the test. */
const open = (arrival: Arrival): OpenArrival => {
  if (arrival.verdict === 'locked') throw new Error('the arrival is locked');
  return arrival;
};

const stored = async (arrival: Arrival, options?: { revision?: string }) => {
  const result = await commitArrival(open(arrival), options);
  if (result.status !== 'stored') throw new Error('the commit was stale');
  return result;
};

const arrive = async (kind: LibraryKind, arriving: LinkableContent, from = origin) => stored(await judgeArrival(kind, arriving, from));

beforeEach(async () => {
  for (const kind of KINDS) for (const row of await rows(kind)) await remove(kind, row.id);
});

describe.each(KINDS)('a listing arriving as %s', (kind) => {
  const newer = { format: READABLE_FORMATS[kind] + 1 };

  /** What the library holds, the verdict, what is known before the fetch, and what the item is after a commit. */
  it.each<[string, Held | null, string, Arrival['verdict'], Arrival['verdict'], 'new' | 'kept' | null]>([
    ['nothing', null, '', 'new', 'new', 'new'],
    ['the same content, never edited', {}, 'A', 'same', 'replaceable', 'kept'],
    ['the same content, with an older edit stamp', { editedAt: '2026-02-02T00:00:00.000Z' }, 'A', 'same', 'replaceable', 'kept'],
    ['the same content, marked as edited', { dirty: true, editedAt: '2026-02-02T00:00:00.000Z' }, 'A', 'same', 'edited', 'kept'],
    ['other content', {}, 'B', 'replaceable', 'replaceable', 'new'],
    ['other content that was edited', { dirty: true, editedAt: '2026-02-02T00:00:00.000Z' }, 'B', 'edited', 'edited', 'new'],
    ['a copy this app cannot read', { data: newer }, 'B', 'replaceable', 'replaceable', 'new'],
    ['an edited copy this app cannot read', { data: newer, dirty: true }, 'B', 'locked', 'locked', null],
  ])('over %s', async (_case, held, text, verdict, before, after) => {
    if (held) await hold(kind, text, held);
    const was = await rows(kind);

    expect((await heldState(kind, origin)).verdict).toBe(before);
    const arrival = await judgeArrival(kind, content(kind, 'A'), origin);
    expect(arrival.verdict).toBe(verdict);
    expect(await rows(kind)).toEqual(was);
    if (arrival.verdict === 'locked') {
      expect(arrival.format).toBe(newer.format);
      return;
    }

    const { item, content: kept } = await stored(arrival);

    const now = await rows(kind);
    expect(now).toHaveLength(1);
    expect(now[0]).toMatchObject({
      id: item.id, name: 'Sedge', dirty: false, sourceId: 'listing-1', sourceUpdatedAt: 'T9',
      sourceAuthorId: 'u-ann', sourceAuthorName: 'ann',
    });
    expect(now[0].downloadedAt).not.toBe(OLD);
    expect(now[0].lockedFormat).toBeUndefined();
    // The revision a world copy will hold is the one a later library read computes.
    expect(item.revision).toBe(libraryRevision(now[0]));
    if (held) {
      expect(item.id).toBe('held');
      expect(item.revision === libraryRevision(was[0])).toBe(after === 'kept');
    }
    expect(await textOf(kind, item.id)).toBe('A');
    expect(await libraryItemData(kind, item.id)).toEqual(expect.objectContaining(kept));
  });

  it('gets a record id of its own, and a listing that shares a content id gets another', async () => {
    const first = await arrive(kind, content(kind, 'A'));
    const second = await arrive(kind, content(kind, 'A'), { ...origin, sourceId: 'listing-2' });

    expect(first.item.id).not.toBe('from-the-publisher');
    expect(second.item.id).not.toBe(first.item.id);
    expect(await rows(kind)).toHaveLength(2);
  });

  it('takes the listing name when the content has a blank one, and a repeat is the same content', async () => {
    const blank = content(kind, 'A', { name: '  ' });

    expect((await arrive(kind, blank)).item.name).toBe('Sedge');
    expect((await judgeArrival(kind, blank, origin)).verdict).toBe('same');
  });

  it('falls back to the untitled text when neither has a name', async () => {
    const { item } = await arrive(kind, content(kind, 'A', { name: '' }), { ...origin, name: ' ' });

    expect(item.name).toBe('Untitled');
  });

  it('refuses content in a newer format and stores nothing', async () => {
    await expect(judgeArrival(kind, content(kind, 'A', newer), origin)).rejects.toMatchObject({ name: NEWER_CONTENT_ERROR, kind });
    expect(await rows(kind)).toEqual([]);
  });

  it('stores a newer app\'s content in a shape this app reads, without the stamp', async () => {
    const { content: kept } = await arrive(kind, { ...stampContent(kind, content(kind, 'A')), appVersion: '9.0.0' } as unknown as LinkableContent);

    for (const field of ['format', 'formamorphKind', 'appVersion']) expect(kept).not.toHaveProperty(field);
  });

  it('writes nothing over an item that changed after the judgment, and answers with the new verdict', async () => {
    await hold(kind, 'B');
    const arrival = await judgeArrival(kind, content(kind, 'A'), origin);
    await hold(kind, 'Mine', { dirty: true, editedAt: '2026-03-03T00:00:00.000Z' });

    const result = await commitArrival(open(arrival));

    expect(result).toMatchObject({ status: 'stale', arrival: { verdict: 'edited', held: { revision: '2026-03-03T00:00:00.000Z' } } });
    expect(await textOf(kind, 'held')).toBe('Mine');
  });

  // The early check cannot see a change made after it. Only the check inside the write can.
  it.each(['changed', 'gone', 'arrived'])('writes nothing when the item %s right before the write', async (change) => {
    if (change !== 'arrived') await hold(kind, 'B');
    const arrival = open(await judgeArrival(kind, content(kind, 'A'), origin));
    const real = LIBRARIES[kind].storeIf;
    const spy = vi.spyOn(LIBRARIES[kind], 'storeIf').mockImplementationOnce(async (record, guard) => {
      if (change === 'gone') await remove(kind, 'held');
      else await hold(kind, 'Mine', { dirty: true, editedAt: '2026-03-03T00:00:00.000Z' });
      return real(record, guard);
    });

    const result = await commitArrival(arrival);
    spy.mockRestore();

    expect(result).toMatchObject({ status: 'stale', arrival: { verdict: change === 'gone' ? 'new' : 'edited' } });
    expect((await rows(kind)).map((row) => row.id)).toEqual(change === 'gone' ? [] : ['held']);
    if (change !== 'gone') expect(await textOf(kind, 'held')).toBe('Mine');
  });

  it('stores one item when two downloads of a new listing finish together', async () => {
    const [a, b] = await Promise.all([judgeArrival(kind, content(kind, 'A'), origin), judgeArrival(kind, content(kind, 'A'), origin)]);

    const results = await Promise.all([commitArrival(open(a)), commitArrival(open(b))]);

    expect(results.map((result) => result.status).sort()).toEqual(['stale', 'stored']);
    expect(await rows(kind)).toHaveLength(1);
  });

  it.each([null, {}])('takes the caller\'s revision, and a repeat with it succeeds (held: %o)', async (held) => {
    if (held) await hold(kind, 'B', held);
    const arrival = await judgeArrival(kind, content(kind, 'A'), origin);
    const revision = '2026-05-05T00:00:00.000Z';

    const first = await stored(arrival, { revision });
    const again = await stored(arrival, { revision });

    expect(first.item.revision).toBe(revision);
    expect(again.item).toEqual(first.item);
    expect((await rows(kind)).map(libraryRevision)).toEqual([revision]);
  });

  it('gives a replacement in the held copy\'s own millisecond another revision', async () => {
    await hold(kind, 'B');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(OLD) });
    try {
      expect((await arrive(kind, content(kind, 'A'))).item.revision).not.toBe(OLD);
    } finally {
      vi.useRealTimers();
    }
  });

  it('is stale on a repeat after an edit, so the edit stays', async () => {
    await hold(kind, 'B');
    const arrival = await judgeArrival(kind, content(kind, 'A'), origin);
    const revision = '2026-05-05T00:00:00.000Z';
    await stored(arrival, { revision });
    await hold(kind, 'Mine', { dirty: true, editedAt: '2026-06-06T00:00:00.000Z' });

    expect(await commitArrival(open(arrival), { revision })).toMatchObject({ status: 'stale', arrival: { verdict: 'edited' } });
    expect(await textOf(kind, 'held')).toBe('Mine');
  });

  it('keeps the credits through a stale answer', async () => {
    await hold(kind, 'B');
    const arrival = await judgeArrival(kind, content(kind, 'A', { author: 'River Quill' }), origin);
    await hold(kind, 'C', { editedAt: '2026-03-03T00:00:00.000Z' });

    const result = await commitArrival(open(arrival));

    expect(result.status === 'stale' && result.arrival.libraryDetails).toEqual({ author: 'River Quill' });
  });

  it.each([[undefined, 'ann'], ['  ', 'ann'], ['River Quill', 'River Quill']])('credits %o as %s, in the library and in an export', async (author, credit) => {
    const { item, content: kept } = await arrive(kind, content(kind, 'A', { author }));
    const [row] = await rows(kind);

    expect(kept).not.toHaveProperty('author');
    expect(libraryLines(row).authorLine).toBe(credit);
    const file = 'entries' in kept
      ? buildDictionaryFile(kept, undefined, {}, row.libraryDetails)
      : buildEntityCardData(kept, undefined, {}, row.libraryDetails);
    expect(file.author).toBe(credit);
    expect(item.id).toBe(row.id);
  });

  it('writes new credits on the same content and keeps the revision', async () => {
    await hold(kind, 'A');

    const { item } = await arrive(kind, content(kind, 'A', { author: 'River Quill' }));

    expect((await rows(kind))[0].libraryDetails).toEqual({ author: 'River Quill' });
    expect(item.revision).toBe(OLD);
  });

  it.each<[string, Held, string, string, boolean]>([
    ['an edited copy with other content', { dirty: true }, 'B', 'ann', true],
    ['an edited copy that differs only in credits', { dirty: true }, 'A', 'River Quill', true],
    ['an edited copy that matches', { dirty: true }, 'A', 'ann', false],
    ['an unedited copy with other credits', {}, 'A', 'River Quill', false],
    ['an unedited copy with other content', {}, 'B', 'ann', false],
  ])('%s: settling it asks only when changes would go', async (_case, held, text, author, asks) => {
    await hold(kind, text, held);

    const was = await rows(kind);
    const arrival = await judgeArrival(kind, content(kind, 'A', { author }), origin);

    const settled = await settleArrival(arrival);

    expect(settled.status).toBe(asks ? 'edited' : 'stored');
    if (!asks) return;
    expect(await rows(kind)).toEqual(was);
    expect((await settleArrival(arrival, 'an older revision')).status).toBe('edited');
    expect((await settleArrival(arrival, libraryRevision(was[0]))).status).toBe('stored');
    expect((await rows(kind))[0]).toMatchObject({ dirty: false, libraryDetails: { author } });
  });
});
