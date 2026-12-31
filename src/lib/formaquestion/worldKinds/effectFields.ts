/** How an Effect reads on its page. */
import { FACET_LABEL } from '@/lib/inventory/effects';
import { ITEM_WHEN_PROMPT_LABEL } from '@/lib/items';
import { EFFECT_PANEL_TABS, type EffectPanelTab } from '@/views/effectPanelTabs';
import { effectGivers } from '@/lib/recordSources';
import type { Effect, EffectRow } from '@/types';
import { block, fact, flag, rows, text, variantText, type FieldTable, type VariantTables } from './fieldTable';
import { actsOnce, bodyWord, durationWord, powerWord, skillWord, spanWord, traitWord } from './modifierText';
import type { PageContext } from './pageContext';
import { bullets, signed } from './pageText';
import { scriptsText } from './scriptFields';
import { skip } from './skips';
import { parenthetical, usedByText } from './usedBy';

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
  skill: { id: ID, kind: { in: 'skillId' }, skillId: skillWord },
};

// The editor's names for the stack modes; a test pins them to the English catalog.
export const STACK_WORDS = { refresh: 'Refresh', extend: 'Extend', stack: 'Stack' } as const;

function stackText({ stackMode, maxCopies }: Effect): string {
  const word = STACK_WORDS[stackMode ?? 'refresh'];
  return stackMode === 'stack' && maxCopies !== undefined ? `${word}, up to ${maxCopies} copies` : word;
}

/** Each row that gives the Effect, as its page words it. */
function giversOf({ id }: Effect, page: PageContext): string[] {
  return effectGivers(id, page.world).map((giver) => {
    const power = powerWord(giver.row, page);
    switch (giver.kind) {
      case 'item': return `Item ${giver.item.name}${parenthetical(ITEM_WHEN_PROMPT_LABEL[giver.row.when], power,
        actsOnce(giver.row) && giver.row.duration ? spanWord(giver.row.duration) : undefined)}`;
      case 'skill': return `Skill ${giver.skill.name}${parenthetical(power, giver.row.duration && spanWord(giver.row.duration))}`;
      case 'trait': return `Trait ${giver.trait.name}${giver.entity ? ` of ${giver.entity.name}` : ''}${parenthetical(power)}`;
      case 'linkedTrait': return `Trait ${page.traitName(giver.traitId)}, linked on ${giver.entity.name}${parenthetical(power)}`;
    }
  });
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
  also: [block('profile', (effect, page) => usedByText(giversOf(effect, page), 'No item, Skill or trait gives it.'))],
};
