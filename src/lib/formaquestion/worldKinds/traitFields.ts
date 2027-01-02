/** How a trait reads on its page. */
import { FACET_LABEL } from '@/lib/inventory/effects';
import { TRAIT_PANEL_TABS, type TraitPanelTab } from '@/views/traitPanelTabs';
import type { Stat, Trait, TraitMode, TraitRow } from '@/types';
import { colorPinsText, morphPinsText } from './appearanceText';
import { block, flag, rows, text, variantText, word, type FieldTable, type VariantTables } from './fieldTable';
import { traitGroupText } from './groupText';
import { bodyWord, effectWord, powerWord, skillWord, traitWord } from './modifierText';
import type { PageContext } from './pageContext';
import { bullets, signed } from './pageText';
import { pinsText } from './pinLines';
import { scriptsText } from './scriptFields';
import { skip } from './skips';
import { traitUsers } from './traitUsers';
import { usedByText } from './usedBy';

const ID = skip('An id');
const UNREAD_SPAN = skip('A trait row ignores its duration');

/** The stats of the entity that owns the trait; a trait's id is unique across the world. */
const ownStats = (trait: string, { world }: PageContext) => world.entities.find((entity) => entity.traits?.some((own) => own.id === trait))?.stats;

/** One Modifier row's table. `own` are the stats of the entity that holds the trait. */
export const traitRowFields = (own: readonly Stat[] | undefined): VariantTables<TraitRow> => ({
  stat: {
    id: ID,
    kind: { in: 'statId' },
    // The owner's own stat of the id wins, unless the row names the global one.
    statId: (row, page) => `${FACET_LABEL[row.facet](page.statName(row.statId, row.target === 'global' ? [] : own))}:`,
    facet: { in: 'statId' },
    target: { in: 'statId' },
    amount: signed,
    regenUnit: { in: 'amount' },
    duration: UNREAD_SPAN,
  },
  trait: { id: ID, kind: { in: 'traitId' }, traitId: traitWord, duration: UNREAD_SPAN },
  effect: { id: ID, kind: { in: 'effectId' }, effectId: effectWord, power: powerWord, duration: UNREAD_SPAN },
  body: { id: ID, kind: { in: 'pick' }, pick: bodyWord, duration: UNREAD_SPAN },
  skill: { id: ID, kind: { in: 'skillId' }, skillId: skillWord },
});

function rowsText(trait: Trait, page: PageContext): string | undefined {
  if (!trait.modifiers?.length) return 'None';
  const table = traitRowFields(ownStats(trait.id, page));
  return bullets(trait.modifiers.map((row) => variantText(table, row, page)).filter(Boolean));
}

/** The words of a trait's mode; Optional is the default, which its own page leaves unsaid. */
export const MODE_WORDS: Record<TraitMode | 'optional', string> = { alwaysOn: 'Always on', hidden: 'Hidden', optional: 'Optional' };

export const TRAIT_FIELDS: FieldTable<Trait, TraitPanelTab> = {
  tabs: TRAIT_PANEL_TABS,
  noFacts: {},
  fields: {
    id: ID,
    name: 'title',
    playerDescription: text('details', 'Player Description', (trait) => trait.playerDescription),
    aiDescription: text('details', 'AI Description', (trait) => trait.aiDescription),
    isDefault: flag('availability', 'On by default', (trait) => trait.isDefault),
    playerToggle: flag('availability', 'Player can switch it', (trait) => trait.playerToggle),
    mode: word('availability', ({ mode }) => (mode ? MODE_WORDS[mode] : undefined)),
    requires: block('availability', (trait, page) =>
      `**Requires:** ${page.conditions.requirements(page.conditions.traitHost(trait.id, page.entityHolding(trait)), trait.requires)}`),
    groupId: block('availability', traitGroupText),
    modifiers: rows('stats', rowsText),
    morphPins: block('appearance', (trait) => morphPinsText(trait.morphPins)),
    colorPins: block('appearance', (trait) => colorPinsText(trait.colorPins)),
    placeholderPins: block('pins', (trait, page) => `**Placeholder Pins:**${pinsText(trait.placeholderPins, page)}`),
    scripts: block('scripts', (trait, page) => scriptsText(trait.scripts, page)),
    order: skip('Sibling order in the editor’s list'),
  },
  also: [block('details', (trait, page) => usedByText(traitUsers(trait, page), 'No Condition, row or link names it.'))],
};
