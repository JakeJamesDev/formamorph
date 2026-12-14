import type { WorldOption } from '@/types';
import { facts, field, lines } from './pageText';
import type { FocusPlaces, WorldKind } from './worldKind';

// An Option carries no AI text: its page lists the player text and the value names only. Like a hidden trait, a
// hidden Option stays in the editor's index, flagged.
const optionBody = (option: WorldOption): string => lines(
  option.type === 'preset'
    ? facts('World Option (preset)', option.mode === 'snapshot' ? 'Resets unset Options and traits to the defaults' : 'Keeps unset Options and traits')
    : facts(`World Option (${option.type})`, !option.shownToPlayer && 'Hidden', option.midGame && 'Player can change it in play'),
  field('Player Description', option.playerDescription),
  option.type === 'preset' && `**Values:**\n${option.values.map((value) => `- ${value.name}${value.description.trim() ? `: ${value.description}` : ''}`).join('\n')}`,
  option.type === 'choice' && `**Values:**\n${option.values.map((value) => `- ${value.name}${value.id === option.default ? ' (default)' : ''}`).join('\n')}`,
  option.type === 'boolean' && `**Default:** ${option.default ? 'On' : 'Off'}`,
  option.type === 'number' && `**Range:** ${option.min} to ${option.max}, default ${option.default}`,
);

export const optionKind: WorldKind<FocusPlaces> = {
  name: 'World Option',
  tabs: [],
  focus: { noun: 'World Option', ledgers: [], tabs: { 'worldEditor.options': null } },
  pages: (page) => (page.world.options ?? []).map((option) => page.page('option', { id: option.id, name: option.name, body: optionBody(option) })),
  open: (id, editor) => editor.select('options', id),
};
