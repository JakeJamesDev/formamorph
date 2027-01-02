import { createContext, use, useContext } from 'react';
import { useStoreSelect } from '@/contexts/storeSlice';
import type { PlaceholderHome, PlaceholderHomesWorld, PlaceholderOwners } from '@/lib/placeholderHomes';
import type { ListsSource, PlaceholderCalls, PlaceholderStore } from '@/contexts/PlaceholderStoreContext';
import type { Placeholder } from '@/types';

/** The placeholder store's read side. `PlaceholderStoreProvider` fills these; they sit apart from it so each file
 *  exports one kind of thing. */

// One context for each value, so a change to one redraws no reader of another.
export const CallsContext = createContext<PlaceholderCalls | null>(null);
export const ListContext = createContext<Placeholder[] | null>(null);
export const OwnersContext = createContext<PlaceholderOwners | undefined>(undefined);
export const ListsContext = createContext<PlaceholderHomesWorld | undefined>(undefined);
export const ListsSourceContext = createContext<ListsSource | null>(null);
export const HasListsContext = createContext(false);
export const CopiesContext = createContext<PlaceholderStore['copiesInUse']>(undefined);
export const ScopeContext = createContext<PlaceholderHome | undefined>(undefined);
export const OwnerContext = createContext<PlaceholderStore['owner']>(undefined);

const required = <T,>(value: T | null, hook: string): T => {
  if (value === null) throw new Error(`${hook} must be used within a PlaceholderStoreProvider`);
  return value;
};

/** The bound store's writes, or null outside an editor, where a placeholder is only ever displayed. */
export const usePlaceholderCallsOptional = (): PlaceholderCalls | null => useContext(CallsContext);
/** The bound store's writes. Throws outside a `PlaceholderStoreProvider`. */
export const usePlaceholderCalls = (): PlaceholderCalls => required(useContext(CallsContext), 'usePlaceholderCalls');
/** Every placeholder in the bound store, or null where none is bound. */
export const usePlaceholdersOptional = (): Placeholder[] | null => useContext(ListContext);
/** Every placeholder in the bound store. Throws outside a `PlaceholderStoreProvider`. */
export const usePlaceholders = (): Placeholder[] => required(useContext(ListContext), 'usePlaceholders');
/** Each placeholder's owner, in the bound store. */
export const usePlaceholderStoreOwners = (): PlaceholderOwners | undefined => useContext(OwnersContext);
/** The world's lists; a write to any of them redraws the reader. For the placeholder trees and tabs. */
export const usePlaceholderLists = (): PlaceholderHomesWorld | undefined => useContext(ListsContext);
/** Whether the bound store carries the world's lists. */
export const useHasPlaceholderLists = (): boolean => useContext(HasListsContext);
/** The copy sets a delete has to warn about. */
export const usePlaceholderCopiesInUse = () => useContext(CopiesContext);
/** The one list this store edits, when it is bound to an owner's own section. */
export const usePlaceholderScope = () => useContext(ScopeContext);
/** The entity or book an off-world store edits. */
export const usePlaceholderStoreOwner = () => useContext(OwnerContext);

/**
 * What `select` reads from the world's lists, or undefined where the store has none. The caller redraws only when
 * the answer changes, so `select` returns a primitive or a value the lists hold.
 */
export function usePlaceholderListsSelect<T>(select: (lists: PlaceholderHomesWorld) => T): T | undefined {
  const source = use(ListsSourceContext);
  // Without a source the lists' own identity is the only signal, so the context is read.
  const lists = source ? undefined : use(ListsContext);
  const selected = useStoreSelect(source, select);
  return source ? selected : lists && select(lists);
}
