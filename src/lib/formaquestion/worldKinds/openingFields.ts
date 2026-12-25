/** How one owner's openings read on its page: one block each, in the editor's order. */
import { ownerOpeningRows, type EditorOpeningRow, type OpeningOwner } from '@/lib/openings';
import { FIXED_DAYPART_NAMES } from '@/lib/routineTime';
import { FIXED_WEATHER_NAMES, weatherKindsOf } from '@/lib/weather';
import type { Opening, OpeningKind } from '@/types';
import { rowText, type RowTable } from './fieldTable';
import type { PageContext } from './pageContext';
import { belowTabs } from './pageText';
import { skip } from './skips';

// The card's words for the two kinds; a test pins them to the English catalog.
export const OPENING_KIND_WORDS: Record<OpeningKind, string> = { action: 'Player Action', narration: 'Narration' };
export const WORLD_DEFAULT_WORD = 'World Default';

// The bundled worlds need five words to tell one owner's unnamed openings apart; six leaves a word spare.
const EXCERPT_WORDS = 6;

/** An unnamed opening's first words, so two unnamed openings of one owner read apart. */
function excerptOf(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  return ` ("${words.slice(0, EXCERPT_WORDS).join(' ')}${words.length > EXCERPT_WORDS ? '…' : ''}")`;
}

/** The head of one block. `row` holds what the owner keeps about the opening: its weight and whether it can draw. */
const headFields = ({ index, weight, neverDraws }: EditorOpeningRow): RowTable<Opening> => ({
  id: skip('An id'),
  name: ({ name, text }) => (name?.trim() ? `**${name.trim()}**` : `**Opening ${index + 1}**${excerptOf(text)}`),
  kind: ({ kind }) => OPENING_KIND_WORDS[kind],
  time: ({ time }) => `Time: ${time ? FIXED_DAYPART_NAMES[time] : WORLD_DEFAULT_WORD}`,
  // The card shows Weather only while the world's weather can change.
  weather: ({ weather }, page) => (weatherKindsOf(page.world.worldOverview)
    ? `Weather: ${weather ? FIXED_WEATHER_NAMES[weather] : WORLD_DEFAULT_WORD}` : undefined),
  self: ({ self }) => [`Weight: ${weight}`, self && 'Self', neverDraws && 'Never Draws'].filter(Boolean).join(' · '),
  text: { in: 'name' },
});

export function openingsText(owner: OpeningOwner, showSelf: boolean, page: PageContext): string {
  return ownerOpeningRows(owner, showSelf)
    .map((row) => [rowText(headFields(row), row.opening, page, ' · '), belowTabs(row.opening.text.trim())].filter(Boolean).join('\n'))
    .join('\n\n');
}
