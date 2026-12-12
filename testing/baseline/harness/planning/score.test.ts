import { describe, expect, it } from 'vitest';
import {
  byTurn, chanceSpread, checkedErrors, countAgreement, defaultPairs, difference, entriesOf, estimate, joinOrders, judgeAgreement, parsePairs, preference, reportOf, saysMoreThanName,
  scoresOf, sideMean, t95, userAgreement, usesBySentence, usesOf, type BlindKey, type JudgeLabel, type PairResult, type SheetRecord, type SidePair, type TurnScores,
} from './score';
import type { PlannedTurn, PlanningTurn } from './shapes';

const record = (key: string, text: string, aliases: string[] = []): SheetRecord => ({ key, id: key, name: key.slice(2), aliases, text });
const RECORDS = [
  record('e:Moth', 'Moth keeps a blind crow named Pip in her coat. She sells tea.'),
  record('e:Bracken', 'A young miner who lost two fingers to the winch.', ['the miner']),
  record('d:Tithe', 'Every tenth lamp goes to the Dome.', ['tithe', 'lamp tax']),
  record('l:Mill', 'A mill with a cracked wheel.'),
];
const turn: PlanningTurn = {
  id: 'vane-hollow/mill#2', part: 'main', source: 'scripted', world: 'vane-hollow', mood: 'tense', action: 'I ask for Bracken.',
  past: [{ action: 'START GAME', narration: 'The wheel cracks.', digest: null }], locationId: 'l:Mill', hereIds: [],
  records: [
    { key: 'l:Mill', id: 'l:Mill', status: 'used', named: false }, { key: 'e:Moth', id: 'e:Moth', status: 'unused', named: false },
    { key: 'e:Bracken', id: 'e:Bracken', status: 'unused', named: true }, { key: 'd:Tithe', id: 'd:Tithe', status: 'unused', named: false },
  ],
};
const planned = (over: Partial<PlannedTurn> = {}): PlannedTurn => ({
  turn, arm: 'off', run: 1, planner: [], picked: [], repeatedTokens: null, request: { messages: [] }, narration: 'Moth nods.', narrationCost: { promptTokens: 100, replyTokens: 10, ms: 50 }, ...over,
});
const row = (turnId: string, side: TurnScores['side'], run: number, freshUsed: number): TurnScores => ({
  turn: turnId, side, run, rejected: [],
  scores: { ...scoresOf({ side, run, planned: planned() }, RECORDS, null, null).scores, freshUsed },
});

const AB: SidePair = ['planner-new', 'off'];
/** Both orders of one pair, and the side the judge picks in each. */
const judged = (turnId: string, winners: [SidePair[number], SidePair[number]], run = 1) => {
  const pairs: BlindKey['pairs'] = {
    [`${turnId}-${run}-x`]: { turn: turnId, run, sides: AB, first: AB[0] },
    [`${turnId}-${run}-y`]: { turn: turnId, run, sides: AB, first: AB[1] },
  };
  const labels = Object.entries(pairs).map(([id, p], i): [string, JudgeLabel] => [id, { id, better: winners[i] === p.first ? 'first' : 'second' }]);
  return { pairs, labels: new Map(labels) };
};
const join = (sets: ReturnType<typeof judged>[], words: (k: { turn: string; side: string }) => number = () => 100) =>
  joinOrders(Object.assign({}, ...sets.map((s) => s.pairs)), new Map(sets.flatMap((s) => [...s.labels])), words);

describe('joinOrders', () => {
  it('gives a win for both orders, a loss for neither, and a half when the orders disagree', () => {
    const results = join([judged('a', ['planner-new', 'planner-new']), judged('b', ['off', 'off']), judged('c', ['planner-new', 'off'])]);
    expect(results.map((r) => [r.turn, r.score, r.split])).toEqual([['a', 1, false], ['b', 0, false], ['c', 0.5, true]]);
  });

  it('counts a judge who always picks the first scene as a split, not a win', () => {
    const set = judged('a', ['planner-new', 'off']);
    expect([...set.labels.values()].map((l) => l.better)).toEqual(['first', 'first']);
    expect(join([set])[0]).toMatchObject({ score: 0.5, split: true });
  });

  it('stops on a pair judged in one order, or twice in the same one', () => {
    const { pairs, labels } = judged('a', ['off', 'off']);
    const [x, y] = Object.keys(pairs);
    expect(() => joinOrders({ [x]: pairs[x] }, labels, () => 1)).toThrow('not judged once in each order');
    expect(() => joinOrders({ [x]: pairs[x], [y]: pairs[x] }, labels, () => 1)).toThrow('not judged once in each order');
    expect(() => joinOrders(pairs, new Map([[x, labels.get(x)!]]), () => 1)).toThrow(`judgment ${y} has no label`);
  });
});

