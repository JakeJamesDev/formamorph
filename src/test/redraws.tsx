import { memo, useLayoutEffect, type ReactNode } from 'react';

/** The redraw test's counter: how often each part's own function ran and committed, and the rows that state which parts may. */

export type Layout = 'desktop' | 'mobile';

export interface RedrawRow {
  change: string;
  /** Absent means both. */
  layouts?: readonly Layout[];
  /** The parts that redraw, once each, for this change. Every other counted part must not run. */
  redraws: readonly string[];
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
