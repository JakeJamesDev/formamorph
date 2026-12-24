/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { describe, expect, it } from 'vitest';
import raw from '@/defaultworlds/drone.json?raw';
import { bundledWorldHarness, valueOf, withValues } from '@/test/bundledWorldHarness';
import type { ModifierCopy, PlayerStat } from '@/types';
import { silentPrompts } from './scriptPrompts';
import { executeStatCode } from './statCodeExecutor';
import { runStatCodeTurn } from './statCodeTurn';
import { playStatWorld } from './statLinks';
import { buildLens, lensInPlayWorld } from './testBench/lens';
import { buildSkillBench, sessionAfterUse, startSkillBench, type SkillBenchPick, type SkillBenchSession, type SkillBenchWorld } from './testBench/skillBench';

/** The drone world's Skills, used through the Bench's own play engine. */

const { world, persona: drone, build, personaStats, turn, personaStatsOut } = bundledWorldHarness(raw);
const idOf = (name: string) => world.entities.find((entity) => entity.name === name)!.id;
const skillNamed = (name: string) => world.skills!.find((skill) => skill.name === name)!;
const FIGHTERS = ['Tiamat', 'Blight Drake', 'Blightspawn', 'Glassback Burrower', 'Vault Warden', 'Herald Skarn', 'Mossback Sentinel', 'Ser Halden'];

/** A fresh game played as the drone with `traits`, with everyone at hand wherever they are. */
function play(...traits: string[]): SkillBenchSession {
  // The lens starts from the default picks, so the build becomes the default.
  const started = { ...drone, traits: drone.traits!.map((trait) => ({ ...trait, isDefault: traits.includes(trait.name) })) };
  const from = { ...world, entities: world.entities.map((entity) => (entity.id === drone.id ? started : entity)) } as unknown as SkillBenchWorld;
  const lens = buildLens(from, { personaId: null, locationId: null });
  const session = startSkillBench(lensInPlayWorld(from, lens), lens, 'seed');
  return { ...session, present: world.entities.map((entity) => entity.id) };
}
const held = (session: SkillBenchSession, userId?: string) => buildSkillBench(session, { userId }).skills.map((skill) => skill.name).sort();
const use = (session: SkillBenchSession, name: string, pick: SkillBenchPick = {}) =>
  sessionAfterUse(session, { skillId: skillNamed(name).id, outcome: 'hit', ...pick }, { prompts: silentPrompts, stopped: () => false });
const statsOf = (session: SkillBenchSession, id: string) => session.game.traits.entityStats![id];
const withStats = (session: SkillBenchSession, id: string, values: Record<string, number>): SkillBenchSession => {
  const { traits } = session.game;
  return { ...session, game: { ...session.game, traits: { ...traits, entityStats: { ...traits.entityStats, [id]: withValues(statsOf(session, id), values) } } } };
};
const lost = (before: SkillBenchSession, after: SkillBenchSession, name: string) =>
  valueOf(statsOf(before, idOf(name)), 'Health')! - valueOf(statsOf(after, idOf(name)), 'Health')!;
const effectsOn = (session: SkillBenchSession, id: string) => (session.game.modifiers[id] ?? []).flatMap(({ origin, endsAt }: ModifierCopy) =>
  (origin.kind === 'effect' ? [[world.effects!.find((effect) => effect.id === origin.effectId)!.name, endsAt]] : []));

