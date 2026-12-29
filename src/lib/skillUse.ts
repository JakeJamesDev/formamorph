/**
 * The Skill Use module: which Skills a character can use, what one use does, and the step order that lands it through
 * the Modifier settle. `usableSkills` and `resolveSkillUse` write nothing. Pure.
 */
import { i18n } from '@/i18n/instance';
import type { SlotOwner } from '@/lib/bodies';
import { effectStatRows } from '@/lib/effects';
import { rowsByHolder, statOwnerOf, statRowOwnerOf, type ItemEffectWorld } from '@/lib/inventory/effects';
import { settleInventory, type InventorySettleResult, type InventorySettleState, type InventorySettleWorld } from '@/lib/inventory/settle';
import {
  effectLog, settleModifiers, skillNoStatLine, type EffectApplication, type EffectEvent, type EffectWrite, type InstantSource, type InstantWrite, type ModifierSettleState,
} from '@/lib/modifierSettle';
import { mapConditions } from '@/lib/requirements';
import { playedEntityIds } from '@/lib/scope';
import { filledScriptsAt } from '@/lib/scripts';
import { cooldownLeft, type SkillCooldownStart } from '@/lib/skillCooldowns';
import { grantedSkillIds, type SkillGrantSources } from '@/lib/skillGrants';
import type { BlockedChange } from '@/lib/skillRepeats';
import { skillRoll } from '@/lib/skillRoll';
import { skillChance, skillWhere } from '@/lib/skills';
import { directedAmount, FLOAT_TOLERANCE, scaledAmount, scaledPower, type TermStatOf } from '@/lib/statTerms';
import { statsOffFor, type StatGatesOff } from '@/lib/traitEffects';
import { conditionOwnerOf, ruleStates, withConditionOwner, type GateInput, type RequirementState } from '@/lib/traitGates';
import { entityStatTraitsInForce } from '@/lib/traitRuntime';
import type { AmountScale, Effect, EntityStatValues, PersonaRef, PlayerStat, PowerScale, Skill, SkillCooldowns, SkillEffectRow, SkillStatRow } from '@/types';

/** The game as a Skill Use reads it. */
export interface SkillPlay {
  /** The world's Skills. */
  skills: readonly Skill[];
  persona: PersonaRef;
  /** Everyone who can hold a Skill, the played entities included. */
  entities: readonly { id: string; customPersona?: boolean; skills?: readonly string[] }[];
  /** The ids of the entities present. */
  present: readonly string[];
  entityStats: EntityStatValues;
  cooldowns: SkillCooldowns | undefined;
  /** The story clock's `gameTime`. */
  now: number;
  /** What a Condition reads. */
  gates: GateInput;
  /** The stats that are off for a Stat Term. Absent = those off in `gates`. */
  termStatsOff?: StatGatesOff;
  /** What can grant a Skill. */
  grants: SkillGrantSources;
}

/** Why a Skill can't be used. */
export type SkillRefusal =
  | { reason: 'where' | 'noTarget' | 'condition' }
  | { reason: 'cooldown'; hoursLeft: number }
  | {
    reason: 'cost'; statId: string;
    /** Present when the user lacks the stat or it is switched off, as a log line. */
    diagnostic?: string;
  };

/** One Skill a character holds, with why it can't be used, or null when it can. */
export interface HeldSkill {
  skill: Skill;
  refusal: SkillRefusal | null;
}

/** An Effect a use does not apply to one holder. */
export interface DroppedEffect {
  holderId: string;
  effectId: string;
}

/** What a use writes once its targets and outcome are known, before anything lands. */
export interface SkillUseWrites {
  skill: Skill;
  user: SlotOwner;
  /** The user's id in the Modifier ledger. */
  userId: string;
  targets: SlotOwner[];
  hit: boolean;
  /** Absent for a free Skill. */
  cost?: InstantWrite;
  /** Absent for a Skill with no cooldown. */
  cooldown?: SkillCooldownStart;
  /** Each Remove Effects row, per holder. Empty on a miss, as the next two are. */
  removals: EffectWrite[];
  applications: EffectApplication[];
  /** Each Effect not applied because its scaled power is 0. Empty on a miss. */
  dropped: DroppedEffect[];
  /** The stat rows, one write per holder. */
  instants: InstantWrite[];
  /** Each scaled stat result of 0, which writes nothing. Empty on a miss. */
  blocked: BlockedChange[];
  /** Whether the Skill has a When Used script to queue, which runs on a miss too. */
  runsScript: boolean;
}

