import type { ColorChannel, Stat, Trait } from '@/types';
import { cleanLabel } from '@/lib/morphLabel';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';

/** A color row's name as the hover text lists it. */
function colorName(channel: ColorChannel): string {
  switch (channel) {
    case 'skin': return i18n.t(($) => $.game.avatarChanges.skinColor);
    case 'eye': return i18n.t(($) => $.game.avatarChanges.eyeColor);
    case 'hair': return i18n.t(($) => $.game.avatarChanges.hairColor);
  }
}
const colorOrder: readonly ColorChannel[] = ['skin', 'eye', 'hair'];

/** The most names the hover text lists before it counts the rest. */
const MAX_CHANGE_NAMES = 4;

interface ChangeRows {
  sliders?: readonly { name: string }[];
  colors?: readonly { channel: ColorChannel }[];
}

/** What slider and color rows change on the Avatar: slider names as the player sees them, in row order, then
 *  the colors. A Body pick is not a row here. */
export function avatarChangeNames({ sliders = [], colors = [] }: ChangeRows): string[] {
  const names = new Set<string>();
  for (const { name } of sliders) {
    const label = cleanLabel(name);
    if (label) names.add(label);
  }
  const channels = new Set(colors.map((c) => c.channel));
  for (const channel of colorOrder) if (channels.has(channel)) names.add(colorName(channel));
  return [...names];
}

export const traitAvatarChanges = (trait: Pick<Trait, 'morphPins' | 'colorPins'>): string[] =>
  avatarChangeNames({ sliders: trait.morphPins, colors: trait.colorPins });

export const statAvatarChanges = (stat: Pick<Stat, 'morphBindings' | 'colorBindings'>): string[] =>
  avatarChangeNames({ sliders: stat.morphBindings, colors: stat.colorBindings });

/** The icon's hover text: one line that says the Avatar changes, then the names, past four as a count. Never a value. */
export function avatarChangeTip(names: readonly string[]): string {
  const shown = names.slice(0, MAX_CHANGE_NAMES);
  const rest = names.length - shown.length;
  const list = formatList(rest > 0 ? [...shown, i18n.t(($) => $.game.avatarChanges.more, { rest })] : shown);
  return i18n.t(($) => $.game.avatarChanges.tip, { list });
}
