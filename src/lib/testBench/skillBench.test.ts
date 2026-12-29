import { describe, expect, it } from 'vitest';
import type { Effect, Entity, Skill, SkillRow, Stat, Trait } from '@/types';
import { blankItem } from '@/lib/items';
import { inPlayWorldAt } from '@/test/setupWorld';
import { oneRoutine } from '@/test/routines';
import { buildLens } from './lens';
import { silentPrompts } from '@/lib/scriptPrompts';
import type { BenchScriptHost } from './skillBenchScripts';
import { buildSkillBench, sessionAfterUse, startSkillBench, type SkillBenchPick, type SkillBenchWorld } from './skillBench';

const stat = (id: string, name: string, value: number, over: Partial<Stat> = {}): Stat =>
  ({ id, name, type: 'number', description: '', value, min: 0, max: 10, regen: 0, descriptors: [], ...over }) as Stat;
const row = (over: object): SkillRow => ({ id: 'r', ...over }) as SkillRow;
const vigor = (amount: number, over: object = {}) => row({ kind: 'stat', statId: 'vigor', facet: 'value', amount, ...over });
const skill = (id: string, name: string, over: Partial<Skill> = {}): Skill => ({ id, name, description: '', target: 'self', rows: [], ...over });
const at = (id: string, name: string, place: string, over: Partial<Entity> = {}): Entity =>
  ({ id, name, kind: 'unique', routines: oneRoutine([{ id: `${id}-s`, place, weight: 1, schedule: [] }]), ...over }) as Entity;

const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const courage: Effect = { id: 'courage', name: 'Courage', description: '', duration: { kind: 'instant' }, modifiers: [{ id: 'm', kind: 'trait', traitId: 'brave' }] };
const poison: Effect = { id: 'poison', name: 'Poison', description: '', duration: { kind: 'time', hours: 3 }, hidden: true, modifiers: [{ id: 'm', kind: 'stat', statId: 'grit', facet: 'value', amount: -1 }] };

/** Wren is a persona beside Bram on the Quay; Mara is in the Mill. */
const world = (skills: Skill[], over: Partial<SkillBenchWorld> = {}): SkillBenchWorld => ({
  entities: [
    at('wren', 'Wren', 'quay', { persona: true, stats: [stat('vigor', 'Vigor', 4), stat('mana', 'Mana', 6)], traits: [brave], skills: skills.map((s) => s.id) }),
    at('bram', 'Bram', 'quay', { stats: [stat('vigor', 'Vigor', 8), stat('grit', 'Grit', 5)], skills: ['bite'] }),
    at('mara', 'Mara', 'mill', {}),
  ],
  locations: [{ id: 'quay', name: 'Quay' }, { id: 'mill', name: 'Mill' }],
  stats: [], traits: [], traitGroups: [], placeholders: [], effects: [courage, poison], skills, ...over,
}) as unknown as SkillBenchWorld; // A world slice: the fold reads the rest as empty.

const start = (from: SkillBenchWorld, state: { personaId?: string | null; locationId?: string } = {}) => {
  const lens = buildLens(from, { personaId: 'wren', locationId: 'quay', ...state });
  return startSkillBench(inPlayWorldAt(from, lens.persona?.id ?? null), lens, 'seed');
};
/** Answers no prompt and never stops. */
const host: BenchScriptHost = { prompts: silentPrompts, stopped: () => false };
/** The pickers and the uses after using `pick` `times` times. */
const after = async (from: SkillBenchWorld, pick: SkillBenchPick = {}, times = 1) => {
  let session = start(from);
  for (let i = 0; i < times; i += 1) session = await sessionAfterUse(session, pick, host);
  return buildSkillBench(session, pick);
};

const mend = skill('mend', 'Mend', { target: 'one', cost: { statId: 'mana', amount: 2 }, rows: [vigor(3)] });

describe('who can use a Skill in the Bench', () => {
  it('offers the player and everyone at the lens location, with their own Skills', () => {
    const from = world([mend, skill('bite', 'Bite')]);
    const data = buildSkillBench(start(from), {});
    expect(data.users).toEqual([{ id: 'you', name: 'Wren (Player)' }, { id: 'bram', name: 'Bram' }]);
    expect(data.skills.map((s) => s.name)).toEqual(['Mend', 'Bite']);
    expect(buildSkillBench(start(from), { userId: 'bram' }).skills).toEqual([{ id: 'bite', name: 'Bite' }]);
    expect(buildSkillBench(start(from, { locationId: 'mill' }), {}).users.map((u) => u.id)).toEqual(['you', 'mara']);
  });

  it('offers no Skill for a user with none', () => {
    const data = buildSkillBench(start(world([mend]), { locationId: 'mill' }), { userId: 'mara' });
    expect(data).toMatchObject({ skills: [], skillId: null, userName: 'Mara', userStats: '', refusal: null });
  });
});