/** One Skill Use, resolved with its own roll. */
export interface SkillUse extends SkillUseWrites {
  /** What the use rolled, 0 up to 100. It hits below the Skill's success chance. */
  roll: number;
}

export const YOU: SlotOwner = { kind: 'you' };
export const entityOwner = (id: string): SlotOwner => ({ kind: 'entity', id });

/** Who is present for a use, which decides whom it reaches. */
export type SkillScene = Pick<SkillPlay, 'persona' | 'entities' | 'present'>;

const playedOf = (play: Pick<SkillPlay, 'persona' | 'entities'>): string[] => playedEntityIds(play.persona, play.entities);

/** `owner` as a Skill Use names it: a played entity is the player. */
const ownerIn = (owner: SlotOwner, play: Pick<SkillPlay, 'persona' | 'entities'>): SlotOwner =>
  (owner.kind === 'entity' && playedOf(play).includes(owner.id) ? YOU : owner);

export const sameOwner = (a: SlotOwner, b: SlotOwner): boolean =>
  (a.kind === 'entity' && b.kind === 'entity' ? a.id === b.id : a.kind === b.kind);

const statWorld = (play: SkillPlay): ItemEffectWorld => ({ persona: play.persona, entities: play.entities });

/** The id `owner` goes by in the Modifier ledger. */
export const holderIdOf = (owner: SlotOwner, play: SkillPlay): string =>
  // Only a location has no holder, and no slot owner is one.
  statOwnerOf(ownerIn(owner, play), statWorld(play), play.entityStats)!;

/** The Skills `user` holds, each once: its own list, then those its traits, items and Effects grant. The player holds
 *  every played entity's. An unknown id is skipped. */
export function heldSkills(user: SlotOwner, play: SkillPlay): Skill[] {
  const owner = ownerIn(user, play);
  const played = playedOf(play);
  const holders = owner.kind === 'you' ? played : [owner.id];
  const ids = new Set([
    ...holders.flatMap((id) => play.entities.find((entity) => entity.id === id)?.skills ?? []),
    ...grantedSkillIds(owner.kind === 'you' ? null : owner.id, play.grants, played),
  ]);
  const byId = new Map(play.skills.map((skill) => [skill.id, skill]));
  return [...ids].flatMap((id) => byId.get(id) ?? []);
}

/** The player and everyone present, the player first. */
export const presentOwners = (play: SkillScene): SlotOwner[] => {
  const played = playedOf(play);
  return [YOU, ...play.present.filter((id) => !played.includes(id)).map(entityOwner)];
};

/** Whom a use by `user` reaches out of combat; empty = no valid target. `chosen` is read for the One kind only. */
export function targetsOf(user: SlotOwner, skill: Pick<Skill, 'target'>, chosen: readonly SlotOwner[], play: SkillScene): SlotOwner[] {
  switch (skill.target) {
    // The party is empty, so the player's allies are the player, and anyone else's are that user.
    case 'self': case 'allies': return [user];
    case 'enemies': return [];
    case 'everyone': return presentOwners(play);
    case 'one': {
      const valid = [user, ...presentOwners(play)];
      const target = chosen.map((owner) => ownerIn(owner, play)).find((owner) => valid.some((one) => sameOwner(one, owner)));
      return target ? [target] : [];
    }
  }
}

/** Each Requirement of `skill` as `user` reads it. A Condition that names no owner reads the user. */
export function skillConditionStates(user: SlotOwner, skill: Skill, play: SkillPlay): RequirementState[] {
  if (!skill.requires?.length) return [];
  const owner = ownerIn(user, play);
  // The player's own Conditions read every played entity, as You does.
  const requirements = owner.kind === 'you'
    ? mapConditions(skill.requires, (condition) => (conditionOwnerOf(condition) ? condition : withConditionOwner(condition, YOU)))
    : skill.requires;
  return ruleStates(play.gates, holderIdOf(owner, play), requirements, undefined, 'ui');
}

