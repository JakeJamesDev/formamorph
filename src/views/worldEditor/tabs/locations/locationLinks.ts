import { createContext, useContext } from 'react';
import type { ConnectionReveal, SelectionReveal } from '@/managers/LocationCanvas';

/** What History hands the canvas, and what the canvas hands History back. Held by the World Editor's host. */
export interface LocationLinks {
  connectionReveal: ConnectionReveal | null;
  clearConnectionReveal: () => void;
  selectionReveal: SelectionReveal | null;
  clearSelectionReveal: () => void;
  onCanvasSelection: (ids: string[]) => void;
}

export const LocationLinksContext = createContext<LocationLinks | null>(null);

export function useLocationLinks() {
  const links = useContext(LocationLinksContext);
  if (!links) throw new Error('A Locations part is drawn outside its provider');
  return links;
}
