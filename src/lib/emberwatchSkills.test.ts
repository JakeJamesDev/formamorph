/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { describe, expect, it } from 'vitest';
import { bundledWorldText } from '@/test/bundledWorldFiles';
import type { ModifierCopy, World } from '@/types';
import { silentPrompts } from './scriptPrompts';
import { playStatWorld } from './statLinks';
import { buildLens, lensInPlayWorld } from './testBench/lens';
import { buildSkillBench, sessionAfterUse, startSkillBench, type SkillBenchPick, type SkillBenchSession, type SkillBenchWorld } from './testBench/skillBench';
import { migrateWorld } from './version';

/** Emberwatch's Skills, used through the Bench's own play engine. */

const world: World = migrateWorld(JSON.parse(bundledWorldText('emberwatch')));
const idOf = (name: string) => world.entities.find((entity) => entity.name === name)!.id;
const skillId = (name: string) => world.skills!.find((skill) => skill.name === name)!.id;
const locationId = (name: string) => world.locations.find((location) => location.name === name)!.id;

/** A fresh game played as `persona`, or as the Custom Persona, with everyone at hand whatever the hour. */
function play(persona: string | null, traits?: string[]): SkillBenchSession {
  const from = world as unknown as SkillBenchWorld; // The world file is wider than the slice the Bench reads.
  const lens = buildLens(from, {
    personaId: persona && idOf(persona), locationId: locationId('Emberwatch Keep'),
    ...(traits && { traitIds: traits.map((name) => world.traits.find((trait) => trait.name === name)!.id) }),
  });
  const session = startSkillBench(lensInPlayWorld(from, lens), lens, 'seed');
  return { ...session, present: world.entities.map((entity) => entity.id) };
}
const held = (session: SkillBenchSession, userId?: string) => buildSkillBench(session, { userId }).skills.map((skill) => skill.name).sort();
const use = (session: SkillBenchSession, name: string, pick: SkillBenchPick = {}) =>
  sessionAfterUse(session, { skillId: skillId(name), outcome: 'hit', ...pick }, { prompts: silentPrompts, stopped: () => false });
const healthOf = (session: SkillBenchSession, name: string) => {
  const { value, min, max, regen } = session.game.traits.entityStats![idOf(name)].find((stat) => stat.id === 'health')!;
  return { value, min, max, regen };
};
const statOf = (session: SkillBenchSession, name: string, statId: string) => session.game.traits.entityStats![idOf(name)].find((stat) => stat.id === statId)!;
const withStat = (session: SkillBenchSession, name: string, statId: string, value: number): SkillBenchSession => {
  const { traits } = session.game;
  const own = traits.entityStats![idOf(name)].map((stat) => (stat.id === statId ? { ...stat, value } : stat));
  return { ...session, game: { ...session.game, traits: { ...traits, entityStats: { ...traits.entityStats, [idOf(name)]: own } } } };
};
const withHealth = (session: SkillBenchSession, name: string, value: number) => withStat(session, name, 'health', value);
const effectsOn = (session: SkillBenchSession, name: string) => (session.game.modifiers[idOf(name)] ?? []).flatMap(({ origin, endsAt }: ModifierCopy) =>
  (origin.kind === 'effect' ? [[world.effects!.find((effect) => effect.id === origin.effectId)!.name, endsAt]] : []));

describe('who holds which Emberwatch Skill', () => {
  it.each([
    ['Albus', ['Blessed Light', 'Lay on Hands', 'Smite', 'Stubborn Heart']],
    ['Sylvie Thornwhistle', ['Nimble Fingers', 'Sneak Attack']],
    [null, ['Arcane Ward', 'Firebolt']],
  ])('gives %s the Skills of the starting race and class', (persona, skills) => {
    expect(held(play(persona))).toEqual(skills);
  });

  it("gives the captain's circle and the dead their own", () => {
    const session = play('Albus');
    expect(held(session, idOf('Mother Hesk'))).toEqual(['Blessed Light', 'Mend Wounds', 'Turn Undead']);
    expect(held(session, idOf('Corvin Vale'))).toEqual(['Arcane Ward', 'Firebolt', 'Stubborn Heart']);
    expect(held(session, idOf('The Barrow Wight'))).toEqual(['Grave Touch']);
    expect(held(session, idOf('Barrow Dead'))).toEqual(['Grave Touch']);
    expect(held(session, idOf('Bram Oakes'))).toEqual([]);
  });

  it('leaves no Skill without a holder', () => {
    const rows = [...world.traits, ...world.entities.flatMap((entity) => entity.traits ?? [])].flatMap((trait) => trait.modifiers);
    const given = new Set([...rows.flatMap((row) => (row.kind === 'skill' ? [row.skillId] : [])), ...world.entities.flatMap((entity) => entity.skills ?? [])]);
    expect(world.skills!.filter((skill) => !given.has(skill.id)).map((skill) => skill.name)).toEqual([]);
  });
});

it('gives everyone but the Cold Lights one Health, so a Skill can land on anyone', () => {
  const { entities } = playStatWorld({ stats: world.stats, statGroups: world.statGroups ?? [], entities: world.entities });
  const counts = Object.fromEntries(entities.map((entity) => [entity.name, (entity.stats ?? []).filter((stat) => stat.id === 'health').length]));
  expect(Object.keys(counts).filter((name) => counts[name] !== 1)).toEqual(['Cold Lights']);
});

