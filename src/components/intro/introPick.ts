import type { IntroPace } from './introScene';

/**
 * The welcome intros, in the order they take turns: a drop that changes shape and bursts into the logo, a quill that
 * writes it, and a pop-up book whose pages turn into it.
 */
export const INTRO_KINDS = ['shapeshifter', 'quill', 'popupBook'] as const;
export type IntroKind = (typeof INTRO_KINDS)[number];
/** The blobs need no graphics card, so they stand in where the others cannot draw. */
export type AnyIntro = IntroKind | 'blobs';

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
export function recordIntro(kind: AnyIntro): void {
  try { localStorage.setItem(INTRO_LAST_KEY, kind); } catch { /* private mode — the next pick is random */ }
}

/** The dev router's `#dev?modal=intro`: `tab` names the kind, and `subtab=replay` plays the short one. */
export const introOfRoute = ({ tab, subtab }: { tab?: string; subtab?: string }): { kind?: AnyIntro; pace: IntroPace } => ({
  kind: [...INTRO_KINDS, 'blobs' as const].find((kind) => kind === tab),
  pace: subtab === 'replay' ? 'snap' : 'cine',
});
