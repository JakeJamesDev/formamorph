// Scores a planning run from its blind labels: the two-order preference, the records a scene uses, the errors, the
// planner's steps and the cost. Runs of one turn average first, so the turn is the unit every spread is taken over.
// Pure, so the modes and the tests share it.
import { namedRecordIds } from '@/lib/contextSelection';
import { mean, type FactError } from '../narrationAb';
import { freshRecords, namedRecords, planStep, stepFailed, stepFaulty, sum, type PlannedTurn, type PlanningArmId, type PlanningTurn } from './shapes';

/** What a comparison sets against another: an arm, or one half of an Off against Off run. */
export type Side = PlanningArmId | 'off-a' | 'off-b';
export type SidePair = readonly [Side, Side];

/** One narrated turn of a run, under the side it counts for. */
export interface Entry { side: Side; run: number; planned: PlannedTurn }

/** One turn as one side ran it: its scene, and its plan where it has one. */
export interface SceneKey { turn: string; side: Side; run: number }
/** One judgment: which two scenes it compared, and which of them came first. */
export interface PairKey { turn: string; run: number; sides: SidePair; first: Side }
/** What the blind ids stand for; kept outside the folder the labelers read. */
export interface BlindKey { pairs: Record<string, PairKey>; scenes: Record<string, SceneKey>; plans: Record<string, SceneKey>; directions: Record<string, SceneKey> }

export interface JudgeLabel { id: string; better: 'first' | 'second' }
export interface UsedFact { record: string; quote: string; fact: string }
export interface SceneLabel { id: string; used: UsedFact[]; errors: FactError[] }
export interface PlanLabel { id: string; followsAction: boolean; beatsFollow: boolean; concrete: boolean; broken: FactError[] }
/** The two-call planner's first reply, labeled on its own. */
export interface DirectionLabel { id: string; followsAction: boolean; note?: string }

/** A world record as the labelers read it. */
export interface SheetRecord { key: string; id: string; name: string; aliases: readonly string[]; text: string }

const CONTROLS = ['off', 'planning-today'] as const;

/** Every narrated turn under its side. In a noise run the odd and even Off narrations are the two sides. */
export function entriesOf(planned: readonly PlannedTurn[], noise: boolean): Entry[] {
  return planned.flatMap((p): Entry[] => {
    if (p.run === null) return [];
    if (!noise) return [{ side: p.arm, run: p.run, planned: p }];
    if (p.arm !== 'off') throw new Error(`a noise run holds only Off, and this one holds ${p.arm}`);
    return [{ side: p.run % 2 ? 'off-a' : 'off-b', run: Math.ceil(p.run / 2), planned: p }];
  });
}

/** The default comparisons: every other arm against each control, and two planner calls against one. A noise run has the one. */
export function defaultPairs(sides: readonly Side[]): SidePair[] {
  if (sides.includes('off-a')) return [['off-a', 'off-b']];
  const twoAgainstOne: SidePair = ['planner-two', 'planner-new'];
  return [
    ...CONTROLS.filter((c) => sides.includes(c)).flatMap((control) => sides.filter((s) => s !== control && s !== 'off').map((s): SidePair => [s, control])),
    ...(twoAgainstOne.every((s) => sides.includes(s)) ? [twoAgainstOne] : []),
  ];
}

/** `a:b,c:d` as pairs of sides the run holds. */
export function parsePairs(text: string, sides: readonly Side[]): SidePair[] {
  return text.split(',').map((part): SidePair => {
    const names = part.split(':').map((n) => n.trim());
    const found = names.flatMap((n) => sides.filter((s) => s === n));
    if (names.length !== 2 || found.length !== 2 || found[0] === found[1]) throw new Error(`"${part}" is not two of this run's sides: ${sides.join(', ')}`);
    return [found[0], found[1]];
  });
}

export const sceneId = (k: SceneKey) => `${k.turn}|${k.side}|${k.run}`;
export const entryId = ({ side, run, planned }: Entry) => sceneId({ turn: planned.turn.id, side, run });
/** A comparison's name, the same whichever side is written first. */
export const sidesId = (sides: readonly Side[]) => [...sides].sort().join(':');
const pairId = (k: Pick<PairKey, 'turn' | 'run' | 'sides'>) => `${k.turn}|${k.run}|${sidesId(k.sides)}`;
/** The side a pair shows second. */
export const secondOf = ({ sides, first }: Pick<PairKey, 'sides' | 'first'>): Side => (sides[0] === first ? sides[1] : sides[0]);
export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

// ---------- preference ----------

/** The shorter scene of a similar-length pair has at least this share of the longer one's words. */
export const SIMILAR_LENGTH = 0.85;

