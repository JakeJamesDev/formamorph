// What the scored run reports beside the scores: the records the new planner lists and does not use, and the turns
// where the code-picked arm has nothing to offer. Pure; the `score` mode prints it.
import { namesIn, preference, sidesId, type Entry, type PairResult, type SheetRecord } from './score';
import { BEATS_LABEL, type Mood, type PlannerStep } from './shapes';

/** One unused record on a plan's record line, and where it went from there. */
export interface ListedRecord {
  turn: string;
  run: number;
  mood: Mood;
  key: string;
  /** The plan's beats name it. */
  inBeats: boolean;
  /** The scene names it. */
  sceneNames: boolean;
  /** The scene uses a fact from it; null when the scene has no label. */
  sceneUses: boolean | null;
}

/** The reply from its Beats label on, or nothing where it has none. */
const beatsOf = ({ reply }: Pick<PlannerStep, 'reply'>) => reply.split(BEATS_LABEL).slice(1).join('\n');

/** Every unused record the new planner listed. `usesOf` gives the records a scene uses, or null without a label. */
export function listedRecords(entries: readonly Entry[], recordsOf: (turn: string) => readonly SheetRecord[], usesOf: (e: Entry) => readonly string[] | null): ListedRecord[] {
  return entries.filter((e) => e.side === 'planner-new').flatMap((e) => {
    const { turn, planner, narration } = e.planned;
    const unused = new Set(turn.records.filter((r) => r.status === 'unused').map((r) => r.key));
    const listed = new Set(planner.flatMap((s) => s.named ?? []).flatMap((n) => n.keys).filter((k) => unused.has(k)));
    const records = recordsOf(turn.id);
    const [beats, scene, uses] = [namesIn(planner.map(beatsOf).join('\n'), records), namesIn(narration ?? '', records), usesOf(e)];
    return [...listed].map((key): ListedRecord => ({
      turn: turn.id, run: e.run, mood: turn.mood, key, inBeats: beats.has(key), sceneNames: scene.has(key), sceneUses: uses && uses.includes(key),
    }));
  });
}

/** The listed records counted per mood: how many plans list one, and what becomes of those the beats leave out. */
export function listedCounts(entries: readonly Entry[], listed: readonly ListedRecord[]) {
  const plans = entries.filter((e) => e.side === 'planner-new' && e.planned.planner.length);
  return (['slow', 'tense'] as const).map((mood) => {
    const mine = listed.filter((r) => r.mood === mood);
    const left = mine.filter((r) => !r.inBeats);
    return {
      turns: mood, plans: plans.filter((e) => e.planned.turn.mood === mood).length, plansListing: new Set(mine.map((r) => `${r.turn}|${r.run}`)).size,
      listed: mine.length, notInBeats: left.length,
      leftButNamedInScene: left.filter((r) => r.sceneNames).length, leftButUsedInScene: left.filter((r) => r.sceneUses).length,
      inBeatsAndUsedInScene: mine.filter((r) => r.inBeats && r.sceneUses).length,
    };
  });
}

/** The turns where the code-picked arm offered nothing, so that it sent the Off request, and its preference with and without them. */
export function offerReport(entries: readonly Entry[], results: readonly PairResult[]) {
  const mine = entries.filter((e) => e.side === 'code-picked');
  const empty = new Set(mine.filter((e) => !e.planned.picked.length).map((e) => e.planned.turn.id));
  const pairs = results.filter((r) => sidesId(r.sides) === sidesId(['code-picked', 'off']))
    .map((r) => (r.sides[0] === 'off' ? { ...r, score: 1 - r.score } : r));
  return { nothingOffered: [...empty].sort(), all: preference(pairs).rate, offered: preference(pairs.filter((r) => !empty.has(r.turn))).rate };
}