describe('Emberwatch Skills that grow with a stat', () => {
  // Low is the Skill's cost, the least it can be used with. Full is the max with starting gear: Albus is a Paladin, Hesk a Cleric, Corvin a Wizard.
  it.each([
    ['Smite', 'Albus', 'faith', 50, [[15, -18], [50, -25], [160, -47]]],
    ['Lay on Hands', 'Albus', 'faith', 50, [[20, 24], [50, 30], [160, 52]]],
    ['Mend Wounds', 'Mother Hesk', 'faith', 70, [[10, 17], [50, 25], [70, 29], [150, 45]]],
    ['Firebolt', 'Corvin Vale', 'mana', 50, [[10, -12], [50, -20], [140, -38]]],
  ] as const)('scales %s with %s', async (skill, user, statId, starting, amounts) => {
    // Health 70 on the Wight's 150 leaves room for the largest heal and the largest wound, so neither is cut off.
    const base = withHealth(play('Albus'), 'The Barrow Wight', 70);
    const { value, max } = statOf(base, user, statId);
    expect([value, max]).toEqual([starting, amounts.at(-1)![0]]);
    for (const [at, change] of amounts) {
      const after = await use(withStat(base, user, statId, at), skill, { userId: idOf(user), targetId: idOf('The Barrow Wight') });
      expect([at, healthOf(after, 'The Barrow Wight').value - 70]).toEqual([at, change]);
    }
  });
});

describe('Emberwatch Skills in play', () => {
  it('spends Faith on a Smite that wounds the barrow dead', async () => {
    const before = play('Albus');
    const after = await use(before, 'Smite', { targetId: idOf('Barrow Dead') });
    expect([healthOf(before, 'Barrow Dead').value, healthOf(after, 'Barrow Dead').value]).toEqual([60, 35]);
    expect(after.uses[0].changes.map((change) => change.lines)).toContainEqual(['Smite: Faith -15']);
    expect(after.uses[0].notes).toEqual([]);
  });

  it('never takes the Barrow Wight below its floor of 1', async () => {
    const after = await use(withHealth(play('Albus'), 'The Barrow Wight', 10), 'Smite', { targetId: idOf('The Barrow Wight') });
    expect(healthOf(after, 'The Barrow Wight').value).toBe(1);
  });

  it('offers Stubborn Heart only below 40 percent Health, and once a day', async () => {
    const pick = { skillId: skillId('Stubborn Heart') };
    const at = (percent: number) => withHealth(play('Albus'), 'Albus', healthOf(play('Albus'), 'Albus').max * percent / 100);
    expect(buildSkillBench(at(40), pick).refusal).not.toBeNull();
    const hurt = at(39);
    expect(buildSkillBench(hurt, pick).refusal).toBeNull();
    const after = await use(hurt, 'Stubborn Heart');
    expect(healthOf(after, 'Albus').value).toBe(healthOf(hurt, 'Albus').value + 30);
    expect(buildSkillBench(withHealth(after, 'Albus', 5), pick).refusal).toContain('cooldown');
  });

  it('lets a Human Paladin see in the dark while Blessed Light lasts', async () => {
    const before = play('Albus');
    const darkvision = world.traits.find((trait) => trait.name === 'Darkvision')!.id;
    const has = (session: SkillBenchSession) => JSON.stringify(session.game.traits.ownedTraits?.[idOf('Albus')] ?? {}).includes(darkvision);
    const after = await use(before, 'Blessed Light');
    expect([has(before), has(after)]).toEqual([false, true]);
    expect(effectsOn(after, 'Albus')).toEqual([['Blessed Light', 1]]);
  });

  it('raises an Arcane Ward of 20 Health for one hour', async () => {
    const before = play('Albus');
    const corvin = { userId: idOf('Corvin Vale') };
    const after = await use(before, 'Arcane Ward', corvin);
    expect(healthOf(after, 'Corvin Vale').max - healthOf(before, 'Corvin Vale').max).toBe(20);
    expect(effectsOn(after, 'Corvin Vale')).toEqual([['Arcane Ward', 1]]);
  });

  it("leaves a day of Grave Chill after the Wight's touch, and Turned on the dead after Turn Undead", async () => {
    const before = play('Albus');
    const touched = await use(before, 'Grave Touch', { userId: idOf('The Barrow Wight'), targetId: 'you' });
    expect(healthOf(before, 'Albus').value - healthOf(touched, 'Albus').value).toBe(15);
    expect(healthOf(touched, 'Albus').regen).toBe(healthOf(before, 'Albus').regen! - 3);
    expect(effectsOn(touched, 'Albus')).toEqual([['Grave Chill', 24]]);
    const turned = await use(before, 'Turn Undead', { userId: idOf('Mother Hesk'), targetId: idOf('Barrow Dead') });
    expect(healthOf(turned, 'Barrow Dead').value).toBe(45);
    expect(effectsOn(turned, 'Barrow Dead')).toEqual([['Turned', 1]]);
  });

  it('refuses a Skill its user has no Faith left for', async () => {
    let session = play('Albus');
    for (let turn = 0; turn < 4; turn += 1) session = await use(session, 'Smite', { targetId: idOf('Barrow Dead') });
    expect(session.uses).toHaveLength(3);
    expect(buildSkillBench(session, { skillId: skillId('Smite') }).refusal).toContain('Faith');
  });
});
