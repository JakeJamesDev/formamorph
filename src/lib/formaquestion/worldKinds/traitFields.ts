/** How a trait reads on its page. */
import { FACET_LABEL } from '@/lib/inventory/effects';
import { TRAIT_PANEL_TABS, type TraitPanelTab } from '@/views/traitPanelTabs';
import type { Trait, TraitRow } from '@/types';
import { block, flag, rows, text, variantText, word, type FieldTable, type VariantTables } from './fieldTable';
import type { PageContext } from './pageContext';
import { bullets, signed } from './pageText';
import { scriptsText } from './scriptFields';
import { skip, temporarySkip } from './skips';

const ID = skip('An id');
const ROW = temporarySkip('09', 'The trait, effect and body rows');
const UNREAD_SPAN = skip('A trait row ignores its duration');

/** The stats of the entity that owns the trait; a trait's id is unique across the world. */
const ownStats = (trait: string, { world }: PageContext) => world.entities.find((entity) => entity.traits?.some((own) => own.id === trait))?.stats;

const traitRowFields = (trait: string): VariantTables<TraitRow> => ({
  stat: {
    id: ID,
    kind: { in: 'statId' },
    // The owner's own stat of the id wins, unless the row names the global one.
    statId: (row, page) => `${FACET_LABEL[row.facet](page.statName(row.statId, row.target === 'global' ? [] : ownStats(trait, page)))}:`,
    facet: { in: 'statId' },
    target: { in: 'statId' },
    amount: signed,
    regenUnit: { in: 'amount' },
    duration: UNREAD_SPAN,
  },
  trait: { id: ID, kind: ROW, traitId: ROW, duration: UNREAD_SPAN },
  effect: { id: ID, kind: ROW, effectId: ROW, power: ROW, duration: UNREAD_SPAN },
  body: { id: ID, kind: ROW, pick: ROW, duration: UNREAD_SPAN },
});

function rowsText(trait: Trait, page: PageContext): string | undefined {
  if (!trait.modifiers?.length) return 'None';
  const table = traitRowFields(trait.id);
  return bullets(trait.modifiers.map((row) => variantText(table, row, page)).filter(Boolean));
}

const PINS = temporarySkip('11', 'The Placeholder pins');

export const TRAIT_FIELDS: FieldTable<Trait, TraitPanelTab> = {
  tabs: TRAIT_PANEL_TABS,
  noFacts: { appearance: temporarySkip('11', 'The morph and color pins'), pins: PINS },
  fields: {
    id: ID,
    name: 'title',
    playerDescription: text('details', 'Player Description', (trait) => trait.playerDescription),
    aiDescription: text('details', 'AI Description', (trait) => trait.aiDescription),
    isDefault: flag('availability', 'On by default', (trait) => trait.isDefault),
    playerToggle: flag('availability', 'Player can switch it', (trait) => trait.playerToggle),
    mode: word('availability', ({ mode }) => (mode === 'alwaysOn' ? 'Always on' : mode === 'hidden' ? 'Hidden' : undefined)),
    requires: temporarySkip('07', 'The requirements'),
    groupId: temporarySkip('11', 'The group and its pick limits'),
    modifiers: rows('stats', rowsText),
    morphPins: temporarySkip('11', 'The morph pins'),
    colorPins: temporarySkip('11', 'The color pins'),
    placeholderPins: PINS,
    scripts: block('scripts', (trait, page) => scriptsText(trait.scripts, page)),
    order: skip('Sibling order in the editor’s list'),
  },
};
