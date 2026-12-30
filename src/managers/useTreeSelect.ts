import { useMemo, useRef } from 'react';
import { useWorldSelect } from '@/contexts/authoredWorldStore';
import type { WorldSlices } from '@/lib/editorHistory';

/** `useWorldSelect` for a read that walks a tree: `compute` runs again only when one of its `inputs` changes. */
export function useTreeSelect<T>(inputs: (slices: Readonly<WorldSlices>) => readonly unknown[], compute: (slices: Readonly<WorldSlices>) => T): T {
  const held = useRef<{ inputs: readonly unknown[]; value: T } | null>(null);
  return useWorldSelect((slices) => {
    const next = inputs(slices);
    const last = held.current;
    if (last && next.every((input, i) => Object.is(input, last.inputs[i]))) return last.value;
    held.current = { inputs: next, value: compute(slices) };
    return held.current.value;
  });
}

/** The tree's folder ids, for a toolbar's Collapse All. One array while the ids stay the same. */
export function useFolderIds(
  inputs: (slices: Readonly<WorldSlices>) => readonly unknown[], folders: (slices: Readonly<WorldSlices>) => string[],
): string[] {
  const key = useTreeSelect(inputs, (slices) => folders(slices).join('\n'));
  return useMemo(() => (key ? key.split('\n') : []), [key]);
}
