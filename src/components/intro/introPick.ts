import type { IntroPace } from './introScene';

/**
 * The welcome intros, in the order they take turns: a drop that changes shape and bursts into the logo, a quill that
 * writes it, and a pop-up book whose pages turn into it.
 */
export const INTRO_KINDS = ['shapeshifter', 'quill', 'popupBook'] as const;
export type IntroKind = (typeof INTRO_KINDS)[number];
/** Plays in place of the pop-up book, which needs a graphics card. It is the one due after the book. */
export const BOOK_STAND_IN: IntroKind = 'shapeshifter';

/** Set once the first-run welcome intro has played, so it never auto-plays again on this device. */
export const INTRO_SEEN_KEY = 'FORMAMORPH_introSeen';
const INTRO_LAST_KEY = 'FORMAMORPH_introLast';

/** The intro to play now: any one on a new device, then the one after the last. */
export function pickIntro(): IntroKind {
  let last: string | null = null;
  try { last = localStorage.getItem(INTRO_LAST_KEY); } catch { /* private mode — pick as on a new device */ }
  const played = INTRO_KINDS.findIndex((kind) => kind === last), count = INTRO_KINDS.length;
  return INTRO_KINDS[played < 0 ? Math.floor(Math.random() * count) : (played + 1) % count];
}

/** Records the intro that really played, so the next one differs. */
export function recordIntro(kind: IntroKind): void {
  try { localStorage.setItem(INTRO_LAST_KEY, kind); } catch { /* private mode — the next pick is random */ }
}

/**
 * The dev router's `#dev?modal=intro`: `tab` names the kind, `subtab=replay` plays the short one, and `fixture=noCard`
 * plays it as on a device without a graphics card.
 */
export const introOfRoute = ({ tab, subtab, fixture }: { tab?: string; subtab?: string; fixture?: string }): { kind?: IntroKind; pace: IntroPace; noCard: boolean } => ({
  kind: INTRO_KINDS.find((kind) => kind === tab),
  noCard: fixture === 'noCard',
  pace: subtab === 'replay' ? 'snap' : 'cine',
});
