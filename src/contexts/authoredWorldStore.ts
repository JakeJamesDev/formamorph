import { createContext, useContext, useMemo, type Context } from 'react';
import { useStoreSlice, useStoreSlices } from '@/contexts/storeSlice';
import { createSliceStore, type SliceStore } from '@/lib/sliceStore';
import type { PlaceholderOwners } from '@/lib/placeholderHomes';
import type { WorldSlices } from '@/lib/editorHistory';
import type { GameDataActions } from '@/contexts/GameDataContext';
import type { Entity, Placeholder, Stat } from '@/types';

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
}

export const AuthoredWorldContext = createContext<AuthoredWorldStore | null>(null);

/** One context for each derived value, so a change to one redraws no reader of another. */
export const DERIVED_WORLD_CONTEXTS: { [K in keyof DerivedWorld]: Context<DerivedWorld[K] | null> } = {
  allPlaceholders: createContext<Placeholder[] | null>(null),
  placeholderOwners: createContext<PlaceholderOwners | null>(null),
  playStats: createContext<Stat[] | null>(null),
  playEntities: createContext<Entity[] | null>(null),
};

export const GameDataActionsContext = createContext<GameDataActions | null>(null);

/** The world's actions, as `useGameDataActions` gives them, or null outside a world. */
export const useGameDataActionsOptional = (): GameDataActions | null => useContext(GameDataActionsContext);

/** The store itself, for a call that reads the world when it runs. Throws outside a world. */
export function useAuthoredWorldStore(): AuthoredWorldStore {
  const store = useContext(AuthoredWorldContext);
  if (!store) throw new Error('useAuthoredWorldStore must be used within a GameDataProvider');
  return store;
}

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
  const value = useDerivedWorldOptional(key);
  if (!value) throw new Error('useDerivedWorld must be used within a GameDataProvider');
  return value;
}

/** The same, or undefined outside a world. */
export const useDerivedWorldOptional = <K extends keyof DerivedWorld>(key: K): DerivedWorld[K] | undefined =>
  useContext(DERIVED_WORLD_CONTEXTS[key]) ?? undefined;