/** One pair after both orders: 1 when its first side wins both, 0 when it loses both, a half when the orders disagree. */
export interface PairResult { turn: string; run: number; sides: SidePair; score: number; split: boolean; similar: boolean; longer: number | null }

/** Joins the two orders of every pair. A pair with one order, or the same order twice, stops the score. */
export function joinOrders(key: BlindKey['pairs'], labels: ReadonlyMap<string, JudgeLabel>, words: (scene: SceneKey) => number): PairResult[] {
  const groups = new Map<string, { key: PairKey; winner: Side }[]>();
  for (const [id, k] of Object.entries(key)) {
    const label = labels.get(id);
    if (!label) throw new Error(`judgment ${id} has no label`);
    groups.set(pairId(k), [...(groups.get(pairId(k)) ?? []), { key: k, winner: label.better === 'first' ? k.first : secondOf(k) }]);
  }
  return [...groups].map(([id, both]) => {
    if (both.length !== 2 || both[0].key.first === both[1].key.first) throw new Error(`${id} was not judged once in each order`);
    const { turn, run, sides } = both[0].key;
    const score = both.filter((j) => j.winner === sides[0]).length / 2;
    const [a, b] = sides.map((side) => words({ turn, side, run }));
    return {
      turn, run, sides, score, split: score === 0.5,
      similar: Math.min(a, b) / Math.max(a, b) >= SIMILAR_LENGTH,
      longer: a === b ? null : a > b ? score : 1 - score,
    };
  });
}

// ---------- records used ----------

/** Text as a quote is matched: case, spacing, emphasis marks and curly quotes do not count. */
const plain = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[*_]/g, '').replace(/\s+/g, ' ').trim();
const holds = (text: string, quote: string) => !!plain(quote) && plain(text).includes(plain(quote));

