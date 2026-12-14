/** The group a stat or trait sits in: a group has no page, so each member's page holds it. */
import { pickPresetOf, type PickPreset } from '@/lib/pickCount';
import type { Stat, StatGroup, Trait, TraitGroup } from '@/types';
import type { PageContext } from './pageContext';
import { authoredField, facts, lines } from './pageText';

/** The most members one page names. */
export const MEMBER_CAP = 30;

/** The editor's Pick Count choices; a test pins them to the English catalog. */
export const PICK_WORDS: Record<Exclude<PickPreset, 'custom'>, string> = { any: 'Any', exactlyOne: 'Exactly One', upToOne: 'Up to One' };

function pickCountWord(group: TraitGroup): string {
  const preset = pickPresetOf(group);
  if (preset !== 'custom') return PICK_WORDS[preset];
  return [
    group.minPicks !== undefined ? `At Least ${group.minPicks}` : undefined,
    group.maxPicks !== undefined ? `At Most ${group.maxPicks}` : undefined,
  ].filter(Boolean).join(', ');
}

function membersText(names: readonly string[]): string {
  const shown = names.slice(0, MEMBER_CAP).join(', ');
  return `**Members:** ${names.length > MEMBER_CAP ? `${shown}, and ${names.length - MEMBER_CAP} more` : shown}`;
}

function groupBlock(group: StatGroup | TraitGroup, members: readonly string[], traits?: TraitGroup): string {
  const title = `**Group:** ${group.name}`;
  // The Blueprints group is never picked or sent to the AI.
  if (group.system === 'blueprints') return title;
  return lines(
    title,
    facts(group.aiVisible === false && 'AI Heading: off', traits && `Pick Count: ${pickCountWord(traits)}`),
    authoredField('Player-Facing Description', traits?.playerDescription),
    authoredField('AI-Facing Description', group.aiDescription),
    membersText(members),
  );
}

/** The direct members of one owner's group: its records, then the links placed in it. */
function membersOf(
  groupId: string, records: readonly { name: string; groupId?: string | null }[], links: readonly { originalName: string; groupId: string | null }[],
): string[] {
  return [...records.filter((record) => record.groupId === groupId).map((record) => record.name),
    ...links.filter((link) => link.groupId === groupId).map((link) => link.originalName)];
}

/** A trait's group; nothing for an ungrouped trait, or a group its owner lacks. */
export function traitGroupText(trait: Trait, page: PageContext): string | undefined {
  const owner = page.entityHolding(trait);
  const groups = (owner ? owner.traitGroups : page.world.traitGroups) ?? [];
  const group = groups.find((candidate) => candidate.id === trait.groupId);
  if (!group) return undefined;
  return groupBlock(group, membersOf(group.id, owner ? owner.traits ?? [] : page.world.traits, owner?.traitLinks ?? []), group);
}

/** A stat's group, as `traitGroupText`; a stat group has no Pick Count or player text. */
export function statGroupText(stat: Stat, page: PageContext): string | undefined {
  const owner = page.entityHolding(stat);
  const groups = (owner ? owner.statGroups : page.world.statGroups) ?? [];
  const group = groups.find((candidate) => candidate.id === stat.groupId);
  if (!group) return undefined;
  return groupBlock(group, membersOf(group.id, owner ? owner.stats ?? [] : page.world.stats, owner?.statLinks ?? []));
}
