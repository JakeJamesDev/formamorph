/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { describe, expect, it } from 'vitest';
import type { OpeningFoldWorld } from '@/lib/openingState';
import { scriptHomeOf } from '@/lib/scriptBoxHome';
import { runTestCode } from '@/lib/statCodeTestRun';
import type { Entity, GameLocation, Skill, SkillTargetKind } from '@/types';
import type { UnitHome } from './sandboxSnapshot';
import { skillTestUse, type SkillTestPick } from './skillTestUse';

/** The use a Test Code run reads from the picks beside the button. */

const at = (id: string, name: string, place: string): Entity => ({ id, name, description: '', locations: [place], stats: [], traits: [] }) as Entity;
const world = (target: SkillTargetKind) => ({
  entities: [at('wren', 'Wren', 'quay'), at('bram', 'Bram', 'quay'), at('mara', 'Mara', 'mill')],
  skills: [{ id: 'mend', name: 'Mend', description: '', target, rows: [] } satisfies Skill],
  effects: [], stats: [], statGroups: [], traits: [], traitGroups: [], dictionaries: [], placeholders: [],
  locations: [{ id: 'quay', name: 'Quay', description: '', isStarting: true }, { id: 'mill', name: 'Mill', description: '' }] as GameLocation[],
}) satisfies OpeningFoldWorld;
const homeIn = (from: ReturnType<typeof world>) =>
  scriptHomeOf({ kind: 'skill', skillId: 'mend' }, from, []) as Extract<UnitHome, { kind: 'skill' }>;
const useOf = (target: SkillTargetKind, pick: Partial<SkillTestPick> = {}) => {
  const from = world(target);
  const { home, skillUse } = skillTestUse(homeIn(from), { hit: true, ...pick }, from);
  const idOf = (owner: { kind: string; id?: string }) => owner.id ?? owner.kind;
  return { user: 'user' in home && idOf(home.user as { kind: string; id?: string }), targets: skillUse.targets.map(idOf), hit: skillUse.hit };
};

describe('the use Test Code hands a Skill\u2019s script', () => {
  it('starts on the player using it on themself', () => {
    expect(useOf('self')).toEqual({ user: 'you', targets: ['you'], hit: true });
    expect(useOf('one', { userId: 'bram' })).toEqual({ user: 'bram', targets: ['bram'], hit: true });
  });

  it('aims a One Entity Skill at the picked target, and no other kind', () => {
    expect(useOf('one', { targetId: 'mara', hit: false })).toEqual({ user: 'you', targets: ['mara'], hit: false });
    expect(useOf('one', { userId: 'bram', targetId: 'you' }).targets).toEqual(['you']);
    expect(useOf('self', { userId: 'bram', targetId: 'mara' }).targets).toEqual(['bram']);
  });

  it('aims each group kind at the entities it reaches where the story starts', () => {
    expect(useOf('everyone', { userId: 'bram' }).targets.sort()).toEqual(['bram', 'wren', 'you']);
    expect(useOf('allies', { userId: 'bram' }).targets).toEqual(['bram']);
    expect(useOf('enemies').targets).toEqual([]);
  });

  it('reads a removed entity as no pick', () => {
    expect(useOf('one', { userId: 'gone', targetId: 'gone' })).toEqual({ user: 'you', targets: ['you'], hit: true });
  });

  it('names the player\u2019s stats by the path the code reads them at', async () => {
    const vigor = { id: 'v', name: 'Vigor', type: 'number' as const, description: '', min: 0, max: 9, value: 1, regen: 0, descriptors: [] };
    const from = { ...world('self'), entities: [{ ...at('me', 'You', 'quay'), customPersona: true, stats: [vigor] }] };
    expect((await runTestCode('args.targets[0].stats.Vigor.value = 5;', 'used', homeIn(from), from)).writes).toEqual(['owner.stats.Vigor.value = 5']);
    expect((await runTestCode('persona.stats.Vigor.value = 5;', 'after', { kind: 'world' }, from)).writes).toEqual(['persona.stats.Vigor.value = 5']);
  });

  it('runs the script on that use, and on a hit by the player with no picks', async () => {
    const from = world('one');
    const code = 'return owner.name + ">" + args.targets.map((t) => t.name).join() + ":" + args.hit + ":" + args.by === EXPECTED ? 1 : (() => { throw new Error("read"); })();';
    const picked = skillTestUse(homeIn(from), { userId: 'bram', targetId: 'mara', hit: false }, from);
    expect((await runTestCode(code.replace('EXPECTED', '"Bram>Mara:false:story"'), 'used', picked.home, from, { skillUse: picked.skillUse })).error).toBeNull();
    const bare = 'if (args.targets.length !== 1 || !args.hit || args.targets[0] !== persona && args.targets[0].id !== persona.id) throw new Error("read");';
    expect((await runTestCode(bare, 'used', homeIn(from), from)).error).toBeNull();
  });
});
