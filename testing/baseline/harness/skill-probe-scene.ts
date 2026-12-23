// The scene the Skill probes share: Sedge Landing's dock, the case file's Skills, and the real outcome table over them.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { resolveEntityText } from '@/lib/placeholders';
import { scoped } from '@/lib/scope';
import { rollSkillOutcomes, type SkillOutcomeTable } from '@/lib/skillOutcomes';
import { entityOwner, resolveSkillUse, YOU, type SkillPlay } from '@/lib/skillUse';
import type { GateInput } from '@/lib/traitGates';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, Entity, Skill } from '@/types';

export type Outcome = 'hit' | 'miss' | 'refused';
export interface SkillSpec { id: string; user: string; name: string; aiDescription: string; target?: Skill['target'] }
/** `on` is whom a use from the Skills tab was aimed at. */
export interface Case { id: string; action: string; skill?: string; aim?: string; on?: string }
export const BASELINE = path.resolve('testing/baseline');
export const fixture = JSON.parse(readFileSync(path.join(BASELINE, 'skill-outcome-cases.json'), 'utf8')) as {
  persona: Entity; history: ChatMessage[]; skills: SkillSpec[]; typed: Case[]; calm: Case[]; free: Case[]; panel: Case[];
};
export const world = migrateWorld(JSON.parse(readFileSync(path.join(BASELINE, 'sedge-landing.json'), 'utf8')));
export const location = world.locations.find((candidate) => candidate.id === 'loc-sedge');
if (!location) throw new Error('Sedge Landing fixture is missing loc-sedge.');

export const PRESENT = ['ent-bram', 'ent-odette'];
const baseScene = authoredChipScene(world, {
  location,
  activeTraitIds: world.traits.filter((trait) => trait.isDefault).map((trait) => trait.id),
  resolve: (text: string) => text,
  resolveEntity: (entity: Entity, text: string) => resolveEntityText(entity, text, { placeholders: [], rolls: {} }),
});
export const scene = { ...baseScene, persona: { entity: fixture.persona, source: 'custom' as const }, playerName: fixture.persona.name, inSceneIds: PRESENT };
export const ctx = chipValues(scene);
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

/** The refusals in rotation: not ready, cannot pay, not possible now. */
const REFUSALS = [{ cooling: true }, { skill: { cost: { statId: 'spirit', amount: 1 } } }, { skill: { where: 'combat' as const } }];
export const EVEN = { skill: { successChance: 50 } };
export const forced = (skillId: string, outcome: Outcome, run: number) => tableOf(fixture.skills, (spec) => {
  if (spec.id !== skillId) return EVEN;
  return outcome === 'refused' ? REFUSALS[run % REFUSALS.length] : { skill: { successChance: outcome === 'hit' ? 100 : 0 } };
}, run);

/** The table after the player used `c`'s Skill from the Skills tab: it landed, or it was refused and landed nothing. */
export const usedTable = (c: Case, outcome: Outcome, run: number): SkillOutcomeTable => (outcome === 'refused'
  ? forced(c.skill!, outcome, run)
  : tableOf(fixture.skills, (spec) => (spec.id === c.skill ? { skill: { successChance: outcome === 'hit' ? 100 : 0 } } : EVEN), run, PRESENT, { skill: c.skill!, on: c.on! }));

/** The table a free or calm turn of the outcomes probe was played with. */
export const evenTable = (set: 'typed' | 'calm' | 'free', c: Case, run: number): SkillOutcomeTable =>
  tableOf(fixture.skills, () => EVEN, run * fixture[set].length + fixture[set].indexOf(c));
