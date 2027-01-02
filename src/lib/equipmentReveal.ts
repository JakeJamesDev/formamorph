/** A code card's Open, or a find hit, on its way to a Body or Slot row of Equipment Settings. `keepFocus` opens the row only. */

import { revealStore } from './revealStore';

export type EquipmentReveal = { kind: 'body' | 'equipSlot'; id: string; keepFocus?: boolean };

const store = revealStore<EquipmentReveal>();

export const requestEquipmentReveal = store.request;
export const clearEquipmentReveal = store.clear;
export const useEquipmentReveal = store.useReveal;
