import { describe, expect, it } from 'vitest';
import { listedCounts, listedRecords, offerReport } from './armReport';
import type { Entry, PairResult, SheetRecord } from './score';
import type { Mood, PlannerStep, PlanningTurn } from './shapes';

const RECORDS: SheetRecord[] = ['Moth', 'Bracken', 'Tithe'].map((name) => ({ key: `e:${name}`, id: name, name, aliases: name === 'Tithe' ? ['lamp tax'] : [], text: name }));
const turn = (id: string, mood: Mood): PlanningTurn => ({
  id, part: 'main', source: 'scripted', world: 'vane-hollow', mood, action: 'I wait.', past: [], locationId: 'l', hereIds: [],
  records: [{ key: 'e:Moth', id: 'Moth', status: 'unused', named: false }, { key: 'e:Bracken', id: 'Bracken', status: 'used', named: false }, { key: 'e:Tithe', id: 'Tithe', status: 'unused', named: false }],
});
const step = (reply: string, keys: string[], name: PlannerStep['step'] = 'plan'): PlannerStep => ({
  step: name, request: { messages: [] }, reply, unreadable: null, named: keys.map((k) => ({ name: k, keys: [k] })), cut: false, plan: reply, promptTokens: 1, replyTokens: 1, ms: 1,
});
const entry = (t: PlanningTurn, side: Entry['side'], over: Partial<Entry['planned']>): Entry => ({
  side, run: 1, planned: { turn: t, arm: side as Entry['planned']['arm'], run: 1, planner: [], picked: [], repeatedTokens: null, request: { messages: [] }, narration: '', narrationCost: { promptTokens: 1, replyTokens: 1, ms: 1 }, ...over },
});

describe('listedRecords', () => {
  const entries = [
    entry(turn('a', 'slow'), 'planner-new', { planner: [step('Records: Moth; Tithe; Bracken\nCast:\n- Moth - here\nBeats:\n1. He pays the lamp tax.', ['e:Moth', 'e:Tithe', 'e:Bracken'])], narration: 'Moth smiles and pays.' }),
    entry(turn('b', 'tense'), 'planner-new', { planner: [step('Records: none\nBeats:\n1. Moth runs.', [])] }),
    // The direction names a record the scene's beats leave out, and the beats name one the direction does not list.
    entry(turn('b', 'tense'), 'planner-two', { planner: [step('Direction: Moth pays.\nRecords: Moth', ['e:Moth'], 'direction'), step('Cast:\n- Moth - here\nBeats:\n1. He pays the lamp tax.', [], 'scene')] }),
    entry(turn('a', 'slow'), 'planning-today', { planner: [step('Beats:\n1. Moth', ['e:Moth'])] }),
  ];
  const listed = listedRecords(entries, () => RECORDS, (e) => (e.planned.turn.id === 'a' ? ['e:Moth'] : null));

  it('follows each unused record of a record line into the beats and the scene', () => {
    expect(listed.filter((r) => r.arm === 'planner-new').map(({ turn: t, key, inBeats, sceneNames, sceneUses }) => [t, key, inBeats, sceneNames, sceneUses])).toEqual([['a', 'e:Moth', false, true, true], ['a', 'e:Tithe', true, false, false]]);
  });

  it("takes a two-call planner's records from its direction and its beats from its scene", () => {
    expect(listed.filter((r) => r.arm === 'planner-two').map(({ key, inBeats }) => [key, inBeats])).toEqual([['e:Moth', false]]);
  });

  it('counts them per planner and mood, the plans without one included', () => {
    expect(listedCounts(entries, listed)).toEqual([
      { arm: 'planner-new', turns: 'slow', plans: 1, plansListing: 1, listed: 2, notInBeats: 1, leftButNamedInScene: 1, leftButUsedInScene: 1, inBeatsAndUsedInScene: 0 },
      { arm: 'planner-new', turns: 'tense', plans: 1, plansListing: 0, listed: 0, notInBeats: 0, leftButNamedInScene: 0, leftButUsedInScene: 0, inBeatsAndUsedInScene: 0 },
      { arm: 'planner-two', turns: 'slow', plans: 0, plansListing: 0, listed: 0, notInBeats: 0, leftButNamedInScene: 0, leftButUsedInScene: 0, inBeatsAndUsedInScene: 0 },
      { arm: 'planner-two', turns: 'tense', plans: 1, plansListing: 1, listed: 1, notInBeats: 1, leftButNamedInScene: 0, leftButUsedInScene: 0, inBeatsAndUsedInScene: 0 },
    ]);
  });
});

describe('offerReport', () => {
  it('names the turns with nothing on offer, and rates the arm against Off with and without them', () => {
    const entries = [entry(turn('a', 'slow'), 'code-picked', { picked: [{ key: 'e:Moth', by: 'code' }] }), entry(turn('b', 'slow'), 'code-picked', {}), entry(turn('a', 'slow'), 'off', {})];
    const result = (id: string, side: 'code-picked' | 'planner-new', score: number): PairResult => ({ turn: id, run: 1, sides: [side, 'off'], score, split: false, similar: true, longer: null });
    const report = offerReport(entries, [result('a', 'code-picked', 1), result('b', 'code-picked', 0), result('a', 'planner-new', 0)]);
    expect(report).toMatchObject({ nothingOffered: ['b'], all: { value: 0.5, turns: 2 }, offered: { value: 1, turns: 1 } });
    const offFirst = offerReport(entries, [{ ...result('a', 'code-picked', 0), sides: ['off', 'code-picked'] }]);
    expect(offFirst.all).toMatchObject({ value: 1, turns: 1 });
  });
});
