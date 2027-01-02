import { describe, expect, it } from 'vitest';
import { accentText } from '../../electron/generatedLanguage.cjs';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import type { PersonaRef, ConditionOwner, Trait, Condition, WorldOption } from '@/types';
import { clauseWords, COMPARISONS, shapeParts } from './conditionClauseWords';
import { DAYPARTS } from './gameClock';
import {
  clauseText, conditionClauses, ruleStates, storedConditionText, type ClauseHost, type ClauseView, type GateInput, type GateStatSet,
} from './traitGates';
import { scoped } from './scope';

/** Every leaf of a table, by path. */
const leaves = (node: unknown, path = ''): [string, string][] => (typeof node === 'string'
  ? [[path, node]]
  : Object.entries(node as Record<string, unknown>).flatMap(([key, value]) => leaves(value, path ? `${path}.${key}` : key)));

/** A clause mode's words as plain data, getters read. */
const wordsOf = (text: 'fixed' | 'ui') => {
  const words = clauseWords(text);
  return {
    shapes: leaves(words.shapes),
    withChecks: words.withChecks,
    comparison: COMPARISONS.map((op) => words.comparison(op)),
    missing: { ...words.missing },
    pick: { ...words.pick },
    dayparts: DAYPARTS.map((part) => words.daypart(part)),
    weather: { ...words.weather },
    openingCount: [words.openingCount(1), words.openingCount(3)],
    value: [words.value(50, true), words.value(3, false)],
    checks: words.checks(['lit', 'identified']),
  };
};

describe('the clause words', () => {
  it('reads the English catalog equal to the fixed copy that scripts and prompts read (Q7)', () => {
    expect(wordsOf('ui')).toEqual(wordsOf('fixed'));
  });

  it('follows the UI Language while the fixed copy stays English', async () => {
    const fixed = wordsOf('fixed');
    await i18n.changeLanguage(TEST_LANGUAGE);
    const shown = wordsOf('ui');
    expect(wordsOf('fixed')).toEqual(fixed);
    // Each shape keeps its named tags and accents its words.
    expect(shown.shapes).toEqual(fixed.shapes.map(([path, template]) => [path, accentText(template)]));
    expect(shown.comparison).toEqual(fixed.comparison.map(accentText));
    expect(shown.missing.opening).toBe(accentText(fixed.missing.opening));
    expect(shown.dayparts).toEqual(fixed.dayparts.map(accentText));
  });
});

describe('shapeParts', () => {
  it('gives each tag its role and slot, untagged words a word part, and attaches a part with no space before it', () => {
    expect(shapeParts("<subject/>'s <target/> <verb>is</verb> <comparison/> <value/>", {
      subject: { role: 'subject', text: 'Mira', broken: true }, target: { role: 'target', text: 'Health' },
      comparison: { role: 'comparison', text: 'above' }, value: { role: 'value', text: '3' },
    })).toEqual([
      { role: 'subject', text: 'Mira', broken: true }, { role: 'word', text: "'s", attach: true }, { role: 'target', text: 'Health' },
      { role: 'verb', text: 'is' }, { role: 'comparison', text: 'above' }, { role: 'value', text: '3' },
    ]);
  });

  it('takes a tag\'s marks from its slot, a word for a tag that is no role, and a list slot in place', () => {
    const value = { role: 'value', text: '', broken: true, why: 'unlinked' } as const;
    expect(shapeParts('<target/> is <value>on</value> <odd>x</odd>', { target: { role: 'target', text: 'A' }, value })).toEqual([
      { role: 'target', text: 'A' }, { role: 'word', text: 'is' }, { role: 'value', text: 'on', broken: true, why: 'unlinked' }, { role: 'word', text: 'x' },
    ]);
    const clause = [{ role: 'subject', text: 'B' }, { role: 'verb', text: 'owns' }] as const;
    expect(shapeParts('<clause/> <checks/>', { clause, checks: { role: 'checks', text: '(lit)' } }))
      .toEqual([...clause, { role: 'checks', text: '(lit)' }]);
  });
});

