/**
 * The Skills instrument's data: a fresh game under the lens in which the author uses Skills one after another. Each
 * use resolves and lands through the Skill Use module and the item settle, then runs its scripts, as play does.
 *
 * Pure: a use returns the next session, and nothing here writes the world.
 */
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import type { SlotOwner } from '@/lib/bodies';
import { statOwnerEntities } from '@/lib/entityStats';
import { idsAt, positionsIn, sampleBook } from '@/lib/entityPlaces';
import { idsNamed } from '@/lib/idNames';
import { offStatsOf, statGateHolders } from '@/lib/inPlayGates';
import type { InventorySettleResult } from '@/lib/inventory/settle';
import { effectEventLine, effectsById, heldEffectRows, type EffectEvent } from '@/lib/modifierSettle';
import { openingFold, openingPersonaOf, type OpeningFold } from '@/lib/openingState';
import { inCast } from '@/lib/owners';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { playedEntityIds } from '@/lib/scope';
import { SCRIPT_TIMING_LABEL } from '@/lib/scripts';
import { withCooldown } from '@/lib/skillCooldowns';
import { skillChance } from '@/lib/skills';
import { skillPlayOf } from '@/lib/skillPlay';
import { heldSkills, landSkillUse, presentOwners, resolveSkillUse, type SkillPlay, type SkillRefusal, type SkillUse } from '@/lib/skillUse';
import { statValueLabel } from '@/lib/statContext';
import { codeReportOf } from '@/lib/statCodeTestRun';
import { playStatWorld } from '@/lib/statLinks';
import { durationLabel } from '@/lib/timedRowMigration';
import { traitForceScope, traitGateInput, type TraitWorld } from '@/lib/traitRuntime';
import type { PositionBook } from '@/lib/positionEngine';
import type { Effect, ScriptTiming, Skill, SkillTargetKind } from '@/types';
import { lensPersonaRef, lensSetup, resolveLensText, type BenchLens, type LensOption } from './lens';
import { lensOpeningPicks } from './opening';
import { runBenchScripts, type BenchGame, type BenchScriptHost, type BenchScriptRun, type SkillBenchWorld } from './skillBenchScripts';

export type { SkillBenchWorld } from './skillBenchScripts';

/** How a use turns out: by its roll, or as the author picked. */
// eslint-disable-next-line no-restricted-syntax -- outcome ids
export const SKILL_OUTCOMES = ['roll', 'hit', 'miss'] as const;
export type SkillBenchOutcome = (typeof SKILL_OUTCOMES)[number];

/** What the author picked. An id the lens no longer offers reads as the first one it does. */
export interface SkillBenchPick {
  userId?: string;
  skillId?: string;
  targetId?: string;
  /** Absent = by its roll. */
  outcome?: SkillBenchOutcome;
}

/** What one use did, for the list of uses. */
export interface SkillBenchUse {
  /** The use's turn, from 1. */
  turn: number;
  title: string;
  hit: boolean;
  /** What it rolled, and the success chance it had to roll under. Absent when the author picked the outcome. */
  rolled?: { roll: number; chance: number };
  /** What changed, by the entity it changed. */
  changes: { holderId: string; name: string; lines: string[] }[];
  /** Everything else the log says: traits, Bodies and rows that could not land. */
  notes: string[];
  /** Each script the use ran that left something `changes` and `notes` don't show. */
  scripts: SkillBenchScript[];
}

/** One script a use ran. */
export interface SkillBenchScript {
  /** What holds the script, and its timing. */
  title: string;
  /** Its writes the next use doesn't build on, as Test Code words them. */
  unkept: string[];
  /** Its error, or the writes it made that did nothing. */
  problems: string[];
}

