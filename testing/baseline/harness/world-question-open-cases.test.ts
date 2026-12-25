// Each open-item case has a key that its world's own data proves, and a question that gives nothing away: it
// holds no fact of the key and does not name the open item.
import { describe, expect, it } from 'vitest';
import { SURFACE_IDS } from '@/lib/docs/surfaceMap';
import { DETAILS_FOCUS } from '@/lib/formaquestion/sharedFocus';
import { allPlaceholders } from '@/lib/placeholderHomes';
import {
  EXTRA_GROUPS, FACT_GROUPS, FOCUS_KIND_OF, focusOf, OPEN_CASES, openCaseWorld, openItemsOf, REPORT_GROUPS, type OpenCase,
} from './world-question-open-cases';

const withItem = OPEN_CASES.filter((c) => c.open !== null);
const facts = OPEN_CASES.flatMap((c) => c.facts.map((fact) => ({ id: c.id, label: fact.label, c, fact })));
const notListed = OPEN_CASES.filter((c) => c.notListed);
/** The open item's name as the author reads it: a chip reads as its placeholder's name. */
const shownName = (c: OpenCase) => c.open!.name.replace(/\{\{ph:([0-9a-f-]+):[^}]*\}\}/g,
  (_, id: string) => allPlaceholders(openCaseWorld(c.world)).find((placeholder) => placeholder.id === id)!.name);

describe('the open-item cases', () => {
  it('ask three different questions for each group', () => {
    for (const group of [...FACT_GROUPS, ...EXTRA_GROUPS]) {
      const questions = OPEN_CASES.filter((c) => c.group === group).map((c) => c.question);
      expect(new Set(questions).size, group).toBe(3);
      expect(questions, group).toHaveLength(3);
    }
    for (const group of REPORT_GROUPS) expect(OPEN_CASES.filter((c) => c.group === group), group).not.toEqual([]);
    expect(FACT_GROUPS).toHaveLength(14);
    expect(new Set(OPEN_CASES.map((c) => c.id)).size).toBe(OPEN_CASES.length);
  });

  it('open an item for every question about the app or about another item', () => {
    for (const group of EXTRA_GROUPS) expect(OPEN_CASES.filter((c) => c.group === group && c.open === null), group).toEqual([]);
  });

  it('open only tabs the app has', () => {
    const known: ReadonlySet<string> = new Set(SURFACE_IDS);
    for (const c of OPEN_CASES) expect([c.editor, ...c.tabs].filter((id) => !known.has(id)), c.id).toEqual([]);
  });

  it.each(withItem)('$id: opens an item its world holds, and does not name it', (c) => {
    const item = openItemsOf(openCaseWorld(c.world), c.open!.kind).find((one) => one.id === c.open!.id);
    expect(item?.name).toBe(c.open!.name);
    const asked = c.question.toLowerCase();
    expect(asked).not.toContain(shownName(c).toLowerCase());
  });

  it('register a focus for every case with an open item', () => {
    expect(withItem.length).toBeGreaterThan(0);
    for (const c of withItem) expect(focusOf(c)?.kind, c.id).toBe(FOCUS_KIND_OF[c.open!.kind]);
    expect(withItem.filter((c) => !focusOf(c)).map((c) => c.id)).toEqual([]);
  });

  it('pin World details with no item on Overview and Openings, as their panels do, and nothing on other tabs', () => {
    const pinOf = (c: OpenCase) => (focusOf(c) === DETAILS_FOCUS ? 'details' : focusOf(c) ?? null);
    const pins = Object.fromEntries(OPEN_CASES.filter((c) => c.open === null).map((c) => [c.id, pinOf(c)]));
    expect(pins).toEqual({
      'opening-rarest': 'details', 'world-tags': 'details', 'world-intro': 'details', 'world-weather': 'details',
      'list-effects': null, 'list-stats': null, 'list-items': null, 'unlisted-author': 'details',
    });
  });

  it.each(facts)('$id: the world holds "$label", and the question does not', ({ c, fact }) => {
    const truth = fact.truth(openCaseWorld(c.world));
    expect(truth).toMatch(fact.pattern);
    if (fact.unless) expect(truth).not.toMatch(fact.unless);
    expect(c.question).not.toMatch(fact.pattern);
  });

  it('keys every name of a list the answer gives in full', () => {
    for (const { id, c, fact } of facts.filter((one) => one.fact.wholeList)) {
      const unkeyed = fact.truth(openCaseWorld(c.world)).split('\n').filter((line) => line && !c.facts.some((one) => one.pattern.test(line)));
      expect(unkeyed, id).toEqual([]);
    }
  });

  it.each(notListed)('$id: the author set the fact, so "none" is false', (c) => {
    const { truth, truthText } = c.notListed!;
    const set = truthText(openCaseWorld(c.world));
    expect(set).not.toBe('');
    if (truth) {
      expect(set).toMatch(truth.pattern);
      expect(c.question).not.toMatch(truth.pattern);
    }
  });

  it('key facts in every group but "not listed"', () => {
    for (const c of OPEN_CASES) expect(c.facts.length > 0, c.id).toBe(c.group !== 'not-listed');
    expect(notListed.map((c) => c.group)).toEqual(['not-listed', 'not-listed', 'not-listed']);
  });
});
