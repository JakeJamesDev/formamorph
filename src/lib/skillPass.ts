/**
 * The Skill pass: what it asks about the outcome table after the narration, and how its reply reads back. And the line
 * that keeps the stat pass off what the Skills themselves change. Pure.
 */
import type { SlotOwner } from '@/lib/bodies';
import type { ResponseSchema } from '@/lib/aiRequest/responseSchema';
import { parseJsonReply } from '@/lib/aiRequest/jsonReply';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { skillHolderName, type SkillNames, type SkillOutcomeRow, type SkillOutcomeTable } from '@/lib/skillOutcomes';
import type { SkillRefusal } from '@/lib/skillUse';
import type { StatRequestTarget } from '@/lib/statRequest';
import type { Effect, InventoryOwner, Skill, SkillRow, TurnSkillUse } from '@/types';

/** One Skill the pass can name. */
interface SkillOption {
  /** Its holder's name, a slash and its own name. A later namesake is numbered from (2). */
  id: string;
  user: SlotOwner;
  row: SkillOutcomeRow;
}

/** One Skill Use the story shows, with the outcome the narrator was given. */
export interface FoundSkillUse {
  user: SlotOwner;
  skill: Skill;
  /** Whom it was used on, as the reply names them. */
  targets: string[];
  outcome: { kind: 'rolled'; hit: boolean } | { kind: 'refused'; refusal: SkillRefusal };
}

/** Where the outcomes were rolled, and who was there, each by the name the AI read. */
export interface SkillScene {
  locationId?: string;
  present: readonly InventoryOwner[];
}

/** The Skills a reply can name: every row but those already used, by holder. A refused one stays, so a use of it logs. */
function skillOptions(table: SkillOutcomeTable): SkillOption[] {
  const seen = new Map<string, number>();
  return table.flatMap(({ user, name, rows }) => rows.flatMap((row): SkillOption[] => {
    if (row.outcome.kind === 'used') return [];
    const id = `${name}/${row.name}`;
    const count = (seen.get(id.toLowerCase()) ?? 0) + 1;
    seen.set(id.toLowerCase(), count);
    return [{ id: count === 1 ? id : `${id} (${count})`, user, row }];
  }));
}

/** Whether the turn has a use to look for: a Skill the narrator was told would hit or miss. */
export const skillPassReady = (table: SkillOutcomeTable | undefined): boolean =>
  !!table?.some(({ rows }) => rows.some(({ outcome }) => outcome.kind === 'rolled'));

