/** The Avatar sliders and colors of a stat or a trait, one line each; nothing while there are none. */
import type { ColorBinding, ColorChannel, ColorPin, MorphBinding, MorphPin } from '@/types';
import { bullets } from './pageText';

/** The editor's names for the channels; a test pins them to the English catalog. */
export const CHANNEL_WORDS: Record<ColorChannel, string> = { skin: 'Skin', eye: 'Eye', hair: 'Hair' };

const listed = (label: string, rows: string[]): string | undefined => {
  const list = bullets(rows);
  return list && `**${label}:**\n${list}`;
};

export const morphBindingsText = (bindings: readonly MorphBinding[] | undefined): string | undefined =>
  listed('Sliders', (bindings ?? []).map(({ name, by }) => `${name}: Change By ${by ?? 1}`));

export const colorBindingsText = (bindings: readonly ColorBinding[] | undefined): string | undefined =>
  listed('Colors', (bindings ?? []).map(({ channel, color }) => `${CHANNEL_WORDS[channel]}: Target Color ${color}`));

export const morphPinsText = (pins: readonly MorphPin[] | undefined): string | undefined =>
  listed('Sliders', (pins ?? []).map(({ name, value }) => `${name}: Set To ${value}`));

export const colorPinsText = (pins: readonly ColorPin[] | undefined): string | undefined =>
  listed('Colors', (pins ?? []).map(({ channel, color }) => `${CHANNEL_WORDS[channel]}: Set To ${color}`));
