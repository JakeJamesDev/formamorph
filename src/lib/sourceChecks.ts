/**
 * Missing sources: which of a world's copies follow a published source, what a check said about each one,
 * and the three repairs a copy can take.
 *
 * Pure. The check itself is network work the caller does; its answers arrive here as data, so the editor's
 * issue list and the main menu's gate read one module and cannot disagree about what is missing.
 */
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';
import { unlink, type LibrarySource, type LinkableContent } from '@/lib/linkedContent';
import type { LibraryKind } from '@/lib/librarySources';
import type { Dictionary, Entity } from '@/types';

/**
 * What a check said about one source.
 *
 * `not_found` is a definite answer: the source is gone. Every other failure is `unavailable`, which says
 * only that this check could not reach it — a network error is not evidence that anything was deleted.
 */
export type SourceCheckStatus = 'ok' | 'not_found' | 'unavailable';

/** Listing id to what the check said about it. */
export type SourceCheckResults = Readonly<Record<string, SourceCheckStatus>>;

/** A world as this module reads and rewrites it: the two lists its copies live in. */
export interface SourceCheckWorld {
  entities?: Entity[];
  dictionaries?: Dictionary[];
}

/** One copy in a world that follows a published source. */
export interface SourceCopy {
  /** The copy's own id in this world — what a repair addresses and what the editor opens. */
  id: string;
  name: string;
  kind: LibraryKind;
  /** The listing the copy follows. */
  sourceId: string;
  /** The source's name as the link recorded it, so a gone source can still be named. */
  sourceName: string;
  /** The world's own listing declares this source required. */
  required: boolean;
}

/** One copy whose source the check could not confirm. */
export interface MissingSource extends SourceCopy {
  status: 'not_found' | 'unavailable';
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * Every copy in `world` that follows a published source, in the order the world's lists name them.
 *
 * A copy with no listing behind it is not here: only a published source can be checked, and a library item
 * that was never published has nothing on a server to ask about.
 *
 * @param world - The world's content
 * @param required - The listing ids the world's own listing declares required
 * @returns One row per copy, entities before dictionaries
 */
export function linkedSourceCopies(
  world: SourceCheckWorld | null | undefined, required: Iterable<string> = [],
): SourceCopy[] {
  const needed = new Set([...required].map(text).filter(Boolean));
  const rows: SourceCopy[] = [];
  const add = (kind: LibraryKind, item: Entity | Dictionary) => {
    const sourceId = text(item.link?.sourceId);
    if (!sourceId) return;
    rows.push({
      id: item.id,
      name: text(item.name) || i18n.t(($) => $.game.sourceChecks.untitled),
      kind,
      sourceId,
      sourceName: text(item.link?.sourceName) || text(item.name) || i18n.t(($) => $.game.sourceChecks.untitled),
      required: needed.has(sourceId),
    });
  };
  for (const entity of world?.entities ?? []) add('entity', entity);
  for (const book of world?.dictionaries ?? []) add('dictionary', book);
  return rows;
}

/** The copies whose source the check could not confirm. A source never checked is not among them: a
 *  finding needs an answer, and no answer is not one. */
export function missingSources(
  copies: readonly SourceCopy[], results: SourceCheckResults,
): MissingSource[] {
  return copies.flatMap((copy) => {
    const status = results[copy.sourceId];
    return status === 'not_found' || status === 'unavailable' ? [{ ...copy, status }] : [];
  });
}

/**
 * The copies that block a new game and a publish: a required source the server answered not found for.
 *
 * An unavailable source never blocks. A failed check says nothing about whether the source exists, and
 * installed content stays playable until something definite says otherwise.
 */
export function blockingSources(
  copies: readonly SourceCopy[], results: SourceCheckResults,
): MissingSource[] {
  return missingSources(copies, results).filter((row) => row.required && row.status === 'not_found');
}

/**
 * Why this world cannot start a new game or publish, or null when nothing blocks it.
 *
 * It names what is gone and stops. Where to repair it is the surface's own to say, and the main menu says
 * it with a button rather than a second sentence.
 *
 * @param copies - The world's linked copies
 * @param results - What the last check said
 * @returns One line naming the removed sources, or null
 */
export function sourceBlockReason(
  copies: readonly SourceCopy[], results: SourceCheckResults,
): string | null {
  const blocked = blockingSources(copies, results);
  if (blocked.length === 0) return null;
  const names = [...new Set(blocked.map((row) => row.sourceName))];
  return i18n.t(($) => $.game.sourceChecks.requiresRemoved, { count: names.length, names: formatList(names, 'conjunction') });
}

/** What the author does about one copy whose source is gone. */
export type RepairAction = 'replace' | 'unlink' | 'remove';

/** The repairs one row offers, in the order the row lists them. */
export const REPAIR_CHOICES = [
  { value: 'replace', get label() { return i18n.t(($) => $.game.sourceChecks.repair.replace); } },
  { value: 'unlink', get label() { return i18n.t(($) => $.game.sourceChecks.repair.unlink); } },
  { value: 'remove', get label() { return i18n.t(($) => $.game.sourceChecks.repair.remove); } },
] as const satisfies readonly { value: RepairAction; label: string }[];

/** The library item a Replace picks, with the content behind it. It is the one way back from a republished source:
 *  republishing mints a new identity, so nothing reconnects on its own. */
export interface ReplacementPick {
  source: LibrarySource;
  data: LinkableContent;
}

/** `list` with `id` dropped, or `list` itself when it holds no such item. */
function without<T extends { id: string }>(list: T[] | undefined, id: string): T[] | undefined {
  if (!list) return list;
  const next = list.filter((item) => item.id !== id);
  return next.length === list.length ? list : next;
}

/** `list` with `id` replaced by `fn`'s result, or `list` itself when it holds no such item. */
function replacing<T extends { id: string }>(list: T[] | undefined, id: string, fn: (item: T) => T): T[] | undefined {
  if (!list) return list;
  let changed = false;
  const next = list.map((item) => {
    if (item.id !== id) return item;
    changed = true;
    return fn(item);
  });
  return changed ? next : list;
}

/**
 * The world after one repair that needs no library item. Replace is an Update arrival, which the Bench runs.
 *
 * Unlink clears the record and keeps the content exactly as it is. Remove drops the copy.
 *
 * Returns the same world when nothing matched, so applying a repair twice equals applying it once.
 *
 * @param world - The world's content
 * @param copyId - The copy to repair
 * @param action - What to do about it
 * @returns The repaired world
 */
export function applyRepair<T extends SourceCheckWorld>(
  world: T, copyId: string, action: Exclude<RepairAction, 'replace'>,
): T {
  if (action === 'remove') {
    const entities = without(world.entities, copyId);
    const dictionaries = without(world.dictionaries, copyId);
    if (entities === world.entities && dictionaries === world.dictionaries) return world;
    return { ...world, entities, dictionaries };
  }

  const entities = replacing(world.entities, copyId, unlink);
  const dictionaries = replacing(world.dictionaries, copyId, unlink);
  if (entities === world.entities && dictionaries === world.dictionaries) return world;
  return { ...world, entities, dictionaries };
}
