/**
 * The Placeholders block of an owner's page in the World Index: one line per placeholder the owner holds, with its
 * kind, its values and a Wildcard's draw weights. Fixed English, as every page.
 */
import { placeholderIsChoice, placeholderKindNoun, placeholderValueLine, placeholderWeight } from '@/lib/placeholders';
import { qualifiedPlaceholderName, sharedWeightOriginal } from '@/lib/placeholderTree';
import type { Placeholder } from '@/types';

/** The most values one placeholder's line lists. */
export const OWNED_VALUE_CAP = 20;
/** The most placeholders one owner's page lists. */
export const OWNED_PLACEHOLDER_CAP = 30;
/** The most characters one value shows. */
export const OWNED_VALUE_CHARS = 160;

// Level 3: the search index splits a page at `#` and `##`, and one item stays one section.
const HEADING = '### Placeholders';

const more = (count: number, noun: string): string => `and ${count} more ${noun}${count === 1 ? '' : 's'}`;

/** One value on one line, its chips as names, cut to size. */
function valueText(value: string, text: (value: string) => string): string {
  const line = placeholderValueLine(text(value));
  // By code point, so a cut never splits an emoji.
  const chars = [...line];
  return `"${chars.length > OWNED_VALUE_CHARS ? `${chars.slice(0, OWNED_VALUE_CHARS).join('').trimEnd()} …` : line}"`;
}

/** The ids of the placeholders whose draw weights a parent overrides. An owner's Copy draws under the weights set on its Blueprint. */
export function parentWeightedIds(placeholders: readonly Placeholder[]): ReadonlySet<string> {
  const byId = new Map(placeholders.map((placeholder) => [placeholder.id, placeholder]));
  const ids = new Set<string>();
  for (const parent of placeholders) {
    for (const [key, weights] of Object.entries(parent.sharedWeights ?? {})) {
      const original = sharedWeightOriginal(parent, byId, key);
      if (original?.values?.some((value) => value.id in weights)) ids.add(original.id);
    }
  }
  for (const { id, blueprintId } of placeholders) if (blueprintId && ids.has(blueprintId)) ids.add(id);
  return ids;
}

/**
 * The owner's Placeholders block.
 *
 * @param owned - The placeholders the owner holds
 * @param world - Every placeholder of the world, each Copy with the values it reads
 * @param parentWeighted - {@link parentWeightedIds} of `world`
 * @param text - The page's text reader: a chip as `{Name}`
 */
export function ownedPlaceholdersBlock(
  owned: readonly Placeholder[] | undefined, world: readonly Placeholder[], parentWeighted: ReadonlySet<string>, text: (value: string) => string,
): string {
  if (!owned?.length) return `${HEADING}\nNone`;
  const ids = new Set(owned.map((placeholder) => placeholder.id));
  const effective = world.filter((placeholder) => ids.has(placeholder.id));
  const rows = effective.slice(0, OWNED_PLACEHOLDER_CAP).map((placeholder) => {
    const byParent = placeholderIsChoice(placeholder) && parentWeighted.has(placeholder.id);
    const weighted = placeholderIsChoice(placeholder) && !byParent;
    const all = placeholder.values ?? [];
    const values = all.slice(0, OWNED_VALUE_CAP)
      .map((value) => `${valueText(value.text, text)}${weighted ? ` (weight ${placeholderWeight(placeholder, value)})` : ''}`);
    if (all.length > OWNED_VALUE_CAP) values.push(more(all.length - OWNED_VALUE_CAP, 'value'));
    const kind = `${placeholderKindNoun(placeholder)}${byParent ? ', weights set by its parent' : ''}`;
    return `- ${text(qualifiedPlaceholderName(world, placeholder.id) ?? placeholder.name)} (${kind}): ${values.join(', ') || 'no values'}`;
  });
  if (effective.length > rows.length) rows.push(`- ${more(effective.length - rows.length, 'placeholder')}`);
  return `${HEADING}\n${rows.join('\n')}`;
}
