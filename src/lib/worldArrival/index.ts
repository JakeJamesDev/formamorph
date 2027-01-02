/**
 * World Arrival: how an entity or dictionary gets into a world. Load reads what the arriving items need;
 * Apply is synchronous and pure, so a stored world can take it inside one transaction, and edits made
 * during Load stay. Callers own dialogs, notices and writes.
 */

import { applyAdd } from './add';
import { applyKeeps } from './keep';
import type { ArrivalReads, ArrivalWorld, Arrived, WorldArrival } from './types';
import { applyUpdate } from './update';

export { ArrivalReadError, loadArrivals } from './load';
export { loadRepair, repairAvatars } from './repair';
export type { AddArrival, ArrivalReads, ArrivalStores, ArrivalWorld, Arrived, KeepArrival, ProtectedCopy, UpdateArrival, WorldArrival } from './types';

/** `world` with every Keep, then each other arrival in turn, so each one sees what the ones before it added. An
 *  unchanged part of the world comes back as the same object. */
export function applyArrivals<W extends ArrivalWorld>(world: W, arrivals: readonly WorldArrival[], reads: ArrivalReads): Arrived<W> {
  return arrivals.reduce<Arrived<W>>((done, arrival) => {
    if (arrival.kind === 'keep') return done;
    const next = arrival.kind === 'add' ? applyAdd(done.world, arrival, reads) : applyUpdate(done.world, arrival, reads);
    return { world: next.world, chipsRemoved: done.chipsRemoved + next.chipsRemoved };
  }, { world: applyKeeps(world, arrivals.filter((arrival) => arrival.kind === 'keep')), chipsRemoved: 0 });
}
