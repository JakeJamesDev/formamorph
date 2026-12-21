/**
 * Library Arrival: what happens when an entity or dictionary reaches the library. {@link judgeArrival} compares it
 * with the item the library holds; nothing is written until {@link commitArrival}. Callers own dialogs and toasts.
 */
import { i18n } from '@/i18n/instance';
import { sameArrivingContent } from '@/lib/arrivalContent';
import { splitLibraryContent } from '@/lib/contentAuthor';
import { assertReadable } from '@/lib/contentFormat';
import { withoutStamp } from '@/lib/contentStamp';
import { adoptListingVrm, readCarriedVrm, type PortableEntity } from '@/lib/entityVrmCarry';
import {
  LIBRARIES, currentUserId, libraryItemData, type LibraryKind, type ListingOrigin,
} from '@/lib/librarySources';
import { libraryOwned, libraryRevision, stable, type LibrarySource, type LinkableContent } from '@/lib/linkedContent';
import { randomUUID } from '@/lib/uuid';
import { migrateLibraryDictionary, migrateLibraryEntity } from '@/lib/version';
import EntityStorageService from '@/services/EntityStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import type { LibraryDetails } from '@/types';

/** The library's own item for an arrival. */
export interface HeldItem extends LibrarySource {
  /** The copy has changes its listing does not. */
  edited: boolean;
  libraryDetails?: LibraryDetails;
}

/** What the library holds for an origin, before any content is read. */
export type HeldState =
  | { verdict: 'new' }
  | { verdict: 'replaceable' | 'edited'; held: HeldItem }
  /** An edited copy this app cannot read. `format` is what its content needs. */
  | { verdict: 'locked'; held: HeldItem; format: number };

/** The arriving content, ready to store. */
interface ArrivalBase {
  kind: LibraryKind;
  origin: ListingOrigin;
  /** The content as it arrived, which a later judgment reads again. */
  arrived: LinkableContent;
  content: LinkableContent;
  libraryDetails?: LibraryDetails;
}

/** An arrival {@link commitArrival} can store. */
export type OpenArrival = ArrivalBase & (
  | { verdict: 'new'; id: string }
  | { verdict: 'same'; held: HeldItem; heldContent: LinkableContent; creditsDiffer: boolean }
  | { verdict: 'replaceable' | 'edited'; held: HeldItem }
);

export type Arrival = OpenArrival | (ArrivalBase & Extract<HeldState, { verdict: 'locked' }>);

interface Stored { status: 'stored'; item: LibrarySource; content: LinkableContent }

export type CommitResult =
  | Stored
  /** The library changed after the judgment, so nothing was written. `arrival` is the new judgment. */
  | { status: 'stale'; arrival: Arrival };

/**
 * Content from outside in its stored shape, for a caller that works on it before {@link judgeArrival}.
 *
 * @throws NewerContentError when this app cannot read it
 */
export function readArrival(kind: LibraryKind, raw: unknown): LinkableContent {
  // Untyped JSON; the gate has refused any shape this app cannot read.
  return withoutStamp(assertReadable(kind, raw)) as unknown as LinkableContent;
}

/** What the library holds for `origin`. */
export async function heldState(kind: LibraryKind, origin: ListingOrigin): Promise<HeldState> {
  const record = (await LIBRARIES[kind].list()).find((row) => row.sourceId === origin.sourceId);
  if (!record) return { verdict: 'new' };
  const held: HeldItem = {
    id: record.id,
    name: record.name,
    revision: libraryRevision(record),
    owned: libraryOwned(record, currentUserId()),
    sourceId: origin.sourceId,
    edited: !!record.dirty,
    ...(record.libraryDetails ? { libraryDetails: record.libraryDetails } : {}),
  };
  if (!held.edited) return { verdict: 'replaceable', held };
  // An edited copy this app cannot read holds edits from a newer app, so nothing replaces it (Q54).
  return record.lockedFormat === undefined ? { verdict: 'edited', held } : { verdict: 'locked', held, format: record.lockedFormat };
}

