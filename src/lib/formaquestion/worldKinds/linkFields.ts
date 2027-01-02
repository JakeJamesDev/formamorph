/** An entity's Traits and Stats tabs: its own by name, and each link with only what the link changes. */
import { originalOf } from '@/lib/owners';
import { rowAmountShown, rowPerText } from '@/lib/regenUnits';
import { statBroughtIds, statLinkState, statOriginalOf } from '@/lib/statLinks';
import { linkedTraits } from '@/lib/traitLinks';
import type { BlueprintOverrides, Entity, Stat, StatLink, StatLinkFields, TraitLink, TraitLinkFields } from '@/types';
import { colorBindingsText, morphBindingsText } from './appearanceText';
import { bandsText } from './descriptorText';
import { variantText } from './fieldTable';
import { NOT_IN_LIBRARY_ITEM, type PageContext } from './pageContext';
import { bullets, onOff } from './pageText';
import { pinsText } from './pinLines';
import { scriptsText } from './scriptFields';
import { regenRow } from './statFields';
import { MODE_WORDS, traitRowFields } from './traitFields';

/** The rows of a list under their label, or "none". */
const listUnder = (label: string, rows: string | undefined): string => (rows ? `${label}:\n${rows}` : `${label}: none`);

type Change<V, L> = (value: V, link: L, page: PageContext) => string;

/** One table per kind of link: a new overridable field fails typecheck until it has words. */
type TraitChanges = { [K in keyof TraitLinkFields]: Change<TraitLinkFields[K], LinkedTrait> };
interface LinkedTrait { entity: Entity; traitId: string }

const TRAIT_CHANGES: TraitChanges = {
  isDefault: (on) => onOff('On by default', on),
  playerToggle: (on) => onOff('Player can switch it', on),
  mode: (mode) => MODE_WORDS[mode],
  requires: (requirements, { entity, traitId }, page) => `Requires: ${page.conditions.requirements(page.conditions.traitHost(traitId, entity), requirements)}`,
  placeholderPins: (pins, _link, page) => `Placeholder Pins:${pinsText(pins, page)}`,
  modifiers: (modifiers, { entity }, page) => {
    const table = traitRowFields(entity.stats);
    return listUnder('Modifiers', bullets(modifiers.map((row) => variantText(table, row, page)).filter(Boolean)));
  },
  scripts: (scripts, _link, page) => listUnder('Scripts', scriptsText(scripts, page) || undefined),
};

interface LinkedStat { entity: Entity; statId: string; fields: StatLinkFields }
type StatChanges = { [K in keyof StatLinkFields]: Change<StatLinkFields[K], LinkedStat> };

/** Regen and its unit are one field on screen, so either override prints the one line. */
const regenText = (_value: unknown, { fields }: LinkedStat): string => {
  const row = regenRow(fields);
  return `Regen: ${rowAmountShown(row)}${rowPerText(row)}`;
};

/** Bands and their unit are one list on screen, so either override prints it. */
const changedBands = (_value: unknown, { fields }: LinkedStat, page: PageContext): string => listUnder('Descriptors', bandsText(fields, page));

/** A changed Appearance list under the tab's own label, or "none" for a link that clears it. */
const changedList = (label: string, text: string | undefined): string => text?.replace(/^\*\*(.+?):\*\*/, '$1:') ?? `${label}: none`;

const STAT_CHANGES: StatChanges = {
  type: (type) => `Type: ${type}`,
  description: (description) => `Description: ${description.trim() || 'none'}`,
  min: (min) => `Min: ${min}`,
  max: (max) => `Max: ${max}`,
  value: (value) => `Base Value: ${value}`,
  regen: regenText,
  regenUnit: regenText,
  descriptors: changedBands,
  thresholdUnit: changedBands,
  scripts: (scripts, _link, page) => listUnder('Scripts', scriptsText(scripts, page) || undefined),
  morphBindings: (bindings) => changedList('Sliders', morphBindingsText(bindings)),
  colorBindings: (bindings) => changedList('Colors', colorBindingsText(bindings)),
  enabledWhen: (requirements, { entity, statId }, page) => `Enabled: ${page.conditions.requirements(page.conditions.statHost(statId, entity), requirements)}`,
  hidden: (on) => onOff('Hidden', on),
  noIncrease: (on) => onOff("Don't Increase", on),
  noIncreaseMax: (on) => onOff("Don't Increase Max", on),
  noDecrease: (on) => onOff("Don't Decrease", on),
  noDecreaseMax: (on) => onOff("Don't Decrease Max", on),
};