const conditionHolds = (user: SlotOwner, skill: Skill, play: SkillPlay): boolean =>
  !skill.requires?.length || skillConditionStates(user, skill, play).some((requirement) => requirement.holds);

/** `owner`'s stat as a cost or a Stat Term reads it: the player's is a played entity's. `off` for a stat that is switched off. */
export function skillStat(owner: SlotOwner, statId: string, play: SkillPlay) {
  const holderId = statRowOwnerOf(ownerIn(owner, play), statId, statWorld(play), play.entityStats)!;
  return {
    holderId,
    stat: play.entityStats[holderId]?.find((one) => one.id === statId),
    off: !!play.gates.stats?.owners[holderId]?.[statId]?.inert,
  };
}

function costRefusal(user: SlotOwner, skill: Skill, play: SkillPlay): SkillRefusal | null {
  if (!skill.cost) return null;
  const { statId, amount } = skill.cost;
  const { holderId, stat, off } = skillStat(user, statId, play);
  const refused: Extract<SkillRefusal, { reason: 'cost' }> = { reason: 'cost', statId };
  if (!stat) return { ...refused, diagnostic: skillNoStatLine(skill.name, holderId, statId) };
  if (off) {
    return { ...refused, diagnostic: i18n.t(($) => $.game.modifierSettle.skillStatOff, { skill: skill.name, holder: holderId, stat: statId }) };
  }
  return stat.value - amount >= stat.min - FLOAT_TOLERANCE ? null : refused;
}

/** The first check that fails, in a fixed order: Where, target, Condition, cooldown, cost. */
function refusalOf(user: SlotOwner, skill: Skill, hasTarget: boolean, play: SkillPlay): SkillRefusal | null {
  // Every use is out of combat.
  if (skillWhere(skill) === 'combat') return { reason: 'where' };
  if (!hasTarget) return { reason: 'noTarget' };
  if (!conditionHolds(user, skill, play)) return { reason: 'condition' };
  const hoursLeft = cooldownLeft(play.cooldowns, holderIdOf(user, play), skill.id, play.now);
  if (hoursLeft > 0) return { reason: 'cooldown', hoursLeft };
  return costRefusal(user, skill, play);
}

/** Every Skill `user` holds, each with why it can't be used now. A One Skill always has a target: the user. */
export function usableSkills(user: SlotOwner, play: SkillPlay): HeldSkill[] {
  const owner = ownerIn(user, play);
  return heldSkills(owner, play).map((skill) => ({ skill, refusal: refusalOf(owner, skill, targetsOf(owner, skill, [owner], play).length > 0, play) }));
}

/** One result of a stat row. */
interface StatResult extends Pick<SkillStatRow, 'statId' | 'facet' | 'amount'> {
  owner: SlotOwner;
  /** The way a scaled result of 0 would have gone. Absent for any other result. */
  blockedWay?: AmountScale['direction'];
}

/** The stat a Stat Term reads on `owner`; undefined for one it lacks or that is switched off. */
function termStat(owner: SlotOwner, statId: string, play: SkillPlay): PlayerStat | undefined {
  const { holderId, stat, off } = skillStat(owner, statId, play);
  return (play.termStatsOff ? statsOffFor(play.termStatsOff, holderId).has(statId) : off) ? undefined : stat;
}

const readsTarget = (scale: PowerScale): boolean => scale.terms.some((term) => term.of === 'target');

/** Reads each Stat Term of a use by `user` on `target`. */
const termReader = (user: SlotOwner, target: SlotOwner, play: SkillPlay): TermStatOf =>
  (term) => termStat(term.of === 'user' ? user : target, term.statId, play);

/** The results of `row`. A scaled row works out one per target, or one in all when it acts on the user and reads no
 *  target. */
function statResults(row: SkillStatRow, user: SlotOwner, targets: readonly SlotOwner[], play: SkillPlay): StatResult[] {
  const { statId, facet, amount, scale } = row;
  const onUser = row.on === 'user';
  if (!scale) return (onUser ? [user] : targets).map((owner) => ({ owner, statId, facet, amount }));
  const once = onUser && !readsTarget(scale);
  return (once ? [user] : targets).map((target) => {
    const scaled = scaledAmount(amount, scale, termReader(user, target, play));
    return { owner: onUser ? user : target, statId, facet, amount: scaled, ...(!scaled && { blockedWay: scale.direction }) };
  });
}

