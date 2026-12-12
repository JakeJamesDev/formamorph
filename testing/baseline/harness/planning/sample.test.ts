import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sampleEntry, sampleProblems, tagCounts, writeSample } from './sample';
import type { Mood, Part, PlanningTurn, RecordUse } from './shapes';

const record = (id: string, status: RecordUse['status'], named = false): RecordUse => ({ key: `e:${id}`, id, status, named });
const turn = (id: string, part: Part, mood: Mood, named: boolean, over: Partial<PlanningTurn> = {}): PlanningTurn => ({
  id, part, mood, source: 'scripted', world: 'vane-hollow', action: 'I wait.', past: [], locationId: 'mill', hereIds: [],
  records: [record('Known', 'used', named), record('New', 'unused')], ...over,
});
/** The smallest sample that holds every rule: each tag with and without a named record, in both parts. */
const balanced = () => (['main', 'heldout'] as const).flatMap((part) => (['slow', 'tense'] as const).flatMap((mood) => [
  turn(`w/${part}-${mood}#1`, part, mood, true), turn(`w/${part}-${mood}#2`, part, mood, false),
]));

describe('sampleProblems', () => {
  it('passes a balanced sample', () => {
    expect(sampleProblems(balanced())).toEqual([]);
  });

  it('reports a turn whose only unused record is one its action names', () => {
    const [first, ...rest] = balanced();
    expect(sampleProblems([{ ...first, records: [record('New', 'unused', true)] }, ...rest])).toEqual(['w/main-slow#1 has no unused record beside the ones its action names']);
  });

  it('reports a story that feeds both parts', () => {
    expect(sampleProblems([...balanced(), turn('w/main-slow#3', 'heldout', 'slow', false)])).toEqual(['w/main-slow feeds both parts']);
  });

  it('reports a script line whose two playthroughs feed both parts', () => {
    const lines = [turn('vane-hollow/names#7', 'main', 'slow', false), turn('vane-hollow/roles#7', 'heldout', 'slow', false)];
    expect(sampleProblems([...balanced(), ...lines])).toEqual(['vane-hollow script line 7 feeds both parts']);
  });

  it('reports a turn that is in twice', () => {
    const turns = balanced();
    expect(sampleProblems([...turns, turns[0]])).toEqual(['w/main-slow#1 is in the sample twice']);
  });

  it('reports a tag a part holds only with, or only without, a named record', () => {
    const turns = balanced();
    expect(sampleProblems(turns.filter((t) => t.id !== 'w/heldout-tense#1'))).toEqual(['heldout has no tense turn with a named record']);
    expect(sampleProblems(turns.filter((t) => t.id !== 'w/main-slow#2'))).toEqual(['main has no slow turn without a named record']);
  });
});

describe('tagCounts', () => {
  it('counts each tag per part, split by source', () => {
    const turns = [...balanced(), turn('w/log#1', 'main', 'slow', true, { source: 'captured' })];
    const rows = tagCounts(turns.map(sampleEntry));
    expect(rows.find((r) => r.part === 'main' && r.tag === 'slow')).toEqual({ part: 'main', tag: 'slow', turns: 3, named: 2, unnamed: 1, captured: 1, scripted: 2 });
    expect(rows.filter((r) => r.tag === 'all').map((r) => r.turns)).toEqual([5, 4]);
    expect(rows.filter((r) => r.tag === 'named').map((r) => r.turns)).toEqual([3, 2]);
  });
});

describe('writeSample', () => {
  let dir = '';
  beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'planning-sample-')); });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

  it('writes the file once and leaves it as it was on a second write', () => {
    const file = path.join(dir, 'sample.json');
    writeSample(file, { note: 'first', turns: [] });
    expect(() => writeSample(file, { note: 'second', turns: [] })).toThrow(/EEXIST/);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ note: 'first', turns: [] });
  });
});
