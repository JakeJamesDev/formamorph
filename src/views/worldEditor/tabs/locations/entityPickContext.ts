import { createContext, useContext } from 'react';
import type { EntityPick } from '@/managers/useEntityPick';

export const EntityPickContext = createContext<EntityPick | null>(null);

export function useEntityPickValue() {
  const pick = useContext(EntityPickContext);
  if (!pick) throw new Error('A Locations part is drawn outside its provider');
  return pick;
}
