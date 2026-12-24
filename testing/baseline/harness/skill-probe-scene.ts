// The scene the Skill probes share: Sedge Landing's dock, the case file's Skills, and the real outcome table over them.
// `--scene NAME` plays skill-scenes/NAME.json instead: a bundled world, with each Skill's text read from that world.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { resolveEntityText, resolvePlaceholders } from '@/lib/placeholders';
import { scoped } from '@/lib/scope';
import { rollSkillOutcomes, type SkillOutcomeTable } from '@/lib/skillOutcomes';
import { entityOwner, resolveSkillUse, YOU, type SkillPlay } from '@/lib/skillUse';
import type { GateInput } from '@/lib/traitGates';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, Entity, PlayerStat, Skill } from '@/types';

export type Outcome = 'hit' | 'miss' | 'refused';
type Refusal = 'cooldown' | 'cost' | 'where';
/** `sure` marks a Skill with no Success Chance, which can never miss. `refusals` are the ones its author made possible. */
export interface SkillSpec { id: string; user: string; name: string; aiDescription: string; target?: Skill['target']; sure?: boolean; refusals?: Refusal[] }
/**
 * `on` is whom a use from the Skills tab was aimed at. `payoff` is what only the Skill gives an attack that could land
 * without it, as a statement the judge marks true or false.
 */
export interface Case { id: string; action: string; skill?: string; aim?: string; on?: string; payoff?: string }
export const BASELINE = path.resolve('testing/baseline');
interface Fixture {
  persona: Entity; history: ChatMessage[]; skills: SkillSpec[]; typed: Case[]; calm: Case[]; free: Case[]; panel: Case[];
  /** What the judge must not take for a Skill. */
  ordinary?: string;
}
/** A scene file: it names its world's location, people and Skills. */
interface SceneFile extends Omit<Fixture, 'persona' | 'skills'> {
  title: string; world: string; location: string; persona: string; present: string[]; skills: { id: string; user: string; skill: string }[];
  /** World placeholders held to one value, by name. A name with a placeholder needs its own. */
  rolls?: Record<string, string>;
  /** The persona's trait picks by name, in place of its defaults. */
  picks?: string[];
  /** The player's stats in percent of max: `ready` for a turn that can pay for its Skills, `spent` for one that can't. */
  stats?: Record<'ready' | 'spent', Record<string, number>>;
}
const sceneAt = process.argv.indexOf('--scene');
const sceneFile = sceneAt < 0 ? null : JSON.parse(readFileSync(path.join(BASELINE, 'skill-scenes', `${process.argv[sceneAt + 1]}.json`), 'utf8')) as SceneFile;
export const world = migrateWorld(JSON.parse(readFileSync(sceneFile ? path.resolve('src/defaultworlds', `${sceneFile.world}.json`) : path.join(BASELINE, 'sedge-landing.json'), 'utf8')));

const named = <T extends { name: string }>(list: readonly T[] | undefined, name: string): T => {
  const found = list?.find((one) => one.name === name);
  if (!found) throw new Error(`The scene's world holds no ${name}.`);
  return found;
};
const placeholders = allPlaceholders(world);
const rolls = { world: Object.fromEntries(Object.entries(sceneFile?.rolls ?? {}).map(([name, value]) => [named(placeholders, name).id, value])) };
/** The cast under the names the scene shows. */
const people = world.entities.map((entity) => ({ ...entity, name: resolvePlaceholders(entity.name, { placeholders, rolls }) }));
const refusalsOf = (skill: Skill): Refusal[] => [
  ...(skill.cooldown ? ['cooldown' as const] : []), ...(skill.cost ? ['cost' as const] : []), ...(skill.where || skill.requires?.length ? ['where' as const] : []),
];
function fixtureOf(file: SceneFile): Fixture {
  const skills = file.skills.map(({ id, user, skill: name }): SkillSpec => {
    const skill = named(world.skills, name);
    return { id, user: named(people, user).id, name, aiDescription: skill.aiDescription ?? '', target: skill.target, sure: skill.successChance === undefined, refusals: refusalsOf(skill) };
  });
  return { ...file, persona: named(people, file.persona), skills };
}
export const fixture = sceneFile ? fixtureOf(sceneFile) : JSON.parse(readFileSync(path.join(BASELINE, 'skill-outcome-cases.json'), 'utf8')) as Fixture;
export const sceneTitle = sceneFile?.title ?? 'Sedge Landing, skill-outcome-cases.json';
export const location = world.locations.find((candidate) => (sceneFile ? candidate.name === sceneFile.location : candidate.id === 'loc-sedge'));
if (!location) throw new Error('The scene\'s world is missing its location.');