export interface SkillBenchData {
  users: LensOption[];
  userId: string;
  userName: string;
  /** Each of the user's stats at its value now, on one line. Empty with none. */
  userStats: string;
  skills: LensOption[];
  /** The picked Skill's cost, success chance and cooldown, on one line. */
  skillFacts: string;
  /** Null when the user has no Skills. */
  skillId: string | null;
  targetKind: SkillTargetKind | null;
  /** Whom a One Entity Skill can reach. Empty for every other kind. */
  targets: LensOption[];
  targetId: string;
  targetName: string;
  targetStats: string;
  outcome: SkillBenchOutcome;
  /** Why the picked Skill can't be used now, or null when it can. */
  refusal: string | null;
  /** Every use so far, newest first. */
  uses: SkillBenchUse[];
}

export const EMPTY_SKILL_BENCH: SkillBenchData = {
  users: [], userId: '', userName: '', userStats: '', skills: [], skillFacts: '', skillId: null, targetKind: null, targets: [], targetId: '', targetName: '', targetStats: '',
  // eslint-disable-next-line no-restricted-syntax -- an outcome id
  outcome: 'roll', refusal: null, uses: [],
};

/** One run of uses from a fresh game. */
export interface SkillBenchSession {
  world: SkillBenchWorld;
  lens: BenchLens;
  seed: string;
  /** The played world's trait world, for the gates. */
  traitWorld: TraitWorld;
  /** The place of each entity, fixed for the whole session. */
  book: PositionBook;
  present: string[];
  game: BenchGame;
  uses: SkillBenchUse[];
}

/** No story time passes between uses. */
const NOW = 0;

/** A fresh game under `lens`, with no use made. `seed` decides its rolls. */
export function startSkillBench(world: SkillBenchWorld, lens: BenchLens, seed: string): SkillBenchSession {
  const persona = lensPersonaRef(lens.persona?.id ?? null);
  const picks = lensOpeningPicks(world, lens);
  const fold: OpeningFold = openingFold(world, picks, openingPersonaOf(persona), undefined, undefined, world.benchOpening);
  const entities = world.entities ?? [];
  const locations = world.locations ?? [];
  const cast = entities.filter((entity) => inCast(entity, persona));
  const { setup, picks: setupPicks } = lensSetup(world, lens);
  const sample = setup.sample(setupPicks);
  const book = sampleBook(cast, { locations, connections: world.connections ?? [] }, lens.location?.id, sample.pick, sample.at);
  return {
    world, lens, seed, uses: [],
    traitWorld: fold.state.ownerTraits.world,
    book, present: idsAt(lens.location?.id, cast, positionsIn(book)),
    game: {
      traits: fold.traitState, modifiers: fold.itemEffects.modifiers, items: fold.itemEffects.ledger,
      instances: fold.state.itemInstances ?? [], bodies: fold.bodies, cooldowns: {},
    },
  };
}

/** The session's trait world with its Item Instances as they are now. */
const gateWorldOf = ({ traitWorld, game }: SkillBenchSession): TraitWorld => ({ ...traitWorld, itemInstances: [...game.instances] });

/** The session's game as a Skill Use reads it. */
function playOf(session: SkillBenchSession): SkillPlay {
  const { world, lens, present, game } = session;
  const { stats, entities } = playStatWorld({ stats: world.stats ?? [], statGroups: world.statGroups ?? [], entities: world.entities ?? [] });
  const gateWorld = gateWorldOf(session);
  const statGatesOff = offStatsOf(statGateHolders(stats, statOwnerEntities({ world: entities, library: [] })), traitGateInput(game.traits, gateWorld));
  return skillPlayOf({
    skills: world.skills ?? [], persona: lensPersonaRef(lens.persona?.id ?? null), entities, present,
    entityStats: game.traits.entityStats ?? {}, cooldowns: game.cooldowns, now: NOW,
    traits: game.traits, gateWorld: { ...gateWorld, statGatesOff },
    grants: {
      traits: traitForceScope(game.traits, gateWorld), instances: game.instances, ledger: game.modifiers, items: world.items ?? [], effects: world.effects ?? [],
    },
  });
}

