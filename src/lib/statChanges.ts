import type { PlayerStat } from '@/types';
import { settleInstants, type EffectEvent } from './modifierSettle';
import { movement } from './traitRuntime';
import { GLOBAL_STATS_HOLDER } from './traitCopies';

/**
 * Merge an array of AI stat-change objects (each a name→delta map) into one map
 * keyed by lowercased stat name, summing deltas when a name repeats.
 */
export function normalizeStatChanges(
  changes: Record<string, number>[],
): Record<string, number> {
  return changes.reduce<Record<string, number>>((acc, changeObj) => {
    Object.entries(changeObj).forEach(([key, value]) => {
      const k = key.toLowerCase();
      acc[k] = (acc[k] || 0) + value;
    });
    return acc;
  }, {});
}

/**
 * Parse a raw AI stat-updates response into normalized deltas: `values` are changes to
 * current value, `maxes` are changes to the stat's maximum (lines containing a whole-word
 * "MAX"). Keys are lowercased and repeats are summed; numbers are rounded to integers.
 */
export function parseStatUpdates(text: string): {
  values: Record<string, number>;
  maxes: Record<string, number>;
} {
  const values: Record<string, number> = {};
  const maxes: Record<string, number> = {};
  (text || '').split('\n').forEach((line) => {
    const sep = line.indexOf(':');
    if (sep === -1) return;
    // Strip leading bullet/emphasis and trailing emphasis a model may copy from the bulleted stat list
    // ("- **Vigor:**", "**Resolve:**") so the name still matches; markdown decoration never changes the stat.
    const key = line.slice(0, sep).replace(/^[\s*_-]+/, '').replace(/[\s*_]+$/, '').toLowerCase();
    if (!key) return;
    const rest = line.slice(sep + 1);
    const match = rest.match(/[+-]?\d+(?:\.\d+)?/);
    if (!match) return;
    // A number immediately followed by '/' is a display echo (e.g. "25/100"), never a delta — skip the line so
    // a weak model's format drift can't be mis-applied as a change.
    if (/^\s*\//.test(rest.slice((match.index ?? 0) + match[0].length))) return;
    const value = Math.round(parseFloat(match[0]));
    if (Number.isNaN(value)) return;
    const bucket = /\bmax\b/i.test(rest) ? maxes : values;
    bucket[key] = (bucket[key] || 0) + value;
  });
  return { values, maxes };
}

/**
 * Per-turn stat change map for the immersive history view: each stat's value minus what it was on the
 * previous turn (`prevStats`), keyed by lowercased name. When there is no previous turn — the opening turn,
 * where `prevStats` is undefined — it falls back to the stat's own `starting` value (else `min`), so the
 * first turn still shows the change it produced from the pre-game baseline. Pure.
 */
export function pageStatDeltas(
  stats: readonly PlayerStat[],
  prevStats: readonly PlayerStat[] | undefined,
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const s of stats) {
    // `starting` is the delta baseline, not the start value.
    const before = prevStats?.find((p) => p.name === s.name)?.value ?? s.starting ?? s.min;
    map[s.name.toLowerCase()] = typeof before === 'number' ? s.value - before : 0;
  }
  return map;
}

/**
 * One regen tick over `hours`, through the Modifier settle as an Instant write from Regen: each enabled stat with
 * regen moves by `regen * hours`, clamped to its range. `applied` is the amount each stat actually moved, by id,
 * omitting stats that did not move.
 */
export function applyRegen(
  stats: readonly PlayerStat[],
  hours: number,
  enabled: Readonly<Record<string, boolean>>,
  /** The stats' ledger key, which the events name. */
  holderId: string = GLOBAL_STATS_HOLDER,
): { stats: PlayerStat[]; applied: Record<string, number>; events: EffectEvent[] } {
  const values: Record<string, number> = {};
  for (const stat of stats) if (stat.regen && enabled[stat.id] !== false) values[stat.id] = stat.regen * hours;
  const settled = settleInstants(stats, [{ source: { kind: 'regen' }, values }], holderId);
  return { stats: settled.stats, applied: movement(stats, settled.stats), events: settled.events };
}

/**
 * The *actual* per-stat change between two same-ordered stat arrays (`after[i]` vs `before[i]`), keyed by
 * lowercased name, omitting stats that didn't move. Use this — not the AI's requested deltas — to drive the
 * live bar/text feedback, so a change clamped at a cap (or blocked by noIncrease/noDecrease) shows the real
 * movement and stays consistent with the history view's value-diff deltas.
 */
export function appliedStatDeltas(
  before: readonly PlayerStat[],
  after: readonly PlayerStat[],
): Record<string, number> {
  const map: Record<string, number> = {};
  after.forEach((s, i) => {
    const delta = s.value - (before[i]?.value ?? s.value);
    if (delta !== 0) map[s.name.toLowerCase()] = delta;
  });
  return map;
}

/** Two per-stat change maps laid end to end: a stat that moved in both shows the sum, and one that nets zero drops out. */
export function sumDeltas(first: Readonly<Record<string, number>>, second: Readonly<Record<string, number>>): Record<string, number> {
  const map: Record<string, number> = { ...first };
  for (const [name, delta] of Object.entries(second)) {
    const total = (map[name] ?? 0) + delta;
    if (total === 0) delete map[name];
    else map[name] = total;
  }
  return map;
}