describe('who holds which Skill', () => {
  it.each([
    [['Assault Frame'], ['Barrage']],
    [['Assault Frame', 'Ram Plate'], ['Barrage', 'Ram']],
    [['Assault Frame', 'Overcharged Rounds', 'Rapid-Fire Actuators'], ['Barrage']],
    [['Scout Frame', 'Evasion Thrusters', 'Recon Optics'], ['Strobe', 'Thruster Dodge', 'Weak Point Scan']],
    [['Siege Frame', 'Siege Cannon', 'Repair Nanites'], ['Brace', 'Nanite Swarm', 'Siege Shell']],
    [['Siege Frame', 'Bulwark Plating'], ['Brace']],
  ])('gives the build %j its own Skills beside the two every drone has', (traits, skills) => {
    expect(held(play(...traits))).toEqual(['Cannon Shot', 'Overdrive Burst', ...skills].sort());
  });

  it.each([
    ['Blight Drake', 'Corrosive Breath'], ['Glassback Burrower', 'Burrow Strike'], ['Blightspawn', 'Pack Rush'], ['Vault Warden', 'Blade Sweep'],
    ['Herald Skarn', 'Black Iron Blow'], ['Tiamat', 'Silver Breath'], ['Sabi', 'Field Repair'], ['Ser Halden', 'Shield Blow'],
  ])('gives %s %s', (name, skill) => {
    expect(held(play('Assault Frame'), idOf(name))).toEqual([skill]);
  });

  it('leaves no Skill without a holder', () => {
    const given = new Set([...drone.traits!.flatMap((trait) => trait.modifiers.flatMap((row) => (row.kind === 'skill' ? [row.skillId] : []))),
      ...world.entities.flatMap((entity) => entity.skills ?? [])]);
    expect(world.skills!.filter((skill) => !given.has(skill.id)).map((skill) => skill.name)).toEqual([]);
  });

  it('gives Health to the drone and the fighters, and to no one else', () => {
    const { entities } = playStatWorld({ stats: world.stats, statGroups: world.statGroups ?? [], entities: world.entities });
    const withHealth = entities.filter((entity) => entity.stats?.some((stat) => stat.id === 'health')).map((entity) => entity.name);
    expect(withHealth.sort()).toEqual([drone.name, ...FIGHTERS].sort());
  });
});

describe('the drone\u2019s Skills in play', () => {
  const WEAK = { Firepower: 40 };

  it('spends Power on a Cannon Shot that wounds its target and charges the drone', async () => {
    const before = withStats(play('Assault Frame'), drone.id, WEAK);
    const after = await use(before, 'Cannon Shot', { targetId: idOf('Vault Warden') });
    expect(lost(before, after, 'Vault Warden')).toBe(20);
    const power = valueOf(statsOf(before, drone.id), 'Power')!;
    expect([valueOf(statsOf(after, drone.id), 'Power'), valueOf(statsOf(after, drone.id), 'Charge')]).toEqual([power - 10, 10]);
  });

  it('charges nothing on a miss, and still spends the Power', async () => {
    const before = play('Assault Frame');
    const after = await use(before, 'Cannon Shot', { targetId: idOf('Vault Warden'), outcome: 'miss' });
    expect(lost(before, after, 'Vault Warden')).toBe(0);
    expect([valueOf(statsOf(after, drone.id), 'Power'), valueOf(statsOf(after, drone.id), 'Charge')]).toEqual([80, 0]);
  });

  it('fires Overdrive only at full Charge, and empties the meter', async () => {
    const pick = { skillId: skillNamed('Overdrive Burst').id, targetId: idOf('Tiamat') };
    expect(buildSkillBench(withStats(play('Assault Frame'), drone.id, { Charge: 99 }), pick).refusal).toContain('Charge');
    const full = withStats(play('Assault Frame'), drone.id, { Charge: 100 });
    expect(buildSkillBench(full, pick).refusal).toBeNull();
    const after = await use(full, 'Overdrive Burst', pick);
    expect([lost(full, after, 'Tiamat'), valueOf(statsOf(after, drone.id), 'Charge')]).toEqual([60, 0]);
  });

  it('braces for 30 more max Health for an hour', async () => {
    const before = play('Siege Frame');
    const after = await use(before, 'Brace');
    const max = (session: SkillBenchSession) => statsOf(session, drone.id).find((stat) => stat.id === 'health')!.max;
    expect(max(after) - max(before)).toBe(30);
    expect(effectsOn(after, drone.id)).toEqual([['Braced', 1]]);
  });

  it('dazzles a townsperson who has no Health', async () => {
    const after = await use(play('Scout Frame'), 'Strobe', { targetId: idOf('Sabi') });
    expect(effectsOn(after, idOf('Sabi'))).toEqual([['Dazzled', 1]]);
    expect(after.uses[0].notes).toEqual([]);
  });

  it('is corroded by the drake\u2019s breath for six hours, and repaired by Sabi', async () => {
    const before = play('Assault Frame');
    const breathed = await use(before, 'Corrosive Breath', { userId: idOf('Blight Drake'), targetId: 'you' });
    const health = (session: SkillBenchSession) => statsOf(session, drone.id).find((stat) => stat.id === 'health')!;
    expect([health(breathed).value, health(breathed).regen]).toEqual([75, health(before).regen! - 5]);
    expect(effectsOn(breathed, drone.id)).toEqual([['Corroded', 6]]);
    const repaired = await use(breathed, 'Field Repair', { userId: idOf('Sabi'), targetId: 'you' });
    expect(health(repaired).value).toBe(100);
  });
});

