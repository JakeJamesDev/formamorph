import { beforeAll, describe, expect, it } from 'vitest';
import { worldContext } from '../capturedTurns';
import { counter, deal, directionBatches, pairBatches, planBatches, sceneBatches, scenePairs, sheetRecords, storySheet } from './blind';
import { storyCases, type PlanningCase } from './cases';
import { pageItems, pickPairs, samplePage } from './samplePage';
import { defaultPairs, type Entry, type Side } from './score';
import { PLANNING_ARMS, type PlannedTurn, type PlanningTurn } from './shapes';

let cases: PlanningCase[] = [];
beforeAll(async () => {
  cases = storyCases(await worldContext('vane-hollow', [], null), {
    id: 'test', world: 'vane-hollow', part: 'main',
    turns: [
      { place: 'The Upper Market', here: ['Moth'], narration: 'You reach the market.', digest: 'You arrive.' },
      { action: 'I drink the tea.', mood: 'slow', narration: 'Bracken runs in.', digest: 'Bracken runs in.' },
      { action: 'I ask about the blackdamp.', mood: 'tense', here: ['Moth', 'Bracken'] },
    ],
  });
});

const SIDES: Side[] = ['off', 'planning-today', 'planner-new'];
const ARM_WORDS = [...PLANNING_ARMS.map((a) => a.id).filter((id) => id !== 'off'), 'off-a', 'off-b'];
const recordsOf = (turn: string) => sheetRecords(cases.find((c) => c.turn.id === turn)!);
const step = { step: 'plan' as const, request: { messages: [] }, reply: 'Records: Moth\nMoth pours tea.', plan: 'Moth pours tea.', unreadable: null, cut: false, named: [{ name: 'Moth', keys: ['e:Moth'] }], promptTokens: 1, replyTokens: 1, ms: 1 };
const entry = (turn: PlanningTurn, side: Side, run: number, over: Partial<PlannedTurn> = {}): Entry => ({
  side, run, planned: {
    turn, arm: side as PlannedTurn['arm'], run, planner: side === 'off' ? [] : [step], picked: [{ key: 'd:Blackdamp', by: 'planner' }], repeatedTokens: 5, request: { messages: [] },
    narration: `Scene ${SIDES.indexOf(side)}${run} at ${turn.id.slice(-1)}.`, narrationCost: { promptTokens: 1, replyTokens: 1, ms: 1 }, ...over,
  },
});
/** A two-call turn: a direction with its records line, and the plan of its scene call. */
const twoCalls = [{ ...step, step: 'direction' as const, reply: 'Direction: Moth pours the tea now.\nRecords: Moth', plan: 'Moth pours the tea now.' }, { ...step, step: 'scene' as const, named: null }];
const entries = (runs = [1, 2]) => cases.flatMap((c) => SIDES.flatMap((side) => runs.map((run) => entry(c.turn, side, run))));
const options = () => ({ seed: 5, size: 4, count: counter([], []) });

