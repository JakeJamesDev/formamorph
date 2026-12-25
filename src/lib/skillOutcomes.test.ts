import { describe, expect, it } from 'vitest';
import type { SlotOwner } from '@/lib/bodies';
import { scoped } from '@/lib/scope';
import { skillRoll } from '@/lib/skillRoll';
import type { GateInput } from '@/lib/traitGates';
import type { Entity, EntityStatValues, PlayerStat, Skill } from '@/types';
import { ownSkillsBlock, rollSkillOutcomes, skillsBlock, type SentUse, type SkillNames } from './skillOutcomes';
import { resolveSkillUse, type SkillPlay } from './skillUse';

const YOU: SlotOwner = { kind: 'you' };
const at = (id: string): SlotOwner => ({ kind: 'entity', id });
const mana = (value: number): PlayerStat => ({ id: 'mana', name: 'Mana', value, min: 0, max: 10 } as PlayerStat);
const skill = (id: string, over: Partial<Skill> = {}): Skill => ({ id, name: `${id[0].toUpperCase()}${id.slice(1)}`, description: '', target: 'one', rows: [], ...over });

const NAMES: SkillNames = {
  entities: [{ id: 'hero', name: 'Aria' }, { id: 'wren', name: 'Wren' }, { id: 'bram', name: 'Bram' }] as Entity[],
  resolve: (text) => text,
};

/** Aria is played; Wren and Bram are present; Mara is elsewhere and holds every Skill. */
function playOf(skills: Skill[], held: Record<string, string[]>, over: Partial<SkillPlay> = {}): SkillPlay {
  const entityStats: EntityStatValues = over.entityStats ?? {};
  const ids = ['hero', 'wren', 'bram', 'mara'];
  return {
    skills, persona: { source: 'world', entityId: 'hero' }, present: ['wren', 'bram'], entityStats, cooldowns: {}, now: 10,
    entities: ids.map((id) => ({ id, skills: id === 'mara' ? skills.map((s) => s.id) : held[id] })),
    gates: {
      global: { traits: [], groups: [] }, owners: [], active: scoped([]),
      stats: scoped({}, Object.fromEntries(Object.entries(entityStats).map(([id, stats]) => [id, Object.fromEntries(stats.map((s) => [s.id, s]))]))),
      entities: ids.map((id) => ({ id, name: id })), persona: { source: 'world', entityId: 'hero' },
    } as GateInput,
    grants: { traits: scoped([]), instances: [], ledger: undefined, items: [], effects: [] },
    ...over,
  };
}

const ROLL = { seed: 'seed', turn: 3 };
/** The first turn whose roll of `skillId` by `userId` hits, or misses, at `chance`. */
const turnThat = (hits: boolean, chance: number, userId: string, skillId: string) => {
  for (let turn = 1; ; turn += 1) if ((skillRoll({ seed: 'seed', turn, userId, skillId }) < chance) === hits) return turn;
};
const blockOf = (play: SkillPlay, names = NAMES, sent: SentUse[] = []) => skillsBlock(rollSkillOutcomes(play, ROLL, names, sent));
/** The rows of a block, between its opening line and its closing one. */
const linesOf = (block: string) => block.split('\n').slice(1, -1);

