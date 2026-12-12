// Where a planner's turns go wrong: the facts its plans break, the preference by how good its direction and beats are,
// the scene errors its plan already holds, and the two-call planner's direction on its own. Pure; the `score` mode prints it.
import type { Message } from '../retrievalScore';
import {
  byTurn, checkedErrors, estimate, sceneId, type DirectionLabel, type Entry, type Estimate, type PairResult, type PlanLabel, type SceneLabel, type SheetRecord, type Side,
} from './score';
import { planStep, PLANNING_ARMS, type Mood } from './shapes';

/** The labels of an entry's texts; null where there is none. */
export interface EntryLabels {
  plan: (e: Entry) => PlanLabel | null;
  scene: (e: Entry) => SceneLabel | null;
  direction: (e: Entry) => DirectionLabel | null;
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Whether a request holds every sentence of a record's description, its first line, and not only an index line or summary. */
export function holdsFullText(messages: readonly Message[], { text }: Pick<SheetRecord, 'text'>): boolean {
  const sent = oneLine(messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n'));
  return oneLine(text.split('\n')[0]).split(/(?<=[.!?])\s+/).every((sentence) => sent.includes(sentence));
}

type Grade = 'good direction, good beats' | 'good direction, weak beats' | 'missed direction';
const GRADES: readonly Grade[] = ['good direction, good beats', 'good direction, weak beats', 'missed direction'];
const MOODS: readonly ('all' | Mood)[] = ['all', 'slow', 'tense'];

/** Every planner arm's plans, beside the labels given. `results` are the preference pairs. */
export function planReport(entries: readonly Entry[], recordsOf: (turn: string) => readonly SheetRecord[], results: readonly PairResult[], labels: EntryLabels) {
  const graded = entries.flatMap((e) => {
    const step = planStep(e.planned.planner);
    const label = step?.plan ? labels.plan(e) : null;
    if (!step || !label) return [];
    const broken = checkedErrors(label.broken, step.plan ?? '').kept;
    const grade: Grade = !label.followsAction ? 'missed direction' : label.beatsFollow && label.concrete && !broken.length ? 'good direction, good beats' : 'good direction, weak beats';
    return [{ e, step, label, broken, grade }];
  });
  const arms = PLANNING_ARMS.map((a) => a.id).filter((arm) => graded.some((g) => g.e.side === arm));
  const of = (arm: Side) => graded.filter((g) => g.e.side === arm);
  const recordAt = (e: Entry, key: string) => recordsOf(e.planned.turn.id).find((r) => r.key === key);

  const broken = arms.map((arm) => {
    const good = of(arm).filter((g) => g.label.followsAction);
    const facts = good.flatMap((g) => g.broken.map((b) => ({ ...b, inFull: holdsIn(g.step.request.messages, recordAt(g.e, b.record)) })));
    return {
      arm, plans: of(arm).length, goodDirection: good.length, breakingAFact: good.filter((g) => g.broken.length).length,
      leavingTheDirection: good.filter((g) => !g.label.beatsFollow).length, vague: good.filter((g) => !g.label.concrete).length,
      facts: facts.length, contradicts: facts.filter((f) => f.kind === 'contradicts').length, invents: facts.filter((f) => f.kind === 'invents').length,
      factsShownInFull: facts.filter((f) => f.inFull).length,
    };
  });

  const split = arms.flatMap((arm) => {
    const gradeAt = new Map(of(arm).map((g) => [sceneId({ turn: g.e.planned.turn.id, side: arm, run: g.e.run }), g]));
    const mine = results.filter((r) => r.sides.includes(arm) && r.sides.includes('off'))
      .flatMap((r) => {
        const g = gradeAt.get(sceneId({ turn: r.turn, side: arm, run: r.run }));
        return g ? [{ turn: r.turn, grade: g.grade, mood: g.e.planned.turn.mood, value: r.sides[0] === arm ? r.score : 1 - r.score }] : [];
      });
    return GRADES.flatMap((grade) => MOODS.map((mood) => {
      const own = mine.filter((r) => r.grade === grade && (mood === 'all' || r.mood === mood));
      const count = (value: number) => own.filter((r) => r.value === value).length;
      return { arm, plans: grade, turns: mood, pairs: own.length, won: count(1), split: count(0.5), lost: count(0), rate: estimate([...byTurn(own).values()]) };
    }));
  });

  const errors = arms.map((arm) => {
    const all = entries.filter((e) => e.side === arm).flatMap((e) => {
      const plan = graded.find((g) => g.e === e);
      return checkedErrors(labels.scene(e)?.errors ?? [], e.planned.narration ?? '').kept.map((x) => ({
        ofRecord: x.record !== 'story' && x.record !== 'cast', inPlan: !!plan?.broken.some((b) => b.record === x.record),
        // A picked record stands in full, though its names may be hidden.
        inFull: e.planned.picked.some((p) => p.key === x.record) || holdsIn(e.planned.request.messages, recordAt(e, x.record)),
      }));
    });
    const record = all.filter((x) => x.ofRecord);
    const fresh = record.filter((x) => !x.inPlan);
    return {
      arm, errors: all.length, storyOrCast: all.length - record.length, record: record.length, inPlan: record.length - fresh.length, fromNarration: fresh.length,
      inPlanShownInFull: record.filter((x) => x.inPlan && x.inFull).length, fromNarrationShownInFull: fresh.filter((x) => x.inFull).length,
    };
  });

  const led = entries.flatMap((e) => {
    const label = labels.direction(e);
    return label ? [{ turn: e.planned.turn.id, mood: e.planned.turn.mood, follows: label.followsAction, plan: labels.plan(e)?.followsAction ?? null }] : [];
  });
  const directions = !led.length ? [] : MOODS.map((mood): { turns: string; directions: number; followsAction: Estimate; followsButThePlanDoesNot: number; missesButThePlanFollows: number } => {
    const own = led.filter((d) => mood === 'all' || d.mood === mood);
    return {
      turns: mood, directions: own.length, followsAction: estimate([...byTurn(own.map((d) => ({ turn: d.turn, value: Number(d.follows) }))).values()]),
      followsButThePlanDoesNot: own.filter((d) => d.follows && d.plan === false).length, missesButThePlanFollows: own.filter((d) => !d.follows && d.plan === true).length,
    };
  });

  return { broken, split, errors, directions };
}

const holdsIn = (messages: readonly Message[], record: SheetRecord | undefined) => !!record && holdsFullText(messages, record);
