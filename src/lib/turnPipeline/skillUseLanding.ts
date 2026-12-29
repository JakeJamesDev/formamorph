/**
 * The story's Skill Uses: a turn's uses land with the outcomes the narrator was given, after the Inventory pass and
 * before the stat deltas. It reads the store through the play reads; the log, callouts and switch runs are effects.
 */
import { i18n } from '@/i18n/instance';
import type { SkillFacts } from '@/lib/actionList';
import type { SlotOwner } from '@/lib/bodies';
import { idsNamed } from '@/lib/idNames';
import { ownerNamed, passOwners } from '@/lib/inventory/passRun';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { InventorySettleResult, InventorySettleState } from '@/lib/inventory/settle';
import type { EffectEvent } from '@/lib/modifierSettle';
import { playedNames } from '@/lib/persona';
import type { PlayReads, PlayState, PlayWorld } from '@/lib/playReads';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import type { SkillCooldownStart } from '@/lib/skillCooldowns';
import { skillStatIds, type FoundSkillUse, type SkillScene } from '@/lib/skillPass';
import { statMoves, type BlockedChange, type SkillChanges } from '@/lib/skillRepeats';
import { skillReasonText, worldStatIn } from '@/lib/skillRows';
import {
  blockedChanges, entityOwner, heldSkills, holderIdOf, landSkillUse, resolveSkillUse, sameOwner, skillUseWrites, targetsOf, YOU,
  type SkillPlay, type SkillRefusal, type SkillUse,
} from '@/lib/skillUse';
import { appliedStatDeltas } from '@/lib/statChanges';
import type { ActionTotals } from '@/lib/statCodeTurn';
import type { StatGatesOff } from '@/lib/traitEffects';
import type { TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import type { GameLocation, InventoryOwner, Skill, TurnSkillUse } from '@/types';
import { liveCode, type InventoryPassEffects, type InventoryPassFrom, type InventoryPassInputs } from './inventoryPassLanding';
import { codeStateOf, codeStateOver, type TurnCodeState } from './scriptLanding';
import { settleNow, writeHeldSettle } from './storeSettle';
import type { LandTarget } from './landTarget';

/** What a turn's Skill Uses come from: the Skill pass's reply, or a saved turn's own record. */
export type SkillUseSource =
  | {
    found: readonly FoundSkillUse[];
    /** Where the outcomes were rolled, and who was there. */
    scene: SkillScene;
    /** Where the turn's results land, and who is there after its moves. */
    location: GameLocation | null;
    owners: readonly InventoryOwner[];
  }
  | { stored: readonly TurnSkillUse[] };

/** A cooldown a landed use starts at the turn's end, which is known only once the scripts moved the clock. */
export type PendingCooldown = Omit<SkillCooldownStart, 'readyAt'> & { hours: number };

/** What a turn's Skill Uses did. */
export interface LandedSkillUses<S> {
  /** The uses that landed, which the turn keeps for its re-roll. */
  kept: TurnSkillUse[];
  cooldowns: PendingCooldown[];
  /** The state the stat deltas start from, the item events the caller fires and what the uses did to stats; null when
   *  no use landed. */
  landed: { state: S; events: ItemScriptEvent[]; changes: SkillChanges } | null;
}

/** What a chain of uses reads in place of the live game. */
interface UsesUnder {
  /** Absent = the live world under its gates. */
  gated?: TraitWorld;
  /** Whom the turn discovered. */
  arrivals?: readonly InventoryOwner[];
  /** The stat gates the turn was sent with, which its Stat Terms read. Absent = the gates as they stand. */
  sent?: StatGatesOff;
}

/** What a chain of uses left, with nothing committed. */
interface SettledUses {
  uses: { use: TurnSkillUse; log: string[] }[];
  cooldowns: PendingCooldown[];
  changes: EffectEvent[];
  events: ItemScriptEvent[];
  blocked: BlockedChange[];
  before: TraitRuntimeState;
  left: Omit<InventorySettleState, 'ledger' | 'modifiers' | 'bodies'> & Pick<InventorySettleResult, 'ledger' | 'modifiers' | 'bodies'>;
  state: TurnCodeState;
  world: TraitWorld;
}

/** The story's Skill Uses over `target`. `readsOf` gives the play reads over a state. */
export function skillUsesOf(
  target: LandTarget, readsOf: (state: PlayState) => PlayReads, world: Pick<PlayWorld, 'traits' | 'playStats' | 'playEntities'>,
  inputs: Pick<InventoryPassInputs, 'strangerAliases'>, port: InventoryPassEffects,
) {
  const reads = () => readsOf(target.state());

  /** The names the player's log reads: a stranger goes by its label. `arrivals` names whom the turn discovered. */
  const naming = (arrivals: readonly InventoryOwner[] = []) => {
    const r = reads();
    const { resolvePH } = r.resolvers();
    const labels = r.strangerLabels();
    const known = [...r.allEntities(), ...arrivals];
    return { resolvePH, nameOf: (id: string) => resolvePH(labels[id] ?? known.find((one) => one.id === id)?.name ?? '') };
  };

  /** What a use's log line says. */
  /* eslint-disable i18next/no-literal-string -- catalog key names */
  const lineOf = ({ user, targets, hit }: TurnSkillUse, skill: Skill, { resolvePH, nameOf }: ReturnType<typeof naming>): string => {
    const [first] = targets;
    const onSelf = !first || sameOwner(first, user);
    const names = { skill: resolvePH(skill.name), target: first?.kind === 'entity' ? nameOf(first.id) : '' };
    if (user.kind === 'you') {
      const reach = targets.length > 1 ? 'everyone' : onSelf ? 'self' : 'target';
      return hit ? i18n.t(($) => $.game.skillLog.you[reach], names) : i18n.t(($) => $.game.skillLog.youMissed[reach], names);
    }
    const reach = targets.length > 1 ? 'everyone' : onSelf ? 'self' : first.kind === 'you' ? 'you' : 'target';
    const all = { ...names, name: nameOf(user.id) };
    return hit ? i18n.t(($) => $.game.skillLog.other[reach], all) : i18n.t(($) => $.game.skillLog.otherMissed[reach], all);
  };
  /* eslint-enable i18next/no-literal-string */

  /** Why anyone but the player could not use a Skill: no Condition, stat or number shows. */
  const plainReason = (refusal: SkillRefusal): string => {
    if (refusal.reason === 'cooldown') return i18n.t(($) => $.game.skillLog.reasons.notReady);
    return refusal.reason === 'cost' ? i18n.t(($) => $.game.skillLog.reasons.cannotPay) : i18n.t(($) => $.game.skillLog.reasons.notPossible);
  };

  const worldStat = worldStatIn({ stats: world.playStats, entities: world.playEntities });

  /** What a use's changes log. A line on a stat its target lacks names both by id, so each gets its name. One on a Hidden stat is left out. */
  const changeLines = (lines: readonly string[], use: TurnSkillUse, skill: Skill, play: SkillPlay, { resolvePH, nameOf }: ReturnType<typeof naming>): string[] => {
    const { own, reached } = skillStatIds(skill, []);
    const statIds = [...own, ...reached];
    const holders = [use.user, ...use.targets].map((owner) => holderIdOf(owner, play));
    const inWords = idsNamed(new Map([
      ...holders.map((id): [string, string] => [id, nameOf(id) || i18n.t(($) => $.game.skillLog.player)]),
      ...statIds.map((id): [string, string] => [id, resolvePH(worldStat(id)?.name ?? '') || id]),
    ]));
    const unhidden = idsNamed(new Map(statIds.filter((id) => worldStat(id)?.hidden).map((id) => [id, ''])));
    return lines.filter((line) => unhidden(line) === line).map(inWords);
  };

  const refusedLine = (user: SlotOwner, skill: Skill, refusal: SkillRefusal, play: SkillPlay): string => {
    const { resolvePH, nameOf } = naming();
    const name = resolvePH(skill.name);
    if (user.kind === 'entity') return i18n.t(($) => $.game.skillLog.otherRefused, { name: nameOf(user.id), skill: name, reason: plainReason(refusal) });
    const reason = skillReasonText(refusal, user, skill, play, {
      text: resolvePH, worldStat,
    });
    return i18n.t(($) => $.game.skillLog.youRefused, { skill: name, reason });
  };

  /**
   * The uses a reply named, with whom each reached. A refused Skill, or a One Skill with no valid target, logs why and
   * leaves the list.
   */
  const resolved = ({ found, scene, location, owners }: Extract<SkillUseSource, { found: unknown }>): TurnSkillUse[] => {
    const r = reads();
    const cast = r.cast();
    const here = [...new Map([...scene.present, ...owners].map((owner) => [owner.id, owner])).values()];
    const labels = new Map(scene.present.map(({ id, name }) => [id, name]));
    const entities = r.allEntities();
    const named = {
      playerNames: [...new Set([...cast.playerNames, ...playedNames(r.playedEntities())])],
      // A character goes by the name the narrator read, besides every name the Inventory pass knows it by.
      owners: passOwners(here.map(({ id, name }) => ({ id, name: entities.find((entity) => entity.id === id)?.name ?? name })), entities, inputs.strangerAliases())
        .map((owner) => ({ ...owner, aliases: [...owner.aliases ?? [], ...(labels.has(owner.id) ? [labels.get(owner.id)!] : [])] })),
      location: location && { id: location.id, name: location.name },
    };
    const reached = [...labels.keys(), ...(location?.id === scene.locationId ? owners.map(({ id }) => id) : [])];
    // One use reaches any of them; everyone here is only who shares the place the Skill was used at.
    const playOver = (ids: readonly string[]) => r.skillPlay([...new Set(ids)]);
    const anyone = playOver(here.map(({ id }) => id));
    const everyone = playOver(reached);
    return found.flatMap(({ user, skill, targets: names, outcome }): TurnSkillUse[] => {
      if (outcome.kind === 'refused') {
        port.log(refusedLine(user, skill, outcome.refusal, everyone));
        return [];
      }
      const chosen = names.flatMap((name): SlotOwner[] => {
        const where = ownerNamed(named, name);
        if (!where || where.kind === 'location') return [];
        return [where.kind === 'you' ? YOU : entityOwner(where.id)];
      });
      const targets = targetsOf(user, skill, chosen, skill.target === 'one' ? anyone : everyone);
      if (targets.length) return [{ user, skillId: skill.id, targets, hit: outcome.hit }];
      port.log(refusedLine(user, skill, { reason: 'noTarget' }, everyone));
      return [];
    });
  };

  /** A waiting use as it turns out now, by whoever the player plays now. Null logs why it can't be used. */
  const resolveWaiting = ({ skill: named, targets }: SkillFacts, present: readonly string[], roll: { seed: string; turn: number }): SkillUse | null => {
    const play = reads().skillPlay(present);
    const skill = heldSkills(YOU, play).find(({ id }) => id === named.id);
    if (!skill) {
      port.log(i18n.t(($) => $.game.skillLog.youRefused, { skill: naming().resolvePH(named.name), reason: i18n.t(($) => $.game.skillLog.reasons.gone) }));
      return null;
    }
    const resolvedUse = resolveSkillUse({ user: YOU, skill, chosen: targets.map(({ owner }) => owner) }, play, roll);
    if (!resolvedUse.refusal) return resolvedUse.use;
    port.log(refusedLine(YOU, skill, resolvedUse.refusal, play));
    return null;
  };

  /** `uses` through the Skill Use module, one over what the last left, with nothing committed. Every Stat Term reads the
   *  stats the first one starts from. Null when none can land. */
  const over = (
    uses: readonly TurnSkillUse[], base: TurnCodeState | null, from: InventoryPassFrom, { gated, arrivals, sent }: UsesUnder = {},
  ): SettledUses | null => {
    if (!uses.length) return null;
    const r = reads();
    const gatedNow = gated ?? r.gatedWorld();
    const settleWorld = r.settleWorldOf(gatedNow);
    const names = naming(arrivals);
    const before = codeStateOver(base, r.traitState(), r.names().traits(world.traits));
    const play: SkillPlay = { ...r.skillPlay([]), entityStats: before.entityStats ?? {}, ...(sent && { termStatsOff: sent }) };
    let left: SettledUses['left'] = {
      instances: from.instances, runtimeItems: from.runtimeItems, traits: before, ledger: from.effects, modifiers: from.modifierCopies,
      bodies: from.bodies, now: settleNow(target.state()),
    };
    const done: Pick<SettledUses, 'uses' | 'cooldowns' | 'changes' | 'events' | 'blocked'> = { uses: [], cooldowns: [], changes: [], events: [], blocked: [] };
    for (const use of uses) {
      const skill = play.skills.find(({ id }) => id === use.skillId);
      // The world lost the Skill since the turn was saved.
      if (!skill) continue;
      const writes = skillUseWrites({ ...use, skill }, play);
      const settled = landSkillUse(writes, left, settleWorld);
      left = {
        ...left, instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, bodies: settled.bodies,
      };
      done.uses.push({ use, log: [lineOf(use, skill, names), ...changeLines([...settled.log, ...settled.bodyLog], use, skill, play, names)] });
      done.changes.push(...settled.changes);
      done.events.push(...settled.events);
      done.blocked.push(...blockedChanges(writes, settleWorld.effects, settled.refused));
      if (skill.cooldown) done.cooldowns.push({ holderId: writes.userId, skillId: skill.id, hours: skill.cooldown });
    }
    if (!done.uses.length) return null;
    return { ...done, before, left, state: codeStateOf(left.traits, base ?? liveCode(r, target.state())), world: gatedNow };
  };

  /** The uses committed before the stat deltas. The caller starts the cooldowns once the turn's end is known. */
  const land = (
    source: SkillUseSource, base: TurnCodeState | null, from: InventoryPassFrom, totals: ActionTotals, sent?: StatGatesOff,
  ): LandedSkillUses<TurnCodeState> => {
    const settled = 'stored' in source ? over(source.stored, base, from, { sent }) : over(resolved(source), base, from, { arrivals: source.owners, sent });
    if (!settled) return { kept: [], cooldowns: [], landed: null };
    const { before, left, state, events, blocked } = settled;
    const { resolvePH } = reads().resolvers();
    const moved = appliedStatDeltas(resolveStatNames(before.stats, resolvePH), resolveStatNames(left.traits.stats, resolvePH));
    target.land((step) => writeHeldSettle(step, readsOf(step.state), left, moved));
    for (const line of settled.uses.flatMap(({ log }) => log)) port.log(line);
    port.callouts(settled.changes);
    port.switchRuns(before, left.traits, settled.world, totals);
    return { kept: settled.uses.map(({ use }) => use), cooldowns: settled.cooldowns, landed: { state, events, changes: { moves: statMoves(before, left.traits), blocked } } };
  };

  return { over, land, resolveWaiting };
}
