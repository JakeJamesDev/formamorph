/**
 * The outcome table: how each Skill of the player and of everyone present turns out this turn, rolled before the
 * narration. And the Skills block, which tells it to the narrator and the planning calls. Pure.
 */
import type { SlotOwner } from '@/lib/bodies';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { heldSkills, presentOwners, resolveSkillUse, sameOwner, targetsOf, type SkillPlay, type SkillRefusal, type SkillUse } from '@/lib/skillUse';
import type { Skill } from '@/types';

/** How one Skill turns out this turn. */
export type SkillOutcome =
  | { kind: 'rolled'; hit: boolean }
  | { kind: 'refused'; refusal: SkillRefusal }
  /** Its holder used it this turn, before the narration. */
  | { kind: 'used'; hit: boolean };

/** One Skill of one holder, with the text the AI reads. */
export interface SkillOutcomeRow {
  skill: Skill;
  name: string;
  /** The AI description; empty for none. */
  description: string;
  /** Whom it reaches, in words; empty when the story picks, or when it reaches nobody. */
  reach: string;
  outcome: SkillOutcome;
}

/** One holder's Skills. */
export interface SkillHolder {
  user: SlotOwner;
  /** The name the AI reads: a stranger's label until the player meets them. */
  name: string;
  rows: SkillOutcomeRow[];
}

/** Every holder with a Skill to tell, the player first. */
export type SkillOutcomeTable = readonly SkillHolder[];

/** A queued Skill the player sent this turn. A hidden one leaves its Skill out of the table. */
export interface SentUse {
  skillId: string;
  /** Null when it could not land. */
  use: SkillUse | null;
  hidden: boolean;
}

/** The names and text the AI reads. */
export type SkillNames = Pick<ChipScene, 'entities' | 'strangerLabels' | 'resolve'>;

/** The player as the prompts name them. */
const PLAYER = fixedEnglish('Player Character');

/** `owner` as the AI reads it. */
export const skillHolderName = (owner: SlotOwner, names: SkillNames): string => {
  if (owner.kind === 'you') return PLAYER;
  return (names.strangerLabels?.[owner.id] ?? names.entities.find((entity) => entity.id === owner.id)?.name ?? '').trim();
};

/** Whom a use by `user` reaches, in words. The One kind stays bare until it is used: the story picks. */
function reachText(user: SlotOwner, skill: Skill, targets: readonly SlotOwner[], play: SkillPlay, names: SkillNames, used = false): string {
  if ((skill.target === 'one' && !used) || !targets.length) return '';
  if (targets.length === 1 && sameOwner(targets[0], user)) return fixedEnglish('on self');
  const present = presentOwners(play);
  // A used Skill can have reached someone who has left since, and that one is named.
  if (targets.length === present.length && present.every((owner) => targets.some((target) => sameOwner(target, owner)))) return fixedEnglish('on everyone here');
  return fixedEnglish(`on ${targets.map((target) => (sameOwner(target, user) ? fixedEnglish('self') : skillHolderName(target, names))).join(', ')}`);
}

/**
 * The outcome of every Skill the player and everyone present hold. Each cost is checked by itself, so two Skills one
 * stat can pay for only once both roll. `roll` names the playthrough and the turn, so the same state gives the same
 * table.
 */
export function rollSkillOutcomes(
  play: SkillPlay, roll: { seed: string; turn: number }, names: SkillNames, sent: readonly SentUse[] = [],
): SkillOutcomeTable {
  return presentOwners(play).flatMap((user): SkillHolder[] => {
    const mine = user.kind === 'you' ? sent : [];
    const held = heldSkills(user, play);
    // A use can end what granted its Skill, and the use is still told.
    const spent = mine.flatMap(({ use }) => (use && !held.some(({ id }) => id === use.skill.id) ? [use.skill] : []));
    const rows = [...held, ...spent].flatMap((skill): SkillOutcomeRow[] => {
      const name = names.resolve(skill.name).trim();
      const entry = mine.find(({ skillId }) => skillId === skill.id);
      if (!name || entry?.hidden) return [];
      const past = entry?.use;
      const text = { skill, name, description: names.resolve(skill.aiDescription ?? '').trim() };
      const reach = (targets: readonly SlotOwner[]) => reachText(user, skill, targets, play, names, !!past);
      if (past) return [{ ...text, reach: reach(past.targets), outcome: { kind: 'used', hit: past.hit } }];
      // A One Skill can always reach its user, so whom the story picks changes neither the refusal nor the roll.
      const result = resolveSkillUse({ user, skill, chosen: [user] }, play, roll);
      // A sent use that could not land is over for this turn, even when the Skill could be used now.
      if (entry && !result.refusal) return [{ ...text, reach: '', outcome: { kind: 'refused', refusal: { reason: 'noTarget' } } }];
      if (!result.refusal) return [{ ...text, reach: reach(result.use.targets), outcome: { kind: 'rolled', hit: result.use.hit } }];
      return [{
        ...text, reach: result.refusal.reason === 'where' ? '' : reach(targetsOf(user, skill, [user], play)),
        outcome: { kind: 'refused', refusal: result.refusal },
      }];
    });
    return rows.length ? [{ user, name: skillHolderName(user, names), rows }] : [];
  });
}

