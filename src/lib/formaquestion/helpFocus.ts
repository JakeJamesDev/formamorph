/**
 * The item the player has selected, for Formaquestion. A panel that shows one item registers it while it
 * shows; the help window reads the innermost one when a question is sent. The surface registry holds the
 * structure and stays ids only; the focus adds the item's words.
 */
import { useEffect, useState } from 'react';
import { chipText } from '@/lib/placeholders';
import type { Placeholder } from '@/types';
import type { WorldItemKind } from './helpWorldSource';
import { isSkip, type Skip } from './worldKinds/skips';

/** The kinds an editor panel reports as its open item. */
export type HelpFocusKind = Exclude<WorldItemKind, 'prompt'>;

/** One selected item. */
export interface HelpFocus {
  kind: HelpFocusKind;
  id: string;
  /** The stored name, chips as tokens. Blank for an item with no name. */
  name: string;
  /** The name as the author reads it, each chip as `{Name}`. Absent when the stored name holds no chip. */
  shownName?: string;
}

/** The focus of `item`. `placeholders` are the ones its name can hold. */
export function focusOn(kind: HelpFocusKind, { id, name = '' }: { id: string; name?: string }, placeholders: readonly Placeholder[] = []): HelpFocus {
  const shownName = chipText(name, placeholders);
  return { kind, id, name, ...(shownName !== name && { shownName }) };
}

export interface HelpFocusRegistry {
  /** Registers a focus at a place; the focus at the greatest place is the open one. Returns the step that removes it. */
  register(focus: HelpFocus, place: number): () => void;
  get(): HelpFocus | undefined;
}

export function createHelpFocusRegistry(): HelpFocusRegistry {
  const entries = new Set<{ focus: HelpFocus; place: number }>();
  return {
    register(focus, place) {
      const entry = { focus, place };
      entries.add(entry);
      return () => { entries.delete(entry); };
    },
    get: () => [...entries].sort((a, b) => a.place - b.place).at(-1)?.focus,
  };
}

/** The app's one registry. */
export const helpFocus = createHelpFocusRegistry();

let lastPlace = 0;

/**
 * Registers `focus` while the caller is mounted and passes an item. A rename registers the new name. The place is
 * taken in the first render, where a parent runs before its children, so a nested panel stays above its host.
 */
export function useHelpFocus(focus: HelpFocus | Skip | undefined): void {
  const [place] = useState(() => ++lastPlace);
  const { kind, id, name = '', shownName } = focus && !isSkip(focus) ? focus : {};
  useEffect(
    () => (kind && id !== undefined ? helpFocus.register({ kind, id, name, ...(shownName !== undefined && { shownName }) }, place) : undefined),
    [kind, id, name, shownName, place],
  );
}
