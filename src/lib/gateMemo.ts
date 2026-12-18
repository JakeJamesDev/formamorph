/**
 * One gate evaluation per distinct gate input, shared by every reader of one mounted game: the play reads and the
 * hooks that resolve the In-Play World. The key lists the identities of what the evaluation reads, never a
 * whole-state version, because a land step's state is one view whose slices change.
 */
import type { GateVerdicts } from '@/lib/inPlayGates';
import type { InPlayWorld } from '@/lib/inPlayWorld';
import type { GateInput } from '@/lib/traitGates';

/** What one evaluation reached: the verdicts, the gate input they came from, and the In-Play World over them. */
export interface GateReach {
  verdicts: GateVerdicts;
  gate: GateInput | undefined;
  world: InPlayWorld;
}

export interface GateMemo {
  /** The reach for `key`, from `compute` on a miss. Keys match item by item under `Object.is`. */
  reach(key: readonly unknown[], compute: () => GateReach): GateReach;
  /** How many reaches it holds. */
  readonly size: number;
  clear(): void;
}

/** Enough for the store's snapshot, an open draft and a stat re-roll's draft, with room for a few steps back. */
export const GATE_MEMO_SIZE = 8;

const sameKey = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((value, i) => Object.is(value, b[i]));

/** A memo that keeps the `limit` reaches read last. */
export function createGateMemo(limit = GATE_MEMO_SIZE): GateMemo {
  // Least recently read first.
  let entries: { key: readonly unknown[]; reach: GateReach }[] = [];
  return {
    reach: (key, compute) => {
      const at = entries.findIndex((entry) => sameKey(entry.key, key));
      if (at >= 0) {
        const [hit] = entries.splice(at, 1);
        entries.push(hit);
        return hit.reach;
      }
      const reach = compute();
      entries.push({ key: [...key], reach });
      if (entries.length > limit) entries.shift();
      return reach;
    },
    get size() { return entries.length; },
    clear: () => { entries = []; },
  };
}