const GLUE = new Set('a an the of in on at to by for from with and or is are was were be who that this it its he she they his her their'.split(' '));
const tokens = (text: string) => plain(text).match(/[\p{L}\p{N}']+/gu) ?? [];

/** Whether a quote says more than the record's own name. */
export function saysMoreThanName(quote: string, { name, aliases }: Pick<SheetRecord, 'name' | 'aliases'>): boolean {
  const own = new Set([name, ...aliases].flatMap(tokens).flatMap((t) => [t, `${t}'s`]));
  return tokens(quote).some((t) => !own.has(t) && !GLUE.has(t));
}

const letters = (text: string) => plain(text).replace(/ /g, '');
const SENTENCES = new Intl.Segmenter('en', { granularity: 'sentence' });

/** Where each sentence of a text ends, counted in its letters. A piece that goes on in lower case ("Go!" he says) belongs to the sentence before. */
function sentenceEnds(text: string): number[] {
  const ends: number[] = [];
  let at = 0;
  for (const { segment } of SENTENCES.segment(text)) {
    const length = letters(segment).length;
    if (!length) continue;
    at += length;
    if (ends.length && /^[^\p{L}\p{N}]*\p{Ll}/u.test(segment)) ends[ends.length - 1] = at;
    else ends.push(at);
  }
  return ends;
}

/** How many records labels count for (Q26): the ones whose quotes share a sentence of the scene count as one. */
export function usesBySentence(labels: readonly Pick<UsedFact, 'record' | 'quote'>[], scene: string): number {
  const ends = sentenceEnds(scene);
  const text = letters(scene);
  const groups: { records: Set<string>; sentences: Set<number> }[] = [];
  for (const { record, quote } of labels) {
    const from = text.indexOf(letters(quote));
    const to = from + letters(quote).length - 1;
    const mine = { records: new Set([record]), sentences: new Set(ends.flatMap((end, i) => (end > from && (ends[i - 1] ?? 0) <= to ? [i] : []))) };
    // A label that shares a record or a sentence with several groups makes them one.
    for (const other of groups.filter((g) => g.records.has(record) || [...mine.sentences].some((i) => g.sentences.has(i)))) {
      other.records.forEach((r) => mine.records.add(r));
      other.sentences.forEach((i) => mine.sentences.add(i));
      groups.splice(groups.indexOf(other), 1);
    }
    groups.push(mine);
  }
  return groups.length;
}

/** The records a text names, by key. */
export const namesIn = (text: string, records: readonly SheetRecord[]) => new Set(namedRecordIds(text, records.map((r) => ({ id: r.key, name: r.name, aliases: [...r.aliases] }))));

export interface Uses {
  /** Unused records the action does not name, with a fact in the scene. */
  fresh: string[];
  /** Unused records the action names, with a fact in the scene. */
  named: string[];
  /** What each list counts for, by sentence. A sentence with a fact from both lists counts in both. */
  freshCount: number;
  namedCount: number;
  /** Unused records the action does not name, which the scene names without using a fact. */
  nameOnly: string[];
  /** Labels that do not count, with the cause. */
  rejected: string[];
}

/** The unused records a scene uses (Q20): a label counts when its quotes are in the scene and the record, and say more than the name. */
export function usesOf(used: readonly UsedFact[], scene: string, turn: Pick<PlanningTurn, 'records'>, records: readonly SheetRecord[]): Uses {
  const sheet = new Map(records.map((r) => [r.key, r]));
  const unused = new Set(turn.records.filter((r) => r.status === 'unused').map((r) => r.key));
  const kept: UsedFact[] = [];
  const rejected: string[] = [];
  for (const u of used) {
    const record = sheet.get(u.record);
    const cause = !record || !unused.has(u.record) ? 'is no unused record of this turn'
      : !holds(scene, u.quote) ? 'quotes text the scene does not hold'
      : !holds(record.text, u.fact) ? 'quotes a fact the record does not hold'
      : !saysMoreThanName(u.quote, record) || !saysMoreThanName(u.fact, record) ? 'is a name without a fact'
      : null;
    if (cause) rejected.push(`${u.record} ${cause}`);
    else kept.push(u);
  }
  const free = new Set(freshRecords(turn).map((r) => r.key));
  const inScene = namesIn(scene, records);
  const good = new Set(kept.map((u) => u.record));
  const count = (fresh: boolean) => usesBySentence(kept.filter((u) => free.has(u.record) === fresh), scene);
  return {
    fresh: [...good].filter((k) => free.has(k)), named: [...good].filter((k) => !free.has(k)), freshCount: count(true), namedCount: count(false),
    nameOnly: [...free].filter((k) => inScene.has(k) && !good.has(k)), rejected,
  };
}

/** The errors whose quote the text holds, and the ones that do not count. */
export function checkedErrors(errors: readonly FactError[], text: string) {
  return { kept: errors.filter((e) => holds(text, e.quote)), rejected: errors.filter((e) => !holds(text, e.quote)).map((e) => `${e.record} error quotes text that is not there`) };
}

// ---------- the numbers of one narrated turn ----------

export const SCORES = [
  { id: 'freshUsed', label: 'Unused records used' },
  { id: 'namedUsed', label: 'Unused records used, named in the action' },
  { id: 'nameOnly', label: 'Unused records named without a fact' },
  { id: 'errors', label: 'Continuity and cast errors' },
  { id: 'followsAction', label: 'Direction follows the action' },
  { id: 'beatsFollow', label: 'Beats follow the direction' },
  { id: 'concrete', label: 'Beats are concrete' },
  { id: 'brokenFacts', label: 'Record facts the beats break' },
  { id: 'recordsNamed', label: 'Records the planner names' },
  { id: 'recordsMissing', label: 'Named records that do not exist' },
  { id: 'unreadable', label: 'Planner replies that leave no plan' },
  { id: 'faults', label: 'Planner replies read with a format fault' },
  { id: 'cutReplies', label: 'Planner replies cut at the token cap' },
  { id: 'emptyScene', label: 'Empty scenes' },
  { id: 'cutScene', label: 'Scenes cut at the token cap' },
  { id: 'words', label: 'Scene words' },
  { id: 'promptTokens', label: 'Prompt tokens' },
  { id: 'repeatedTokens', label: 'Repeated prompt tokens' },
  { id: 'replyTokens', label: 'Reply tokens' },
  { id: 'ms', label: 'Time (ms)' },
] as const;
export type ScoreId = typeof SCORES[number]['id'];
export type TurnScores = SceneKey & { scores: Record<ScoreId, number | null>; rejected: string[] };

/** Every score of one narrated turn; null where nothing was labeled or the endpoint gave no number. */
export function scoresOf({ side, run, planned }: Entry, records: readonly SheetRecord[], scene: SceneLabel | null, plan: PlanLabel | null): TurnScores {
  const { turn, planner, narration, narrationCost } = planned;
  const text = narration ?? '';
  const cap = planned.request.max_tokens;
  const uses = scene && usesOf(scene.used, text, turn, records);
  const errors = scene && checkedErrors(scene.errors, text);
  const broken = plan && checkedErrors(plan.broken, planStep(planner)?.plan ?? '');
  const named = planner.flatMap((s) => s.named ?? []);
  const listed = planner.some((s) => s.named);
  const yes = (v: boolean | undefined) => (v === undefined ? null : Number(v));
  const cost = (field: 'promptTokens' | 'replyTokens' | 'ms') => sum([...planner, narrationCost].map((c) => c[field]));
  return {
    turn: turn.id, side, run, rejected: [...(uses?.rejected ?? []), ...(errors?.rejected ?? []), ...(broken?.rejected ?? [])],
    scores: {
      freshUsed: uses?.freshCount ?? null,
      // A turn whose action names no unused record has nothing to count.
      namedUsed: namedRecords(turn).some((r) => r.status === 'unused') ? uses?.namedCount ?? null : null,
      nameOnly: uses?.nameOnly.length ?? null,
      errors: errors?.kept.length ?? null,
      followsAction: yes(plan?.followsAction), beatsFollow: yes(plan?.beatsFollow), concrete: yes(plan?.concrete),
      brokenFacts: broken?.kept.length ?? null,
      recordsNamed: listed ? named.length : null, recordsMissing: listed ? named.filter((n) => !n.keys.length).length : null,
      unreadable: planner.length ? planner.filter(stepFailed).length : null,
      faults: planner.length ? planner.filter(stepFaulty).length : null,
      cutReplies: planner.length ? planner.filter((s) => s.cut).length : null,
      cutScene: typeof cap === 'number' && narrationCost.replyTokens !== null ? Number(narrationCost.replyTokens >= cap) : null,
      emptyScene: Number(!text.trim()), words: text.trim() ? wordCount(text) : null,
      promptTokens: cost('promptTokens'), repeatedTokens: planned.repeatedTokens, replyTokens: cost('replyTokens'), ms: cost('ms'),
    },
  };
}

// ---------- counting by turn ----------

/** The two-sided 95% point of Student's t, by its expansion around the normal one. Within 1% from 4 degrees of freedom up. */
export function t95(df: number): number {
  if (df < 1) return Infinity;
  if (df < 4) return [12.706, 4.303, 3.182][df - 1];
  const z = 1.959964;
  return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * df ** 3);
}

/** A mean over turns. `spread` is half the width of its 95% range, null under two turns. */
export interface Estimate { value: number | null; spread: number | null; sd: number | null; turns: number }

export function estimate(perTurn: readonly number[]): Estimate {
  const turns = perTurn.length;
  const value = mean(perTurn);
  if (value === null || turns < 2) return { value, spread: null, sd: null, turns };
  const sd = Math.sqrt(perTurn.reduce((a, x) => a + (x - value) ** 2, 0) / (turns - 1));
  return { value, spread: (t95(turns - 1) * sd) / Math.sqrt(turns), sd, turns };
}

/** The mean per turn of the values given, the runs of a turn averaged first. */
export function byTurn(rows: readonly { turn: string; value: number | null }[]): Map<string, number> {
  const groups = new Map<string, number[]>();
  for (const { turn, value } of rows) if (value !== null) groups.set(turn, [...(groups.get(turn) ?? []), value]);
  return new Map([...groups].map(([turn, values]) => [turn, mean(values)!]));
}

/** One side's mean of a score. */
export const sideMean = (rows: readonly TurnScores[], side: Side, score: ScoreId): Estimate =>
  estimate([...byTurn(rows.filter((r) => r.side === side).map((r) => ({ turn: r.turn, value: r.scores[score] }))).values()]);

/** The first side's score less the second's, turn by turn, over the turns both hold. */
export function difference(rows: readonly TurnScores[], [a, b]: SidePair, score: ScoreId): Estimate {
  const [left, right] = [a, b].map((side) => byTurn(rows.filter((r) => r.side === side).map((r) => ({ turn: r.turn, value: r.scores[score] }))));
  return estimate([...left].flatMap(([turn, value]) => (right.has(turn) ? [value - right.get(turn)!] : [])));
}

export interface Preference {
  pairs: number;
  /** The first side's win rate; a pair whose orders disagree is half a win. */
  rate: Estimate;
  /** The share of pairs whose two orders disagree. */
  split: Estimate;
  /** The win rate over pairs of similar length, and how many those are. */
  similar: Estimate & { pairs: number };
  /** How often the longer scene wins. */
  longer: Estimate;
}

/** One comparison's preference over the pairs given. */
export function preference(results: readonly PairResult[]): Preference {
  const over = (list: readonly PairResult[], valueOf: (r: PairResult) => number | null) => estimate([...byTurn(list.map((r) => ({ turn: r.turn, value: valueOf(r) }))).values()]);
  const similar = results.filter((r) => r.similar);
  return {
    pairs: results.length, rate: over(results, (r) => r.score), split: over(results, (r) => Number(r.split)),
    similar: { ...over(similar, (r) => r.score), pairs: similar.length }, longer: over(results, (r) => r.longer),
  };
}

type Tags = Pick<PlanningTurn, 'id' | 'mood' | 'source' | 'part'>;
/** The turn groups a score is split by. Every tense turn is scripted, so the slow ones split by source too. */
export const GROUPS: { id: string; has: (t: Tags) => boolean }[] = [
  { id: 'all', has: () => true },
  { id: 'slow', has: (t) => t.mood === 'slow' },
  { id: 'tense', has: (t) => t.mood === 'tense' },
  { id: 'slow captured', has: (t) => t.mood === 'slow' && t.source === 'captured' },
  { id: 'slow scripted', has: (t) => t.mood === 'slow' && t.source === 'scripted' },
];

/** Every preference, mean and difference, per group of turns. */
export function reportOf(turns: readonly Tags[], results: readonly PairResult[], rows: readonly TurnScores[], pairs: readonly SidePair[]) {
  const sides = [...new Set(rows.map((r) => r.side))];
  return GROUPS.map(({ id, has }) => {
    const ids = new Set(turns.filter(has).map((t) => t.id));
    const mine = rows.filter((r) => ids.has(r.turn));
    return {
      group: id,
      preference: pairs.map((pair) => ({ pair: pair.join(' vs '), ...preference(results.filter((r) => ids.has(r.turn) && r.sides.join() === pair.join())) })),
      means: sides.map((side) => ({ side, scores: Object.fromEntries(SCORES.map((s) => [s.id, sideMean(mine, side, s.id)])) as Record<ScoreId, Estimate> })),
      differences: pairs.map((pair) => ({ pair: pair.join(' vs '), scores: Object.fromEntries(SCORES.map((s) => [s.id, difference(mine, pair, s.id)])) as Record<ScoreId, Estimate> })),
    };
  });
}

/** How far a score still moves by chance with `runs` per arm, from an estimate whose turns averaged `measured` runs. */
export const chanceSpread = ({ spread }: Estimate, runs: number, measured: number) => (spread === null ? null : spread * Math.sqrt(measured / runs));

// ---------- two labelers, and the user ----------

/** How two judges of the same batches agree. */
export function judgeAgreement(a: readonly PairResult[], b: readonly PairResult[]) {
  const other = new Map(b.map((r) => [pairId(r), r]));
  const both = a.flatMap((r) => (other.has(pairId(r)) ? [[r, other.get(pairId(r))!] as const] : []));
  const decided = both.filter(([x, y]) => !x.split && !y.split);
  return { pairs: both.length, decidedByBoth: decided.length, same: decided.filter(([x, y]) => x.score === y.score).length };
}

/** How two labelers' scene scores agree: the share of scenes with the same count, for the scores given. */
export function countAgreement(a: readonly TurnScores[], b: readonly TurnScores[], scores: readonly ScoreId[]) {
  const other = new Map(b.map((r) => [sceneId(r), r]));
  return Object.fromEntries(scores.map((s) => [s, mean(a.map((r) => {
    const [x, y] = [r.scores[s], other.get(sceneId(r))?.scores[s] ?? null];
    return x === null || y === null ? null : Number(x === y);
  }))]));
}

/** One pair on the user's page, with the side it shows first. */
export type PageKey = Record<string, PairKey>;
export type PageChoice = 'first' | 'second' | 'none';

/** The user's choices beside the judges', per comparison. No difference is counted and leaves the agreement. */
export function userAgreement(key: PageKey, choices: Readonly<Record<string, PageChoice>>, results: readonly PairResult[]) {
  const judged = new Map(results.map((r) => [pairId(r), r]));
  const rows = new Map<string, { pair: string; shown: number; chosen: number; noDifference: number; userWins: number; judgesSplit: number; compared: number; agreed: number }>();
  for (const [id, k] of Object.entries(key)) {
    const pair = k.sides.join(' vs ');
    const row = rows.get(pair) ?? { pair, shown: 0, chosen: 0, noDifference: 0, userWins: 0, judgesSplit: 0, compared: 0, agreed: 0 };
    rows.set(pair, row);
    row.shown++;
    const choice = choices[id];
    if (!choice) continue;
    if (choice === 'none') { row.noDifference++; continue; }
    row.chosen++;
    const winner = choice === 'first' ? k.first : secondOf(k);
    if (winner === k.sides[0]) row.userWins++;
    const result = judged.get(pairId(k));
    if (!result) continue;
    if (result.split) { row.judgesSplit++; continue; }
    row.compared++;
    if (winner === (result.score === 1 ? result.sides[0] : result.sides[1])) row.agreed++;
  }
  return [...rows.values()];
}
