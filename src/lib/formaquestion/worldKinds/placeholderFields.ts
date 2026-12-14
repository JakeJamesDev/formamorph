/** How a Placeholder reads on its page. Every value prints in full; the owner's page is where they are cut. */
import { placeholderIsChoice, placeholderKindNoun, placeholderWeight } from '@/lib/placeholders';
import type { Placeholder, PlaceholderValue } from '@/types';
import { PLACEHOLDER_PANEL_TABS, type PlaceholderPanelTab } from '@/views/placeholderPanelTabs';
import { sharedWeightSets } from '../ownedPlaceholders';
import { block, fact, rows, type FieldTable } from './fieldTable';
import type { PageContext } from './pageContext';
import { pinsText } from './pinLines';
import { pinSourcesText } from './placeholderPins';
import { skip } from './skips';

const ID = skip('An id');

/** A value in full, its later lines kept under its list item. */
const quoted = (value: string, page: PageContext): string => `"${page.text(value).trim().replace(/\n/g, '\n  ')}"`;

function valuesText(placeholder: Placeholder, page: PageContext): string {
  const weighted = placeholderIsChoice(placeholder);
  const lines = (placeholder.values ?? []).map((value) => {
    const weight = weighted ? ` (weight ${placeholderWeight(placeholder, value)})` : '';
    // Indented, so the pins of one value stay under it.
    return `- ${quoted(value.text, page)}${weight}, Pins:${pinsText(value.pins, page).replace(/\n/g, '\n  ')}`;
  });
  return `**Values:**\n${lines.join('\n') || 'no values'}`;
}

const weightsLine = (original: Placeholder, weights: Record<string, number>, page: PageContext): string =>
  (original.values ?? []).map((value: PlaceholderValue) =>
    `${quoted(value.text, page)} weight ${placeholderWeight(original, value, { ...original.weights, ...weights })}`).join(', ');

/** The weights a parent sets on shared placeholders that draw. */
function sharedWeightsOf(parent: Placeholder, page: PageContext) {
  const byId = new Map(page.placeholders.map((placeholder) => [placeholder.id, placeholder]));
  return sharedWeightSets(parent, byId).filter(({ original }) => placeholderIsChoice(original));
}

/** The weights parents set on this placeholder, or on the Blueprint a Copy reads. */
function weightsOnIt(placeholder: Placeholder, page: PageContext): string | undefined {
  if (!placeholderIsChoice(placeholder)) return undefined;
  const lines = page.placeholders.flatMap((parent) => sharedWeightsOf(parent, page)
    .filter(({ original }) => original.id === placeholder.id || original.id === placeholder.blueprintId)
    .map(({ weights }) => `- Under ${page.placeholderLabel(parent.id)}: ${weightsLine(placeholder, weights, page)}`));
  return lines.length ? `**Weights set by a parent:**\n${lines.join('\n')}` : undefined;
}

function weightsItSets(parent: Placeholder, page: PageContext): string | undefined {
  const lines = sharedWeightsOf(parent, page)
    .map(({ original, weights }) => `- On ${page.placeholderLabel(original.id)}: ${weightsLine(original, weights, page)}`);
  return lines.length ? `**Weights it sets:**\n${lines.join('\n')}` : undefined;
}

export const PLACEHOLDER_FIELDS: FieldTable<Placeholder, PlaceholderPanelTab> = {
  tabs: PLACEHOLDER_PANEL_TABS,
  noFacts: {},
  fields: {
    id: ID,
    name: 'title',
    ownerId: { in: 'name' },
    roll: fact('details', 'Type', (placeholder) => placeholderKindNoun(placeholder)),
    blueprintId: fact('details', 'Copy of', (placeholder, page) => (placeholder.blueprintId ? page.placeholderName(placeholder.blueprintId) : undefined)),
    values: rows('details', valuesText),
    weights: { in: 'values' },
    // `page.placeholders` holds each Copy with the values it reads.
    valueOverrides: { in: 'values' },
    sharedWeights: block('details', weightsItSets),
    groupId: skip('The editor folder it sits in'),
  },
  also: [block('details', weightsOnIt), rows('pins', pinSourcesText)],
};
