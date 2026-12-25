import type { IntroPace } from './introScene';

/** The welcome intros: gooey blobs that pour into the logo, and a quill that writes it. */
export const INTRO_KINDS = ['blobs', 'quill'] as const;
export type IntroKind = (typeof INTRO_KINDS)[number];

/** Set once the first-run welcome intro has played, so it never auto-plays again on this device. */
export const INTRO_SEEN_KEY = 'FORMAMORPH_introSeen';
const INTRO_LAST_KEY = 'FORMAMORPH_introLast';

/** The intro to play now: either one on a new device, then the one that did not play last. */
export function pickIntro(): IntroKind {
  let last: string | null = null;
  try {
    // An intro seen with no kind recorded came from a version that had only the blobs.
    last = localStorage.getItem(INTRO_LAST_KEY) ?? (localStorage.getItem(INTRO_SEEN_KEY) === null ? null : 'blobs');
  } catch { /* private mode — pick as on a new device */ }
  if (last === 'blobs') return 'quill';
  if (last === 'quill') return 'blobs';
  return Math.random() < 0.5 ? 'blobs' : 'quill';
}

/** Records the intro that really played, so the next one differs. */
export function recordIntro(kind: IntroKind): void {
  try { localStorage.setItem(INTRO_LAST_KEY, kind); } catch { /* private mode — the next pick is random */ }
}

/** The dev router's `#dev?modal=intro`: `tab` names the kind, and `subtab=replay` plays the short one. */
export const introOfRoute = ({ tab, subtab }: { tab?: string; subtab?: string }): { kind?: IntroKind; pace: IntroPace } => ({
  kind: INTRO_KINDS.find((kind) => kind === tab),
  pace: subtab === 'replay' ? 'snap' : 'cine',
});