describe('a use in the Bench', () => {
  it('lands on the picked target, takes the cost, and leaves the world as it was', async () => {
    const from = world([mend]);
    const before = structuredClone(from);
    const data = await after(from, { targetId: 'bram' });
    expect(data.uses).toEqual([{
      turn: 1, title: 'Wren used Mend on Bram', hit: true, rolled: { roll: expect.any(Number), chance: 100 }, notes: [], scripts: [],
      changes: [
        { holderId: 'wren', name: 'Wren', lines: ['Mend: Mana -2'] },
        { holderId: 'bram', name: 'Bram', lines: ['Mend: Vigor +2'] },
      ],
    }]);
    expect([data.userStats, data.targetStats]).toEqual(['Vigor 4/10, Mana 4/10', 'Vigor 10/10, Grit 5/10']);
    expect(from).toEqual(before);
  });

  it('works out an amount that reads a stat, from what the use before left', async () => {
    const terms = [{ id: 't', of: 'user' as const, statId: 'mana', part: 'value' as const, multiplier: 0.5 }];
    const drain = skill('drain', 'Drain', { target: 'one', cost: { statId: 'mana', amount: 2 }, rows: [vigor(0, { scale: { direction: 'lower', terms } })] });
    const data = await after(world([drain]), { targetId: 'bram' }, 2);
    // The newest use is first.
    expect(data.uses.map((use) => use.changes[1].lines)).toEqual([['Drain: Vigor -2'], ['Drain: Vigor -3']]);
  });

  it('builds each use on the one before until the cost runs out', async () => {
    const data = await after(world([mend]), {}, 5);
    expect(data.uses.map((use) => use.turn)).toEqual([3, 2, 1]);
    expect(data.userStats).toBe('Vigor 10/10, Mana 0/10');
    expect(data.refusal).toBe('Wren doesn’t have enough Mana');
  });

  it('says a weaker dose was too weak, and not that the held Effect now lasts', async () => {
    const venom: Effect = { id: 'venom', name: 'Venom', description: '', duration: { kind: 'time', hours: 3 }, modifiers: [] };
    const dose = (id: string, power: number) => skill(id, id, { rows: [row({ kind: 'effect', effectId: 'venom', power })] });
    const from = world([dose('strong', 2), dose('weak', 1)], { effects: [venom] });
    let session = await sessionAfterUse(start(from), { skillId: 'strong' }, host);
    session = await sessionAfterUse(session, { skillId: 'weak' }, host);
    expect(buildSkillBench(session, {}).uses[0].changes).toEqual([{ holderId: 'wren', name: 'Wren', lines: ['Venom was too weak to apply'] }]);
  });

  it('shows an Effect dropped at power 0, beside the renewal the same use still gets', async () => {
    const venom: Effect = { id: 'venom', name: 'Venom', description: '', duration: { kind: 'time', hours: 3 }, modifiers: [] };
    const dose = row({ kind: 'effect', effectId: 'venom' });
    // A stat no one has, so the base of 0 is the whole power.
    const nothing = (effectId: string) => row({ kind: 'effect', effectId, power: 0, scale: { terms: [{ id: 't', of: 'user', statId: 'gone', part: 'value', multiplier: 1 }] } });
    // A second Effect with the same name must not count against the first one's renewal.
    const from = world([skill('hold', 'hold', { rows: [dose] }), skill('both', 'both', { rows: [dose, nothing('venom'), nothing('namesake')] })], { effects: [venom, { ...venom, id: 'namesake' }] });
    let session = await sessionAfterUse(start(from), { skillId: 'hold' }, host);
    session = await sessionAfterUse(session, { skillId: 'both' }, host);
    const [{ lines }] = buildSkillBench(session, {}).uses[0].changes;
    expect(lines).toEqual(['Venom was too weak to apply', 'Venom was too weak to apply', expect.stringMatching(/Venom.*3 hours/)]);
  });

  it('starts the cooldown, on a miss too', async () => {
    const missed = await after(world([skill('lunge', 'Lunge', { successChance: 0, cooldown: 1.5, rows: [vigor(-1)] })]));
    expect(missed.uses[0]).toMatchObject({ hit: false, changes: [], notes: [] });
    expect(missed.refusal).toBe('This Skill is on cooldown for 1 hour 30 minutes more');
  });

  it('says how long a held Effect lasts when a use extends it, and what the Skill takes', async () => {
    const extend: Effect = { ...poison, stackMode: 'extend' };
    const spit = skill('spit', 'Spit', { successChance: 100, cost: { statId: 'mana', amount: 1 }, target: 'one', rows: [row({ kind: 'effect', effectId: 'poison' })] });
    const data = await after(world([spit], { effects: [courage, extend] }), { targetId: 'bram' }, 2);
    expect(data.uses[0].changes[1]).toEqual({ holderId: 'bram', name: 'Bram', lines: ['Poison now lasts 6 hours'] });
    expect(data.skillFacts).toBe('Costs 1 Mana · 100% success chance');
  });

  it('shows a trait an Instant Effect grants for good, and a Hidden Effect', async () => {
    const data = await after(world([skill('rouse', 'Rouse', { rows: [row({ kind: 'effect', effectId: 'courage' })] })]));
    expect(data.uses[0].notes.join('\n')).toContain('Brave');
    const venom = await after(world([skill('spit', 'Spit', { target: 'one', rows: [row({ kind: 'effect', effectId: 'poison' })] })]), { targetId: 'bram' });
    expect(venom.uses[0].changes).toEqual([{ holderId: 'bram', name: 'Bram', lines: ['Poison started', 'Poison: Grit -1'] }]);
  });

  it('lists the Skills a trait, an item and a landed Effect grant', async () => {
    const grant = (skillId: string) => ({ id: skillId, kind: 'skill' as const, skillId });
    const blessed: Effect = { id: 'blessed', name: 'Blessed', description: '', duration: { kind: 'time', hours: 1 }, modifiers: [grant('smite')] };
    const pray = skill('pray', 'Pray', { rows: [row({ kind: 'effect', effectId: 'blessed' })] });
    const base = world([pray]);
    const [wren, ...rest] = base.entities!;
    const from = {
      ...base, skills: [pray, skill('smite', 'Smite'), skill('fire', 'Fireball'), skill('lore', 'Lore')], effects: [blessed],
      entities: [{ ...wren, traits: [{ id: 'mage', name: 'Mage', isDefault: true, modifiers: [grant('fire')] }] }, ...rest],
      items: [{ ...blankItem('tome', 'Tome'), modifiers: [{ ...grant('lore'), when: 'owned' as const }] }],
      placements: [{ id: 'p', source: { kind: 'item', itemId: 'tome' }, where: { kind: 'entity', id: 'wren' }, quantity: 1, chance: 100 }],
    } as unknown as SkillBenchWorld; // A world slice, as above.
    expect(buildSkillBench(start(from), {}).skills.map((one) => one.name)).toEqual(['Pray', 'Fireball', 'Lore']);
    expect((await after(from, { skillId: 'pray' })).skills.map((one) => one.name)).toEqual(['Pray', 'Fireball', 'Lore', 'Smite']);
  });

  it('names the entity and stat in a diagnostic, never their ids', async () => {
    const data = await after(world([skill('drain', 'Drain', { target: 'one', rows: [row({ kind: 'stat', statId: 'grit', facet: 'value', amount: -1 })] })]));
    expect(data.uses[0].notes).toEqual(['Skill Drain: Wren has no stat Grit']);
  });
});