/* eslint-disable no-restricted-syntax -- the player's option id and owner kinds */
/** The player's id in the pickers, which is also its holder id with no played entity. */
const PLAYER = 'you';
const ownerOf = (id: string): SlotOwner => (id === PLAYER ? { kind: 'you' } : { kind: 'entity', id });
/* eslint-enable no-restricted-syntax */
const idOf = (owner: SlotOwner): string => (owner.kind === 'entity' ? owner.id : PLAYER);

/** How the session names what a line or a picker shows. */
function namesOf(session: SkillBenchSession, play: SkillPlay) {
  const { world, lens } = session;
  const placeholders = allPlaceholders(world);
  const resolve = (text: string) => resolveLensText(text, placeholders, lens.pins, lens.copies);
  const unnamed = () => i18n.t(($) => $.editor.bench.unnamed);
  const byId = new Map<string, string>();
  for (const stats of Object.values(play.entityStats)) for (const stat of stats) byId.set(stat.id, resolve(stat.name) || unnamed());
  for (const trait of [...world.traits ?? [], ...(world.entities ?? []).flatMap((entity) => entity.traits ?? [])]) byId.set(trait.id, resolve(trait.name));
  for (const entity of world.entities ?? []) byId.set(entity.id, resolve(entity.name) || unnamed());
  const played = playedEntityIds(play.persona, play.entities);
  const player = i18n.t(($) => $.editor.bench.skills.player);
  const nameOf = (id: string): string => byId.get(id) ?? (id === PLAYER ? byId.get(played[0]) ?? player : id);
  const inWords = idsNamed(byId);
  return {
    resolve,
    nameOf,
    skillName: (skill: Skill): string => resolve(skill.name) || unnamed(),
    /** An owner as its picker row reads. */
    option: (owner: SlotOwner): LensOption => {
      const id = idOf(owner);
      if (id !== PLAYER) return { id, name: nameOf(id) };
      return { id, name: byId.has(played[0]) ? i18n.t(($) => $.editor.bench.skills.playerNamed, { name: nameOf(id) }) : player };
    },
    /** A log diagnostic, which names its holder and stat by id, with their names. */
    named: (line: string): string => resolve(inWords(line)),
  };
}
type Names = ReturnType<typeof namesOf>;

function refusalText(refusal: SkillRefusal, user: string, names: Names): string {
  switch (refusal.reason) {
    case 'where': return i18n.t(($) => $.editor.bench.skills.combatOnly);
    case 'noTarget': return i18n.t(($) => $.editor.bench.skills.noTarget);
    case 'condition': return i18n.t(($) => $.editor.bench.skills.requirements);
    case 'cooldown': return i18n.t(($) => $.editor.bench.skills.cooldown, { time: durationLabel(refusal.hoursLeft) });
    case 'cost': return refusal.diagnostic ? names.named(refusal.diagnostic) : i18n.t(($) => $.editor.bench.skills.cost, { user, stat: names.nameOf(refusal.statId) });
  }
}

/** Every stat `owner` holds that is on, at its value now. */
function statsLine(owner: SlotOwner, play: SkillPlay, names: Names): string {
  const holders = owner.kind === 'entity' ? [owner.id] : playedEntityIds(play.persona, play.entities);
  return formatList(holders.flatMap((id) => (play.entityStats[id] ?? [])
    .filter((stat) => !play.gates.stats?.owners[id]?.[stat.id]?.inert)
    .map((stat) => `${names.resolve(stat.name)} ${statValueLabel(stat, stat.value)}`)), 'unit');
}

/** What using `skill` takes: its cost, success chance and cooldown. */
const factsOf = (skill: Skill, names: Names): string => [
  skill.cost
    ? i18n.t(($) => $.editor.bench.skills.costs, { amount: skill.cost.amount, stat: names.nameOf(skill.cost.statId) })
    : i18n.t(($) => $.editor.bench.skills.free),
  i18n.t(($) => $.editor.bench.skills.chance, { percent: skillChance(skill) }),
  ...(skill.cooldown ? [i18n.t(($) => $.editor.bench.skills.cooldownFact, { time: durationLabel(skill.cooldown) })] : []),
].join(' · ');