/** Why a Skill can't be used, in fixed words that give away no Condition, stat or number. */
const REASON_WORDS: Readonly<Record<SkillRefusal['reason'], string>> = {
  cooldown: fixedEnglish('not ready'),
  cost: fixedEnglish('cannot pay'),
  where: fixedEnglish('not possible now'),
  noTarget: fixedEnglish('not possible now'),
  condition: fixedEnglish('not possible now'),
};

function outcomeWords(outcome: SkillOutcome): string {
  switch (outcome.kind) {
    case 'rolled': return outcome.hit ? fixedEnglish('would hit') : fixedEnglish('would miss');
    case 'refused': return fixedEnglish(`can't be used, ${REASON_WORDS[outcome.refusal.reason]}`);
    case 'used': return outcome.hit ? fixedEnglish('already used, it hit') : fixedEnglish('already used, it missed');
  }
}

const rowLine = ({ name, description, reach, outcome }: SkillOutcomeRow): string =>
  `- ${name}${reach && ` (${reach})`}: ${outcomeWords(outcome)}.${description && ` ${description}`}`;

/** The words around a block's rows. When a Skill is used at all comes last, since a rule above the rows is lost under them. */
interface BlockText {
  opening: string;
  unused: string;
  rules: string;
  close: string;
  /** Replaces `unused` and `close` once a row is used. Only the player's Skills land before the narration. */
  used?: { opening: string; close: string };
}

/** What the narrator and the scene-wide planning calls read around the table. */
const SCENE_TEXT: BlockText = {
  opening: fixedEnglish('What the Skills of everyone here would do if used this turn, as the game already rolled it (not words the player spoke).'),
  unused: fixedEnglish('Nobody has used one yet.'),
  rules: fixedEnglish('When one is used, the one that would hit works, the one that would miss is tried and fails, and the one that can\'t be used comes to nothing. Nobody here knows how their own will turn out: each reaches for the Skill that suits the moment, and its result shows only then.'),
  close: fixedEnglish('These Skills stay unused this turn unless the player\'s action uses one or asks for one, or sudden danger strikes. Any trouble that was already there waits.'),
  used: {
    opening: fixedEnglish('The player character used each Skill marked already used just before this action, so this turn opens by showing that use and its result on the page.'),
    close: fixedEnglish('The other Skills stay unused this turn unless the player\'s action uses one or asks for one, or sudden danger strikes. Any trouble that was already there waits.'),
  },
};

/** What one character's own planning call reads around its Skills. */
const OWN_TEXT: BlockText = {
  opening: fixedEnglish('What my Skills would do if I used them this turn, as the game already rolled it.'),
  unused: fixedEnglish('I have not used one yet.'),
  rules: fixedEnglish('When I use one, the one that would hit works, the one that would miss is tried and fails, and the one that can\'t be used comes to nothing.'),
  close: fixedEnglish('I leave my Skills unused this turn unless the player asks for one or sudden danger strikes. Any trouble that was already there waits.'),
};

/** `lines` between their opening and closing words, which change once a row is used. */
const framed = (text: BlockText, rows: readonly SkillOutcomeRow[], lines: readonly string[]): string => {
  const used = rows.some(({ outcome }) => outcome.kind === 'used') ? text.used : undefined;
  return [[text.opening, used?.opening ?? text.unused, text.rules].join(' '), ...lines, used?.close ?? text.close].join('\n');
};

/** The Skills block over the whole table; empty when nobody present has a Skill to tell. */
export const skillsBlock = (table: SkillOutcomeTable | undefined): string =>
  (table?.length ? framed(SCENE_TEXT, table.flatMap(({ rows }) => rows), table.flatMap(({ name, rows }) => [name, ...rows.map(rowLine)])) : '');

/** A character plans before it can know how the player's Skill turns out, so the storyboard corrects what it assumed. */
const STORYBOARD_CLOSE = fixedEnglish('When the player\'s latest action uses a Skill that would miss or can\'t be used, it comes to nothing: the beats show the cast seeing it fail, even where their intentions took it as done.');

/** The Skills block for the storyboard, which reconciles what each character planned on its own. */
export const storyboardSkillsBlock = (table: SkillOutcomeTable | undefined): string => {
  const block = skillsBlock(table);
  return block && `${block}\n${STORYBOARD_CLOSE}`;
};

/** The Skills block of the entity `entityId` alone, for its own planning call; empty when it has none. */
export function ownSkillsBlock(table: SkillOutcomeTable | undefined, entityId: string | undefined): string {
  const own = table?.find(({ user }) => user.kind === 'entity' && user.id === entityId);
  return own ? framed(OWN_TEXT, own.rows, own.rows.map(rowLine)) : '';
}
