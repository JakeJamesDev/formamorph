/**
 * The Placeholders tab of an owner's page in the World Index: one line per placeholder the owner holds, with its
 * kind, its values and a Wildcard's draw weights. Fixed English, as every page.
 */
import { placeholderIsChoice, placeholderKindNoun, placeholderValueLine, placeholderWeight } from '@/lib/placeholders';
import { qualifiedPlaceholderName, sharedWeightOriginal } from '@/lib/placeholderTree';
import type { Placeholder, PlaceholderValue } from '@/types';
import { rowText, type RowTable } from './worldKinds/fieldTable';
import type { PageContext } from './worldKinds/pageContext';
import { skip } from './worldKinds/skips';

/** The most values one placeholder's line lists. */
export const OWNED_VALUE_CAP = 20;
/** The most placeholders one owner's page lists. */
export const OWNED_PLACEHOLDER_CAP = 30;
/** The most characters one value shows. */
export const OWNED_VALUE_CHARS = 160;

/** The line that ends a cut list. */
export const more = (count: number, noun: string, plural = `${noun}s`): string => `and ${count} more ${count === 1 ? noun : plural}`;

/** One value on one line, its chips as names, cut to size. */
export function valueText(value: string, text: (value: string) => string): string {
  const line = placeholderValueLine(text(value));
  // By code point, so a cut never splits an emoji.
  const chars = [...line];
  return `"${chars.length > OWNED_VALUE_CHARS ? `${chars.slice(0, OWNED_VALUE_CHARS).join('').trimEnd()} …` : line}"`;
}

/** Each set of weights a parent lays over a shared placeholder that still has the values weighed. */
export function sharedWeightSets(parent: Placeholder, byId: ReadonlyMap<string, Placeholder>): { original: Placeholder; weights: Record<string, number> }[] {
  return Object.entries(parent.sharedWeights ?? {}).flatMap(([key, weights]) => {
    const original = sharedWeightOriginal(parent, byId, key);
    return original?.values?.some((value) => value.id in weights) ? [{ original, weights }] : [];
  });
}

/** The ids of the placeholders whose draw weights a parent overrides. An owner's Copy draws under the weights set on its Blueprint. */
export function parentWeightedIds(placeholders: readonly Placeholder[]): ReadonlySet<string> {
  const byId = new Map(placeholders.map((placeholder) => [placeholder.id, placeholder]));
  const ids = new Set<string>();
  for (const parent of placeholders) {
    for (const { original } of sharedWeightSets(parent, byId)) ids.add(original.id);
  }
  for (const { id, blueprintId } of placeholders) if (blueprintId && ids.has(blueprintId)) ids.add(id);
  return ids;
}

const VALUE_FIELDS: RowTable<PlaceholderValue> = {
  id: skip('An id'),
  text: (value, page) => valueText(value.text, page.text),
  pins: skip('The Placeholder page gives what each value pins'),
};

const weightedByParent = (placeholder: Placeholder, page: PageContext): boolean => placeholderIsChoice(placeholder) && page.parentWeighted.has(placeholder.id);

// A Copy of a nested placeholder stores no parent, so its own name is bare.
function nestedOriginal({ blueprintId, name }: Placeholder, page: PageContext): string | undefined {
  const original = blueprintId ? page.placeholderName(blueprintId) : undefined;
  return original && original !== name ? `copy of ${original}` : undefined;
}

const PLACEHOLDER_FIELDS: RowTable<Placeholder> = {
  id: skip('An id'),
  name: (placeholder, page) => page.text(qualifiedPlaceholderName(page.placeholders, placeholder.id) ?? placeholder.name),
  ownerId: { in: 'name' },
  roll: (placeholder, page) => `(${[
    placeholderKindNoun(placeholder),
    nestedOriginal(placeholder, page),
    weightedByParent(placeholder, page) && 'weights set by its parent',
  ].filter(Boolean).join(', ')}):`,
  values: (placeholder, page) => {
    const weighted = placeholderIsChoice(placeholder) && !weightedByParent(placeholder, page);
    const all = placeholder.values ?? [];
    const shown = all.slice(0, OWNED_VALUE_CAP)
      .map((value) => `${rowText(VALUE_FIELDS, value, page)}${weighted ? ` (weight ${placeholderWeight(placeholder, value)})` : ''}`);
    if (all.length > OWNED_VALUE_CAP) shown.push(more(all.length - OWNED_VALUE_CAP, 'value'));
    return shown.join(', ') || 'no values';
  },
  weights: { in: 'values' },
  // `page.placeholders` holds each Copy with the values it reads.
  valueOverrides: { in: 'values' },
  sharedWeights: skip('The Placeholder page gives them'),
  blueprintId: { in: 'roll' },
  groupId: skip('The editor folder it sits in'),
};

/** A line per placeholder the owner holds, or "None". */
export function ownedPlaceholderLines(owned: readonly Placeholder[] | undefined, page: PageContext): string {
  if (!owned?.length) return 'None';
  const ids = new Set(owned.map((placeholder) => placeholder.id));
  const effective = page.placeholders.filter((placeholder) => ids.has(placeholder.id));
  const rows = effective.slice(0, OWNED_PLACEHOLDER_CAP).map((placeholder) => `- ${rowText(PLACEHOLDER_FIELDS, placeholder, page)}`);
  if (effective.length > rows.length) rows.push(`- ${more(effective.length - rows.length, 'placeholder')}`);
  return rows.join('\n');
}
