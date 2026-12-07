import { useSyncExternalStore } from 'react';

// The main menu's slot above its bottom controls, where a corner card sits without covering them.
let slot: HTMLElement | null = null;
const listeners = new Set<() => void>();

/** The main menu's ref callback for its corner slot. */
export function setMenuCornerSlot(element: HTMLElement | null): void {
  if (element === slot) return;
  slot = element;
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

/** The main menu's corner slot, or null while the menu is not mounted. */
export function useMenuCornerSlot(): HTMLElement | null {
  return useSyncExternalStore(subscribe, () => slot, () => null);
}
