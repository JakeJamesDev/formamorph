import { createContext, useCallback, useContext, useMemo, type Context } from 'react';
import { useStoreSelect, useStoreSlice, useStoreSlices } from '@/contexts/storeSlice';
import { createSliceStore, type SliceStore } from '@/lib/sliceStore';
import type { PlaceholderOwners } from '@/lib/placeholderHomes';
import type { PlacementLetters } from '@/lib/placementLetters';
import type { WorldChange } from '@/lib/worldChangeSignal';
import type { WorldSlices } from '@/lib/editorHistory';
import type { GameDataActions } from '@/contexts/GameDataContext';
import type { Entity, Placeholder, Stat, SupporterCopyMarker, World, WorldMetadata } from '@/types';

/** The canonical world payload, which every serialize, save and export path writes. */
export type WorldData = Omit<World, 'id' | 'version'>;

/** The open world's lists and overview, one slice each. A write applies at once; the provider renders it later. */
export type AuthoredWorldStore = SliceStore<WorldSlices>;

export const createAuthoredWorldStore = (): AuthoredWorldStore => createSliceStore<WorldSlices>({
  // The key order is the order an exported world file lists them in.
  worldOverview: {
    name: '',
    description: '',
    author: '',
    thumbnail: null, // Base64 encoded string of the image file
    bgm: null, // Base64 encoded string of the audio file
    systemPrompt: '',
    tags: [],
  },
  stats: [],
  statGroups: [],
  locations: [],
  connections: [],
  entities: [],
  entityGroups: [],
  traits: [],
  traitGroups: [],
  statUpdates: [],
  dictionaries: [],
  placeholders: [],
  placeholderGroups: [],
  scripts: [],
  tools: [],
  items: [],
  itemGroups: [],
  slots: [],
  bodies: [],
  placements: [],
  currencies: [],
  effects: [],
  effectGroups: [],
  skills: [],
  skillGroups: [],
  options: [],
});

/** Values the provider derives from several slices, each stable while equal. */
export interface DerivedWorld {
  /** Every placeholder: the world's shared ones, then each entity's, item's and book's own. */
  allPlaceholders: Placeholder[];
  /** Placeholder id → the entity, item or book that owns it. */
  placeholderOwners: PlaceholderOwners;
  /** The stats as play reads them, without Blueprints. */
  playStats: Stat[];
  /** The entities as play reads them, stat links resolved. */
  playEntities: Entity[];
  placementLetters: PlacementLetters;
  isWorldDirty: boolean;
  /** Undefined while the marker is unread, null for a plain or unsaved world. */
  supporterCopy: SupporterCopyMarker | null | undefined;
  worldId: string | null;
  worldLoad: object | null;
  isWorldStored: boolean;
  worldChangedElsewhere: WorldChange | null;
  worldMetadata: WorldMetadata[];
}

export const AuthoredWorldContext = createContext<AuthoredWorldStore | null>(null);

/** What a derived value's context holds with no world above, since null and false are values of their own. */
export const OUTSIDE_WORLD = Symbol('outside world');

type DerivedContext<K extends keyof DerivedWorld> = Context<DerivedWorld[K] | typeof OUTSIDE_WORLD>;

const derivedContext = <K extends keyof DerivedWorld>(): DerivedContext<K> => createContext<DerivedWorld[K] | typeof OUTSIDE_WORLD>(OUTSIDE_WORLD);

/** One context for each derived value, so a change to one redraws no reader of another. */
export const DERIVED_WORLD_CONTEXTS: { [K in keyof DerivedWorld]: DerivedContext<K> } = {
  allPlaceholders: derivedContext<'allPlaceholders'>(),
  placeholderOwners: derivedContext<'placeholderOwners'>(),
  playStats: derivedContext<'playStats'>(),
  playEntities: derivedContext<'playEntities'>(),
  placementLetters: derivedContext<'placementLetters'>(),
  isWorldDirty: derivedContext<'isWorldDirty'>(),
  supporterCopy: derivedContext<'supporterCopy'>(),
  worldId: derivedContext<'worldId'>(),
  worldLoad: derivedContext<'worldLoad'>(),
  isWorldStored: derivedContext<'isWorldStored'>(),
  worldChangedElsewhere: derivedContext<'worldChangedElsewhere'>(),
  worldMetadata: derivedContext<'worldMetadata'>(),
};

export const GameDataActionsContext = createContext<GameDataActions | null>(null);

/** The world's actions, as `useGameDataActions` gives them, or null outside a world. */
export const useGameDataActionsOptional = (): GameDataActions | null => useContext(GameDataActionsContext);

/** The world's actions. Throws outside a world. */
export function useWorldActions(): GameDataActions {
  const actions = useContext(GameDataActionsContext);
  if (!actions) throw new Error('useWorldActions must be used within a GameDataProvider');
  return actions;
}

