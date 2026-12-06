// The memories `memories.pin` adds: Memory Manager notes whose id names their turn, so a turn that leaves the
// history takes its pins with it (Q16, Q36).

import type { ChatMessage } from '@/types';
import type { MemoryNote } from './memoryOverrides';
import { survivingTurnIds } from './turnDigest';

// eslint-disable-next-line no-restricted-syntax -- the id prefix of a script pin's memory note
const PREFIX = 'script:';

/** The id the turn's `index`th script pin takes as a Memory Manager note. */
export const pinId = (turnId: string, index: number) => `${PREFIX}${turnId}:${index}`;

/** Whether a note or row id is one of the turn's script pins. */
export const isScriptPinOf = (id: string, turnId: string): boolean => id.startsWith(`${PREFIX}${turnId}:`);

/** The turn id a script pin's note id names, or null for a note the player wrote. */
const pinTurn = (note: MemoryNote): string | null =>
  (note.id.startsWith(PREFIX) ? note.id.slice(PREFIX.length, note.id.lastIndexOf(':')) : null);

/** A script pin's place among its turn's pins. */
export const pinIndexOf = (note: MemoryNote): number => Number(note.id.slice(note.id.lastIndexOf(':') + 1));

/** The turn's script pins in `notes`. */
export const pinsOfTurn = (notes: readonly MemoryNote[], turnId: string): MemoryNote[] => notes.filter((note) => pinTurn(note) === turnId);

/** The place the turn's next pin takes: past its highest, so a pin the player deleted frees no id a kept one holds. */
export const nextPinIndex = (notes: readonly MemoryNote[], turnId: string): number =>
  Math.max(-1, ...pinsOfTurn(notes, turnId).map(pinIndexOf)) + 1;

/** `notes` with the turn's pins set to `lines`, anchored at `anchorTurn`. The same list when the turn pins nothing new. */
export function withScriptPins(notes: readonly MemoryNote[], turnId: string, lines: readonly string[], anchorTurn: number): MemoryNote[] {
  const others = notes.filter((note) => pinTurn(note) !== turnId);
  if (!lines.length && others.length === notes.length) return notes as MemoryNote[];
  return [...others, ...lines.map((text, index) => ({ id: pinId(turnId, index), text, anchorTurn }))];
}

/** `notes` with `lines` after the turn's pins, anchored at `anchorTurn`. The same list when `lines` is empty. */
export function addScriptPins(notes: readonly MemoryNote[], turnId: string, lines: readonly string[], anchorTurn: number): MemoryNote[] {
  if (!lines.length) return notes as MemoryNote[];
  const next = nextPinIndex(notes, turnId);
  return [...notes, ...lines.map((text, index) => ({ id: pinId(turnId, next + index), text, anchorTurn }))];
}

/** `notes` without the pins of turns no longer in `history`: a failed, rolled-back or regenerated turn. */
export function pruneScriptPins(notes: readonly MemoryNote[], history: ChatMessage[]): MemoryNote[] {
  const live = survivingTurnIds(history);
  const kept = notes.filter((note) => {
    const turnId = pinTurn(note);
    return turnId === null || live.has(turnId);
  });
  return kept.length === notes.length ? notes as MemoryNote[] : kept;
}
