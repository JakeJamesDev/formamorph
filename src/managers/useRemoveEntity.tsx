import { useRef, type ReactNode } from 'react';
import { useAuthoredWorldStore, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { backingStatNames, lostStatIds } from '@/lib/currencyDeletes';
import { labelPlaceholders } from '@/lib/placementLetters';
import { usedByText } from '@/lib/usedByText';
import { customPersonaCounts, deleteLine } from '@/lib/customPersona';
import { RemoveEntityDialog, type PendingRemoval } from './RemoveEntityDialog';

/** Delete an entity. The Custom Persona entity asks first, naming the links, traits and placeholders that go
 *  with it. Any entity whose own stat backs a Currency asks first, naming the Currency. */
export function useRemoveEntity(): { ask: (id: string) => void; dialog: ReactNode } {
  // Read when asked, so no list redraws for a stat or a Currency.
  const world = useAuthoredWorldStore();
  const placeholders = useDerivedWorld('allPlaceholders');
  const { removeEntity } = useWorldActions();
  const open = useRef<(pending: PendingRemoval) => void>(null);
  const ask = (id: string) => {
    const entities = world.get('entities');
    const stats = world.get('stats');
    const entity = entities.find((e) => e.id === id);
    const base = entity?.customPersona ? deleteLine(customPersonaCounts(entity)) : null;
    const gone = lostStatIds({ stats, entities }, { stats, entities: entities.filter((e) => e.id !== id) });
    const backed = usedByText({ kind: 'nameOnly', names: backingStatNames(world.get('currencies'), gone, (text) => labelPlaceholders(text, placeholders)) });
    const line = [base, backed].filter(Boolean).join(' ');
    if (entity && line) open.current?.({ id, name: entity.name, line });
    else removeEntity(id);
  };
  return { ask, dialog: <RemoveEntityDialog handle={open} /> };
}
