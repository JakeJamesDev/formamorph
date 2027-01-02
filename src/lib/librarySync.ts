/** Library sync: the copies in the open world that follow the author's own library items, brought up to those items. */

import { KEPT_ON_UPDATE, dropLibraryLink, type LibrarySource, type LinkableContent } from '@/lib/linkedContent';
import { followedLibraryId } from '@/lib/publishLinks';
import { applyArrivals, type ArrivalReads, type ArrivalWorld, type UpdateArrival } from '@/lib/worldArrival';
import type { Entity } from '@/types';

/** Each library id the pass looked up, with its item, or null where the library holds none. An id that is absent was
 *  not looked up, so its copies stay as they are. */
export type LookedUp = ReadonlyMap<string, LibrarySource | null>;

/** A copy the pass unlinked, as the world holds it. */
export interface UnlinkedCopy {
  id: string;
  name: string;
}

const rowsOf = (world: ArrivalWorld): LinkableContent[] => [...(world.entities ?? []), ...(world.dictionaries ?? [])];

/** What the pass does to `world`. Only a missing item changes a Local Replacement or a copy of another author's item. */
export function planLibrarySync(world: ArrivalWorld, lookedUp: LookedUp): { updates: UpdateArrival[]; unlinked: UnlinkedCopy[] } {
  const updates: UpdateArrival[] = [];
  const unlinked: UnlinkedCopy[] = [];
  for (const copy of rowsOf(world)) {
    const libraryId = followedLibraryId(copy);
    const source = libraryId ? lookedUp.get(libraryId) : undefined;
    if (source === null) unlinked.push({ id: copy.id, name: copy.name });
    else if (source?.owned && source.data && !copy.link?.localReplacement && source.revision !== copy.link?.sourceRevision) {
      updates.push({ kind: 'update', copyId: copy.id, item: source.data, source });
    }
  }
  return { updates, unlinked };
}

/** Each copy as the first pass that wanted to update it from its current revision found it. Passes share one map, so a
 *  later pass still sees an edit an earlier one skipped. */
export type SyncBaselines = Map<string, LinkableContent>;

const sameRevision = (a: LinkableContent, b: LinkableContent) =>
  a.link?.libraryId === b.link?.libraryId && a.link?.sourceRevision === b.link?.sourceRevision;

/** Add the copies `updates` names to `baselines`. An update or a world save moves a copy's revision, which ends its baseline. */
export function recordBaselines(baselines: SyncBaselines, world: ArrivalWorld, updates: readonly UpdateArrival[]) {
  const planned = new Set(updates.map((update) => update.copyId));
  for (const copy of rowsOf(world)) {
    const held = baselines.get(copy.id);
    if (planned.has(copy.id) && !(held && sameRevision(held, copy))) baselines.set(copy.id, copy);
  }
}

/** Carry an Avatar repair into `baselines`, so a pass does not read it as the author's edit. Any other field keeps its
 *  baseline, so an edit made before the repair still counts. */
export function recordRepair(baselines: SyncBaselines, before: ArrivalWorld, repaired: ArrivalWorld) {
  const was = new Map((before.entities ?? []).map((entity) => [entity.id, entity.vrmPick]));
  for (const { id, vrmPick } of repaired.entities ?? []) {
    const old = was.get(id);
    const held = baselines.get(id) as Entity | undefined;
    if (old?.kind !== 'library' || vrmPick === old) continue;
    if (held?.vrmPick?.kind === 'library' && held.vrmPick.id === old.id) baselines.set(id, { ...held, vrmPick });
  }
}

/** Whether `before` and `now` differ in a field an update replaces. */
function contentEdited(before: LinkableContent, now: LinkableContent): boolean {
  const [was, is] = [before, now] as unknown as Record<string, unknown>[];
  return [...new Set([...Object.keys(was), ...Object.keys(is)])].some((field) => !KEPT_ON_UPDATE.includes(field)
    && was[field] !== is[field] && JSON.stringify(was[field]) !== JSON.stringify(is[field]));
}

function withUnlinked<T extends LinkableContent>(list: T[] | undefined, gone: ReadonlySet<string>): T[] | undefined {
  return list?.some((copy) => gone.has(copy.id)) ? list.map((copy) => (gone.has(copy.id) ? dropLibraryLink(copy) : copy)) : list;
}

/** `now` after the pass that loaded the files of `loaded`. A copy edited since its baseline stays: the last save wins. */
export function applyLibrarySync<W extends ArrivalWorld>(
  now: W, lookedUp: LookedUp, loaded: readonly UpdateArrival[], baselines: SyncBaselines, reads: ArrivalReads,
): { world: W; updated: number; unlinked: UnlinkedCopy[]; chipsRemoved: number } {
  const held = new Map(rowsOf(now).map((copy) => [copy.id, copy]));
  // A copy linked to another item since Load waits for the next pass, which reads that item's files.
  const loadedFor = new Map(loaded.map(({ copyId, source }) => [copyId, source.id]));
  const { updates, unlinked } = planLibrarySync(now, lookedUp);
  const wanted = updates.filter(({ copyId, source }) => (
    loadedFor.get(copyId) === source.id && !contentEdited(baselines.get(copyId)!, held.get(copyId)!)
  ));
  const { world, chipsRemoved } = applyArrivals(now, wanted, reads);
  const gone = new Set(unlinked.map((copy) => copy.id));
  const entities = withUnlinked(world.entities, gone);
  const dictionaries = withUnlinked(world.dictionaries, gone);
  return {
    world: entities === world.entities && dictionaries === world.dictionaries ? world : { ...world, entities, dictionaries },
    updated: wanted.length, unlinked, chipsRemoved,
  };
}
