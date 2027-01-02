import { describe, expect, it } from 'vitest';
import type { SlotOwner } from '@/lib/bodies';
import type { Effect, Skill } from '@/types';
import type { SkillOutcome, SkillOutcomeTable } from './skillOutcomes';
import { parseSkillUses, rolledSkillStats, skillPassList, skillPassReady, skillPassSchema, skillStatRows, usedSkillStats } from './skillPass';

const YOU: SlotOwner = { kind: 'you' };
const WREN: SlotOwner = { kind: 'entity', id: 'wren' };
const HIT: SkillOutcome = { kind: 'rolled', hit: true };
const MISS: SkillOutcome = { kind: 'rolled', hit: false };
const REFUSED: SkillOutcome = { kind: 'refused', refusal: { reason: 'cost', statId: 'mana' } };
const USED: SkillOutcome = { kind: 'used', hit: true };

const skill = (id: string, over: Partial<Skill> = {}): Skill => ({ id, name: id, description: '', target: 'one', rows: [], ...over });
const row = (name: string, outcome: SkillOutcome, over: Partial<Skill> = {}) =>
  ({ skill: skill(name.toLowerCase(), over), name, description: '', reach: 'one other', outcome });
const TABLE: SkillOutcomeTable = [
  { user: YOU, name: 'Player Character', rows: [row('Mend', HIT), row('Spark', USED), row('Ward', REFUSED)] },
  { user: WREN, name: 'the ferrywoman', rows: [row('Mend', MISS)] },
];
/** Each use as its holder, its Skill, its targets and its outcome. */
const read = (raw: string, table: SkillOutcomeTable | undefined = TABLE) => parseSkillUses(raw, table)
  .map(({ user, skill: { id }, targets, outcome }) => [user.kind === 'you' ? 'you' : user.id, id, targets, outcome.kind === 'rolled' ? outcome.hit : 'refused']);

describe('what the Skill pass asks', () => {
  it('runs for a hit or a miss, and for nothing else', () => {
    const one = (outcome: SkillOutcome): SkillOutcomeTable => [{ user: YOU, name: 'Player Character', rows: [row('Mend', outcome)] }];
    expect([HIT, MISS, REFUSED, USED].map((outcome) => skillPassReady(one(outcome)))).toEqual([true, true, false, false]);
    expect(skillPassReady(undefined)).toBe(false);
    expect(skillPassReady([])).toBe(false);
  });

  it('offers every Skill but the ones already used, each under its owner', () => {
    const list = skillPassList(TABLE);
    expect(list).toContain('- Player Character/Mend\n- Player Character/Ward\n- the ferrywoman/Mend');
    expect(list).not.toContain('Spark');
    expect(JSON.stringify(skillPassSchema(TABLE))).toContain('["Player Character/Mend","Player Character/Ward","the ferrywoman/Mend"]');
  });
});

describe('reading its reply', () => {
  it('gives each use the outcome the narrator was told', () => {
    expect(read('{"uses":[{"skill":"Player Character/Mend","targets":["Bram"]},{"skill":"the ferrywoman/Mend","targets":[]},{"skill":"Player Character/Ward","targets":[]}]}'))
      .toEqual([['you', 'mend', ['Bram'], true], ['wren', 'mend', [], false], ['you', 'ward', [], 'refused']]);
  });

  it('reads the text form, its marks and its spacing', () => {
    expect(read('- **player character / mend** | Bram, Wren\nThe Ferrywoman/Mend |\nNONE'))
      .toEqual([['you', 'mend', ['Bram', 'Wren'], true], ['wren', 'mend', [], false]]);
  });

  it('drops an unknown Skill, an unknown user, a second use and one already used', () => {
    const use = (name: string) => ({ skill: name, targets: ['Bram'] });
    expect(read(JSON.stringify({ uses: ['Player Character/Fly', 'Bram/Mend', 'Player Character/Spark', 'Player Character/Mend', 'Player Character/Mend'].map(use) })))
      .toEqual([['you', 'mend', ['Bram'], true]]);
  });

  it.each(['', 'NONE', '{"uses":[]}', '{"uses":"Mend"}', '{"uses":[null,3,{"skill":7}]}', '[]', 'I found no uses. {'])('finds no use in %j', (raw) => {
    expect(read(raw)).toEqual([]);
  });

  it('finds no use without a table', () => {
    expect(parseSkillUses('Player Character/Mend | Bram', undefined)).toEqual([]);
  });

  it('tells two Skills with one name apart', () => {
    const twins: SkillOutcomeTable = [{ user: YOU, name: 'Player Character', rows: [row('Mend', HIT), { ...row('Mend', MISS), skill: skill('second') }] }];
    expect(read('Player Character/Mend (2) | Bram', twins)).toEqual([['you', 'second', ['Bram'], false]]);
  });
});

