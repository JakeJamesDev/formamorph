import { describe, expect, it } from 'vitest';
import { holdsFullText, planReport } from './planReport';
import type { DirectionLabel, Entry, PairResult, PlanLabel, SceneLabel, SheetRecord } from './score';
import type { Mood, PlannerStep, PlanningTurn } from './shapes';

const MOTH: SheetRecord = { key: 'e:Moth', id: 'm', name: 'Moth', aliases: [], text: 'Moth keeps a blind crow. She sells tea.\ntype: Person' };
const MILL: SheetRecord = { key: 'l:Mill', id: 'l', name: 'Mill', aliases: [], text: 'A mill with a cracked wheel.' };
const FULL = 'Moth keeps a blind crow. She sells tea.';
const asks = (content: string) => ({ messages: [{ role: 'user' as const, content }] });

const turn = (id: string, mood: Mood = 'slow'): PlanningTurn => ({
  id, part: 'main', source: 'scripted', world: 'vane-hollow', mood, action: 'I wait.', past: [], locationId: 'l', hereIds: [], records: [],
});
const step = (over: Partial<PlannerStep> = {}): PlannerStep => ({
  step: 'plan', request: asks(''), reply: '', plan: '1. Moth sells coal.', unreadable: null, named: null, cut: false, promptTokens: null, replyTokens: null, ms: null, ...over,
});
const COST = { promptTokens: null, replyTokens: null, ms: null };
const entry = (t: PlanningTurn, side: Entry['side'], planner: PlannerStep[] = [step()], narration = 'Moth sells coal. The wheel is whole.', request = asks('')): Entry => ({
  side, run: 1, planned: { turn: t, arm: side as Entry['planned']['arm'], run: 1, planner, picked: [], repeatedTokens: null, request, narration, narrationCost: COST },
});

const good: PlanLabel = { id: 'p', followsAction: true, beatsFollow: true, concrete: true, broken: [] };
const COAL = { quote: 'sells coal', record: 'e:Moth', kind: 'contradicts' as const };
interface Labeled { entry: Entry; plan?: PlanLabel; scene?: SceneLabel; direction?: DirectionLabel }
const report = (all: Labeled[], results: PairResult[] = []) => {
  const of = (e: Entry) => all.find((l) => l.entry === e);
  return planReport(all.map((l) => l.entry), () => [MOTH, MILL], results, {
    plan: (e) => of(e)?.plan ?? null, scene: (e) => of(e)?.scene ?? null, direction: (e) => of(e)?.direction ?? null,
  });
};

describe('holdsFullText', () => {
  it('asks for every sentence of the description, whatever its line breaks', () => {
    expect(holdsFullText(asks('- **Moth**: Moth keeps a blind\ncrow. She sells tea.').messages, MOTH)).toBe(true);
    expect(holdsFullText(asks('Moth keeps a blind crow.').messages, MOTH)).toBe(false);
  });
});