/** The store itself, for a call that reads the world when it runs. Throws outside a world. */
export function useAuthoredWorldStore(): AuthoredWorldStore {
  const store = useContext(AuthoredWorldContext);
  if (!store) throw new Error('useAuthoredWorldStore must be used within a GameDataProvider');
  return store;
}

/** The store, or null outside a world, for a reader that reads it when it needs the world. */
export const useAuthoredWorldStoreOptional = (): AuthoredWorldStore | null => useContext(AuthoredWorldContext);

/** One world list or the overview; a write to another one never redraws the reader. Throws outside a world. */
export const useAuthoredWorld = <K extends keyof WorldSlices>(key: K): WorldSlices[K] => useStoreSlice(useAuthoredWorldStore(), key)!;

/** The same, or undefined outside a world. */
export const useAuthoredWorldOptional = <K extends keyof WorldSlices>(key: K): WorldSlices[K] | undefined =>
  useStoreSlice(useContext(AuthoredWorldContext), key);

/** Names the slices a reader picks, as a constant for `useAuthoredWorldPick`. */
export const slicesToRead = <K extends keyof WorldSlices>(...keys: K[]): readonly K[] => keys;

/** Several slices as one object, with one identity while each is equal. Null outside a world. `keys` comes
 *  from `slicesToRead`, outside the component. `placeholders` is the world's own list; the combined one is the derived `allPlaceholders`. */
export function useAuthoredWorldPick<K extends keyof WorldSlices>(keys: readonly K[]): Pick<WorldSlices, K> | null {
  const store = useContext(AuthoredWorldContext);
  const values = useStoreSlices(store, keys);
  return useMemo(
    () => (store ? Object.fromEntries(keys.map((key, i) => [key, values[i]])) as Pick<WorldSlices, K> : null),
    [store, keys, values],
  );
}

/** One derived value. Throws outside a world. */
export function useDerivedWorld<K extends keyof DerivedWorld>(key: K): DerivedWorld[K] {
  const value = useContext(DERIVED_WORLD_CONTEXTS[key] as DerivedContext<K>);
  if (value === OUTSIDE_WORLD) throw new Error('useDerivedWorld must be used within a GameDataProvider');
  return value as DerivedWorld[K];
}

/** The same, or undefined outside a world. */
export function useDerivedWorldOptional<K extends keyof DerivedWorld>(key: K): DerivedWorld[K] | undefined {
  const value = useContext(DERIVED_WORLD_CONTEXTS[key] as DerivedContext<K>);
  return value === OUTSIDE_WORLD ? undefined : value as DerivedWorld[K];
}

/** What `select` reads from the world's slices; the caller redraws only when the answer changes. Throws outside a world. */
export const useWorldSelect = <T,>(select: (slices: Readonly<WorldSlices>) => T): T => useStoreSelect(useAuthoredWorldStore(), select) as T;

// The canonical world payload: the single field list every serialize/save/export path shares. Add a new
// world field to the slices and it flows to dirty-detection, save, and download at once. An empty optional
// list stays absent, so a world without it reads unchanged.
export function buildWorldData(slices: WorldSlices): WorldData {
  const { scripts, tools, items, itemGroups, slots, bodies, placements, currencies, effects, effectGroups, skills, skillGroups, options, ...rest } = slices;
  return {
    ...rest,
    ...(scripts.length ? { scripts } : {}),
    ...(tools.length ? { tools } : {}),
    ...(items.length ? { items } : {}),
    ...(itemGroups.length ? { itemGroups } : {}),
    ...(slots.length ? { slots } : {}),
    ...(bodies.length ? { bodies } : {}),
    ...(placements.length ? { placements } : {}),
    ...(currencies.length ? { currencies } : {}),
    ...(effects.length ? { effects } : {}),
    ...(effectGroups.length ? { effectGroups } : {}),
    ...(skills.length ? { skills } : {}),
    ...(skillGroups.length ? { skillGroups } : {}),
    ...(options.length ? { options } : {}),
  };
}

/** The whole world, renewed by each edit, for a reader that scans all of it. While not `active`, edits redraw nothing. */
export function useLiveWorldData(active = true): WorldData {
  const store = useAuthoredWorldStore();
  const slices = useStoreSelect(store, (world) => (active ? world : null)) ?? store.getSnapshot();
  return useMemo(() => buildWorldData(slices), [slices]);
}

/** The whole world as it stands when called, for work that a click or a timer starts. It subscribes to nothing. */
export function useReadWorld(): () => WorldData {
  const store = useAuthoredWorldStore();
  return useCallback(() => buildWorldData(store.getSnapshot()), [store]);
}

/** The same, or null outside a world. */
export function useReadWorldOptional(): () => WorldData | null {
  const store = useContext(AuthoredWorldContext);
  return useCallback(() => store && buildWorldData(store.getSnapshot()), [store]);
}
