// Scoring for stat-invention-probe.cli.ts: read a Stats reply into its moves, then grade them against a turn's label.
import type { GoldCells } from './entity-stats-score';

/** A reply's moves: `owner/stat` (or `owner/stat max`) to its signed change. */
export type Moves = Record<string, number>;

/** The nonzero changes a JSON reply holds; null when the app would ask again: no object, an unknown key, a non-number. */
export function readMoves(raw: string, owners: Record<string, string[]>): Moves | null {
  const text = raw.replace(/<\|?tool_call\|?>/g, '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let reply: unknown;
  try { reply = JSON.parse(text); } catch { return null; }
  if (reply === null || typeof reply !== 'object' || Array.isArray(reply)) return null;
  const moves: Moves = {};
  for (const [owner, stats] of Object.entries(reply)) {
    if (!owners[owner] || stats === null || typeof stats !== 'object') return null;
    for (const [key, change] of Object.entries(stats as Record<string, unknown>)) {
      if (!owners[owner].includes(key.replace(/ max$/, '')) || typeof change !== 'number') return null;
      if (Math.round(change)) moves[`${owner}/${key}`] = Math.round(change);
    }
  }
  return moves;
}

export interface Grade {
  /** Gold cells the reply moved the right way, of `cells`. */
  hits: number;
  cells: number;
  /** Moves no label allows. A turn labeled only yes or no counts them all on an idle turn and none on a moved one. */
  invented: string[];
}

/** Gold owner keys are `player`, `world` or an entity id; a request names them, so a cell matches on its stat and owner kind. */
export const isGoldOwner = (key: string, name: string) => (key === 'player' || key === 'world'
  ? name === 'Player Character' || name === 'Global Stats'
  : key.replace(/^ent-/, '').split('-')[0] === name.split(' ')[0].toLowerCase());

export function gradeMoves(moves: Moves, want: 'yes' | 'no' | 'either', gold?: { expect: GoldCells; allow: GoldCells }): Grade {
  if (!gold) return { hits: 0, cells: 0, invented: want === 'no' ? Object.keys(moves) : [] };
  const entries = Object.entries(moves).map(([cell, change]) => {
    const at = cell.indexOf('/');
    return { cell, owner: cell.slice(0, at), stat: cell.slice(at + 1), sign: change > 0 ? '+' : '-' };
  });
  const matches = (cells: GoldCells, e: typeof entries[number]) =>
    Object.entries(cells).some(([key, stats]) => isGoldOwner(key, e.owner) && stats[e.stat] === e.sign);
  return {
    hits: Object.entries(gold.expect).flatMap(([key, stats]) => Object.entries(stats).filter(([stat, sign]) =>
      entries.some((e) => isGoldOwner(key, e.owner) && e.stat === stat && e.sign === sign))).length,
    cells: Object.values(gold.expect).reduce((n, stats) => n + Object.keys(stats).length, 0),
    invented: entries.filter((e) => !matches(gold.expect, e) && !matches(gold.allow, e)).map((e) => e.cell),
  };
}