/** The drone's stats after one After the AI run, so Mobility and Firepower read as the player sees them. */
const settled = async (picks: string[], stats: PlayerStat[]) => [...personaStatsOut(await runStatCodeTurn(turn(build(...picks), { stats })))];

/** The stats a build shows at a share of max Power, worked out once for both causes. */
const shown = new Map<string, Promise<PlayerStat[]>>();
const seenAt = (picks: string[], share: number) => {
  const key = `${picks.join()}@${share}`;
  if (!shown.has(key)) shown.set(key, settled(picks, personaStats(build(...picks)).map((stat) => (stat.name === 'Power' ? { ...stat, value: Math.round(stat.max * share) } : stat))));
  return shown.get(key)!;
};

/** One hit or miss with `name` at a share of max Power: the Firepower the player saw, and the extra Health it took. */
async function shot(name: string, picks: string[], share: number, { by = 'story', hit = true, targetHealth = true }: { by?: 'story' | 'player'; hit?: boolean; targetHealth?: boolean } = {}) {
  const skill = skillNamed(name);
  const seen = await seenAt(picks, share);
  const paid = withValues(seen, { Power: valueOf(seen, 'Power')! - skill.cost!.amount });
  // The story's shot lands before the Firepower script runs, and a Skills-tab shot after it ran last turn.
  const stats = by === 'story' ? await settled(picks, paid) : paid;
  const owner = { id: drone.id, name: 'Drone', traits: [], stats: { stats } };
  const health: PlayerStat = { ...seen.find((stat) => stat.id === 'health')!, value: 60 };
  const target = { id: 'warden', name: 'Warden', traits: [], ...(targetHealth && { stats: { stats: [health] } }) };
  const res = await executeStatCode(skill.scripts![0].code, [], null, {
    entities: [owner, target], persona: owner, owner, ownerIsPlayer: true, skills: [skill],
    skillUse: { skillId: skill.id, args: { by, hit, targets: [{ kind: 'entity', id: target.id }] } },
  });
  expect(res.error).toBeNull();
  expect(res.unknownStatWrites ?? []).toEqual([]);
  const written = (res.ownerStatWrites ?? []).find((row) => row.ownerId === target.id)?.writes[0];
  return { firepower: valueOf(seen, 'Firepower')!, extra: written ? 60 - Number(written.value) : 0, writes: res.ownerStatWrites ?? [] };
}

describe('the cannon Skills\u2019 Firepower bonus', () => {
  const BUILDS = ([
    ['Cannon Shot', ['Assault Frame']], ['Cannon Shot', ['Assault Frame', 'Overcharged Rounds']], ['Cannon Shot', ['Scout Frame', 'Recon Optics']],
    ['Barrage', ['Assault Frame']], ['Siege Shell', ['Siege Frame', 'Siege Cannon']],
  ] as [string, string[]][]).flatMap(([name, picks]) => (['story', 'player'] as const).map((by) => [name, picks, by] as const));

  it.each(BUILDS)('gives %s on %j, used by the %s, 10 more at the Firepower the player saw', async (name, picks, by) => {
    const seen = new Set<boolean>();
    for (const share of [1, 0.95, 0.9, 0.8, 0.7, 0.5]) {
      const { firepower, extra } = await shot(name, picks, share, { by });
      expect(extra, `at ${firepower}`).toBe(firepower >= 80 ? 10 : 0);
      seen.add(firepower >= 80);
    }
    expect(seen.size, 'both sides of 80').toBe(2);
  });

  it('gives nothing on a miss, or on someone with no Health', async () => {
    expect((await shot('Cannon Shot', ['Assault Frame'], 1, { hit: false })).writes).toEqual([]);
    expect((await shot('Cannon Shot', ['Assault Frame'], 1, { targetHealth: false })).writes).toEqual([]);
  });

  it('holds each script\u2019s shot cost to its Skill\u2019s cost', () => {
    const scripted = world.skills!.filter((skill) => skill.scripts?.length);
    expect(scripted.map((skill) => skill.name)).toEqual(['Cannon Shot', 'Barrage', 'Siege Shell']);
    for (const skill of scripted) expect(skill.scripts![0].code).toContain(`const shotCost = ${skill.cost!.amount};`);
  });

  it('adds up with the Skill\u2019s own damage in play', async () => {
    const before = play('Assault Frame');
    const after = await use(before, 'Cannon Shot', { targetId: idOf('Vault Warden') });
    expect(lost(before, after, 'Vault Warden')).toBe(30);
  });
});
