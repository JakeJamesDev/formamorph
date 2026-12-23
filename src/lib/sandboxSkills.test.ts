import { describe, expect, it } from 'vitest';
import { heldSkillReader } from './sandboxSkills';
import { inPlayOwners } from './ownedTraitsInPlay';
import { seedStatBases, type TraitRuntimeState, type TraitWorld } from './traitRuntime';
import type { SandboxState } from './statCodeTurn';
import type { Entity, PersonaRef, PlayerStat, Skill, SkillCooldowns, Trait } from '@/types';

const skill = (id: string, name: string, over: Partial<Skill> = {}): Skill => ({ id, name, description: '', target: 'self', rows: [], ...over });
const mend = skill('mend', 'Mend', { cost: { statId: 'mana', amount: 5 } });
const nap = skill('nap', 'Nap');
const gifted: Trait = { id: 'gifted', name: 'Gifted', modifiers: [{ id: 'g', kind: 'skill', skillId: 'nap' }] };
const hero: Entity = { id: 'hero', name: 'Hero', skills: ['mend'], traits: [gifted] };
const wren: Entity = { id: 'wren', name: 'Wren', skills: ['mend'] };
const bram: Entity = { id: 'bram', name: 'Bram' };
const persona: PersonaRef = { source: 'world', entityId: 'hero' };
const mana = (value: number) => seedStatBases([{ id: 'mana', name: 'Mana', type: 'number', min: 0, max: 10, value } as PlayerStat]);

function rowsAt(cooldowns: SkillCooldowns | undefined, authored: Skill[] = [mend, nap]) {
  const entities = [hero, wren, bram];
  const world: TraitWorld = { traits: [], groups: [], entities, persona, ...inPlayOwners({ traits: [], traitGroups: [], entities }, persona, []) };
  const traits: TraitRuntimeState = {
    stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, ownedTraits: { hero: { chosen: ['gifted'] } }, entityStats: { hero: mana(8), wren: mana(2) },
  };
  const state: SandboxState = {
    stats: [], enabled: {}, clock: { deltaHours: 0, elapsedHours: 0 }, skills: { authored, cooldowns, now: 10 },
    ownerTraits: { acquired: [], disabledTraitIds: [], appliedValues: {}, ownedTraits: traits.ownedTraits, entities, library: [], world },
  };
  return heldSkillReader(state, traits, world)();
}

describe('heldSkillReader', () => {
  it('lists a holder\'s own and granted Skills, with the full use check', () => {
    const rows = rowsAt({});
    expect(rows['entity:hero']).toEqual([{ name: 'Mend', usable: true, hoursLeft: null }, { name: 'Nap', usable: true, hoursLeft: null }]);
    // Wren's 2 Mana cannot pay for Mend.
    expect(rows['entity:wren']).toEqual([{ name: 'Mend', usable: false, hoursLeft: null }]);
    expect(rows).not.toHaveProperty('entity:bram');
  });

  it('gives the played entity the same rows under `you`', () => {
    const rows = rowsAt({ hero: { mend: 13 } });
    expect(rows.you).toEqual(rows['entity:hero']);
    expect(rows.you[0]).toEqual({ name: 'Mend', usable: false, hoursLeft: 3 });
  });

  it('reads a cooldown that ends now as ready', () => {
    expect(rowsAt({ hero: { nap: 10 } }).you[1]).toEqual({ name: 'Nap', usable: true, hoursLeft: null });
  });

  it('is empty in a world with no Skills', () => {
    expect(rowsAt({}, [])).toEqual({});
  });
});