const T = (id: string, extra: Partial<Trait> = {}): Trait => ({ id, name: id, modifiers: [], ...extra });
const stat = (name: string) => ({ name, value: 5, min: 0, max: 10 });
const OPTIONS: WorldOption[] = [
  { id: 'diff', name: 'Difficulty', type: 'choice', shownToPlayer: true, midGame: false, values: [{ id: 'hard', name: 'Hard' }], default: 'hard' },
  { id: 'perma', name: 'Permadeath', type: 'boolean', shownToPlayer: true, midGame: false, default: false },
  { id: 'party', name: 'Party Size', type: 'number', shownToPlayer: true, midGame: false, min: 1, max: 6, default: 2 },
];
const BASE: Omit<GateInput, 'active' | 'persona'> = {
  global: { traits: [T('Paladin')], groups: [{ id: 'combat', name: 'Combat', parentId: null }] },
  owners: [{ id: 'mira', name: 'Mira', traits: [T('Knight', { groupId: 'arms' })], groups: [{ id: 'arms', name: 'Arms', parentId: null }] }],
  entities: [{ id: 'mira', name: 'Mira' }, { id: 'albus', name: 'Albus', persona: true }],
  stats: scoped<GateStatSet>({ gold: stat('Gold') }, { mira: { health: stat('Health') }, albus: { health: stat('Health') } }),
  worldItems: [{ id: 'lantern', name: 'Lantern' }],
  worldOptions: OPTIONS,
  openings: [{ label: 'World', options: [{ id: 'h', key: { ownerId: null, openingId: 'harbor' }, label: 'Harbor' }] }],
};
const ALBUS_PERSONA: PersonaRef = { source: 'world', entityId: 'albus' };

/** The owned families' Conditions on Mira's tree, the world's for the subjectless ones. */
const owned = (owner?: ConditionOwner): Condition[] => [
  { kind: 'trait', id: 'Knight', ...(owner && { owner }) },
  { kind: 'group', id: 'arms', ...(owner && { owner }) },
  { kind: 'item', id: 'lantern', status: 'owned', ...(owner && { owner }) },
  { kind: 'item', id: 'lantern', status: 'equipped', state: 'lit', ...(owner && { owner }) },
  { kind: 'stat', id: 'health', operator: '>=', value: 50, unit: 'percent', ...(owner && { owner }) },
];
const MIRA: ClauseHost = { kind: 'entity', id: 'mira', name: 'Mira' };

/** One case per shape family and subject kind, each read plain, with Not, and opening a sentence. */
const CASES: [string, Condition[], ClauseView, 'author' | 'player'][] = [
  ['you', owned({ kind: 'you' }), { host: MIRA }, 'player'],
  ['the player', owned({ kind: 'you' }), { host: MIRA }, 'author'],
  ['a named owner', owned({ kind: 'entity', id: 'albus' }), { host: MIRA }, 'author'],
  ['a missing owner', owned({ kind: 'entity', id: 'gone' }), { host: MIRA }, 'author'],
  ['this entity', owned(), { host: { kind: 'entity' } }, 'author'],
  ["the item's owner", owned(), { host: { kind: 'item' } }, 'author'],
  ["the Skill's user", owned(), { host: { kind: 'skill' } }, 'author'],
  ['no subject', [
    { kind: 'trait', id: 'Paladin' }, { kind: 'group', id: 'combat' }, { kind: 'stat', id: 'gold', operator: '≠', value: 12.5, unit: 'raw' },
  ], { host: { kind: 'world' } }, 'author'],
  ['the world', [
    { kind: 'time', dayparts: ['night', 'evening'] }, { kind: 'time', dayparts: [] }, { kind: 'weather', kinds: ['rain', 'snow'] },
    { kind: 'weather', kinds: [] }, { kind: 'opening', openings: [{ ownerId: null, openingId: 'harbor' }, { ownerId: null, openingId: 'cut' }] },
    { kind: 'opening', openings: [] }, { kind: 'playingAs', id: 'albus' }, { kind: 'playingAs', id: 'gone' },
    { kind: 'option', id: 'diff', valueId: 'hard' }, { kind: 'option', id: 'diff', valueId: 'cut' }, { kind: 'option', id: 'perma' },
    { kind: 'option', id: 'party', operator: '<', value: 3 }, { kind: 'option', id: 'gone', valueId: 'x' },
    { kind: 'trait', id: 'gone' }, { kind: 'group', id: 'gone' }, { kind: 'item', id: 'gone', status: 'owned' }, { kind: 'stat', id: 'gone', operator: '>', value: 1, unit: 'raw' },
  ], { host: MIRA }, 'author'],
];

