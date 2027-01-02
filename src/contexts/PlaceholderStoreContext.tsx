import { useMemo, type Dispatch, type SetStateAction, type ReactNode } from 'react';
import {
  CallsContext,
  ListContext,
  OwnersContext,
  ListsContext,
  ListsSourceContext,
  HasListsContext,
  CopiesContext,
  ScopeContext,
  OwnerContext,
  usePlaceholderCalls,
} from '@/contexts/placeholderStoreHooks';
import type { SliceStore } from '@/lib/sliceStore';
import type {
  PlaceholderHome, PlaceholderHomesWorld, PlaceholderOwnerRef, PlaceholderOwners, PlaceholderSlices,
} from '@/lib/placeholderHomes';
import { releasePlaceholderOwners, removePlaceholderCascade } from '@/lib/placeholderTree';
import type { Placeholder } from '@/types';

/**
 * The placeholder CRUD the placeholder-editing widgets need, scoped to whatever list is being edited.
 * Decouples `PlaceholderList`/`PlaceholderManager`/`LibraryPlaceholdersEditor` from any specific global store: the
 * World Editor binds this to the current world's combined view, routing each write to the list that holds
 * the id; a standalone library item binds it to an isolated adapter over the placeholders it carries.
 */
export interface PlaceholderStore {
  placeholders: Placeholder[];
  setPlaceholders: Dispatch<SetStateAction<Placeholder[]>>;
  /** Add to the list `home` names; absent, the store's own default list (the world's shared one). A store
   *  bound to a single list ignores it. */
  addPlaceholder: (placeholder: Placeholder, home?: PlaceholderHome) => void;
  updatePlaceholder: (updated: Placeholder) => void;
  /** Removes the placeholder and everything it owns — see `removePlaceholderCascade`. */
  removePlaceholder: (id: string) => void;
  /** The ids chips place outside the placeholder list, read only when a drag has to decide whether it may
   *  take a placeholder privately. A thunk, so the scan a world-sized answer needs is paid on the drop
   *  rather than on every render. Omit where nothing outside the list can hold a chip. */
  placedIds?: () => ReadonlySet<string>;
  /** Who owns each scoped placeholder, for the surfaces that read a chip as `Molly › Eyes`. Absent on a store
   *  bound to one list, where nothing is scoped. */
  owners?: PlaceholderOwners;
  /** The world's lists, for the tab that draws an owner node per entity or book and moves records between
   *  them. Absent on a store bound to one list. */
  lists?: PlaceholderHomesWorld;
  /** `lists` as a live source, so a reader of one fact about them redraws only when that fact changes. Absent,
   *  the reader redraws with each new `lists`. */
  listsSource?: ListsSource;
  /** Entity id → the blueprints it needs a copy of. A needed copy can't be deleted: the copy sync would bring
   *  it straight back, untouched. Absent where no traits reach the list. */
  copiesInUse?: ReadonlyMap<string, ReadonlySet<string>>;
  /** Write every list at once — what a drop that moves a record between owners needs. */
  setLists?: (next: PlaceholderSlices) => void;
  /** The one list this store edits when it is bound to an owner's own section rather than the whole tab:
   *  the list draws only that owner's rows and a create lands there. Reads still see every placeholder. */
  scope?: PlaceholderHome;
  /** The entity or book an off-world store edits, so its fields know whose they are with no world lists. */
  owner?: Pick<PlaceholderOwnerRef, 'kind' | 'id'>;
}

/** The world's lists as they stand when read. */
export type ListsSource = Pick<SliceStore<PlaceholderHomesWorld>, 'getSnapshot' | 'subscribe'>;

/** A store's writes. Their identity holds while the store's own functions hold theirs. */
export type PlaceholderCalls = Pick<PlaceholderStore,
  'setPlaceholders' | 'addPlaceholder' | 'updatePlaceholder' | 'removePlaceholder' | 'placedIds' | 'setLists'>;

/** Build a {@link PlaceholderStore} over any `[value, setValue]` pair — the single source of the CRUD, so both
 *  the world-bound store and the library's isolated adapter derive their mutators the same way. */
// eslint-disable-next-line react-refresh/only-export-components -- the store builder ships beside its provider
export function placeholderStore(
  placeholders: Placeholder[],
  setPlaceholders: Dispatch<SetStateAction<Placeholder[]>>,
): PlaceholderStore {
  return {
    placeholders,
    setPlaceholders,
    addPlaceholder: (p) => setPlaceholders((prev) => [...prev, p]),
    // An edit that drops a chip value releases what it pointed at: where a placeholder sits and what it
    // belongs to can never disagree, and an edit is the only thing that can put them out of step.
    updatePlaceholder: (u) =>
      setPlaceholders((prev) => releasePlaceholderOwners(prev.map((p) => (p.id === u.id ? u : p)))),
    removePlaceholder: (id) => setPlaceholders((prev) => removePlaceholderCascade(prev, id)),
  };
}

/** Provides a `PlaceholderStore` to the placeholder-editing widgets below it; null hides the one above. */
export const PlaceholderStoreProvider = ({ value, children }: { value: PlaceholderStore | null; children: ReactNode }) => {
  const { setPlaceholders, addPlaceholder, updatePlaceholder, removePlaceholder, placedIds, setLists } = value ?? {};
  const calls = useMemo<PlaceholderCalls | null>(
    () => (setPlaceholders && addPlaceholder && updatePlaceholder && removePlaceholder
      ? { setPlaceholders, addPlaceholder, updatePlaceholder, removePlaceholder, placedIds, setLists }
      : null),
    [setPlaceholders, addPlaceholder, updatePlaceholder, removePlaceholder, placedIds, setLists],
  );
  return (
    <CallsContext.Provider value={calls}>
      <ListContext.Provider value={value?.placeholders ?? null}>
        <OwnersContext.Provider value={value?.owners}>
          <ListsContext.Provider value={value?.lists}>
            <ListsSourceContext.Provider value={value?.listsSource ?? null}>
              <HasListsContext.Provider value={!!value?.lists}>
                <CopiesContext.Provider value={value?.copiesInUse}>
                  <ScopeContext.Provider value={value?.scope}>
                    <OwnerContext.Provider value={value?.owner}>{children}</OwnerContext.Provider>
                  </ScopeContext.Provider>
                </CopiesContext.Provider>
              </HasListsContext.Provider>
            </ListsSourceContext.Provider>
          </ListsContext.Provider>
        </OwnersContext.Provider>
      </ListContext.Provider>
    </CallsContext.Provider>
  );
};

/** The store above, narrowed to one owner's list: its trees draw that owner's rows, and a create lands there. */
export const PlaceholderScopeProvider = ({ scope, children }: { scope: PlaceholderHome; children: ReactNode }) => {
  const calls = usePlaceholderCalls();
  const scoped = useMemo<PlaceholderCalls>(
    () => ({ ...calls, addPlaceholder: (placeholder) => calls.addPlaceholder(placeholder, scope) }),
    [calls, scope],
  );
  return (
    <CallsContext.Provider value={scoped}>
      <ScopeContext.Provider value={scope}>{children}</ScopeContext.Provider>
    </CallsContext.Provider>
  );
};
