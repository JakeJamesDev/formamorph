// Speaker quote colors. The tokens live in index.css (`--speaker-N`), one set per mode.
import type { SpeakerColors } from '@/lib/quoteSegments';

// `node scripts/solveQuotePalette.mjs` writes both lists and the tokens.

/** The swatches an author can pin, by key; a swatch's place in this list is its `--speaker-N` token. The first
 *  `SPEAKER_PALETTE_SIZE` are the auto palette. */
/* eslint-disable no-restricted-syntax -- swatch keys that define their union */
export const QUOTE_SWATCHES = [
  'grass', 'purple', 'coral', 'teal', 'blue', 'gold', 'raspberry', 'magenta',
  'heather', 'brick', 'lavender', 'violet', 'lime', 'brown', 'orchid', 'olive',
  'grape', 'amber', 'indigo', 'crimson', 'mulberry', 'green', 'rose', 'ocean',
  'red', 'emerald', 'sky', 'plum', 'pink', 'slate', 'azure', 'iris',
] as const;
/* eslint-enable no-restricted-syntax */

export type QuoteSwatch = (typeof QUOTE_SWATCHES)[number];

/** Every swatch by hue, the order a picker shows them in. */
/* eslint-disable no-restricted-syntax -- swatch keys */
export const QUOTE_SWATCH_HUE_ORDER: readonly QuoteSwatch[] = [
  'brick', 'coral', 'amber', 'brown', 'gold', 'olive', 'lime', 'grass',
  'green', 'emerald', 'teal', 'ocean', 'sky', 'slate', 'azure', 'blue',
  'indigo', 'iris', 'lavender', 'heather', 'purple', 'violet', 'orchid', 'grape',
  'plum', 'magenta', 'mulberry', 'pink', 'raspberry', 'rose', 'red', 'crimson',
];
/* eslint-enable no-restricted-syntax */

/** How many swatches the auto palette cycles through. */
export const SPEAKER_PALETTE_SIZE = 21;

/** The CSS color of an auto palette slot, following the active mode. */
// eslint-disable-next-line i18next/no-literal-string -- a CSS color
export const slotColor = (slot: number): string => `hsl(var(--speaker-${slot % SPEAKER_PALETTE_SIZE}))`;

/** Whether a stored value is a swatch key. */
export const isQuoteSwatch = (key: unknown): key is QuoteSwatch => (QUOTE_SWATCHES as readonly unknown[]).includes(key);

/** The CSS color of a pinned swatch, following the active mode; undefined for an unknown key. */
export const swatchColor = (key: string | undefined): string | undefined =>
  // eslint-disable-next-line i18next/no-literal-string -- a CSS color
  isQuoteSwatch(key) ? `hsl(var(--speaker-${QUOTE_SWATCHES.indexOf(key)}))` : undefined;

/** The played persona's Auto color: the player's Quote Color for the active mode, else the theme's (Q61). */
export const PLAYER_QUOTE_COLOR = 'var(--dialogue-custom, hsl(var(--dialogue)))';

type Speaker = { id: string; quoteColor?: string };

/** Each entity's color: its pinned swatch, else the auto slot of its place in `cast`. `cast` is every world
 *  entity, then every runtime character in save order, ungated, so a gate never moves a color. The played
 *  persona takes no slot: its pinned swatch, else {@link PLAYER_QUOTE_COLOR}. */
export function speakerColors(cast: readonly Speaker[], player?: Speaker): SpeakerColors {
  const speakers = cast.filter((entity) => entity.id !== player?.id);
  const colors = new Map(speakers.map((entity, index) => [entity.id, swatchColor(entity.quoteColor) ?? slotColor(index)]));
  if (player) colors.set(player.id, swatchColor(player.quoteColor) ?? PLAYER_QUOTE_COLOR);
  return colors;
}
