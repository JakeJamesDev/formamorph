/** How an item reads on its page. */
import { worthText } from '@/lib/currency';
import { galleryLinks } from '@/lib/entityImages';
import { itemStackable, stateWord, WHEN_EMPTY_PROMPT_LABEL, whenEmptyOf } from '@/lib/items';
import { ITEM_PANEL_TABS, type ItemPanelTab } from '@/views/itemPanelTabs';
import type { Item, ItemWhenEmpty } from '@/types';
import { ownedPlaceholderLines } from '../ownedPlaceholders';
import { block, fact, flag, rows, text, variantText, type FieldTable, type VariantTables } from './fieldTable';
import { imageRules } from './imageRules';
import { startingHoldersText } from './itemHolders';
import { itemModifierText } from './itemModifierFields';
import type { PageContext } from './pageContext';
import { bullets } from './pageText';
import { scriptsText } from './scriptFields';
import { skip } from './skips';

const WHEN_EMPTY_FIELDS: VariantTables<ItemWhenEmpty> = {
  stays: { kind: () => WHEN_EMPTY_PROMPT_LABEL.stays },
  gone: { kind: () => WHEN_EMPTY_PROMPT_LABEL.gone },
  becomes: {
    kind: () => WHEN_EMPTY_PROMPT_LABEL.becomes,
    // A target outside this world goes unnamed.
    itemId: (empty, page) => page.world.items?.find((item) => item.id === empty.itemId)?.name ?? 'another item',
  },
  changesState: {
    kind: () => WHEN_EMPTY_PROMPT_LABEL.changesState,
    state: (empty) => `to ${empty.state.trim() || 'none'}`,
  },
};

// The rule-mode words of the Properties tab; a test pins them to the English catalog.
export const SLOT_MODE_LABELS = { either: 'Either of', all: 'All of' } as const;
export const UNNAMED_SLOT_LABEL = 'Unnamed Slot';

function slotRuleText({ slotRule }: Item, { world }: PageContext): string {
  const names = (slotRule?.slotIds ?? []).map((id) => world.slots?.find((slot) => slot.id === id)?.name || UNNAMED_SLOT_LABEL);
  if (!names.length) return 'none';
  return names.length > 1 ? `${SLOT_MODE_LABELS[slotRule?.mode ?? 'either']} ${names.join(', ')}` : names[0];
}

export const ITEM_FIELDS: FieldTable<Item, ItemPanelTab> = {
  tabs: ITEM_PANEL_TABS,
  noFacts: {},
  fields: {
    id: skip('An id'),
    name: 'title',
    unidentifiedName: text('profile', 'Unidentified Name', (item) => item.unidentifiedName),
    images: block('profile', (item, page) => imageRules(galleryLinks(item), { kind: 'item' }, page)),
    imageTags: skip('Media: image tags'),
    icon: skip('Media: the icon'),
    playerDescription: text('descriptions', 'Player Description', (item) => item.playerDescription),
    unidentifiedDescription: text('descriptions', 'Unidentified Description', (item) => item.unidentifiedDescription),
    aiDescription: text('descriptions', 'AI Description', (item) => item.aiDescription),
    aiSummary: text('descriptions', 'AI Summary', (item) => item.aiSummary),
    value: fact('properties', 'Value', (item, { world }) => (item.value === undefined ? undefined : worthText(item, world.currencies ?? [], world.items ?? []) ?? item.value)),
    currencyId: { in: 'value' },
    stackable: flag('properties', 'Stackable', itemStackable, 'Not stackable'),
    uses: fact('properties', 'Uses', (item) => item.uses),
    state: fact('properties', 'State', (item) => stateWord(item.state)),
    whenEmpty: fact('properties', 'When Empty', (item, page) => (item.uses === undefined ? undefined : variantText(WHEN_EMPTY_FIELDS, whenEmptyOf(item), page))),
    bound: flag('properties', 'Bound', (item) => item.bound),
    slotRule: fact('properties', 'Slots', slotRuleText),
    modifiers: rows('effects', (item, page) => bullets(item.modifiers.map((row) => itemModifierText(row, page))) ?? 'None'),
    equipRequires: block('requirements', (item, page) => `**Equip Requirements:** ${page.conditions.requirements({ kind: 'item' }, item.equipRequires)}`),
    scripts: block('scripts', (item, page) => scriptsText(item.scripts, page)),
    placeholders: rows('placeholders', (item, page) => ownedPlaceholderLines(item.placeholders, page)),
    groupId: skip('The editor folder it sits in'),
    order: skip('Sibling order in the editor’s list'),
  },
  also: [block('profile', startingHoldersText)],
};
