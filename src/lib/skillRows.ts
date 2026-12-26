/** The Skill rows a player panel lists for one holder. A hidden or switched-off stat and a hidden Condition are never
 *  named. Pure. */
import { formatNumber } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import type { SlotOwner } from '@/lib/bodies';
import { cooldownLeft } from '@/lib/skillCooldowns';
import { heldSkills, holderIdOf, skillConditionStates, skillCostStat, usableSkills, type SkillPlay, type SkillRefusal } from '@/lib/skillUse';
import { requiresLine } from '@/lib/traitGateLine';
import type { Entity, Skill, Stat } from '@/types';

export interface SkillRowView {
  key: string;
  name: string;
  description: string;
  /** Null for a free Skill and for a cost on a stat the player can't see. */
  cost: string | null;
  /** Story hours until the Skill is ready; 0 = ready. */
  hoursLeft: number;
  /** Why it can't be used; null when it can, and while it waits. */
  reason: string | null;
  /** Its use asks for a target. */
  picksTarget: boolean;
  /** The player queued it. */
  waiting: boolean;
}

export interface SkillRowOptions {
  /** Resolves a Skill's and a stat's authored text for this holder. */
  text: (text: string) => string;
  /** The world's definition of a stat, for one the holder lacks. */
  worldStat: (statId: string) => Pick<Stat, 'name' | 'hidden'> | undefined;
  /** An unmet stranger's card: a Condition reason names nothing. */
  stranger?: boolean;
  /** The Skills the player queued, whose costs read as spent (R14). */
  waiting?: readonly string[];
}

/** The world's own definition of each stat, so no one's live stats are named. A hidden definition wins. */
export const worldStatIn = (world: { stats?: readonly Stat[]; entities?: readonly Pick<Entity, 'stats'>[] }) => (statId: string): Stat | undefined => {
  const defs = [...world.stats ?? [], ...(world.entities ?? []).flatMap((entity) => entity.stats ?? [])].filter((stat) => stat.id === statId);
  return defs.find((stat) => stat.hidden) ?? defs[0];
};

/** The stat a cost names to the player: null when they must not see it. */
function costStatName(user: SlotOwner, statId: string, play: SkillPlay, { text, worldStat }: SkillRowOptions): string | null {
  const { stat, off } = skillCostStat(user, statId, play);
  const shown = stat ?? worldStat(statId);
  return shown && !shown.hidden && !off ? text(shown.name) || null : null;
}

/** Why `user` can't use `skill`, in the player's words. */
export function skillReasonText(refusal: SkillRefusal, user: SlotOwner, skill: Skill, play: SkillPlay, options: SkillRowOptions): string {
  switch (refusal.reason) {
    case 'where': return i18n.t(($) => $.play.skills.combatOnly);
    case 'noTarget': return i18n.t(($) => $.play.skills.noTarget);
    case 'condition': {
      const line = options.stranger ? null : requiresLine(skillConditionStates(user, nameable(skill, options), play));
      return line ?? i18n.t(($) => $.play.skills.requirementsNotMet);
    }
    case 'cooldown': return i18n.t(($) => $.play.skills.onCooldown);
    case 'cost': {
      // `refusal.diagnostic` is a log line for authors and can name a hidden stat.
      const stat = costStatName(user, refusal.statId, play, options);
      return stat ? i18n.t(($) => $.play.skills.notEnough, { stat }) : i18n.t(($) => $.play.skills.cannotPay);
    }
  }
}

/** `skill` without its Conditions on a hidden stat: a user who lacks the stat would still read its name. */
const nameable = (skill: Skill, { worldStat }: SkillRowOptions): Skill => (skill.requires ? {
  ...skill,
  requires: skill.requires.map((requirement) => ({ ...requirement, all: requirement.all.filter((condition) => condition.kind !== 'stat' || !worldStat(condition.id)?.hidden) })),
} : skill);

/** `play` with the cost of each Skill in `waiting` taken from the stat `user` pays it from. */
function withWaitingCosts(user: SlotOwner, play: SkillPlay, waiting: readonly string[]): SkillPlay {
  const entityStats = { ...play.entityStats };
  for (const { cost } of heldSkills(user, play).filter((skill) => waiting.includes(skill.id))) {
    if (!cost) continue;
    const { holderId } = skillCostStat(user, cost.statId, play);
    entityStats[holderId] = (entityStats[holderId] ?? []).map((stat) => (stat.id === cost.statId ? { ...stat, value: stat.value - cost.amount } : stat));
  }
  return { ...play, entityStats };
}

/** Every Skill `user` holds, as a panel lists it. */
export function skillRows(user: SlotOwner, live: SkillPlay, options: SkillRowOptions): SkillRowView[] {
  const waiting = options.waiting ?? [];
  const play = waiting.length ? withWaitingCosts(user, live, waiting) : live;
  const holderId = holderIdOf(user, play);
  return usableSkills(user, play).map(({ skill, refusal }) => {
    const waits = waiting.includes(skill.id);
    const statName = skill.cost ? costStatName(user, skill.cost.statId, play, options) : null;
    return {
      key: skill.id,
      name: options.text(skill.name) || i18n.t(($) => $.play.skills.unnamed),
      description: options.text(skill.description),
      cost: skill.cost && statName
        ? i18n.t(($) => $.play.skills.costs, { amount: formatNumber(skill.cost.amount), stat: statName })
        : null,
      hoursLeft: cooldownLeft(play.cooldowns, holderId, skill.id, play.now),
      reason: refusal && !waits ? skillReasonText(refusal, user, skill, play, options) : null,
      picksTarget: skill.target === 'one',
      waiting: waits,
    };
  });
}
