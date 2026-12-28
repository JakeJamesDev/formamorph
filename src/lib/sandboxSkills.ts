/** What each holder's `skills` reads in the sandbox: the Skills it holds, granted ones too, with the full use check. Pure. */
import { daypartAt } from './gameClock';
import { atTurnEnd } from './gateWorld';
import { cooldownLeft } from './skillCooldowns';
import { skillPlayOf } from './skillPlay';
import { entityOwner, holderIdOf, usableSkills, YOU, type SkillPlay } from './skillUse';
import type { SlotOwner } from './bodies';
import type { SandboxHeldSkill } from './statCodeExecutor';
import { statCodeName } from './statCodeNames';
import type { SandboxState } from './statCodeTurn';
import { traitForceScope, type TraitRuntimeState, type TraitWorld } from './traitRuntime';

/** `state` as a Skill Use reads it. No one else is present: a held Skill's check needs only its user as a target. */
function playOf(state: SandboxState, skills: NonNullable<SandboxState['skills']>, traits: TraitRuntimeState, world: TraitWorld): SkillPlay {
  const { entities = [], library = [], discovered = [] } = state.ownerTraits;
  const holders = new Map([...entities, ...library, ...discovered].map((entity) => [entity.id, entity]));
  const instances = state.itemInstances ?? [];
  const gateWorld = atTurnEnd(world, { daypart: daypartAt(skills.now, state.clock.calendar) });
  return skillPlayOf({
    skills: skills.authored, persona: world.persona ?? { source: 'none' }, entities: [...holders.values()], present: [],
    entityStats: traits.entityStats ?? {}, cooldowns: skills.cooldowns, now: skills.now, traits, gateWorld,
    grants: {
      traits: traitForceScope(traits, gateWorld), instances, ledger: state.effects?.ledger, items: state.items ?? [], effects: state.effects?.authored ?? [],
    },
  });
}

/** A reader of each holder's rows, by `you` or `entity:<id>`, built on the first call. A holder of none is left out. */
export function heldSkillReader(state: SandboxState, traits: TraitRuntimeState, world: TraitWorld): () => Record<string, SandboxHeldSkill[]> {
  const { skills } = state;
  let rows: Record<string, SandboxHeldSkill[]> | undefined;
  return () => {
    if (rows) return rows;
    if (!skills?.authored.length) return (rows = {});
    const play = playOf(state, skills, traits, world);
    const defs = state.placeholders?.placeholders ?? [];
    const rowsOf = (owner: SlotOwner) => usableSkills(owner, play).map(({ skill, refusal }): SandboxHeldSkill => ({
      name: statCodeName(skill.name, defs), usable: !refusal,
      hoursLeft: cooldownLeft(play.cooldowns, holderIdOf(owner, play), skill.id, play.now) || null,
    }));
    rows = Object.fromEntries([
      // eslint-disable-next-line i18next/no-literal-string -- owner keys
      ['you', rowsOf(YOU)] as const, ...play.entities.map(({ id }) => [`entity:${id}`, rowsOf(entityOwner(id))] as const),
    ].filter(([, own]) => own.length));
    return rows;
  };
}