export const skillPassSchema = (table: SkillOutcomeTable): ResponseSchema => ({
  name: 'skill_uses',
  schema: {
    type: 'object', additionalProperties: false, required: ['uses'],
    properties: {
      uses: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['skill', 'targets'],
          properties: {
            skill: { type: 'string', enum: skillOptions(table).map(({ id }) => id) },
            targets: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
  },
});

/** The list of Skills the reply picks from. It sits outside the author's prompt, since the reader depends on it. */
export const skillPassList = (table: SkillOutcomeTable): string => [
  fixedEnglish('The skills of everyone here, each as its owner, a slash, and its name:'),
  ...skillOptions(table).map(({ id, row }) => `- ${id}${row.description && `: ${row.description}`}`),
].join('\n');

const TARGET_WORDS = fixedEnglish('the person or people it was used on, by the name the narration gives them, or "Player Character" for the player\'s character. A skill its owner uses on themselves has the owner as its target');

/* eslint-disable no-restricted-syntax -- the pass's empty reply, which the model writes */
const NO_USE = 'NONE';
/* eslint-enable no-restricted-syntax */

/** The schema request's reply format, which the Reply Format chip sends. */
export const SKILL_JSON_FORMAT = fixedEnglish(`Reply with one JSON object. Its "uses" array holds one entry per skill used this turn, in story order. "skill" is the skill exactly as the list shows it. "targets" names ${TARGET_WORDS}. The array is empty when nobody used a listed skill.`);

/** The text request's reply format. */
export const SKILL_TEXT_FORMAT = fixedEnglish(`Reply with one line per skill used this turn, in story order: the skill exactly as the list shows it, then " | ", then ${TARGET_WORDS}. Split several targets by commas. Reply ${NO_USE} when nobody used a listed skill.`);

/** A name as a reply repeats it: case, spacing and a leading list mark ignored. */
const nameKey = (text: string): string => text.replace(/^[\s>*•-]+/, '').replace(/\*\*/g, '').replace(/\s*\/\s*/g, '/').trim().toLowerCase();

interface NamedUse { skill: string; targets: string[] }

/** A JSON reply's uses. Null when it is not the asked object; an entry with no Skill name is left out. */
function jsonUses(raw: string): NamedUse[] | null {
  const reply = parseJsonReply(raw);
  if (!reply || typeof reply !== 'object' || Array.isArray(reply)) return null;
  const { uses } = reply as { uses?: unknown };
  if (!Array.isArray(uses)) return [];
  return uses.flatMap((use: unknown): NamedUse[] => {
    const { skill, targets } = (use ?? {}) as { skill?: unknown; targets?: unknown };
    return typeof skill === 'string' ? [{ skill, targets: Array.isArray(targets) ? targets.filter((name) => typeof name === 'string') : [] }] : [];
  });
}

const textUses = (raw: string): NamedUse[] => raw.split('\n').map((line) => {
  const [skill, targets = ''] = line.split('|');
  return { skill, targets: targets.split(',').map((name) => name.trim()).filter(Boolean) };
});

/** The uses a reply names, in reply order. A Skill the table doesn't hold is dropped, and so is a second use by one holder. */
export function parseSkillUses(raw: string, table: SkillOutcomeTable | undefined): FoundSkillUse[] {
  const options = new Map(skillOptions(table ?? []).map((option) => [nameKey(option.id), option]));
  return (jsonUses(raw) ?? textUses(raw)).flatMap(({ skill, targets }): FoundSkillUse[] => {
    const key = nameKey(skill);
    const option = options.get(key);
    if (!option || option.row.outcome.kind === 'used') return [];
    options.delete(key);
    return [{ user: option.user, skill: option.row.skill, targets, outcome: option.row.outcome }];
  });
}

/** The stats a Skill changes: its user's, its cost included, and those of whoever else it reaches. */
interface SkillStatIds { own: string[]; reached: string[] }

/** One Skill of one holder, for the stat requests' line. */
export interface SkillStats extends SkillStatIds {
  holder: string;
  skill: string;
}

/** The stats `skill` changes through its cost, its stat rows and the Effects it applies. */
export function skillStatIds(skill: Skill, effects: readonly Effect[]): SkillStatIds {
  const rows = skill.rows.flatMap((row): { on: SkillRow['on']; statId: string }[] => {
    if (row.kind === 'stat') return [{ on: row.on, statId: row.statId }];
    if (row.kind !== 'effect') return [];
    return (effects.find((effect) => effect.id === row.effectId)?.modifiers ?? []).flatMap((own) => (own.kind === 'stat' ? [{ on: row.on, statId: own.statId }] : []));
  });
  const onUser = (on: SkillRow['on']) => on === 'user' || skill.target === 'self';
  return {
    own: [...new Set([...(skill.cost ? [skill.cost.statId] : []), ...rows.filter(({ on }) => onUser(on)).map(({ statId }) => statId)])],
    reached: [...new Set(rows.filter(({ on }) => !onUser(on)).map(({ statId }) => statId))],
  };
}

/** The Skills the narrator was told would hit or miss, with the stats each changes. */
export const rolledSkillStats = (table: SkillOutcomeTable | undefined, effects: readonly Effect[]): SkillStats[] =>
  (table ?? []).flatMap(({ name: holder, rows }) => rows.flatMap(({ name, skill, outcome }) => (
    outcome.kind === 'rolled' ? [{ holder, skill: name, ...skillStatIds(skill, effects) }] : [])));

/** Skills a turn used, with the stats each changes: what the stat request's line names. */
export const usedSkillStats = (
  uses: readonly Pick<TurnSkillUse, 'user' | 'skillId'>[], world: { skills?: readonly Skill[]; effects?: readonly Effect[] }, names: SkillNames,
): SkillStats[] => uses.flatMap(({ user, skillId }) => {
  const skill = world.skills?.find(({ id }) => id === skillId);
  return skill ? [{ holder: skillHolderName(user, names), skill: names.resolve(skill.name).trim(), ...skillStatIds(skill, world.effects ?? []) }] : [];
});

/**
 * The stat requests' Skill line: what the game changes itself, over the stats the request asks about. Empty for none.
 * Each stat goes by whose it is, or the stat pass counts a Skill's own change again. `listsMovedOnly` is for
 * a reply that leaves an unmoved stat out in place of a 0. skill-pass-probe.cli.ts is the evidence bar for any wording change.
 */
export function skillStatsLine(
  skills: readonly SkillStats[] | undefined, asked: readonly Pick<StatRequestTarget, 'id' | 'plainName'>[], listsMovedOnly = false,
): string {
  const namesOf = (ids: readonly string[]) => [...new Set(asked.filter(({ id }) => ids.includes(id)).map(({ plainName }) => plainName))].join(fixedEnglish(' and '));
  const rows = (skills ?? []).flatMap(({ holder, skill, own, reached }) => {
    const [ownNames, reachedNames] = [namesOf(own), namesOf(reached)];
    const stats = [...(ownNames ? [fixedEnglish(`${holder}'s ${ownNames}`)] : []), ...(reachedNames ? [`${fixedEnglish('its target\'s')} ${reachedNames}`] : [])];
    return stats.length ? [`- ${holder}/${skill}: ${stats.join(', ')}`] : [];
  });
  if (!rows.length) return '';
  const counted = listsMovedOnly
    ? fixedEnglish('it stays off the list here. Such a stat goes on the list only when something else in the narration moved it.')
    : fixedEnglish('it gets 0 here. Such a stat gets a number only when something else in the narration moved it.');
  return `\n\n${fixedEnglish(`## What the game counts itself
When one of these skills is used, the game changes the stats beside it on its own. That change is already counted, so ${counted}`)}\n${rows.join('\n')}`;
}