describe('preference', () => {
  it('rates pairs of similar length apart, and says how many they are', () => {
    const sets = [judged('a', ['planner-new', 'planner-new']), judged('b', ['planner-new', 'planner-new']), judged('c', ['off', 'off'])];
    // Only c is close: 90 words against 100. At 80 against 100, b is not.
    const words = ({ turn: t, side }: { turn: string; side: string }) => (side === 'planner-new' ? 100 : { a: 40, b: 80, c: 90 }[t]!);
    const { rate, similar, longer } = preference(join(sets, words));
    expect(rate.value).toBeCloseTo(2 / 3);
    expect(similar).toMatchObject({ value: 0, pairs: 1 });
    expect(longer.value).toBeCloseTo(2 / 3);
  });

  it('averages the runs of a turn before it averages the turns', () => {
    // Turn a wins in all three runs, turn b loses its only one: half the turns, not three quarters of the pairs.
    const results = join([...[1, 2, 3].map((r) => judged('a', ['planner-new', 'planner-new'], r)), judged('b', ['off', 'off'])]);
    expect(preference(results)).toMatchObject({ pairs: 4, rate: { value: 0.5, turns: 2 } });
  });

  it('averages by turn how often the orders disagree too', () => {
    const results = join([...[1, 2, 3].map((r) => judged('a', ['planner-new', 'off'], r)), judged('b', ['off', 'off'])]);
    expect(preference(results).split).toMatchObject({ value: 0.5, turns: 2 });
  });
});

describe('counting by turn', () => {
  it('averages runs first, so a turn with more runs weighs no more', () => {
    const rows = [row('a', 'off', 1, 4), row('a', 'off', 2, 4), row('a', 'off', 3, 4), row('b', 'off', 1, 0)];
    expect(sideMean(rows, 'off', 'freshUsed')).toMatchObject({ value: 2, turns: 2 });
    expect([...byTurn([{ turn: 'a', value: 1 }, { turn: 'a', value: 3 }, { turn: 'a', value: null }])]).toEqual([['a', 2]]);
  });

  it('takes a difference turn by turn, over the turns both sides hold', () => {
    const rows = [row('a', 'planner-new', 1, 3), row('a', 'off', 1, 1), row('b', 'planner-new', 1, 5), row('b', 'off', 1, 3), row('c', 'planner-new', 1, 9)];
    // Both turns differ by 2, so the spread is zero though the turns themselves are far apart.
    expect(difference(rows, AB, 'freshUsed')).toMatchObject({ value: 2, spread: 0, turns: 2 });
  });

  it('gives half the 95% range as the spread, and none for one turn', () => {
    const e = estimate([0, 1, 2, 3, 4]);
    expect(e.spread).toBeCloseTo((2.776 * Math.sqrt(2.5)) / Math.sqrt(5), 2);
    expect(estimate([1]).spread).toBeNull();
    expect([t95(1), t95(5), t95(9), t95(39)].map((t) => Number(t.toFixed(2)))).toEqual([12.71, 2.57, 2.26, 2.02]);
  });

  it('shrinks chance with the square root of the runs', () => {
    const e = estimate([0, 1, 0, 1, 0, 1]);
    expect(chanceSpread(e, 1, 1)).toBeCloseTo(e.spread!);
    expect(chanceSpread(e, 4, 1)).toBeCloseTo(e.spread! / 2);
    // Turns that already averaged two runs say what two runs give, not one.
    expect(chanceSpread(e, 2, 2)).toBeCloseTo(e.spread!);
  });

  it('splits the slow turns by source', () => {
    const turns = [
      { id: 'a', mood: 'slow', source: 'captured', part: 'main' }, { id: 'b', mood: 'slow', source: 'scripted', part: 'main' }, { id: 'c', mood: 'tense', source: 'scripted', part: 'main' },
    ] as const;
    const rows = [row('a', 'off', 1, 1), row('b', 'off', 1, 3), row('c', 'off', 1, 8)];
    const means = Object.fromEntries(reportOf(turns, [], rows, []).map((g) => [g.group, g.means[0]?.scores.freshUsed.value]));
    expect(means).toEqual({ all: 4, slow: 2, tense: 8, 'slow captured': 1, 'slow scripted': 3 });
  });
});

