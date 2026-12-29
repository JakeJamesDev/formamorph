/** How a Skill reads on its page. */
import { FACET_LABEL } from '@/lib/inventory/effects';
import { ITEM_WHEN_PROMPT_LABEL } from '@/lib/items';
import { skillChance, skillWhere } from '@/lib/skills';
import { durationText } from '@/lib/timedRowMigration';
import { SKILL_PANEL_TABS, type SkillPanelTab } from '@/views/skillPanelTabs';
import { grantsSkill } from '@/lib/grantRows';
import type { Entity, Skill, SkillRow, SkillTargetKind, SkillWhere, Trait } from '@/types';
import { block, fact, rows, text, variantText, type FieldTable, type VariantTables } from './fieldTable';
import { effectWord, equationText, limitWords, powerWord, spanWord } from './modifierText';
import type { PageContext } from './pageContext';
import { bullets, signed } from './pageText';
import { scriptsText } from './scriptFields';
import { skip } from './skips';
import { parenthetical, usedByText } from './usedBy';

const ID = skip('An id');

const on = (row: SkillRow) => (row.on === 'user' ? 'On the user:' : 'On the target:');

const SKILL_ROW_FIELDS: VariantTables<SkillRow> = {
  stat: {
    id: ID,
    on,
    kind: { in: 'statId' },
    statId: (row, page) => FACET_LABEL[row.facet](page.statName(row.statId)),
    facet: { in: 'statId' },
    amount: (row) => (row.scale ? undefined : signed(row)),
    scale: ({ amount, scale }, page) => scale && [
      `${scale.direction === 'lower' ? '-' : '+'}(${equationText(amount, scale, page)})`,
      // The game rounds first, then holds the result to the limits.
      scale.round === false ? 'not rounded' : 'rounded to a whole number',
      limitWords(scale),
    ].filter(Boolean).join(', '),
  },
  effect: {
    id: ID,
    on,
    kind: { in: 'effectId' },
    effectId: (row, page) => `apply ${effectWord(row, page)}`,
    power: powerWord,
    scale: { in: 'power' },
    // The game uses the row's duration, else the Effect's own.
    duration: (row, page) => {
      const duration = row.duration ?? page.world.effects?.find((effect) => effect.id === row.effectId)?.duration;
      return duration && spanWord(duration);
    },
  },
  removeEffects: {
    id: ID,
    on,
    kind: { in: 'pick' },
    pick: ({ pick }, page) => (pick.kind === 'effect' ? `remove ${effectWord(pick, page)}` : `remove every Effect tagged ${pick.tag}`),
  },
};

// The editor's words for the target kinds and Where; a test pins them to the English catalog.
export const SKILL_TARGET_WORDS: Record<SkillTargetKind, string> = {
  self: 'The User', one: 'One Entity', allies: 'All Allies', enemies: 'All Enemies', everyone: 'All Entities Here',
};
export const SKILL_WHERE_WORDS: Record<SkillWhere, string> = { both: 'Both', combat: 'Combat', outOfCombat: 'Out of Combat' };

const traitGivers = (id: string, traits: readonly Trait[], owner?: string): string[] =>
  traits.filter((trait) => trait.modifiers.some(grantsSkill(id))).map((trait) => `Trait ${trait.name}${owner ? ` of ${owner}` : ''}`);

/** The rows a Link overrides on the traits it brings; the rows it reads live are the original's. */
const linkGivers = (id: string, entity: Entity, { traitName }: PageContext): string[] => (entity.traitLinks ?? []).flatMap((link) =>
  Object.entries(link.overrides ?? {}).filter(([, { modifiers }]) => modifiers?.value.some(grantsSkill(id)))
    .map(([traitId]) => `Trait ${traitName(traitId)}, linked on ${entity.name}`));

/** Who has the Skill and what gives it: entities, items, Effects, world traits, then each entity's own traits and Link overrides. */
function holdersOf({ id }: Skill, page: PageContext): string[] {
  const { world } = page;
  return [
    ...world.entities.filter((entity) => entity.skills?.includes(id)).map((entity) => `Entity ${entity.name}`),
    ...(world.items ?? []).flatMap((item) => item.modifiers.filter(grantsSkill(id)).map((row) => `Item ${item.name}${parenthetical(ITEM_WHEN_PROMPT_LABEL[row.when])}`)),
    ...(world.effects ?? []).filter((effect) => effect.modifiers.some(grantsSkill(id))).map((effect) => `Effect ${effect.name}`),
    ...traitGivers(id, world.traits),
    ...world.entities.flatMap((entity) => [...traitGivers(id, entity.traits ?? [], entity.name), ...linkGivers(id, entity, page)]),
  ];
}

export const SKILL_FIELDS: FieldTable<Skill, SkillPanelTab> = {
  tabs: SKILL_PANEL_TABS,
  noFacts: {},
  fields: {
    id: ID,
    name: 'title',
    description: text('profile', 'Description', (skill) => skill.description),
    aiDescription: text('profile', 'AI Description', (skill) => skill.aiDescription),
    cost: fact('use', 'Cost', ({ cost }, page) => (cost ? `${cost.amount} ${page.statName(cost.statId)}` : 'Free')),
    cooldown: fact('use', 'Cooldown', ({ cooldown }) => (cooldown === undefined ? 'None' : durationText(cooldown))),
    target: fact('use', 'Target', (skill) => SKILL_TARGET_WORDS[skill.target]),
    where: fact('use', 'Where', (skill) => SKILL_WHERE_WORDS[skillWhere(skill)]),
    successChance: fact('use', 'Success Chance', (skill) => `${skillChance(skill)}%`),
    requires: block('use', (skill, page) => `**Requirements:** ${page.conditions.requirements({ kind: 'skill' }, skill.requires)}`),
    rows: rows('results', (skill, page) => bullets(skill.rows.map((row) => variantText(SKILL_ROW_FIELDS, row, page))) ?? 'None'),
    scripts: block('scripts', (skill, page) => scriptsText(skill.scripts, page)),
    groupId: skip('The editor folder it sits in'),
    order: skip('Sibling order in the editor’s list'),
  },
  also: [block('profile', (skill, page) => usedByText(holdersOf(skill, page), 'No entity has it, and nothing gives it.'))],
};
