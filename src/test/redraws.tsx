import { memo, useLayoutEffect, type ReactNode } from 'react';
import type { World } from '@/types';

/** The redraw test's counter: how often each part's own function ran and committed, and the rows that state which parts may. */

export type Layout = 'desktop' | 'mobile';

export interface RedrawRow {
  change: string;
  /** Absent means both. */
  layouts?: readonly Layout[];
  /** The parts that redraw, once each unless in `twice`, for this change. Every other counted part must not run. */
  redraws: readonly string[];
  /** Listed parts that commit twice: a tree records its reveal or its fit after the first draw. */
  twice?: readonly string[];
  /** The world the editor opens over, for a change that needs its own content. */
  world?: World;
  /** The editor mode; Simple when absent. */
  mode?: 'simple' | 'advanced';
  /** Brings the mounted editor to where the change starts; its runs do not count. */
  prepare?: (layout: Layout) => void | Promise<void>;
  act: (layout: Layout) => void | Promise<void>;
}

const runs = new Map<string, number>();
const commits = new Map<string, number>();

/** Counts one part's runs and commits. A run React discards as unchanged commits nothing. */
export function useRedrawCount(part: string) {
  runs.set(part, (runs.get(part) ?? 0) + 1);
  useLayoutEffect(() => { commits.set(part, (commits.get(part) ?? 0) + 1); });
}

export const resetRedraws = () => {
  for (const part of runs.keys()) { runs.set(part, 0); commits.set(part, 0); }
};
export const runsOf = (part: string) => runs.get(part) ?? 0;
export const commitsOf = (part: string) => commits.get(part) ?? 0;
export const countedParts = () => [...runs.keys()];

/** `Body` inside its memo, counted: a child that redraws alone does not count. */
export function counted<P extends object>(part: string, Body: (props: P) => ReactNode) {
  return memo(function Counted(props: P) {
    useRedrawCount(part);
    return Body(props);
  });
}

/** A part module with each named export counted. `parts` maps an export to the part's name; the module also
 *  exports the part's own function as `<export>Body`. */
export function countedModule<M extends object>(real: M, parts: Partial<Record<keyof M & string, string>>): M {
  const exports = real as Record<string, unknown>;
  const counters = Object.entries(parts as Record<string, string>)
    .map(([name, part]) => [name, counted(part, exports[`${name}Body`] as (props: object) => ReactNode)]);
  return { ...real, ...Object.fromEntries(counters) };
}
