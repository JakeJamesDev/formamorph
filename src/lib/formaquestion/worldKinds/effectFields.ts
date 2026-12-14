/** How an Effect reads on its page. */
import { FACET_LABEL } from '@/lib/inventory/effects';
import { ITEM_WHEN_PROMPT_LABEL } from '@/lib/items';
import { EFFECT_PANEL_TABS, type EffectPanelTab } from '@/views/effectPanelTabs';
import type { Effect, EffectModifierRow, EffectRow, Entity, Item, ItemModifierRow, Trait, TraitRow } from '@/types';
import { block, fact, flag, rows, text, variantText, type FieldTable, type VariantTables } from './fieldTable';
import { actsOnce, bodyWord, durationWord, powerWord, spanWord, traitWord } from './modifierText';
import type { PageContext } from './pageContext';
import { bullets, signed } from './pageText';
import { scriptsText } from './scriptFields';
import { skip } from './skips';
import { usedByText } from './usedBy';

const ID = skip('An id');

const EFFECT_ROW_FIELDS: VariantTables<EffectRow> = {
  stat: {
    id: ID,
    kind: { in: 'statId' },
    statId: (row, page) => `${FACET_LABEL[row.facet](page.statName(row.statId))}:`,
    facet: { in: 'statId' },
    amount: signed,
    regenUnit: { in: 'amount' },
  },
  trait: { id: ID, kind: { in: 'traitId' }, traitId: traitWord },
  body: { id: ID, kind: { in: 'pick' }, pick: bodyWord },
};

// The editor's names for the stack modes; a test pins them to the English catalog.
export const STACK_WORDS = { refresh: 'Refresh', extend: 'Extend', stack: 'Stack' } as const;

function stackText({ stackMode, maxCopies }: Effect): string {
  const word = STACK_WORDS[stackMode ?? 'refresh'];
  return stackMode === 'stack' && maxCopies !== undefined ? `${word}, up to ${maxCopies} copies` : word;
}

const applies = (effectId: string) => <R extends TraitRow | ItemModifierRow>(row: R): row is R & EffectModifierRow =>
  row.kind === 'effect' && row.effectId === effectId;

const parenthetical = (...parts: (string | undefined)[]): string => {
  const shown = parts.filter(Boolean).join(', ');
  return shown ? ` (${shown})` : '';
};

const itemGivers = (effectId: string, items: readonly Item[]): string[] => items.flatMap((item) =>
  item.modifiers.filter(applies(effectId)).map((row) =>
    `Item ${item.name}${parenthetical(ITEM_WHEN_PROMPT_LABEL[row.when], powerWord(row), actsOnce(row) && row.duration ? spanWord(row.duration) : undefined)}`));

const traitGivers = (effectId: string, traits: readonly Trait[], owner?: string): string[] => traits.flatMap((trait) =>
  trait.modifiers.filter(applies(effectId)).map((row) => `Trait ${trait.name}${owner ? ` of ${owner}` : ''}${parenthetical(powerWord(row))}`));

/** The rows a Link overrides on the traits it brings; the rows it reads live are the original's. */
const linkGivers = (effectId: string, entity: Entity, { traitName }: PageContext): string[] => (entity.traitLinks ?? []).flatMap((link) =>
  Object.entries(link.overrides ?? {}).flatMap(([id, { modifiers }]) => (modifiers?.value ?? []).filter(applies(effectId))
    .map((row) => `Trait ${traitName(id)}, linked on ${entity.name}${parenthetical(powerWord(row))}`)));

/** Each row that gives the Effect: items, world traits, then each entity's own traits and Link overrides. */
function giversOf({ id }: Effect, page: PageContext): string[] {
  const { world } = page;
  return [
    ...itemGivers(id, world.items ?? []),
    ...traitGivers(id, world.traits),
    ...world.entities.flatMap((entity) => [...traitGivers(id, entity.traits ?? [], entity.name), ...linkGivers(id, entity, page)]),
  ];
}

export const EFFECT_FIELDS: FieldTable<Effect, EffectPanelTab> = {
  tabs: EFFECT_PANEL_TABS,
  noFacts: {},
  fields: {
    id: ID,
    name: 'title',
    description: text('profile', 'Description', (effect) => effect.description),
    tags: fact('profile', 'Tags', (effect) => effect.tags?.join(', ') || undefined),
    hidden: flag('profile', 'Hidden', (effect) => effect.hidden),
    tellNarrator: flag('profile', 'Tell the AI: on', (effect) => effect.tellNarrator !== false, 'Tell the AI: off'),
    duration: fact('profile', 'Duration', (effect) => durationWord(effect.duration)),
    stackMode: fact('profile', 'When Applied Again', stackText),
    maxCopies: { in: 'stackMode' },
    perSource: flag('profile', 'Separate by Source', (effect) => effect.perSource),
    modifiers: rows('changes', (effect, page) => bullets(effect.modifiers.map((row) => variantText(EFFECT_ROW_FIELDS, row, page))) ?? 'None'),
    scripts: block('scripts', (effect, page) => scriptsText(effect.scripts, page)),
    groupId: skip('The editor folder it sits in'),
    order: skip('Sibling order in the editor’s list'),
  },
  also: [block('profile', (effect, page) => usedByText(giversOf(effect, page), 'No item or trait gives it.'))],
};