/** The power `row` applies to `holder`, where a scaled 0 applies nothing. An On the User row with a target term takes
 *  the strongest of its targets' results, so their order never matters. */
function rowPower(row: SkillEffectRow, user: SlotOwner, holder: SlotOwner, targets: readonly SlotOwner[], play: SkillPlay): number | undefined {
  const { on, power, scale } = row;
  if (!scale) return power;
  const readAt = on === 'user' && readsTarget(scale) ? targets : [holder];
  return Math.max(...readAt.map((target) => scaledPower(power ?? 1, scale, termReader(user, target, play))));
}

/** Stat id → summed amount for one facet's changes. */
const amountsOf = (rows: readonly StatResult[], facet: 'value' | 'max'): Record<string, number> | undefined => {
  const out: Record<string, number> = {};
  for (const row of rows) if (row.facet === facet) out[row.statId] = (out[row.statId] ?? 0) + row.amount;
  return Object.keys(out).length ? out : undefined;
};

/** What `user` using `skill` on `targets` writes when it turns out as `hit`. It checks nothing: the caller already did.
 *  Every Stat Term reads the stats in `play`, before the cost. */
export function skillUseWrites(
  { user: asked, skill, targets, hit }: { user: SlotOwner; skill: Skill; targets: SlotOwner[]; hit: boolean }, play: SkillPlay,
): SkillUseWrites {
  const user = ownerIn(asked, play);
  const userId = holderIdOf(user, play);
  const source: InstantSource = { kind: 'skill', name: skill.name };
  // An Effect or Remove Effects row on the user lands once, whatever the number of targets.
  const landing = hit ? skill.rows.flatMap((row) => (row.on === 'user' ? [user] : targets).map((owner) => ({ row, owner }))) : [];
  const results = hit ? skill.rows.flatMap((row) => (row.kind === 'stat' ? statResults(row, user, targets, play) : [])) : [];
  const world = statWorld(play);
  const statHolderOf = ({ owner, statId }: StatResult) => statRowOwnerOf(owner, statId, world, play.entityStats);
  const instants = [...rowsByHolder(results.filter((one) => !one.blockedWay), statHolderOf)]
    .map(([holderId, own]): InstantWrite => ({ holderId, source, maxes: amountsOf(own, 'max'), values: amountsOf(own, 'value') }));
  const doses = landing.flatMap(({ row, owner }) => (row.kind === 'effect' && row.effectId
    ? [{ row, holderId: holderIdOf(owner, play), power: rowPower(row, user, owner, targets, play) }]
    : []));
  // Only a scaled row is dropped at power 0. A plain row keeps its power as it is.
  const isDropped = ({ row, power }: (typeof doses)[number]) => !!row.scale && power === 0;
  const dropped = new Map(doses.filter(isDropped).map(({ row, holderId }) => [`${holderId}\n${row.effectId}`, { holderId, effectId: row.effectId }]));
  return {
    skill, user, userId, targets, hit,
    ...(skill.cost && {
      cost: { holderId: statRowOwnerOf(user, skill.cost.statId, world, play.entityStats)!, source, values: { [skill.cost.statId]: -skill.cost.amount } },
    }),
    ...(skill.cooldown && { cooldown: { holderId: userId, skillId: skill.id, readyAt: play.now + skill.cooldown } }),
    removals: landing.flatMap(({ row, owner }): EffectWrite[] => {
      if (row.kind !== 'removeEffects') return [];
      const holderId = holderIdOf(owner, play);
      return [row.pick.kind === 'effect' ? { kind: 'remove', holderId, effectId: row.pick.effectId } : { kind: 'removeTag', holderId, tag: row.pick.tag }];
    }),
    applications: doses.filter((dose) => !isDropped(dose)).map(({ row, holderId, power }) => ({
      holderId, effectId: row.effectId, from: userId,
      ...(row.duration && { duration: row.duration }), ...(power !== undefined && { power }),
    })),
    dropped: [...dropped.values()],
    instants,
    blocked: results.flatMap((one) => (
      one.blockedWay ? [{ ownerId: statHolderOf(one), id: one.statId, facet: one.facet, direction: one.blockedWay }] : []
    )),
    runsScript: filledScriptsAt(skill, 'used').length > 0,
  };
}

