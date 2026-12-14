/** An entity's Traits and Stats tabs: its own by name, and each link with only what the link changes. */
import { originalOf } from '@/lib/owners';
import { rowAmountShown, rowPerText } from '@/lib/regenUnits';
import { statBroughtIds, statLinkState, statOriginalOf } from '@/lib/statLinks';
import { linkedTraits } from '@/lib/traitLinks';
import type { BlueprintOverrides, Entity, Stat, StatLink, StatLinkFields, TraitLink, TraitLinkFields } from '@/types';
import { variantText } from './fieldTable';
import type { PageContext } from './pageContext';
import { bullets } from './pageText';
import { pinsText } from './pinLines';
import { scriptsText } from './scriptFields';
import { temporarySkip, type Skip } from './skips';
import { regenRow } from './statFields';
import { MODE_WORDS, traitRowFields } from './traitFields';

const onOff = (label: string, on: boolean): string => `${label}: ${on ? 'on' : 'off'}`;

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
  requires: (rows, { entity, traitId }, page) => `Requires: ${page.conditions.rows(page.conditions.traitHost(traitId, entity), rows)}`,
  placeholderPins: (pins, _link, page) => `Placeholder Pins:${pinsText(pins, page)}`,
  modifiers: (modifiers, { entity }, page) => {
    const table = traitRowFields(entity.stats);
    return listUnder('Modifiers', bullets(modifiers.map((row) => variantText(table, row, page)).filter(Boolean)));
  },
  scripts: (scripts, _link, page) => listUnder('Scripts', scriptsText(scripts, page) || undefined),
};

/** A changed field whose content another ticket prints: the line names it until then. */
interface NamedOnly { changed: string; content: Skip }
const named = (changed: string, content: Skip): NamedOnly => ({ changed, content });
const BINDINGS = temporarySkip('11', 'The content of a link’s morph and color bindings');
const DESCRIPTORS = named('Descriptors', temporarySkip('11', 'The content of a link’s descriptors and their threshold unit'));

interface LinkedStat { entity: Entity; statId: string; fields: StatLinkFields }
type StatChanges = { [K in keyof StatLinkFields]: Change<StatLinkFields[K], LinkedStat> | NamedOnly };

/** Regen and its unit are one field on screen, so either override prints the one line. */
const regenText = (_value: unknown, { fields }: LinkedStat): string => {
  const row = regenRow(fields);
  return `Regen: ${rowAmountShown(row)}${rowPerText(row)}`;
};

const STAT_CHANGES: StatChanges = {
  type: (type) => `Type: ${type}`,
  description: (description) => `Description: ${description.trim() || 'none'}`,
  min: (min) => `Min: ${min}`,
  max: (max) => `Max: ${max}`,
  value: (value) => `Base Value: ${value}`,
  regen: regenText,
  regenUnit: regenText,
  descriptors: DESCRIPTORS,
  thresholdUnit: DESCRIPTORS,
  scripts: (scripts, _link, page) => listUnder('Scripts', scriptsText(scripts, page) || undefined),
  morphBindings: named('Morph Bindings', BINDINGS),
  colorBindings: named('Color Bindings', BINDINGS),
  enabledWhen: (rows, { entity, statId }, page) => `Enabled: ${page.conditions.rows(page.conditions.statHost(statId, entity), rows)}`,
  hidden: (on) => onOff('Hidden', on),
  noIncrease: (on) => onOff("Don't Increase", on),
  noIncreaseMax: (on) => onOff("Don't Increase Max", on),
  noDecrease: (on) => onOff("Don't Decrease", on),
  noDecreaseMax: (on) => onOff("Don't Decrease Max", on),
};

/** A change as a list item under its link; its further lines stay inside the item. */
const changeItem = (text: string): string => `  - ${text.replace(/\n/g, '\n    ')}`;

/** The changes of one linked record as printed, in the table's order. */
function changeLines<F, L>(
  table: { [K in keyof F]: Change<F[K], L> | NamedOnly }, overrides: BlueprintOverrides<F> | undefined, link: L, page: PageContext,
): string[] {
  const set = (overrides ?? {}) as Record<string, { value: unknown } | undefined>;
  const namedOnly: string[] = [];
  const lines: string[] = [];
  // Each entry takes its own field's value, which TypeScript cannot follow over the keys.
  for (const [field, entry] of Object.entries(table) as [string, Change<unknown, L> | NamedOnly][]) {
    const override = set[field];
    if (!override) continue;
    if (typeof entry === 'function') lines.push(entry(override.value, link, page));
    else namedOnly.push(entry.changed);
  }
  // Two fields can share one line, such as Regen and its unit.
  const shown = [...new Set(lines)];
  if (namedOnly.length) shown.push(`changed: ${[...new Set(namedOnly)].join(', ')}`);
  return shown.map(changeItem);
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

const missing = ({ originalName }: TraitLink | StatLink): string[] => [`- ${originalName}: not in this world`];

function traitLinkLines(entity: Entity, link: TraitLink, page: PageContext): string[] {
  const world = { traits: page.world.traits, traitGroups: page.world.traitGroups ?? [] };
  const original = originalOf(world, link.originalId);
  if (!original) return missing(link);
  return linkLines(original, original.kind === 'group' ? linkedTraits(world, link, original.item.id) : [], ({ id }) =>
    changeLines(TRAIT_CHANGES, link.overrides?.[id], { entity, traitId: id }, page));
}

function statLinkLines(entity: Entity, link: StatLink, page: PageContext): string[] {
  const world = { stats: page.world.stats, statGroups: page.world.statGroups ?? [] };
  const original = statOriginalOf(world, link.originalId);
  if (!original) return missing(link);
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
