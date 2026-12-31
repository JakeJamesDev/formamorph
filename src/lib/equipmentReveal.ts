/** A code card's Open on its way to a Body or Slot row of Equipment Settings. */

import { revealStore } from './revealStore';

export type EquipmentReveal = { kind: 'body' | 'equipSlot'; id: string };

const store = revealStore<EquipmentReveal>();

export const requestEquipmentReveal = store.request;
export const clearEquipmentReveal = store.clear;
export const useEquipmentReveal = store.useReveal;