/**
 * Compare arriving content with the library. Writes nothing.
 *
 * @param kind - Which library the content belongs in
 * @param arrived - The content as it came, or as {@link readArrival} returned it
 * @param origin - Where it came from
 * @throws NewerContentError when this app cannot read the content
 */
export async function judgeArrival(kind: LibraryKind, arrived: LinkableContent, origin: ListingOrigin): Promise<Arrival> {
  const shared = splitLibraryContent(readArrival(kind, arrived), origin.authorName);
  const current = kind === 'dictionary' ? migrateLibraryDictionary(shared.content) : migrateLibraryEntity(shared.content);
  // The fallback comes before the comparison, so a listing with a blank name matches the copy stored from it.
  const name = current.name?.trim() || origin.name?.trim() || i18n.t(($) => $.game.librarySources.untitled);
  const base: ArrivalBase = {
    kind, origin, arrived, content: { ...current, name },
    ...(shared.libraryDetails ? { libraryDetails: shared.libraryDetails } : {}),
  };

  const state = await heldState(kind, origin);
  if (state.verdict === 'new') return { ...base, verdict: 'new', id: randomUUID() };
  if (state.verdict === 'locked') return { ...base, ...state };
  // Null for a copy this app cannot read, which then has nothing to compare.
  const heldContent = await libraryItemData(kind, state.held.id);
  if (heldContent && await sameArrivingContent(base.content, heldContent, origin)) {
    const creditsDiffer = !!base.libraryDetails
      && JSON.stringify(stable(base.libraryDetails)) !== JSON.stringify(stable(state.held.libraryDetails));
    return { ...base, verdict: 'same', held: state.held, heldContent, creditsDiffer };
  }
  return { ...base, ...state };
}

/** Whether a commit replaces changes the player made. */
function replacesChanges(arrival: Arrival): arrival is Extract<Arrival, { held: HeldItem }> {
  return arrival.verdict === 'edited' || (arrival.verdict === 'same' && arrival.held.edited && arrival.creditsDiffer);
}

/** Whether the library is still as `arrival` judged it, or already holds this commit's own write. */
async function stillHolds(arrival: OpenArrival, revisions: readonly string[]): Promise<boolean> {
  const state = await heldState(arrival.kind, arrival.origin);
  if (state.verdict === 'new') return arrival.verdict === 'new';
  return state.held.id === (arrival.verdict === 'new' ? arrival.id : arrival.held.id) && revisions.includes(state.held.revision);
}

/** A marker for one content write, which is never the one it replaces. */
function nextRevision(held: string | undefined): string {
  const now = new Date();
  const stamp = now.toISOString();
  return stamp === held ? new Date(now.getTime() + 1).toISOString() : stamp;
}

let turn: Promise<unknown> = Promise.resolve();

/** Run `work` after every earlier one: a commit must not find an Avatar that another one is about to drop. */
function inTurn<R>(work: () => Promise<R>): Promise<R> {
  const next = turn.then(work);
  turn = next.catch(() => {});
  return next;
}

/** `content` with a carried Avatar in the Avatar library, and `drop` to take that Avatar out if nothing uses it. */
async function adopt(kind: LibraryKind, content: LinkableContent) {
  if (kind !== 'entity' || !readCarriedVrm((content as PortableEntity).vrm)) {
    return { content: await adoptListingVrm(kind, content), drop: async () => {} };
  }
  const before = await ModelStorageService.getModelHashes();
  const adopted = await adoptListingVrm(kind, content as PortableEntity);
  const drop = async () => {
    const pick = adopted.vrmPick;
    if (pick?.kind !== 'library' || before.has(pick.id)) return;
    try {
      if ((await EntityStorageService.getEntityMetadata()).some((entity) => entity.vrmLibraryId === pick.id)) return;
      await ModelStorageService.deleteModel(pick.id);
    } catch (error) {
      console.warn('Could not remove an Avatar no entity uses:', error);
    }
  };
  return { content: adopted, drop };
}