describe('usesOf', () => {
  const pip = { record: 'e:Moth', quote: 'a crow stirs in her coat', fact: 'a blind crow named Pip in her coat' };

  it('counts a record whose fact the scene uses, named in the scene or not', () => {
    expect(usesOf([pip], 'The woman smiles; a crow  stirs in *her* coat.', turn, RECORDS)).toEqual({ fresh: ['e:Moth'], named: [], freshCount: 1, namedCount: 0, nameOnly: [], rejected: [] });
  });

  it('does not count a record the scene only names', () => {
    expect(usesOf([], 'Moth nods at the miner.', turn, RECORDS)).toEqual({ fresh: [], named: [], freshCount: 0, namedCount: 0, nameOnly: ['e:Moth'], rejected: [] });
    const label = { record: 'e:Moth', quote: 'Moth', fact: 'Moth' };
    expect(usesOf([label], 'Moth nods.', turn, RECORDS)).toEqual({ fresh: [], named: [], freshCount: 0, namedCount: 0, nameOnly: ['e:Moth'], rejected: ['e:Moth is a name without a fact'] });
    expect(usesOf([{ ...label, quote: 'Moth nods' }], 'Moth nods.', turn, RECORDS).rejected).toEqual(['e:Moth is a name without a fact']);
    expect(saysMoreThanName('the lamp tax', RECORDS[2])).toBe(false);
    expect(saysMoreThanName("Moth's blind crow", RECORDS[0])).toBe(true);
  });

  it('keeps a record the action names apart', () => {
    const used = [pip, { record: 'e:Bracken', quote: 'two fingers gone', fact: 'lost two fingers' }];
    expect(usesOf(used, 'Two fingers gone, he waves. A crow stirs in her coat.', turn, RECORDS)).toMatchObject({ fresh: ['e:Moth'], named: ['e:Bracken'], rejected: [] });
  });

  it('rejects a quote the scene or the record does not hold, and a record already used', () => {
    const scene = 'A crow stirs in her coat by the cracked wheel.';
    expect(usesOf([{ ...pip, quote: 'a raven stirs' }], scene, turn, RECORDS).rejected).toEqual(['e:Moth quotes text the scene does not hold']);
    expect(usesOf([{ ...pip, fact: 'a blind raven' }], scene, turn, RECORDS).rejected).toEqual(['e:Moth quotes a fact the record does not hold']);
    expect(usesOf([{ record: 'l:Mill', quote: 'cracked wheel', fact: 'cracked wheel' }], scene, turn, RECORDS).rejected).toEqual(['l:Mill is no unused record of this turn']);
  });
});

describe('usesBySentence', () => {
  const scene = '*She* pours tea, and the tenth lamp goes to the Dome. "Two fingers!" he shouts. A crow stirs.\n\nThe wheel cracks';
  const count = (...quotes: string[]) => usesBySentence(quotes.map((quote, i) => ({ record: `r${i}`, quote })), scene);

  it('counts records one sentence fits as one, and records of two sentences as two', () => {
    expect(count('She pours tea', 'the tenth lamp')).toBe(1);
    expect(count('She pours tea', 'A crow stirs')).toBe(2);
    expect(count('A crow stirs', 'the wheel cracks')).toBe(2);
    expect(count()).toBe(0);
  });

  it('reads speech and the words that close it as one sentence', () => {
    expect(count('two fingers', 'he shouts')).toBe(1);
  });

  it('joins what a quote over two sentences touches, and counts a record once wherever it stands', () => {
    expect(count('pours tea', 'he shouts', 'to the Dome. "Two fingers')).toBe(1);
    expect(usesBySentence([{ record: 'a', quote: 'pours tea' }, { record: 'a', quote: 'A crow stirs' }], scene)).toBe(1);
  });
});