export const PRESENT = sceneFile ? sceneFile.present.map((name) => named(people, name).id) : ['ent-bram', 'ent-odette'];
/** Sedge Landing under the case file's own persona. */
function sedgeScene(): ChipScene {
  const base = authoredChipScene(world, {
    location,
    activeTraitIds: world.traits.filter((trait) => trait.isDefault).map((trait) => trait.id),
    resolve: (text: string) => text,
    resolveEntity: (entity: Entity, text: string) => resolveEntityText(entity, text, { placeholders: [], rolls: {} }),
  });
  return { ...base, persona: { entity: fixture.persona, source: 'custom' as const }, playerName: fixture.persona.name, inSceneIds: PRESENT };
}
/** A bundled world as a new game opens it, mid-story: only the scene's people are here, and all of them are met. */
function bundledScene(): ChipScene {
  const { persona } = fixture;
  const picks = sceneFile?.picks?.map((name) => named(persona.traits, name).id);
  const base = authoredChipScene(world, { location, rolls, ...(picks && { ownedPicks: { [persona.id]: picks } }), ...(!persona.customPersona && { persona: { ref: { source: 'world' as const, entityId: persona.id } } }) });
  return { ...base, playerName: persona.name, presentIds: PRESENT, inSceneIds: PRESENT, strangerLabels: {} };
}
/** `base` with the player's stats at the percents a scene file gives for `state`. */
const withStats = (base: ChipScene, state: 'ready' | 'spent'): ChipScene => {
  const percents = sceneFile?.stats?.[state];
  if (!percents) return base;
  const at = (stat: PlayerStat) => (stat.name in percents ? { ...stat, value: Math.round((stat.max * percents[stat.name]) / 100) } : stat);
  return { ...base, playedStats: base.playedStats?.map((part) => ({ ...part, stats: part.stats.map(at) })) };
};
const opened = sceneFile ? bundledScene() : sedgeScene();
export const scene = withStats(opened, 'ready');
export const ctx = chipValues(scene);
/** The context of a turn whose Skill can't be paid for. */
export const spentCtx = sceneFile?.stats ? chipValues(withStats(opened, 'spent')) : ctx;
export const nameOf = (id: string) => (id === fixture.persona.id ? 'the player character' : scene.entities.find((e) => e.id === id)!.name);
export const specOf = (id: string) => fixture.skills.find((s) => s.id === id)!;