/** A change as a list item under its link; its further lines stay inside the item. */
const changeItem = (text: string): string => `  - ${text.replace(/\n/g, '\n    ')}`;

/** The changes of one linked record as printed, in the table's order. */
function changeLines<F, L>(table: { [K in keyof F]: Change<F[K], L> }, overrides: BlueprintOverrides<F> | undefined, link: L, page: PageContext): string[] {
  const set = (overrides ?? {}) as Record<string, { value: unknown } | undefined>;
  // Each entry takes its own field's value, which TypeScript cannot follow over the keys.
  const changed = (Object.entries(table) as [string, Change<unknown, L>][]).flatMap(([field, print]) => {
    const override = set[field];
    return override ? [print(override.value, link, page)] : [];
  });
  // Two fields can share one line, such as Regen and its unit.
  return [...new Set(changed)].map(changeItem);
}

const linkItem = (name: string, changes: readonly string[]): string => (changes.length ? `- ${name}:\n${changes.join('\n')}` : `- ${name}: no changes`);

/** One link's lines: its own for a single item, else one per changed member of the group. */
function linkLines(original: { kind: 'group' | 'trait' | 'stat'; item: { id: string; name: string } }, members: readonly { id: string; name: string }[],
  changes: (member: { id: string }) => string[]): string[] {
  if (original.kind !== 'group') return [linkItem(original.item.name, changes(original.item))];
  const changed = members.map((member) => ({ member, lines: changes(member) })).filter(({ lines }) => lines.length);
  if (!changed.length) return [linkItem(`${original.item.name} (group)`, [])];
  return changed.map(({ member, lines }) => linkItem(`${member.name} (in ${original.item.name})`, lines));
}

const missing = ({ originalName }: TraitLink | StatLink, page: PageContext): string[] =>
  [`- ${originalName}: ${page.library ? NOT_IN_LIBRARY_ITEM : 'not in this world'}`];

function traitLinkLines(entity: Entity, link: TraitLink, page: PageContext): string[] {
  const world = { traits: page.world.traits, traitGroups: page.world.traitGroups ?? [] };
  const original = originalOf(world, link.originalId);
  if (!original) return missing(link, page);
  return linkLines(original, original.kind === 'group' ? linkedTraits(world, link, original.item.id) : [], ({ id }) =>
    changeLines(TRAIT_CHANGES, link.overrides?.[id], { entity, traitId: id }, page));
}

function statLinkLines(entity: Entity, link: StatLink, page: PageContext): string[] {
  const world = { stats: page.world.stats, statGroups: page.world.statGroups ?? [] };
  const original = statOriginalOf(world, link.originalId);
  if (!original) return missing(link, page);
  const brought = new Set(statBroughtIds(world, link.originalId));
  const statOf = new Map<string, Stat>(world.stats.map((stat) => [stat.id, stat]));
  return linkLines(original, world.stats.filter((stat) => brought.has(stat.id)), ({ id }) => {
    const stat = statOf.get(id);
    if (!stat) return [];
    const { record } = statLinkState(stat, link);
    return changeLines(STAT_CHANGES, link.overrides?.[id], { entity, statId: id, fields: record }, page);
  });
}

/** "Own:" names what has a page of its own; "Linked:" reads each link. */
const ownAndLinked = (own: readonly { name: string }[] | undefined, linked: readonly string[]): string | undefined => [
  own?.length ? `**Own:** ${own.map(({ name }) => name).join(', ')}` : undefined,
  linked.length ? `**Linked:**\n${linked.join('\n')}` : undefined,
].filter(Boolean).join('\n\n') || undefined;

export const traitsText = (entity: Entity, page: PageContext): string | undefined =>
  ownAndLinked(entity.traits, (entity.traitLinks ?? []).flatMap((link) => traitLinkLines(entity, link, page)));

export const statsText = (entity: Entity, page: PageContext): string | undefined =>
  ownAndLinked(entity.stats, (entity.statLinks ?? []).flatMap((link) => statLinkLines(entity, link, page)));