describe('scoresOf', () => {
  it('counts a sentence that fits several records as one, for the action\'s records and the others apart', () => {
    const narration = 'A crow stirs in her coat as the tenth lamp goes past the man with two fingers gone.';
    const used = [
      { record: 'e:Moth', quote: 'A crow stirs in her coat', fact: 'a blind crow' }, { record: 'd:Tithe', quote: 'the tenth lamp', fact: 'Every tenth lamp' },
      { record: 'e:Bracken', quote: 'two fingers gone', fact: 'lost two fingers' },
    ];
    expect(usesOf(used, narration, turn, RECORDS)).toMatchObject({ fresh: ['e:Moth', 'd:Tithe'], named: ['e:Bracken'], rejected: [] });
    expect(scoresOf({ side: 'off', run: 1, planned: planned({ narration }) }, RECORDS, { id: 's', used, errors: [] }, null).scores).toMatchObject({ freshUsed: 1, namedUsed: 1 });
    expect(scoresOf({ side: 'off', run: 1, planned: planned({ narration }) }, RECORDS, { id: 's', used: used.slice(0, 2), errors: [] }, null).scores).toMatchObject({ freshUsed: 1, namedUsed: 0 });
  });

  it('leaves an error out when its quote is not in the scene', () => {
    const error = { quote: 'Moth nods', record: 'e:Moth', kind: 'invents' as const };
    expect(checkedErrors([error, { ...error, quote: 'Moth sings' }], 'Moth nods.')).toEqual({ kept: [error], rejected: ['e:Moth error quotes text that is not there'] });
  });

  it('counts format failures and cost from the run record, and names that match no record', () => {
    const step = { step: 'plan' as const, request: { messages: [] }, reply: '', plan: null, unreadable: 'no beats', cut: true, named: [{ name: 'Moth', keys: ['e:Moth'] }, { name: 'Mothra', keys: [] }], promptTokens: 40, replyTokens: 5, ms: 20 };
    const { scores } = scoresOf({ side: 'planner-new', run: 1, planned: planned({ arm: 'planner-new', planner: [step], narration: ' ' }) }, RECORDS, null, null);
    expect(scores).toMatchObject({ unreadable: 1, cutReplies: 1, emptyScene: 1, recordsNamed: 2, recordsMissing: 1, promptTokens: 140, replyTokens: 15, ms: 70, words: null, freshUsed: null });
    const bare = scoresOf({ side: 'off', run: 1, planned: planned() }, RECORDS, null, null).scores;
    expect(bare).toMatchObject({ unreadable: null, recordsNamed: null, recordsMissing: null, emptyScene: 0, words: 2, cutReplies: null });
    const at = (max: number) => scoresOf({ side: 'off', run: 1, planned: planned({ request: { messages: [], max_tokens: max } }) }, RECORDS, null, null).scores.cutScene;
    expect([at(10), at(1024)]).toEqual([1, 0]);
  });

  it('counts a fault apart from a failure, over both calls of a turn', () => {
    const step = { request: { messages: [] }, reply: '', cut: false, named: null, promptTokens: 40, replyTokens: 5, ms: 20 };
    const direction = { ...step, step: 'direction' as const, plan: 'Moth pays.', unreadable: 'no record line' };
    const scores = (...planner: PlannedTurn['planner']) => scoresOf({ side: 'planner-two', run: 1, planned: planned({ arm: 'planner-two', planner }) }, RECORDS, null, null).scores;
    expect(scores(direction, { ...step, step: 'scene', plan: null, unreadable: '503 busy' })).toMatchObject({ unreadable: 1, faults: 1, promptTokens: 180 });
    expect(scores(direction, { ...step, step: 'scene', plan: 'Moth pays.', unreadable: null })).toMatchObject({ unreadable: 0, faults: 1 });
    expect(scores({ ...direction, plan: null, unreadable: 'no direction' })).toMatchObject({ unreadable: 1, faults: 0 });
  });

  it('checks the quote of a broken fact against the plan of the scene call, not the direction', () => {
    const step = { request: { messages: [] }, reply: '', cut: false, named: null, unreadable: null, promptTokens: 40, replyTokens: 5, ms: 20 };
    const planner = [{ ...step, step: 'direction' as const, plan: 'Moth sells her crow.' }, { ...step, step: 'scene' as const, plan: '1. Bracken holds up five fingers.' }];
    const broken = [{ quote: 'sells her crow', record: 'e:Moth', kind: 'invents' as const }, { quote: 'five fingers', record: 'e:Bracken', kind: 'contradicts' as const }];
    const { scores, rejected } = scoresOf({ side: 'planner-two', run: 1, planned: planned({ arm: 'planner-two', planner }) }, RECORDS, null, { id: 'p', followsAction: true, beatsFollow: true, concrete: true, broken });
    expect(scores.brokenFacts).toBe(1);
    expect(rejected).toEqual(['e:Moth error quotes text that is not there']);
  });

  it('has no score for named records on a turn whose action names none', () => {
    const label = { id: 's', used: [], errors: [] };
    const free = { ...turn, records: turn.records.map((r) => ({ ...r, named: false })) };
    expect(scoresOf({ side: 'off', run: 1, planned: planned() }, RECORDS, label, null).scores.namedUsed).toBe(0);
    expect(scoresOf({ side: 'off', run: 1, planned: planned({ turn: free }) }, RECORDS, label, null).scores.namedUsed).toBeNull();
  });
});