describe('why a Skill is refused in the Bench', () => {
  const refusal = async (one: Skill, over: Partial<SkillBenchWorld> = {}) => {
    const from = world([one], over);
    expect((await sessionAfterUse(start(from), {}, host)).uses).toEqual([]);
    return buildSkillBench(start(from), {}).refusal;
  };

  it('says which check fails', async () => {
    expect(await refusal(skill('a', 'A', { where: 'combat' }))).toBe('This Skill works only in combat');
    expect(await refusal(skill('a', 'A', { target: 'enemies' }))).toBe('This Skill has no target here');
    expect(await refusal(skill('a', 'A', { requires: [{ all: [{ kind: 'trait', id: 'brave' }] }] }))).toBe('This Skill’s requirements aren’t met');
    expect(await refusal(skill('a', 'A', { cost: { statId: 'mana', amount: 7 } }))).toBe('Wren doesn’t have enough Mana');
    expect(await refusal(skill('a', 'A', { cost: { statId: 'grit', amount: 1 } }))).toBe('Skill A: Wren has no stat Grit');
  });

  it('reads a stat whose Enabled gate fails as off, until a use turns it on', async () => {
    const gated = world([
      skill('focus', 'Focus', { cost: { statId: 'mana', amount: 1 } }),
      skill('rouse', 'Rouse', { rows: [row({ kind: 'effect', effectId: 'courage' })] }),
    ]);
    gated.entities[0].stats![1].enabledWhen = [{ all: [{ kind: 'trait', id: 'brave', owner: { kind: 'entity', id: 'wren' } }] }];
    const fresh = start(gated);
    expect(buildSkillBench(fresh, { skillId: 'focus' })).toMatchObject({ refusal: 'Skill Focus: the stat Mana of Wren is off', userStats: 'Vigor 4/10' });
    expect(buildSkillBench(await sessionAfterUse(fresh, { skillId: 'rouse' }, host), { skillId: 'focus' }).refusal).toBeNull();
  });
});