describe('pairBatches', () => {
  it('judges every pair once in each order, and never both in one batch', () => {
    const all = entries();
    const { found } = scenePairs(all, defaultPairs(SIDES));
    const { batches, key } = pairBatches(all, found, options());
    expect(found).toHaveLength(12);
    expect(Object.keys(key)).toHaveLength(24);
    const seen = new Map<string, { first: string; batch: string }[]>();
    for (const b of batches) for (const id of b.ids) {
      const k = key[id];
      const at = `${k.turn}|${k.run}|${k.sides.join()}`;
      seen.set(at, [...(seen.get(at) ?? []), { first: k.first, batch: b.name }]);
    }
    for (const both of seen.values()) {
      expect(new Set(both.map((x) => x.first)).size).toBe(2);
      expect(new Set(both.map((x) => x.batch)).size).toBe(2);
    }
  });

  it('prints the scenes in the order the key says', () => {
    const all = entries([1]);
    const { batches, key } = pairBatches(all, scenePairs(all, defaultPairs(SIDES)).found, options());
    const text = batches.map((b) => b.text).join('\n');
    for (const [id, k] of Object.entries(key)) {
      const item = text.slice(text.indexOf(`# ${id}\n`)).split(/\n# p\d/)[0];
      expect(item.split('## Second scene')[0]).toContain(`Scene ${SIDES.indexOf(k.first)}1 at`);
    }
  });

  it('lists a pair with an empty scene and does not judge it', () => {
    const all = entries([1]).map((e, i) => (i === 0 ? { ...e, planned: { ...e.planned, narration: ' ' } } : e));
    const { found, skipped } = scenePairs(all, defaultPairs(SIDES));
    expect(found).toHaveLength(4);
    expect(skipped).toEqual([`${cases[0].turn.id} run 1: planning-today vs off`, `${cases[0].turn.id} run 1: planner-new vs off`]);
  });
});

describe('the sheets', () => {
  it('hold no arm name, no pick and no records line', () => {
    const all = entries();
    const texts = [
      ...pairBatches(all, scenePairs(all, defaultPairs(SIDES)).found, options()).batches, ...sceneBatches(all, recordsOf, options()).batches, ...planBatches(all, recordsOf, options()).batches,
    ].map((b) => b.text).join('\n');
    for (const word of [...ARM_WORDS, 'picked', 'planner', 'Records: Moth']) expect(texts).not.toContain(word);
    expect(texts).toContain('Moth pours tea.');
  });

  it('give every arm of a turn the same unused records, under the world records', () => {
    const { batches, key } = sceneBatches(entries(), recordsOf, { ...options(), size: 100 });
    expect(batches).toHaveLength(1);
    expect(Object.keys(key)).toHaveLength(12);
    const lists = batches[0].text.split('\n').filter((l) => l.startsWith('Unused records: '));
    expect(lists).toHaveLength(2);
    expect(lists.every((l) => l.includes('d:Blackdamp'))).toBe(true);
    expect(batches[0].text).toContain('### d:Blackdamp');
  });

  it('give an arm no place of its own among the texts of a turn', () => {
    const turns = Array.from({ length: 40 }, (_, i) => ({ ...cases[0].turn, id: `${cases[0].turn.id}${i}` }));
    const all = turns.flatMap((t) => SIDES.map((side) => entry(t, side, 1)));
    const { key } = sceneBatches(all, () => recordsOf(cases[0].turn.id), options());
    const places = new Map<string, number[]>();
    const seen = new Map<string, number>();
    for (const id of Object.keys(key).sort()) {
      const { turn, side } = key[id];
      const at = seen.get(turn) ?? 0;
      seen.set(turn, at + 1);
      const counts = places.get(side) ?? [0, 0, 0];
      counts[at]++;
      places.set(side, counts);
    }
    // Thirteen of 40 is an even share of three places.
    for (const counts of places.values()) for (const n of counts) expect(n).toBeGreaterThan(4);
  });

  it('print a record as the story resolves its placeholders, and no lore turned off', () => {
    const [c] = cases;
    const records = c.turn.records.map((x) => (x.key === 'd:Blackdamp' ? { ...x, status: 'off' as const } : x));
    const sheet = sheetRecords({ ...c, turn: { ...c.turn, records }, scene: { ...c.scene, resolve: (t) => `resolved ${t}` } });
    expect(sheet).toHaveLength(records.length - 1);
    expect(sheet.every((x) => x.text.startsWith('resolved '))).toBe(true);
    expect(sheet.map((x) => x.key)).not.toContain('d:Blackdamp');
  });

  it('leave out a turn narrated without a plan, and keep a plan with a format failure', () => {
    const all = entries([1]).map((e) => (e.side === 'planner-new' ? { ...e, planned: { ...e.planned, planner: [{ ...step, unreadable: 'empty', plan: null }] } } : { ...e, planned: { ...e.planned, planner: e.planned.planner.map((s) => ({ ...s, unreadable: 'no beats label' })) } }));
    expect(Object.values(planBatches(all, recordsOf, options()).key).map((k) => k.side)).toEqual(['planning-today', 'planning-today']);
  });

  it('hold the plan of a two-call turn without its direction, and the direction on its own', () => {
    const all = [...entries([1]), ...cases.map((c) => entry(c.turn, 'planner-two', 1, { planner: twoCalls }))];
    const [plans, directions] = [planBatches(all, recordsOf, options()), directionBatches(all, recordsOf, options())];
    const text = (set: typeof plans) => set.batches.map((b) => b.text).join('\n');
    expect(Object.values(plans.key).filter((k) => k.side === 'planner-two')).toHaveLength(cases.length);
    expect(text(plans)).not.toContain('Moth pours the tea now.');
    expect(Object.values(directions.key).map((k) => k.side)).toEqual(cases.map(() => 'planner-two'));
    expect(Object.keys(directions.key).every((id) => id.startsWith('d'))).toBe(true);
    expect(text(directions)).toContain('Moth pours the tea now.');
    for (const word of [...ARM_WORDS, 'Records: Moth', 'Moth pours tea.']) expect(text(directions)).not.toContain(word);
  });

  it('leave out the plan of a two-call turn whose scene call failed, and keep its direction', () => {
    const all = [entry(cases[0].turn, 'planner-two', 1, { planner: [twoCalls[0], { ...twoCalls[1], plan: null }] }), entry(cases[0].turn, 'planner-two', 2, { planner: [{ ...twoCalls[0], plan: null }] })];
    expect(Object.keys(planBatches(all, recordsOf, options()).key)).toEqual([]);
    expect(Object.values(directionBatches(all, recordsOf, options()).key).map((k) => k.run)).toEqual([1]);
  });

  it('tell the older story in short and the latest turns whole', () => {
    const past = Array.from({ length: 6 }, (_, i) => ({ action: `Act ${i}`, narration: `Whole ${i}`, digest: `Short ${i}` }));
    const sheet = storySheet({ past, action: 'Now.' });
    expect(sheet).toContain('Earlier, in short:\n\nShort 0\n\nShort 1\n\n[Player] Act 2\n\n[Story] Whole 2');
    expect(sheet).not.toContain('Whole 1');
    expect(sheet.endsWith("[Player's action now] Now.")).toBe(true);
  });
});

describe('deal and counter', () => {
  it('keeps the items of one turn in different batches while there is room', () => {
    const items = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3'];
    const batches = deal(items, 3, (x) => x[0]);
    expect(batches.map((b) => new Set(b.map((x) => x[0])).size)).toEqual([3, 3, 3]);
    // The first batch is as short as the second when a2 comes, and it already holds turn a.
    expect(deal(['a1', 'b1', 'a2', 'c1'], 2, (x) => x[0])).toEqual([['a1', 'c1'], ['b1', 'a2']]);
    expect(deal(['a1', 'a2', 'a3'], 3, () => 'a')).toEqual([['a1', 'a2', 'a3']]);
  });

  it('numbers on from what the run already has', () => {
    const count = counter(['p0007', 's0002'], ['pairs-03']);
    expect([count.id('p'), count.id('p'), count.id('s'), count.batch('pairs'), count.batch('scenes')]).toEqual(['p0008', 'p0009', 's0003', 'pairs-04', 'scenes-01']);
  });
});

describe('the sample page', () => {
  const mood = (turn: string) => (turn.endsWith('#1') ? 'slow' as const : 'tense' as const);

  it('shares its pairs between the comparisons and the moods, with each side first as often', () => {
    const all = entries([1, 2, 3, 4]);
    const sides = defaultPairs(SIDES).slice(0, 2);
    const key = Object.values(pickPairs(scenePairs(all, sides).found, sides, mood, { count: 16, seed: 3 }));
    const count = (test: (k: typeof key[number]) => boolean) => key.filter(test).length;
    expect([count((k) => k.sides[0] === 'planning-today'), count((k) => mood(k.turn) === 'slow'), count((k) => k.first === k.sides[0])]).toEqual([8, 8, 8]);
    expect(new Set(key.map((k) => `${k.turn}|${k.run}|${k.sides.join()}`)).size).toBe(16);
  });

  it('is balanced when the count is no multiple of the comparisons', () => {
    const sides = defaultPairs(['off', 'planning-today', 'code-picked', 'planning-index', 'planner-new']);
    const found = sides.flatMap((s) => Array.from({ length: 40 }, (_, i) => ({ turn: `t${i}#${(i % 2) + 1}`, run: 1, sides: s })));
    const key = Object.values(pickPairs(found, sides, mood, { count: 20, seed: 3 }));
    expect(sides).toHaveLength(7);
    expect([key.filter((k) => mood(k.turn) === 'slow').length, key.filter((k) => k.first === k.sides[0]).length]).toEqual([10, 10]);
    expect(new Set(key.map((k) => k.turn)).size).toBe(20);
  });

  it('stops when the run has no more pairs', () => {
    const all = entries([1]);
    const sides = defaultPairs(SIDES).slice(0, 1);
    expect(Object.keys(pickPairs(scenePairs(all, sides).found, sides, mood, { count: 20, seed: 3, startAt: 4 }))).toEqual(['u005', 'u006']);
  });

  it('holds no arm name, and shows the scenes in the order the key says', () => {
    const all = entries([1]).map((e) => ({ ...e, planned: { ...e.planned, narration: `${e.planned.narration}</script>` } }));
    const sides = defaultPairs(SIDES);
    const key = pickPairs(scenePairs(all, sides).found, sides, mood, { count: 6, seed: 3 });
    const items = pageItems(key, all);
    for (const item of items) expect(item.first).toContain(`Scene ${SIDES.indexOf(key[item.id].first)}1`);
    const html = samplePage(items, {});
    for (const word of ARM_WORDS) expect(html).not.toContain(word);
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });
});