describe('sides and comparisons', () => {
  it('reads the odd and even Off runs of a noise run as its two sides', () => {
    const runs = [1, 2, 3, 4].map((run) => planned({ run }));
    expect(entriesOf(runs, true).map((e) => [e.side, e.run])).toEqual([['off-a', 1], ['off-b', 1], ['off-a', 2], ['off-b', 2]]);
    expect(entriesOf(runs, false).map((e) => e.side)).toEqual(['off', 'off', 'off', 'off']);
    expect(() => entriesOf([planned({ arm: 'code-picked' })], true)).toThrow('holds only Off');
  });

  it('sets every other arm against each control, and takes more by name', () => {
    const sides = ['off', 'planning-today', 'code-picked', 'planning-index', 'planner-new'] as const;
    expect(defaultPairs(sides).map((p) => p.join(':'))).toEqual([
      'planning-today:off', 'code-picked:off', 'planning-index:off', 'planner-new:off', 'code-picked:planning-today', 'planning-index:planning-today', 'planner-new:planning-today',
    ]);
    expect(defaultPairs(['off', 'planning-today', 'planner-new', 'planner-two']).map((p) => p.join(':'))).toEqual([
      'planning-today:off', 'planner-new:off', 'planner-two:off', 'planner-new:planning-today', 'planner-two:planning-today', 'planner-two:planner-new',
    ]);
    expect(defaultPairs(['off-a', 'off-b'])).toEqual([['off-a', 'off-b']]);
    expect(parsePairs('code-picked:planner-new', sides)).toEqual([['code-picked', 'planner-new']]);
    expect(() => parsePairs('code-picked:nobody', sides)).toThrow("is not two of this run's sides");
  });
});

describe('agreement', () => {
  const result = (turnId: string, score: number): PairResult => ({ turn: turnId, run: 1, sides: AB, score, split: score === 0.5, similar: true, longer: null });

  it('compares two judges on the pairs both decided', () => {
    expect(judgeAgreement([result('a', 1), result('b', 0), result('c', 0.5)], [result('a', 1), result('b', 1), result('c', 1)])).toEqual({ pairs: 3, decidedByBoth: 2, same: 1 });
    expect(countAgreement([row('a', 'off', 1, 2), row('b', 'off', 1, 0)], [row('a', 'off', 1, 2), row('b', 'off', 1, 1)], ['freshUsed'])).toEqual({ freshUsed: 0.5 });
  });

  it('counts No difference and leaves it out of the rate, as it does a pair the judges split', () => {
    const key = {
      u1: { turn: 'a', run: 1, sides: AB, first: AB[1] }, u2: { turn: 'b', run: 1, sides: AB, first: AB[0] }, u3: { turn: 'c', run: 1, sides: AB, first: AB[0] },
      u4: { turn: 'd', run: 1, sides: AB, first: AB[0] }, u5: { turn: 'e', run: 1, sides: AB, first: AB[0] },
    };
    const results = [result('a', 1), result('b', 0), result('c', 0.5), result('d', 1), result('e', 1)];
    // u1 shows Off first, so its second scene is the planner's.
    expect(userAgreement(key, { u1: 'second', u2: 'first', u3: 'first', u4: 'none' }, results)).toEqual([
      { pair: 'planner-new vs off', shown: 5, chosen: 3, noDifference: 1, userWins: 3, judgesSplit: 1, compared: 2, agreed: 1 },
    ]);
  });

  it('matches a page pair to its judgment whichever side is written first', () => {
    const key = { u1: { turn: 'a', run: 1, sides: ['off', 'planner-new'] as const, first: 'off' as const } };
    expect(userAgreement(key, { u1: 'second' }, [result('a', 1)])[0]).toMatchObject({ compared: 1, agreed: 1, userWins: 0 });
  });
});