describe('planReport', () => {
  it('counts what breaks the plans that follow the action, and the facts their request held in full', () => {
    const { broken } = report([
      { entry: entry(turn('a'), 'planner-new', [step({ request: asks(FULL) })]), plan: { ...good, broken: [COAL] } },
      { entry: entry(turn('b'), 'planner-new'), plan: { ...good, beatsFollow: false, concrete: false, broken: [{ ...COAL, kind: 'invents' }] } },
      { entry: entry(turn('c'), 'planner-new'), plan: { ...good, followsAction: false, broken: [COAL] } },
      // A quote the plan does not hold is no broken fact.
      { entry: entry(turn('d'), 'planner-new'), plan: { ...good, broken: [{ ...COAL, quote: 'sells wool' }] } },
      { entry: entry(turn('e'), 'planner-new') },
    ]);
    expect(broken).toEqual([{
      arm: 'planner-new', plans: 4, goodDirection: 3, breakingAFact: 2, leavingTheDirection: 1, vague: 1, facts: 2, contradicts: 1, invents: 1, factsShownInFull: 1,
    }]);
  });

  it("reads a two-call turn's facts against the request of its scene call", () => {
    const planner = [step({ step: 'direction', plan: 'Moth pays.', request: asks('') }), step({ step: 'scene', request: asks(FULL) })];
    expect(report([{ entry: entry(turn('a'), 'planner-two', planner), plan: { ...good, broken: [COAL] } }]).broken).toMatchObject([{ arm: 'planner-two', facts: 1, factsShownInFull: 1 }]);
  });

  it('splits the preference against Off by the plan, whichever side the pair names first', () => {
    const at = (id: string, plan: PlanLabel, mood: Mood = 'slow') => ({ entry: entry(turn(id, mood), 'planner-new'), plan });
    const pair = (t: string, sides: PairResult['sides'], score: number): PairResult => ({ turn: t, run: 1, sides, score, split: score === 0.5, similar: true, longer: null });
    const { split } = report([
      at('a', good), at('b', good, 'tense'), at('c', { ...good, broken: [COAL] }), at('d', { ...good, concrete: false }), at('e', { ...good, followsAction: false }),
    ], [
      pair('a', ['planner-new', 'off'], 1), pair('b', ['off', 'planner-new'], 1), pair('c', ['planner-new', 'off'], 0.5), pair('d', ['planner-new', 'off'], 1),
      pair('e', ['off', 'planner-new'], 0), pair('a', ['planner-new', 'planning-today'], 0),
    ]);
    expect(split.filter((s) => s.pairs).map((s) => [s.plans, s.turns, s.pairs, s.won, s.split, s.lost, s.rate.value])).toEqual([
      ['good direction, good beats', 'all', 2, 1, 0, 1, 0.5], ['good direction, good beats', 'slow', 1, 1, 0, 0, 1], ['good direction, good beats', 'tense', 1, 0, 0, 1, 0],
      ['good direction, weak beats', 'all', 2, 1, 1, 0, 0.75], ['good direction, weak beats', 'slow', 2, 1, 1, 0, 0.75],
      ['missed direction', 'all', 1, 1, 0, 0, 1], ['missed direction', 'slow', 1, 1, 0, 0, 1],
    ]);
  });

  it('splits the record errors of a scene into those its plan already breaks and those that start in narration', () => {
    const errors = [COAL, { quote: 'The wheel is whole', record: 'l:Mill', kind: 'contradicts' as const }, { quote: 'Moth', record: 'story', kind: 'contradicts' as const }];
    expect(report([
      { entry: entry(turn('a'), 'planner-new', [step()], undefined, asks(FULL)), plan: { ...good, broken: [COAL] }, scene: { id: 's', used: [], errors } },
    ]).errors).toEqual([{ arm: 'planner-new', errors: 3, storyOrCast: 1, record: 2, inPlan: 1, fromNarration: 1, inPlanShownInFull: 1, fromNarrationShownInFull: 0 }]);
  });

  it('takes a picked record as shown in full where narration hides its name', () => {
    const e = entry(turn('a'), 'planner-new', [step()], undefined, asks('Someone keeps a blind crow. Someone sells tea.'));
    e.planned.picked = [{ key: 'e:Moth', by: 'planner' }];
    const scene = { id: 's', used: [], errors: [COAL, { quote: 'The wheel is whole', record: 'l:Mill', kind: 'contradicts' as const }] };
    expect(report([{ entry: e, plan: { ...good, broken: [COAL] }, scene }]).errors).toMatchObject([{ inPlanShownInFull: 1, fromNarration: 1, fromNarrationShownInFull: 0 }]);
  });

  it('gives the directions on their own, with the turns whose plan goes another way', () => {
    const led = (id: string, follows: boolean, plan: boolean | null, mood: Mood = 'slow') => ({
      entry: entry(turn(id, mood), 'planner-two'), direction: { id: 'd', followsAction: follows }, ...(plan !== null && { plan: { ...good, followsAction: plan } }),
    });
    const { directions } = report([led('a', true, true), led('b', true, false), led('c', false, true, 'tense'), led('d', true, null, 'tense')]);
    expect(directions.map((d) => [d.turns, d.directions, d.followsAction.value, d.followsButThePlanDoesNot, d.missesButThePlanFollows])).toEqual([
      ['all', 4, 0.75, 1, 1], ['slow', 2, 1, 1, 0], ['tense', 2, 0.5, 0, 1],
    ]);
    expect(report([{ entry: entry(turn('a'), 'planner-new'), plan: good }]).directions).toEqual([]);
  });
});