const offered = (options: readonly LensOption[], id: string | undefined): string =>
  (options.some((option) => option.id === id) ? id! : options[0]?.id ?? '');

/** The picks that stand, each off one replaced by the first on offer, and what using them now would do. */
function resolvePick(session: SkillBenchSession, pick: SkillBenchPick) {
  const play = playOf(session);
  const names = namesOf(session, play);
  const users = presentOwners(play).map(names.option);
  const userId = offered(users, pick.userId);
  const user = ownerOf(userId);
  const held = heldSkills(user, play);
  const skill = held.find((one) => one.id === pick.skillId) ?? held[0] ?? null;
  const targets = skill?.target === 'one' ? users : [];
  // A One Entity Skill starts on its user, whom it can always reach.
  const targetId = targets.length ? offered(targets, targets.some((one) => one.id === pick.targetId) ? pick.targetId : userId) : '';
  const outcome = pick.outcome ?? 'roll';
  const result = skill && resolveSkillUse(
    { user, skill, chosen: targetId ? [ownerOf(targetId)] : [], ...(outcome !== 'roll' && { outcome }) }, play, { seed: session.seed, turn: session.uses.length + 1 },
  );
  return { play, names, users, userId, user, held, skill, targets, targetId, outcome, result };
}

/** Everything the instrument shows for `pick`. */
export function buildSkillBench(session: SkillBenchSession, pick: SkillBenchPick): SkillBenchData {
  const { play, names, users, userId, user, held, skill, targets, targetId, outcome, result } = resolvePick(session, pick);
  return {
    users, userId, userName: names.nameOf(userId), userStats: statsLine(user, play, names),
    skills: held.map((one) => ({ id: one.id, name: names.skillName(one) })),
    skillFacts: skill ? factsOf(skill, names) : '',
    skillId: skill?.id ?? null, targetKind: skill?.target ?? null,
    targets, targetId, targetName: targetId && names.nameOf(targetId), targetStats: targetId ? statsLine(ownerOf(targetId), play, names) : '',
    outcome, refusal: result?.refusal ? refusalText(result.refusal, names.nameOf(userId), names) : null,
    uses: session.uses,
  };
}

/** What `run` left that the game doesn't show, or nothing when it has nothing to say. */
function scriptOf({ home, timing, outcome }: BenchScriptRun, world: SkillBenchWorld, names: Names): SkillBenchScript[] {
  const { error, unkept, dropped } = codeReportOf(outcome, home, world);
  const problems = error ? [i18n.t(($) => $.editor.scriptBox.error, { error })] : dropped;
  if (!unkept.length && !problems.length) return [];
  const owner = 'skill' in home ? home.skill.name : 'item' in home ? home.item.name : 'trait' in home ? home.trait.name : '';
  const label = timing in SCRIPT_TIMING_LABEL ? SCRIPT_TIMING_LABEL[timing as ScriptTiming] : '';
  return [{ title: owner ? i18n.t(($) => $.game.scripts.ownerAndTiming, { owner: names.resolve(owner), timing: label }) : label, unkept, problems }];
}