/** The real outcome table over the fixture's Skills, each shaped by `shape`. `landed` is a use the player already made. */
export function tableOf(specs: SkillSpec[], shape: (spec: SkillSpec) => { skill?: Partial<Skill>; cooling?: boolean }, turn: number, present = PRESENT, landed?: { skill: string; on: string }): SkillOutcomeTable {
  const shaped = specs.map((spec) => ({ spec, ...shape(spec) }));
  const skills = shaped.map(({ spec, skill }): Skill => ({
    id: spec.id, name: spec.name, description: '', aiDescription: spec.aiDescription, target: spec.target ?? 'one', rows: [], ...skill,
  }));
  const holders = [fixture.persona.id, ...present];
  const play: SkillPlay = {
    skills, persona: { source: 'world', entityId: fixture.persona.id }, present, entityStats: {}, now: 10,
    entities: holders.map((id) => ({ id, skills: specs.filter((spec) => spec.user === id).map((spec) => spec.id) })),
    cooldowns: Object.fromEntries(holders.map((id) => [id, Object.fromEntries(shaped.filter((s) => s.cooling && s.spec.user === id).map((s) => [s.spec.id, 20]))])),
    // Gates stay empty: no Skill here has a Condition.
    gates: { global: { traits: [], groups: [] }, owners: [], active: scoped([]), stats: scoped({}, {}), entities: [], persona: { source: 'none' } } as GateInput,
    grants: { traits: scoped([]), instances: [], ledger: undefined, items: [], effects: [] },
  };
  const roll = { seed: 'probe', turn };
  if (!landed) return rollSkillOutcomes(play, roll, scene);
  const result = resolveSkillUse({ user: YOU, skill: skills.find(({ id }) => id === landed.skill)!, chosen: [entityOwner(landed.on)] }, play, roll);
  if (!result.use) throw new Error(`${landed.skill} can't land: ${result.refusal?.reason}`);
  return rollSkillOutcomes(play, roll, scene, [{ skillId: landed.skill, use: result.use, hidden: false }]);
}

/** The refusals: not ready, cannot pay, not possible now. A Skill plays its own in rotation, or all of them. */
const REFUSALS = { cooldown: { cooling: true }, cost: { skill: { cost: { statId: 'spirit', amount: 1 } } }, where: { skill: { where: 'combat' as const } } };
const refusalAt = ({ refusals = ['cooldown', 'cost', 'where'] }: SkillSpec, run: number) => refusals[run % refusals.length];
/** Whether this turn refuses its Skill for its cost, in a scene that shows the player's stats spent. */
export const isSpent = (skillId: string | undefined, outcome: Outcome | undefined, run: number) =>
  !!sceneFile?.stats && !!skillId && outcome === 'refused' && specOf(skillId).user === fixture.persona.id && refusalAt(specOf(skillId), run) === 'cost';
/** Whether `spec` can end in `outcome` in play. */
export const canEnd = (spec: SkillSpec, outcome: Outcome) => (outcome === 'miss' ? !spec.sure : outcome === 'hit' || spec.refusals?.length !== 0);
export const EVEN = { skill: { successChance: 50 } };
/** An even roll, or none for a Skill that can never miss. */
const evenOf = (spec: SkillSpec) => (spec.sure ? {} : EVEN);
export const forced = (skillId: string, outcome: Outcome, run: number) => tableOf(fixture.skills, (spec) => {
  if (spec.id !== skillId) return isSpent(skillId, outcome, run) && spec.user === fixture.persona.id && spec.refusals?.includes('cost') ? REFUSALS.cost : evenOf(spec);
  return outcome === 'refused' ? REFUSALS[refusalAt(spec, run)] : { skill: { successChance: outcome === 'hit' ? 100 : 0 } };
}, run);

/** The table after the player used `c`'s Skill from the Skills tab: it landed, or it was refused and landed nothing. */
export const usedTable = (c: Case, outcome: Outcome, run: number): SkillOutcomeTable => (outcome === 'refused'
  ? forced(c.skill!, outcome, run)
  : tableOf(fixture.skills, (spec) => (spec.id === c.skill ? { skill: { successChance: outcome === 'hit' ? 100 : 0 } } : evenOf(spec)), run, PRESENT, { skill: c.skill!, on: c.on! }));

/** The table a free or calm turn of the outcomes probe was played with. */
export const evenTable = (set: 'typed' | 'calm' | 'free', c: Case, run: number): SkillOutcomeTable =>
  tableOf(fixture.skills, evenOf, run * fixture[set].length + fixture[set].indexOf(c));