/**
 * Store a judged arrival. An edited copy is replaced: the caller asks first.
 *
 * Content the library already holds keeps its revision and renews its listing stamps. Any other write gives the
 * item a new revision, so linked worlds are offered the change.
 *
 * @param arrival - What {@link judgeArrival} returned
 * @param options.revision - The revision to write. A repeat commit with the same one succeeds.
 */
export function commitArrival(arrival: OpenArrival, options: { revision?: string } = {}): Promise<CommitResult> {
  return inTurn(() => commit(arrival, options.revision));
}

async function commit(arrival: OpenArrival, revision: string | undefined): Promise<CommitResult> {
  const { kind, origin, content, libraryDetails } = arrival;
  const held = arrival.verdict === 'new' ? undefined : arrival.held;
  const id = arrival.verdict === 'new' ? arrival.id : arrival.held.id;
  const revisions = [...(held ? [held.revision] : []), ...(revision ? [revision] : [])];
  const stale = async (): Promise<CommitResult> => ({ status: 'stale', arrival: await judgeArrival(kind, arrival.arrived, origin) });
  // The store checks again as it writes. This earlier check keeps a stale commit from adopting an Avatar.
  if (!await stillHolds(arrival, revisions)) return stale();

  const same = arrival.verdict === 'same';
  const written = revision ?? nextRevision(held?.revision);
  const editedAt = same ? arrival.held.revision : held && written;
  const adopted = same ? { content: arrival.heldContent, drop: async () => {} } : await adopt(kind, content);
  const data = { ...adopted.content, id };
  let stored = false;
  try {
    stored = await LIBRARIES[kind].storeIf({
      id,
      ...(same ? {} : { name: data.name, data }),
      createdAt: written,
      libraryDetails,
      sourceId: origin.sourceId,
      downloadedAt: written,
      dirty: false,
      // Written even for a copy never edited here: its download stamp was its revision, and that stamp moves.
      ...(editedAt ? { editedAt } : {}),
      ...(origin.sourceUpdatedAt ? { sourceUpdatedAt: origin.sourceUpdatedAt } : {}),
      ...(origin.authorId ? { sourceAuthorId: origin.authorId } : {}),
      ...(origin.authorName ? { sourceAuthorName: origin.authorName } : {}),
    }, { revisions, ...(held ? {} : { absent: { sourceId: origin.sourceId } }) });
  } finally {
    if (!stored) await adopted.drop();
  }
  if (!stored) return stale();

  return {
    status: 'stored',
    item: {
      id,
      name: same ? arrival.held.name : data.name,
      revision: editedAt || written,
      // A listing that names no author leaves the stored one.
      owned: origin.authorId
        ? libraryOwned({ sourceId: origin.sourceId, sourceAuthorId: origin.authorId }, currentUserId())
        : !!held?.owned,
      sourceId: origin.sourceId,
    },
    content: data,
  };
}

/** Where {@link settleArrival} ended. */
export type Settled =
  | Stored
  /** The held copy has changes. Nothing was written. */
  | { status: 'edited'; held: HeldItem }
  /** The held copy has changes this app cannot read. Nothing was written. */
  | { status: 'locked'; format: number };

/**
 * Commit an arrival, and judge it again each time the library changed in between.
 *
 * @param arrival - What {@link judgeArrival} returned
 * @param agreed - The revision of an edited copy the player agreed to replace. A later one is not covered.
 */
export async function settleArrival(arrival: Arrival, agreed?: string): Promise<Settled> {
  for (let current = arrival; ;) {
    if (current.verdict === 'locked') return { status: 'locked', format: current.format };
    if (replacesChanges(current) && current.held.revision !== agreed) return { status: 'edited', held: current.held };
    const result = await commitArrival(current);
    if (result.status === 'stored') return result;
    current = result.arrival;
  }
}