/** The session after one use of `pick` and the scripts it fires. The same session when the Skill can't be used. */
export async function sessionAfterUse(session: SkillBenchSession, pick: SkillBenchPick, host: BenchScriptHost): Promise<SkillBenchSession> {
  const { play, names, outcome, result } = resolvePick(session, pick);
  if (!result || result.refusal) return session;
  const { use } = result;
  const { world, game } = session;
  const entities = world.entities ?? [];
  const landed = landSkillUse(
    use,
    { instances: game.instances, runtimeItems: [], traits: game.traits, ledger: game.items, modifiers: game.modifiers, now: NOW, bodies: game.bodies },
    {
      items: world.items ?? [], effects: world.effects, traits: gateWorldOf(session), persona: play.persona, entities, resolve: names.resolve,
      bodies: { bodies: world.bodies, slots: world.slots, entities },
    },
  );
  const turn = session.uses.length + 1;
  const { user, targets, hit } = use;
  const scripts = await runBenchScripts(session, {
    use: { user, skillId: use.skill.id, targets, hit }, events: landed.events, from: game.traits,
    game: {
      traits: landed.traits, modifiers: landed.modifiers, items: landed.ledger, instances: landed.instances, bodies: landed.bodies,
      cooldowns: use.cooldown ? withCooldown(game.cooldowns, use.cooldown) : game.cooldowns,
    },
  }, host);
  return {
    ...session,
    game: scripts.game,
    uses: [
      {
        turn, title: titleOf(use, names), hit, ...(outcome === 'roll' && { rolled: { roll: use.roll, chance: skillChance(use.skill) } }),
        changes: changesOf([...landed.changes, ...scripts.events], renewedLines(use, world.effects ?? [], landed, names), names),
        notes: [...[...landed.notes, ...scripts.log].map(names.named), ...landed.bodyLog],
        scripts: scripts.runs.flatMap((run) => scriptOf(run, world, names)),
      },
      ...session.uses,
    ],
  };
}

function titleOf({ skill, user, targets }: SkillUse, names: Names): string {
  const parts = { user: names.nameOf(idOf(user)), skill: names.skillName(skill) };
  const onlyUser = targets.length === 1 && idOf(targets[0]) === idOf(user);
  return onlyUser
    ? i18n.t(($) => $.editor.bench.skills.used, parts)
    : i18n.t(($) => $.editor.bench.skills.usedOn, { ...parts, targets: formatList(targets.map((one) => names.nameOf(idOf(one)))) });
}

/** A line for each applied Effect its holder already had and accepted, which starts nothing new: how long the copy lasts now. */
function renewedLines(
  use: SkillUse, effects: readonly Effect[], landed: Pick<InventorySettleResult, 'changes' | 'modifiers'>, names: Names,
): { holderId: string; line: string }[] {
  const byId = effectsById(effects);
  return use.applications.flatMap(({ holderId, effectId }) => {
    const effect = byId.get(effectId);
    const events = landed.changes.filter((event) => event.holderId === holderId && event.effectName === effect?.name);
    const started = events.some((event) => event.kind === 'started');
    // A dropped dose logs the same event and was never one of the applications. Events carry the name, so match by it.
    const droppedCount = use.dropped.filter((one) => one.holderId === holderId && byId.get(one.effectId)?.name === effect?.name).length;
    const refusedCount = events.filter((event) => event.kind === 'tooWeak').length - droppedCount;
    const allRefused = refusedCount >= use.applications.filter((one) => one.holderId === holderId && one.effectId === effectId).length;
    const held = effect && heldEffectRows(landed.modifiers[holderId] ?? [], byId, NOW).find((row) => row.name === effect.name);
    if (!held || started || allRefused) return [];
    const name = names.resolve(held.name);
    return [{
      holderId,
      line: held.hoursLeft === null
        ? i18n.t(($) => $.editor.bench.skills.renewedOpen, { name })
        : i18n.t(($) => $.editor.bench.skills.renewed, { name, time: durationLabel(held.hoursLeft) }),
    }];
  });
}

/** The landing's events, then `more`, as lines under the entity each is about. Hidden Effects show: the author made them. */
function changesOf(events: readonly EffectEvent[], more: readonly { holderId: string; line: string }[], names: Names): SkillBenchUse['changes'] {
  const lines = new Map<string, string[]>();
  const add = (holderId: string, line: string | null) => {
    if (line !== null) lines.set(holderId, [...lines.get(holderId) ?? [], line]);
  };
  for (const event of events) add(event.holderId, effectEventLine(event, names.resolve));
  for (const { holderId, line } of more) add(holderId, line);
  return [...lines].map(([holderId, own]) => ({ holderId, name: names.nameOf(holderId), lines: own }));
}
