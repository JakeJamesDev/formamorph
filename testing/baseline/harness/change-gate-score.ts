// Scoring for the change gate probe: the reply parser and the recall and skip tallies.

export const GATE_FIELDS = ['stats', 'items'] as const;
export type GateField = (typeof GATE_FIELDS)[number];
/** What a label says: the turn changed it, it did not, or the case is a toss-up nobody should score. */
export type Want = 'yes' | 'no' | 'either';
export type GateAnswer = Partial<Record<GateField, boolean>>;

/** The asked fields of a JSON reply, or null when one is missing or is neither yes nor no. */
export function parseGateReply(reply: string, asked: readonly GateField[]): GateAnswer | null {
  const body = /\{[\s\S]*\}/.exec(reply)?.[0];
  if (!body) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(body); } catch { return null; }
  const values = parsed as Record<string, unknown>;
  const answer: GateAnswer = {};
  for (const field of asked) {
    const value = values[field];
    if (value !== 'yes' && value !== 'no') return null;
    answer[field] = value === 'yes';
  }
  return answer;
}

/** One scored reply for one field. `runs` is whether the gate lets the call through. */
export interface GateOutcome { want: Want; runs: boolean; weight?: number }
export interface GateTally { changed: number; caught: number; idle: number; skipped: number }

/** Recall over the changed turns and the skip rate over the idle ones, each optionally weighted. */
export function tallyGate(outcomes: readonly GateOutcome[]): GateTally {
  const tally: GateTally = { changed: 0, caught: 0, idle: 0, skipped: 0 };
  for (const { want, runs, weight = 1 } of outcomes) {
    if (want === 'yes') { tally.changed += weight; if (runs) tally.caught += weight; }
    if (want === 'no') { tally.idle += weight; if (!runs) tally.skipped += weight; }
  }
  return tally;
}

/** A failed or unreadable reply lets every call through, as the app would. */
export const letsThrough = (answer: GateAnswer | null, field: GateField): boolean => answer?.[field] ?? true;
