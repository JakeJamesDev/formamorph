/** A batch import through Library Arrival: each file is stored, counted as already held, or kept back with a reason. */
import { sameArrivingContent, hasGeneratedArt } from '@/lib/arrivalContent';
import type { ComponentFileLinks } from '@/lib/componentFileLinks';
import { commitArrival, judgeArrival, type Arrival, type FileOrigin } from '@/lib/libraryArrival';
import { libraryItemData, type LibraryKind } from '@/lib/librarySources';
import type { LinkableContent } from '@/lib/linkedContent';
import type { Entity, LibraryDetails } from '@/types';

/** One file of a batch. */
export interface BatchFile<C extends LinkableContent = LinkableContent> {
  kind: LibraryKind;
  content: C;
  links: ComponentFileLinks;
  libraryDetails?: LibraryDetails;
  openingIds?: ReadonlyMap<string, string>;
  /** The player's picture size choice, applied before the content is compared. */
  resize?: (content: C) => Promise<C>;
}

/** Why the library copy stays: it has changes, this run already stored another version, or this app cannot read it. */
export type KeptReason = 'changes' | 'repeat' | 'locked';

export type BatchOutcome =
  | { status: 'stored' }
  /** The library already holds this content. */
  | { status: 'same' }
  | { status: 'kept'; reason: KeptReason };

/** The keys for one item by what names it, which a second file of it names too. */
const keysOf = (kind: LibraryKind, listing?: string, local?: string): string[] => [
  // eslint-disable-next-line i18next/no-literal-string -- map keys, not text
  ...(listing?.trim() ? [`${kind} listing ${listing.trim()}`] : []),
  // eslint-disable-next-line i18next/no-literal-string -- map keys, not text
  ...(local?.trim() ? [`${kind} library ${local.trim()}`] : []),
];

/** What one commit wrote, which later files of the run must not overwrite. */
interface Settled { outcome: BatchOutcome; wrote?: { id: string; sourceId?: string } }

/**
 * Commit one judged file. A batch asks nothing, so it replaces only a copy without changes: an unedited one, or
 * one a file stored that was not edited since. The player's own item is neither.
 */
async function settle(arrival: Arrival): Promise<Settled> {
  for (let current = arrival; ;) {
    if (current.verdict === 'locked') return { outcome: { status: 'kept', reason: 'locked' } };
    const changed = current.verdict !== 'new' && current.held.edited && (current.held.owned || !current.held.fromFile);
    if (changed) return { outcome: current.verdict === 'same' ? { status: 'same' } : { status: 'kept', reason: 'changes' } };
    const result = await commitArrival(current);
    if (result.status === 'stale') { current = result.arrival; continue; }
    const wrote = { id: result.item.id, sourceId: result.item.sourceId };
    if (current.verdict !== 'same') return { outcome: { status: 'stored' }, wrote };
    return { outcome: { status: 'same' }, ...(current.creditsDiffer ? { wrote } : {}) };
  }
}

/** The arrivals of one batch run, which remembers what it wrote: the first file for an item wins. */
export function startBatchArrival() {
  const written = new Map<string, string>();
  return async <C extends LinkableContent>(
    { kind, content, links, libraryDetails, openingIds, resize }: BatchFile<C>,
  ): Promise<BatchOutcome> => {
    // Read before a resize, which changes the pixels the art is matched by.
    const artPortrait = kind === 'entity' && await hasGeneratedArt(content as Entity, links);
    const origin: FileOrigin = { kind: 'file', links, libraryDetails, openingIds, artPortrait };
    const arrival = await judgeArrival(kind, resize ? await resize(content) : content, origin);

    const named = keysOf(kind, links.source?.sourceId, links.source?.libraryId);
    const held = arrival.verdict === 'new' ? [] : keysOf(kind, undefined, arrival.held.id);
    const earlier = [...named, ...held].map((key) => written.get(key)).find(Boolean);
    // The library may not match what the file names, so compare with what this run wrote.
    const first = earlier ? await libraryItemData(kind, earlier) : null;
    if (first) {
      return await sameArrivingContent(arrival.content, first, origin) ? { status: 'same' } : { status: 'kept', reason: 'repeat' };
    }

    const { outcome, wrote } = await settle(arrival);
    if (wrote) for (const key of [...named, ...keysOf(kind, wrote.sourceId, wrote.id)]) written.set(key, wrote.id);
    return outcome;
  };
}
