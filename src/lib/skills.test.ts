import { describe, expect, it } from 'vitest';
import type { Entity, Skill, SkillRow } from '@/types';
import {
  chanceField, parseEntitySkills, parseSkillIds, parseSkills, remintSkillCopy, skillChance, skillWhere, whereField, withoutEntitySkill, withoutSkillEffect,
} from './skills';
import { duplicateSkillNode, removeSkillGroupNode, skillsInTabOrder } from './skillGroupTree';

const ROWS: SkillRow[] = [
  { id: 'hurt', kind: 'stat', statId: 'vigor', facet: 'value', amount: -8 },
  { id: 'swell', kind: 'stat', on: 'user', statId: 'vigor', facet: 'max', amount: 2 },
  { id: 'curse', kind: 'effect', effectId: 'venom', power: 2, duration: { kind: 'time', hours: 3 } },
  { id: 'cure', kind: 'removeEffects', on: 'user', pick: { kind: 'effect', effectId: 'venom' } },
  { id: 'cleanse', kind: 'removeEffects', pick: { kind: 'tag', tag: 'poison' } },
];
const DRAIN: Skill = {
  id: 'drain', name: 'Drain Life', description: 'Takes Vigor.', aiDescription: 'A cold pull.',
  cost: { statId: 'focus', amount: 4 }, cooldown: 0.5,
  requires: [{ all: [{ kind: 'trait', id: 'witch' }] }],
  target: 'enemies', where: 'combat', successChance: 0, rows: ROWS,
  scripts: [{ id: 's', name: 'Glow', timing: 'used', code: 'return 1;', order: 0 }], groupId: 'dark', order: 1,
};
const PLAIN: Skill = { id: 'wave', name: 'Wave', description: '', target: 'one', rows: [] };
const rowsOf = (rows: unknown[]) => parseSkills([{ ...PLAIN, rows }])[0].rows;

describe('a world file’s Skills', () => {
  it('keeps a Skill with every field set', () => {
    expect(parseSkills(JSON.parse(JSON.stringify([DRAIN])))).toStrictEqual([DRAIN]);
  });

  it('adds nothing to a Skill with only its required fields, which reads as usable anywhere and always hitting', () => {
    const [skill] = parseSkills([PLAIN]);
    expect(skill).toStrictEqual(PLAIN);
    expect([skillWhere(skill), skillChance(skill)]).toEqual(['both', 100]);
  });

  it('drops the rows a Skill can’t hold: timed or open-ended stat rows, trait rows and Body rows', () => {
    const stat = { kind: 'stat', statId: 'vigor', facet: 'value', amount: 1 };
    expect(rowsOf([
      { ...stat, id: 'timed', duration: { kind: 'time', hours: 1 } },
      { ...stat, id: 'open', duration: { kind: 'permanent' } },
      { id: 'trait', kind: 'trait', traitId: 'brave' },
      { id: 'body', kind: 'body', pick: { kind: 'body', id: 'wolf' } },
      { ...stat, id: 'min', facet: 'min' }, { ...stat, id: 'regen', facet: 'regen' },
      { ...stat, id: 'kept' },
    ])).toEqual([{ ...stat, id: 'kept' }]);
  });

  it('keeps a stat row marked Instant, without the mark', () => {
    const stat = { id: 'now', kind: 'stat', statId: 'vigor', facet: 'value', amount: 1 };
    expect(rowsOf([{ ...stat, duration: { kind: 'instant' } }])).toStrictEqual([stat]);
  });

  it('reads an unreadable duration on an Apply Effect row as the Effect’s own', () => {
    const apply = { id: 'curse', kind: 'effect', effectId: 'venom' };
    expect(rowsOf([{ ...apply, duration: { kind: 'time', hours: -1 } }, { ...apply, id: 'b', duration: 'soon' }]))
      .toStrictEqual([apply, { ...apply, id: 'b' }]);
  });

  it('drops a row that lacks one of its kind’s fields', () => {
    expect(rowsOf([
      null, 'row', { kind: 'effect', effectId: 'venom' }, { id: 'a', kind: 'effect' },
      { id: 'b', kind: 'stat', statId: 'vigor', facet: 'value', amount: '5' }, { id: 'c', kind: 'stat', facet: 'value', amount: 5 },
      { id: 'd', kind: 'removeEffects' }, { id: 'e', kind: 'removeEffects', pick: { kind: 'tag' } },
      { id: 'f', kind: 'removeEffects', pick: { kind: 'all' } },
    ])).toEqual([]);
  });

  it('reads an unknown `on` as the target, and leaves an unreadable power out of an Effect row', () => {
    const kept = { id: 'a', kind: 'effect', effectId: 'venom' };
    expect(rowsOf([{ ...kept, on: 'nobody', power: 'big' }, { ...kept, power: -1 }])).toStrictEqual([kept, kept]);
  });

  it('reads an unusable field as its default', () => {
    const [skill] = parseSkills([{
      ...PLAIN, name: 3, cost: { statId: 'focus', amount: 0 }, cooldown: -1, requires: [{}, 'x'], target: 'moon', where: 'sea', successChance: '40',
      scripts: [{ id: 's', timing: 'after', code: '' }, { id: 't', timing: 'used' }], groupId: 4, order: 'x',
    }]);
    expect(skill).toStrictEqual({ ...PLAIN, name: '' });
  });

  it('drops a record without an id, and reads anything but a list as none', () => {
    expect(parseSkills([{ name: 'Lost' }, null, PLAIN])).toEqual([PLAIN]);
    expect(parseSkills({ wave: PLAIN })).toEqual([]);
    expect(parseSkills(undefined)).toEqual([]);
  });

  it('stores nothing for Both or for a chance that always hits, and floors a chance at 0', () => {
    expect([whereField('both'), whereField('combat')]).toEqual([{}, { where: 'combat' }]);
    expect([chanceField(100), chanceField(140), chanceField(-5), chanceField(40)]).toEqual([{}, {}, { successChance: 0 }, { successChance: 40 }]);
  });
});