describe('the outcome table', () => {
  it('holds the player first, then everyone present who has a Skill, and nobody elsewhere', () => {
    const play = playOf([skill('mend'), skill('spark')], { hero: ['spark'], bram: ['mend', 'spark'] });
    expect(rollSkillOutcomes(play, ROLL, NAMES).map(({ user, rows }) => [user, rows.map((row) => row.skill.id)]))
      .toEqual([[YOU, ['spark']], [at('bram'), ['mend', 'spark']]]);
  });

  it('rolls a hit and a miss from the turn, and the same turn gives the same table', () => {
    const play = playOf([skill('mend', { successChance: 50 })], { wren: ['mend'] });
    const table = (turn: number) => rollSkillOutcomes(play, { seed: 'seed', turn }, NAMES);
    const hit = table(turnThat(true, 50, 'wren', 'mend'));
    expect(hit[0].rows[0].outcome).toEqual({ kind: 'rolled', hit: true });
    expect(table(turnThat(false, 50, 'wren', 'mend'))[0].rows[0].outcome).toEqual({ kind: 'rolled', hit: false });
    expect(table(turnThat(true, 50, 'wren', 'mend'))).toEqual(hit);
  });

  it('reads two Skills as usable when their stat can pay for only one', () => {
    const cost = { cost: { statId: 'mana', amount: 4 } };
    const play = playOf([skill('mend', cost), skill('spark', cost)], { hero: ['mend', 'spark'] }, { entityStats: { hero: [mana(5)] } });
    expect(rollSkillOutcomes(play, ROLL, NAMES)[0].rows.map((row) => row.outcome.kind)).toEqual(['rolled', 'rolled']);
  });

  it('marks a landed use as already used, though its cooldown now runs, and leaves a hidden one out', () => {
    const mend = skill('mend', { cooldown: 5 });
    const play = playOf([mend, skill('spark')], { hero: ['mend', 'spark'], wren: ['mend'] });
    const result = resolveSkillUse({ user: YOU, skill: mend, chosen: [at('bram')] }, play, ROLL);
    if (result.refusal) throw new Error('refused');
    const after = { ...play, cooldowns: { hero: { mend: 15 } } };
    const rows = (hidden: boolean) => rollSkillOutcomes(after, ROLL, NAMES, [{ skillId: 'mend', use: result.use, hidden }])
      .map((holder) => holder.rows.map((row) => `${row.name} ${row.outcome.kind}`));
    expect(rows(false)).toEqual([['Mend used', 'Spark rolled'], ['Mend rolled']]);
    expect(rows(true)).toEqual([['Spark rolled'], ['Mend rolled']]);
    // A shown use is asked for on the page, and the closing rule leaves it out; a hidden one says neither.
    const frame = (sent: SentUse[]) => { const lines = blockOf(after, NAMES, sent).split('\n'); return [lines[0], lines.at(-1)!]; };
    const [shownLead, shownClose] = frame([{ skillId: 'mend', use: result.use, hidden: false }]);
    expect(shownLead).toContain('opens by showing that use and its result');
    expect(shownLead).not.toContain('Nobody has used one yet.');
    expect(shownClose).toMatch(/^The other Skills stay unused/);
    for (const [lead, close] of [frame([]), frame([{ skillId: 'mend', use: result.use, hidden: true }])]) {
      expect(lead).toContain('Nobody has used one yet.');
      expect(lead).not.toContain('opens by showing');
      expect(close).toMatch(/^These Skills stay unused/);
    }
  });

  it('tells a use that ended what granted its Skill, and leaves out a hidden Skill that could not land', () => {
    const mend = skill('mend');
    const before = playOf([mend, skill('spark')], { hero: ['mend', 'spark'], wren: ['spark'] });
    const result = resolveSkillUse({ user: YOU, skill: mend, chosen: [at('bram')] }, before, ROLL);
    if (result.refusal) throw new Error('refused');
    const after = playOf([mend, skill('spark')], { hero: ['spark'], wren: ['spark'] });
    const rows = (sent: SentUse[]) => rollSkillOutcomes(after, ROLL, NAMES, sent).map((holder) => holder.rows.map((row) => `${row.name} ${row.outcome.kind}`));
    expect(rows([{ skillId: 'mend', use: result.use, hidden: false }])).toEqual([['Spark rolled', 'Mend used'], ['Spark rolled']]);
    expect(rows([{ skillId: 'mend', use: result.use, hidden: true }])).toEqual([['Spark rolled'], ['Spark rolled']]);
    expect(rows([{ skillId: 'spark', use: null, hidden: true }])).toEqual([['Spark rolled']]);
  });

  it('refuses a shown Skill that could not land at Send, though it could be used now', () => {
    const play = playOf([skill('mend', { target: 'one' }), skill('spark')], { hero: ['mend', 'spark'], wren: ['mend'] });
    const sent: SentUse[] = [{ skillId: 'mend', use: null, hidden: false }];
    expect(rollSkillOutcomes(play, ROLL, NAMES, sent).map((holder) => holder.rows.map((row) => `${row.name} ${row.outcome.kind}`)))
      .toEqual([['Mend refused', 'Spark rolled'], ['Mend rolled']]);
    expect(blockOf(play, NAMES, sent)).toContain("- Mend: can't be used, not possible now.");
  });
});

