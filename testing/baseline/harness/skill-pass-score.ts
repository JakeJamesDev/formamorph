// The Skill pass probe's scoring, fixed before any run and shared by every arm.
import type { FoundSkillUse } from '@/lib/skillPass';

/** A use a case wants: the Skill, and whom it lands on by name. */
export type WantedUse = [skillId: string, targets: string[]];

export interface PassGrade { found: string[]; missed: string[]; extra: string[]; wrongTargets: string[] }

const key = (name: string) => name.trim().toLowerCase().replace(/^the /, '');

/** One pass reply against its case. Targets count only for a wanted use that names some, and only when it was found. */
export function gradePass(uses: readonly FoundSkillUse[], want: readonly WantedUse[]): PassGrade {
  const got = new Map(uses.map((use) => [use.skill.id, use.targets.map(key).sort().join()]));
  const wanted = new Map(want);
  const found = [...wanted.keys()].filter((id) => got.has(id));
  return {
    found,
    missed: [...wanted.keys()].filter((id) => !got.has(id)),
    extra: [...got.keys()].filter((id) => !wanted.has(id)),
    wrongTargets: found.filter((id) => wanted.get(id)!.length > 0 && got.get(id) !== wanted.get(id)!.map(key).sort().join()),
  };
}

export interface StatGrade { doubled: string[]; kept: string[]; lost: string[]; invented: string[] }

/**
 * The stats a request moved, by address, against its case. A stat only the Skill changed must stay still (`doubled`
 * when it moved), a stat something else changed must move its way (`lost` when it did not), and any other move is
 * `invented`.
 */
export function gradeStats(moves: Readonly<Record<string, number>>, skill: readonly string[], real: Readonly<Record<string, number>> = {}): StatGrade {
  const moved = Object.keys(moves).filter((id) => moves[id] !== 0);
  const right = (id: string) => Math.sign(moves[id] ?? 0) === Math.sign(real[id]);
  return {
    doubled: moved.filter((id) => skill.includes(id) && !(id in real)),
    kept: Object.keys(real).filter(right),
    lost: Object.keys(real).filter((id) => !right(id)),
    invented: moved.filter((id) => !skill.includes(id) && !(id in real)),
  };
}

export interface NpcRow { arm: string; uses: number; hits: number; misses: number; refusals: number; offered: { hits: number; misses: number; refusals: number } }

/** An arm's own-pick counts by outcome: how many of each kind were on offer, and how many were used. */
export function tallyPicks(rows: readonly NpcRow[], arm: string) {
  const mine = rows.filter((row) => row.arm === arm);
  const sum = (of: (row: NpcRow) => number) => mine.reduce((total, row) => total + of(row), 0);
  return {
    turns: mine.length, usedTurns: mine.filter((row) => row.uses > 0).length,
    used: { hits: sum((r) => r.hits), misses: sum((r) => r.misses), refusals: sum((r) => r.refusals) },
    offered: { hits: sum((r) => r.offered.hits), misses: sum((r) => r.offered.misses), refusals: sum((r) => r.offered.refusals) },
  };
}