describe('the Skill Effects rows', () => {
  const burn = { id: 'burn', name: 'Burn', modifiers: [{ kind: 'stat', statId: 'health', change: -1 }, { kind: 'trait', traitId: 't' }] } as unknown as Effect;
  const heavy = {
    cost: { statId: 'mana', amount: 2 },
    rows: [{ kind: 'stat', on: 'user', statId: 'calm', change: 1 }, { kind: 'effect', effectId: 'burn' }],
  } as unknown as Partial<Skill>;
  const asked = [{ id: 'health', plainName: 'Health' }, { id: 'mana', plainName: 'Mana' }, { id: 'calm', plainName: 'Calm' }];
  const table: SkillOutcomeTable = [{ user: WREN, name: 'Wren', rows: [row('Hex', MISS, heavy), row('Ward', REFUSED, heavy), row('Wave', HIT)] }];

  it('names the cost, the stat rows and the stats of an applied Effect, for hits and misses only', () => {
    expect(skillStatRows(rolledSkillStats(table, [burn]), asked)).toBe("- Wren/Hex: Wren's Mana and Calm, its target's Health");
    // A Self Skill's rows are its user's.
    const own: SkillOutcomeTable = [{ user: WREN, name: 'Wren', rows: [row('Hex', HIT, { ...heavy, target: 'self' })] }];
    expect(skillStatRows(rolledSkillStats(own, [burn]), asked)).toBe("- Wren/Hex: Wren's Health and Mana and Calm");
  });

  it('gives each Skill its own row', () => {
    const two: SkillOutcomeTable = [{ user: WREN, name: 'Wren', rows: [row('Hex', HIT, heavy), row('Bolt', MISS, heavy)] }];
    expect(skillStatRows(rolledSkillStats(two, []), asked)).toBe("- Wren/Hex: Wren's Mana and Calm\n- Wren/Bolt: Wren's Mana and Calm");
  });

  it('names only the stats the request asks about, and is empty when none is', () => {
    expect(skillStatRows(rolledSkillStats(table, [burn]), asked.slice(1, 2))).toBe("- Wren/Hex: Wren's Mana");
    expect(skillStatRows(rolledSkillStats(table, [burn]), [{ id: 'luck', plainName: 'Luck' }])).toBe('');
    expect(skillStatRows(undefined, asked)).toBe('');
  });

  it('names a saved turn\'s own uses, without a Skill the world lost', () => {
    const uses = [{ user: WREN, skillId: 'hex', targets: [], hit: true }, { user: WREN, skillId: 'gone', targets: [], hit: true }];
    const names = { entities: [{ id: 'wren', name: 'Wren' }] as never, resolve: (text: string) => text };
    expect(usedSkillStats(uses, { skills: [skill('hex', { name: 'Hex', ...heavy })], effects: [burn] }, names))
      .toEqual([{ holder: 'Wren', skill: 'Hex', own: ['mana', 'calm'], reached: ['health'] }]);
  });
});