describe('the Skills block', () => {
  it('is empty when nobody present has a Skill', () => {
    expect(blockOf(playOf([skill('mend')], {}))).toBe('');
  });

  it('groups each holder under its name, with the AI description and never the player one', () => {
    const play = playOf([
      skill('mend', { aiDescription: 'Closes wounds.', description: 'Heals 12 Health.' }), skill('spark', { description: 'Deals 9.' }),
    ], { hero: ['mend'], wren: ['mend', 'spark'] });
    expect(linesOf(blockOf(play))).toEqual(['Player Character', '- Mend: would hit. Closes wounds.', 'Wren', '- Mend: would hit. Closes wounds.', '- Spark: would hit.']);
  });

  it('names an unmet stranger by its label', () => {
    const block = blockOf(playOf([skill('mend')], { wren: ['mend'] }), { ...NAMES, strangerLabels: { wren: 'a cloaked woman' } });
    expect(linesOf(block)[0]).toBe('a cloaked woman');
    expect(block).not.toContain('Wren');
  });

  it('gives a refusal in fixed words that hold no Condition, stat or number', () => {
    const play = playOf([
      skill('ready', { cooldown: 7 }), skill('paid', { cost: { statId: 'mana', amount: 8 } }), skill('unowned', { cost: { statId: 'grit', amount: 1 } }),
      skill('gated', { requires: [{ all: [{ kind: 'stat', id: 'mana', operator: '>=', value: 9, unit: 'raw' }] }] }),
      skill('fight', { where: 'combat', target: 'everyone' }), skill('foes', { target: 'enemies' }),
    ], { hero: ['ready', 'paid', 'unowned', 'gated', 'fight', 'foes'] }, { entityStats: { hero: [mana(5)] }, cooldowns: { hero: { ready: 14 } } });
    const block = blockOf(play);
    expect(linesOf(block)).toEqual([
      'Player Character', "- Ready: can't be used, not ready.", "- Paid: can't be used, cannot pay.", "- Unowned: can't be used, cannot pay.",
      "- Gated: can't be used, not possible now.", "- Fight: can't be used, not possible now.", "- Foes: can't be used, not possible now.",
    ]);
    expect(block).not.toMatch(/\d|mana|grit/i);
  });

  it('says whom a Skill reaches by who that is, and leaves One bare', () => {
    const skills = [skill('one'), skill('self', { target: 'self' }), skill('allies', { target: 'allies' }), skill('all', { target: 'everyone' }), skill('rest', { target: 'self' })];
    const play = playOf(skills, { hero: skills.map((s) => s.id) }, { cooldowns: { hero: { rest: 12 } } });
    expect(linesOf(blockOf(play)).slice(1)).toEqual([
      '- One: would hit.', '- Self (on self): would hit.', '- Allies (on self): would hit.', '- All (on everyone here): would hit.', "- Rest (on self): can't be used, not ready.",
    ]);
    // Alone, everyone here is the user.
    expect(linesOf(blockOf({ ...play, present: [] }))[4]).toBe('- All (on self): would hit.');
    // A use that reached some of those present names them.
    const landed = resolveSkillUse({ user: YOU, skill: skills[2] }, play, ROLL);
    if (landed.refusal) throw new Error('refused');
    expect(linesOf(blockOf(play, NAMES, [{ skillId: landed.use.skill.id, use: { ...landed.use, targets: [YOU, at('wren')] }, hidden: false }]))[3])
      .toBe('- Allies (on self, Wren): already used, it hit.');
    // A use that reached everyone names them once someone has left.
    const all = resolveSkillUse({ user: YOU, skill: skills[3] }, play, ROLL);
    if (all.refusal) throw new Error('refused');
    const sentAll = [{ skillId: all.use.skill.id, use: all.use, hidden: false }];
    expect(linesOf(blockOf(play, NAMES, sentAll))[4]).toBe('- All (on everyone here): already used, it hit.');
    expect(linesOf(blockOf({ ...play, present: [] }, NAMES, sentAll))[4]).toMatch(/^- All \(on self, .*Wren.*\): already used, it hit\.$/);
    // A One use names whom the player picked.
    const one = resolveSkillUse({ user: YOU, skill: skills[0], chosen: [at('wren')] }, play, ROLL);
    if (one.refusal) throw new Error('refused');
    expect(linesOf(blockOf(play, NAMES, [{ skillId: one.use.skill.id, use: one.use, hidden: false }]))[1]).toBe('- One (on Wren): already used, it hit.');
  });

  it('gives one character its own Skills alone', () => {
    const table = rollSkillOutcomes(playOf([skill('mend'), skill('spark')], { hero: ['mend'], wren: ['spark'], bram: ['mend'] }), ROLL, NAMES);
    expect(linesOf(ownSkillsBlock(table, 'wren'))).toEqual(['- Spark: would hit.']);
    expect(ownSkillsBlock(table, 'mara')).toBe('');
    expect(ownSkillsBlock(table, undefined)).toBe('');
  });
});
