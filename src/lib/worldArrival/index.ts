/**
 * World Arrival: how an entity or dictionary gets into a world. Load reads what the arriving items need;
 * Apply is synchronous and pure, so a stored world can take it inside one transaction, and edits made
 * during Load stay. Callers own dialogs, notices and writes.
 */

import { applyAdd } from './add';
import type { ArrivalReads, ArrivalWorld, Arrived, WorldArrival } from './types';

export { ArrivalReadError, loadArrivals } from './load';
export type { AddArrival, ArrivalReads, ArrivalStores, ArrivalWorld, Arrived, WorldArrival } from './types';

/** `world` with each arrival in turn, so each one sees what the ones before it added. An unchanged part of the
 *  world comes back as the same object. */
export function applyArrivals<W extends ArrivalWorld>(world: W, arrivals: readonly WorldArrival[], reads: ArrivalReads): Arrived<W> {
  return arrivals.reduce<Arrived<W>>((done, arrival) => {
    const next = applyAdd(done.world, arrival, reads);
    return { world: next.world, chipsRemoved: done.chipsRemoved + next.chipsRemoved };
  }, { world, chipsRemoved: 0 });
}
