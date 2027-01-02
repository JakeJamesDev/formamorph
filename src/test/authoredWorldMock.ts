/**
 * The per-value world hooks over a suite's own `useGameData` mock, so both ways of reading give one world:
 * `vi.mock('@/contexts/authoredWorldStore', () => import('@/test/authoredWorldMock'))`.
 */
import { useRef } from 'react';
import * as gameDataModule from '@/contexts/GameDataContext';
import type * as Real from '@/contexts/authoredWorldStore';
import type { WorldSlices } from '@/lib/editorHistory';

type Slice = keyof WorldSlices;
type Derived = keyof Real.DerivedWorld;
type Fields = Record<string, unknown>;

/** The whole-world hook's name for each slice and derived value, where the two differ. */
const FIELD: Partial<Record<Slice | Derived, string>> = {
  placeholders: 'worldPlaceholders', scripts: 'worldScripts', tools: 'worldTools', allPlaceholders: 'placeholders',
};

/** A suite mocks the hooks its panel reads: the optional one, the throwing one, or both. Each form of a
 *  per-value hook reads its own, and falls back to the other. */
type WorldHook = 'useGameData' | 'useGameDataOptional';
const readWorld = (preferred: WorldHook, fallback: WorldHook): Fields | null => {
  const world: unknown = gameDataModule[Object.hasOwn(gameDataModule, preferred) ? preferred : fallback]();
  return (world as Fields | null | undefined) ?? null;
};
const useWorld = () => readWorld('useGameData', 'useGameDataOptional');
const useOptionalWorld = () => readWorld('useGameDataOptional', 'useGameData');
const fieldOf = (world: Fields | null, key: Slice | Derived) => world?.[FIELD[key] ?? key];

const useRead = (key: Slice | Derived) => fieldOf(useWorld(), key) as never;
const useReadOptional = (key: Slice | Derived) => fieldOf(useOptionalWorld(), key) as never;
export const useAuthoredWorld = useRead;
export const useAuthoredWorldOptional = useReadOptional;
export const useDerivedWorld = useRead;
export const useDerivedWorldOptional = useReadOptional;
export const useGameDataActionsOptional = useOptionalWorld;
export const useWorldActions = useWorld;

/** The store over the mocked world: each read is the value this render holds. */
export function useAuthoredWorldStore() {
  const world = useWorld();
  const slices = new Proxy({}, { get: (_, key) => fieldOf(world, key as Slice) }) as WorldSlices;
  return { get: (key: Slice) => fieldOf(world, key), getSnapshot: () => slices, snapshot: () => slices, subscribe: () => () => {} };
}

export function useAuthoredWorldStoreOptional() {
  const world = useWorld();
  const store = useAuthoredWorldStore();
  return world ? store : null;
}

export function useReadWorldOptional() {
  const world = useWorld();
  return () => (world ? (world.getWorldData as () => unknown)() : null);
}

export const useWorldSelect = <T,>(select: (slices: WorldSlices) => T): T => select(useAuthoredWorldStore().getSnapshot());

export function useLiveWorldData() {
  const world = useWorld();
  return (world?.getWorldData as () => unknown)();
}

export function useReadWorld() {
  const world = useWorld();
  return () => (world?.getWorldData as () => unknown)();
}

export const slicesToRead = (...keys: Slice[]) => keys;

export function useAuthoredWorldPick(keys: readonly Slice[]) {
  const world = useOptionalWorld();
  const next: Fields | null = world && Object.fromEntries(keys.map((key) => [key, fieldOf(world, key)]));
  const held = useRef(next);
  const before = held.current;
  // One identity while each field is equal, as the real hook keeps.
  if (!next || !before || keys.some((key) => !Object.is(next[key], before[key]))) held.current = next;
  return held.current;
}