/** Every result of `use` that moved nothing: its scaled stat results at 0, then the value and max rows of each Effect it
 *  dropped or a stronger copy `refused`. */
export const blockedChanges = (
  use: SkillUseWrites, effects: readonly Effect[] = [], refused: readonly Pick<EffectApplication, 'holderId' | 'effectId'>[] = [],
): BlockedChange[] => [
  ...use.blocked,
  ...[...use.dropped, ...refused].flatMap(({ holderId, effectId }) => effectStatRows(effects.find((one) => one.id === effectId)).flatMap(({ statId, facet, amount }) => (
    amount && (facet === 'value' || facet === 'max') ? [{ ownerId: holderId, id: statId, facet, direction: directedAmount(amount).direction }] : []
  ))),
];

/** What `user` using `skill` on `chosen` does, or why it can't. `roll` names the playthrough and the turn. `outcome`,
 *  the Test Bench's, decides the hit in place of the roll. */
export function resolveSkillUse(
  { user: asked, skill, chosen = [], outcome }: { user: SlotOwner; skill: Skill; chosen?: readonly SlotOwner[]; outcome?: 'hit' | 'miss' },
  play: SkillPlay, roll: { seed: string; turn: number },
): { refusal: SkillRefusal } | { refusal: null; use: SkillUse } {
  const user = ownerIn(asked, play);
  const targets = targetsOf(user, skill, chosen, play);
  const refusal = refusalOf(user, skill, targets.length > 0, play);
  if (refusal) return { refusal };
  const rolled = skillRoll({ ...roll, userId: holderIdOf(user, play), skillId: skill.id });
  const hit = outcome ? outcome === 'hit' : rolled < skillChance(skill);
  return { refusal: null, use: { ...skillUseWrites({ user, skill, targets, hit }, play), roll: rolled } };
}

/** Lands `use` in its step order: the cost, then Remove Effects, then the other rows. So a cost comes off before a heal,
 *  and a cure never ends the Effect its own Skill applies. The other rows land through the item settle, so a heal counts
 *  the max a trait from the same use raises. */
export function landSkillUse(use: SkillUseWrites, state: InventorySettleState, world: InventorySettleWorld): InventorySettleResult {
  const steps: Partial<ModifierSettleState>[] = [{ instants: use.cost ? [use.cost] : [] }, { writes: use.removals }];
  let { modifiers: ledger = {} } = state;
  let entityStats = state.traits.entityStats ?? {};
  const settled = steps.map((step) => {
    const done = settleModifiers(
      { ledger, entityStats, now: state.now ?? 0, ...step }, { effects: world.effects, items: world.items },
      (holderId) => entityStatTraitsInForce(state.traits.ownedTraits, world.traits, holderId),
    );
    ({ ledger, entityStats } = done);
    return done;
  });
  const rows = settleInventory(
    { ...state, modifiers: ledger, traits: { ...state.traits, entityStats }, applications: use.applications, instants: use.instants }, world,
  );
  // The settle reads a power of 0 as full power, so a dropped Effect never reaches it and is reported here.
  const droppedEvents = use.dropped.flatMap(({ holderId, effectId }): EffectEvent[] => {
    const effect = world.effects?.find((one) => one.id === effectId);
    return effect ? [{ kind: 'tooWeak', effectName: effect.name, holderId, ...(effect.hidden && { hidden: true as const }) }] : [];
  });
  return {
    ...rows,
    changes: [...settled.flatMap((done) => done.events), ...rows.changes, ...droppedEvents],
    log: [...settled.flatMap((done) => effectLog(done, world.resolve)), ...rows.log, ...effectLog({ events: droppedEvents, playerDiagnostics: [] }, world.resolve)],
    notes: [...settled.flatMap((done) => done.diagnostics), ...rows.notes],
  };
}
