// Scoring for stat-pick-probe.cli.ts: read a picker reply into stat ids, then grade them against a turn's label.
import type { GoldCells } from './entity-stats-score';
import { isGoldOwner } from './stat-invention-score';
import { statIds, type PickForm } from './stat-pick-prompt';

/** The picked `Owner/Stat` ids, in reply order; null when the reply has no readable pick or names an unknown stat. */
export function readPick(form: PickForm, raw: string, owners: Record<string, string[]>): string[] | null {
  const known = new Set(statIds(owners));
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  if (form === 'text') {
    const lines = text.split('\n').map((line) => line.trim().replace(/^[-*]\s+/, '')).filter(Boolean);
    if (lines.length === 1 && /^none\.?$/i.test(lines[0])) return [];
    // The app's reader: a slash, a spaced dash or a colon between owner and stat.
    const ids = lines.map((line) => [...known].find((id) => {
      const [owner, stat] = [id.slice(0, id.indexOf('/')), id.slice(id.indexOf('/') + 1)];
      const rest = line.startsWith(owner) ? line.slice(owner.length) : null;
      return rest !== null && [/^\s*\/\s*/, /^\s+-\s+/, /^\s*:\s*/].some((sep) => sep.test(rest) && rest.replace(sep, '') === stat);
    }));
    return ids.every(Boolean) && ids.length ? [...new Set(ids as string[])] : null;
  }
  let reply: unknown;
  try { reply = JSON.parse(text); } catch { return null; }
  if (reply === null || typeof reply !== 'object' || Array.isArray(reply)) return null;
  if (form === 'list') {
    const stats = (reply as { stats?: unknown }).stats;
    return Array.isArray(stats) && stats.every((id) => typeof id === 'string' && known.has(id)) ? [...new Set(stats as string[])] : null;
  }
  const picks: string[] = [];
  for (const [owner, stats] of Object.entries(reply)) {
    if (!owners[owner] || stats === null || typeof stats !== 'object') return null;
    for (const [stat, moved] of Object.entries(stats as Record<string, unknown>)) {
      if (!owners[owner].includes(stat) || typeof moved !== 'boolean') return null;
      if (moved) picks.push(`${owner}/${stat}`);
    }
  }
  return picks;
}

export interface PickGrade {
  /** Gold cells picked, of `cells`; direction is the later pass's job. */
  hits: number;
  cells: number;
  /** Picks no label allows. A turn labeled only yes or no counts them all on an idle turn and none on a moved one. */
  invented: string[];
}

export function gradePick(picks: string[], want: 'yes' | 'no' | 'either', gold?: { expect: GoldCells; allow: GoldCells }): PickGrade {
  if (!gold) return { hits: 0, cells: 0, invented: want === 'no' ? picks : [] };
  const split = (id: string) => ({ owner: id.slice(0, id.indexOf('/')), stat: id.slice(id.indexOf('/') + 1) });
  const labeled = (cells: GoldCells, id: string) => Object.entries(cells).some(([key, stats]) => isGoldOwner(key, split(id).owner) && split(id).stat in stats);
  return {
    hits: Object.entries(gold.expect).flatMap(([key, stats]) => Object.keys(stats).filter((stat) =>
      picks.some((id) => isGoldOwner(key, split(id).owner) && split(id).stat === stat))).length,
    cells: Object.values(gold.expect).reduce((n, stats) => n + Object.keys(stats).length, 0),
    invented: picks.filter((id) => !labeled(gold.expect, id) && !labeled(gold.allow, id)),
  };
}