describe('the fixed-mode readers under the UI Language (Q7)', () => {
  it('keeps the stored text that update notes compare', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect(storedConditionText({ kind: 'trait', id: 'gone', name: 'Knight', owner: { kind: 'you' }, not: true })).toBe("the player doesn't have Knight");
    expect(storedConditionText({ kind: 'time', dayparts: ['night'] })).toBe('it is night');
  });

  it('keeps the rule states that sandbox media and the other non-screen readers get by default', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    const input: GateInput = { ...BASE, active: scoped([], { mira: [] }), persona: { source: 'none' } };
    const requirements = [{ all: [{ kind: 'weather', kinds: ['rain'] }, { kind: 'trait', id: 'Knight' }] as Condition[] }];
    expect(ruleStates(input, 'mira', requirements)[0].conditions.map((c) => c.clause)).toEqual(['the weather is Rain', 'Mira has Knight']);
    expect(ruleStates(input, 'mira', requirements, undefined, 'ui')[0].conditions.map((c) => c.clause))
      .toEqual([`${accentText('the weather is')} ${accentText('Rain')}`, `Mira ${accentText('has')} Knight`]);
  });
});

const variants = (condition: Condition): Condition[] => [condition, { ...condition, not: true } as Condition];
const read = (conditions: readonly Condition[], view: ClauseView, reader: 'author' | 'player', text: 'fixed' | 'ui') => {
  const clauses = conditionClauses({ ...BASE, ...(reader === 'player' && { reader, persona: ALBUS_PERSONA }) }, text);
  return conditions.flatMap(variants).flatMap((condition) => [clauses(condition, view), clauses(condition, { ...view, sentenceStart: true })]);
};

describe('the clause in UI mode', () => {
  it.each(CASES)('reads %s the same as fixed mode in English, part for part with roles and broken marks', (_name, conditions, view, reader) => {
    expect(read(conditions, view, reader, 'ui')).toEqual(read(conditions, view, reader, 'fixed'));
  });

  it('opens a sentence with the lead form of a Not', () => {
    const start = { host: MIRA, sentenceStart: true };
    const ui = (condition: Condition, reader: 'author' | 'player' = 'author') =>
      clauseText(conditionClauses({ ...BASE, ...(reader === 'player' && { reader, persona: ALBUS_PERSONA }) }, 'ui')(condition, start));
    expect(ui({ kind: 'time', dayparts: ['night'], not: true })).toBe('It is not night');
    expect(ui({ kind: 'trait', id: 'Knight', owner: { kind: 'you' }, not: true }, 'player')).toBe("You don't have Knight");
    expect(ui({ kind: 'group', id: 'combat', not: true })).toBe('No trait in Combat is active');
  });

  it('formats a number in the region format, the planned number change (Q2); fixed mode keeps the plain number', () => {
    const condition: Condition = { kind: 'stat', id: 'gold', operator: '>=', value: 1000, unit: 'raw' };
    expect(clauseText(conditionClauses(BASE, 'ui')(condition, { host: { kind: 'world' } }))).toBe('Gold is at least 1,000');
    expect(clauseText(conditionClauses(BASE)(condition, { host: { kind: 'world' } }))).toBe('Gold is at least 1000');
  });

  it.each(CASES)('reads %s in the UI Language while fixed mode keeps its English', async (_name, conditions, view, reader) => {
    const fixed = read(conditions, view, reader, 'fixed').map(clauseText);
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect(read(conditions, view, reader, 'fixed').map(clauseText)).toEqual(fixed);
    const shown = read(conditions, view, reader, 'ui').map(clauseText);
    shown.forEach((text, i) => expect(text).not.toBe(fixed[i]));
  });
});