describe('references to a Skill and its Effects', () => {
  it('drops the rows that apply or remove a deleted Effect, and keeps a tag row and the other Skills', () => {
    const next = withoutSkillEffect([DRAIN, PLAIN], 'venom');
    expect(next[0].rows.map((row) => row.id)).toEqual(['hurt', 'swell', 'cleanse']);
    expect(next[1]).toBe(PLAIN);
    const skills = [DRAIN, PLAIN];
    expect(withoutSkillEffect(skills, 'poison')).toBe(skills);
  });

  it('drops a deleted Skill from each entity’s list, and the list with its last Skill', () => {
    const entities = [{ id: 'a', skills: ['drain', 'wave'] }, { id: 'b', skills: ['drain'] }, { id: 'c' }];
    expect(withoutEntitySkill(entities, 'drain')).toStrictEqual([{ id: 'a', skills: ['wave'] }, { id: 'b' }, { id: 'c' }]);
    expect(withoutEntitySkill(entities, 'gone')).toBe(entities);
  });

  it('reads an entity’s Skill ids once each, in order, without junk', () => {
    expect(parseSkillIds(['b', 'a', 'b', 3, '', null])).toEqual(['b', 'a']);
    expect(parseSkillIds('drain')).toEqual([]);
    const entity = { id: 'mira', name: 'Mira' } as Entity;
    const read = (skills: unknown) => parseEntitySkills({ ...entity, skills } as Entity);
    expect([read('drain'), read(['a', 'a'])]).toStrictEqual([entity, { ...entity, skills: ['a'] }]);
  });

  it('gives a copy its own row and script ids', () => {
    const copy = remintSkillCopy(DRAIN);
    const ids = (skill: Skill) => [...skill.rows, ...(skill.scripts ?? [])].map((part) => part.id);
    expect(ids(copy).filter((id) => ids(DRAIN).includes(id))).toEqual([]);
    expect(copy.rows.map(({ id: _id, ...row }) => row)).toEqual(ROWS.map(({ id: _id, ...row }) => row));
  });
});

describe('the Skill tree', () => {
  const groups = [{ id: 'dark', name: 'Dark Arts', parentId: null, order: 1 }];
  const wave = { ...PLAIN, order: 0 };
  const drain = { ...DRAIN, order: 0 };

  it('lists Skills in tab order, not list order', () => {
    expect(skillsInTabOrder(groups, [drain, wave]).map((skill) => skill.id)).toEqual(['wave', 'drain']);
  });

  it('copies a group with its Skills, and the copies share no row id with their sources', () => {
    const { skills, newId } = duplicateSkillNode(groups, [wave, drain], 'dark');
    const copy = skills.find((skill) => skill.groupId === newId)!;
    expect(copy).toMatchObject({ name: 'Drain Life', target: 'enemies' });
    expect(copy.rows.map((row) => row.id)).not.toEqual(expect.arrayContaining(['hurt']));
    expect(skills.find((skill) => skill.id === 'drain')).toStrictEqual(drain);
  });

  it('moves a deleted group’s Skills up into its place', () => {
    const next = removeSkillGroupNode(groups, [wave, drain], 'dark');
    expect(next.groups).toEqual([]);
    expect(next.skills.map((skill) => [skill.id, skill.groupId ?? null, skill.order])).toEqual([['wave', null, 0], ['drain', null, 1]]);
  });
});
