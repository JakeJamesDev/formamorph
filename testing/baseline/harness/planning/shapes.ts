// The planning probe's shared shapes: a fixed turn, the arm ids, and the record of one planned and narrated turn,
// with the Probe Viewer records it becomes. Pure, so every mode and its tests share them.
import type { WorldKey } from '../capturedTurns';
import type { Message } from '../retrievalScore';

/** The spec's arm table, in its order; the first is the control the viewer diffs against. */
export const PLANNING_ARMS = [
  { id: 'off', description: 'Thinking off as it is today, with no plan and nothing offered' },
  { id: 'planning-today', description: "Today's Planning prompt and context, which return cast and beats" },
  { id: 'code-picked', description: 'Thinking off, plus one or two unused records that code picks and offers as optional' },
  { id: 'planning-index', description: "Today's Planning, plus the index of every record" },
  { id: 'planner-new', description: 'The new planner: story, action, index and the blocks around the player in; records used, cast and concrete beats out' },
  { id: 'planner-two', description: 'The new planner in two calls: first what happens next and the records it uses, then cast and beats from those records in full' },
  { id: 'planning-first-beat', description: "Today's Planning, and narration also gets Off's line that the action is the first beat" },
  { id: 'planning-rewrite', description: "A rewritten Planning prompt over today's context: the planner decides what happens next, in three concrete beats" },
  { id: 'planning-rewrite-beat', description: "The rewritten Planning prompt, and narration also gets Off's line that the action is the first beat" },
] as const;
export type PlanningArmId = typeof PLANNING_ARMS[number]['id'];

/** The planners that name their records, in one call and in two. */
export const NEW_PLANNERS = ['planner-new', 'planner-two'] as const satisfies readonly PlanningArmId[];
export type NewPlanner = typeof NEW_PLANNERS[number];
export const isNewPlanner = (side: string): side is NewPlanner => NEW_PLANNERS.some((s) => s === side);

/** The label a plan's beats stand under. */
export const BEATS_LABEL = /^[\s*#_-]*beats\b/im;

export type Part = 'main' | 'heldout';
/** Tense: the latest narration leaves danger, conflict or something urgent unresolved. Slow: it does not. */
export type Mood = 'slow' | 'tense';
/** Off is lore the author turned off: neither used nor unused, and never on offer. */
export type RecordStatus = 'used' | 'unused' | 'off';

/** One place, entity or lore record of the world, as a turn's story stands. */
export interface RecordUse {
  /** `l:`, `e:` or `d:` and the record's name. */
  key: string;
  id: string;
  status: RecordStatus;
  /** The turn's action names it. */
  named: boolean;
}

/** One earlier turn; the opening comes first, with START GAME as its action. */
export interface PastTurn {
  action: string;
  /** Null when the capture kept only the digest. */
  narration: string | null;
  digest: string | null;
}

/** One fixed turn: the story so far, where the player stands, who is here, and the action to answer. */
export interface PlanningTurn {
  /** `<world>/<story>#<turn>`. */
  id: string;
  part: Part;
  /** Where the story came from, so a score can be split by it. */
  source: 'captured' | 'scripted';
  world: WorldKey;
  mood: Mood;
  action: string;
  past: PastTurn[];
  locationId: string;
  hereIds: string[];
  records: RecordUse[];
}

/** The records the player's action names, lore turned off left out. */
export const namedRecords = (turn: Pick<PlanningTurn, 'records'>) => turn.records.filter((r) => r.named && r.status !== 'off');

/** Whether the player's action names a record the story can use. */
export const isNamed = (turn: Pick<PlanningTurn, 'records'>) => namedRecords(turn).length > 0;

/** The unused records the action does not name: what an arm brings in by its own choice. */
export const freshRecords = (turn: Pick<PlanningTurn, 'records'>) => turn.records.filter((r) => r.status === 'unused' && !r.named);

/** One call's cost; null where the endpoint did not report it. */
export interface CallCost { promptTokens: number | null; replyTokens: number | null; ms: number | null }

/** A name the player has not heard, which a plan shows under a label. */
export interface HiddenName { name: string; creatureOrGroup: boolean }

/** One planner call. The two-call planner has a `direction` and a `scene` step; every other planner has one `plan`. */
export interface PlannerStep extends CallCost {
  step: 'plan' | 'direction' | 'scene';
  request: Record<string, unknown> & { messages: Message[] };
  reply: string;
  /** What kept the reply from being read in full, or null. The step fails only when it leaves no plan. */
  unreadable: string | null;
  /** Each name on the reply's record line with the records it matches: none for a name no record has, two for a
   *  name two records share. Empty for an explicit "none"; null when the reply has no record line. */
  named: { name: string; keys: string[] }[] | null;
  /** The reply stopped at its token cap. */
  cut: boolean;
  /** The plan as narration got it, its record line taken out; for a `direction` step, the direction as the scene
   *  call got it. Null when nothing was left. */
  plan: string | null;
  /** Prompt tokens of the full records a `scene` step reads. */
  recordTokens?: number | null;
  /** The names this plan shows under a label, and whether each stands for a creature or a group. */
  hidden?: HiddenName[];
}

/** Whether a step left nothing to go on with, so that its turn ran without a plan. */
export const stepFailed = (step: Pick<PlannerStep, 'plan'>) => step.plan === null;
/** Whether a step's reply lacks a part, and still leaves something to go on with. */
export const stepFaulty = (step: Pick<PlannerStep, 'plan' | 'unreadable'>) => !stepFailed(step) && step.unreadable !== null;
/** The step whose plan narration reads. */
export const planStep = (planner: readonly PlannerStep[]) => planner.find((s) => s.step !== 'direction');
/** The step that names the records. */
export const recordStep = (planner: readonly PlannerStep[]) => planner.find((s) => s.step !== 'scene');

/** A record an arm put before the narrator, and what put it there. */
export interface PickedRecord { key: string; by: 'planner' | 'cast' | 'action' | 'code' }

/** One planned and narrated turn. Arms without a planner have no steps; a requests-only run has no narration. */
export interface PlannedTurn {
  turn: PlanningTurn;
  arm: PlanningArmId;
  /** 1 for an arm's first run of the turn; null when nothing was narrated. */
  run: number | null;
  planner: PlannerStep[];
  picked: PickedRecord[];
  /** Prompt tokens of the picked records that the system prompt already holds in full; null when not measured. */
  repeatedTokens: number | null;
  request: Record<string, unknown> & { messages: Message[] };
  /** The scene the narrator wrote. */
  narration: string | null;
  narrationCost: CallCost;
}

export const PLANNING_METRICS = [
  { id: 'unused', label: 'Unused', explain: 'World records no earlier narration names, the ones the action names left out.', better: 'none' },
  { id: 'used', label: 'Used', explain: 'World records an earlier narration names.', better: 'none' },
  { id: 'picked', label: 'Picked', explain: 'Records this arm put before the narrator.', better: 'none' },
  { id: 'repeatedTokens', label: 'Repeated tokens', explain: 'Prompt tokens of the picked records that the system prompt already holds in full.', better: 'lower' },
  { id: 'promptTokens', label: 'Prompt tokens', explain: 'Prompt tokens the endpoint reported, planner calls included.', better: 'lower' },
  { id: 'replyTokens', label: 'Reply tokens', explain: 'Reply tokens the endpoint reported, planner calls included.', better: 'lower' },
  { id: 'ms', label: 'Time (ms)', explain: 'Wall time of the calls, planner calls included.', better: 'lower' },
];

/** The turn facts every viewer record shows, one per line. */
export function turnInput(turn: PlanningTurn) {
  const keys = (records: readonly RecordUse[]) => records.map((r) => r.key).join(', ') || 'none';
  const held = (status: RecordStatus) => keys(turn.records.filter((r) => r.status === status));
  return {
    action: turn.action,
    tags: [turn.mood, ...(isNamed(turn) ? ['named'] : [])].join(', '),
    part: turn.part,
    source: turn.source,
    'latest narration': turn.past.at(-1)?.narration ?? turn.past.at(-1)?.digest ?? '',
    'named in the action': keys(namedRecords(turn)),
    unused: held('unused'),
    used: held('used'),
    off: held('off'),
  };
}

/** The sum, or null when one of the values is missing. */
export const sum = (values: readonly (number | null)[]) => (values.some((v) => v === null) ? null : values.reduce<number>((a, v) => a + (v ?? 0), 0));

/** The viewer records of a planned turn: the narration under its case, and each planner call under its own. */
export function viewerRecords(planned: PlannedTurn) {
  const { turn, arm, run, planner, picked, repeatedTokens, request, narration, narrationCost } = planned;
  const at = run === null ? turn.id : `${turn.id} r${run}`;
  const calls = [...planner, narrationCost];
  const count = (status: RecordStatus) => turn.records.filter((r) => r.status === status).length;
  return [
    {
      case: at, arm,
      input: {
        ...turnInput(turn),
        ...(run !== null && { run }),
        ...(picked.length && { picked: picked.map((p) => `${p.key} (${p.by})`).join(', ') }),
        ...(planner.length && { plan: planner.map((s) => s.reply).join('\n\n') }),
      },
      request, output: narration ?? '',
      metrics: {
        unused: freshRecords(turn).length, used: count('used'), picked: picked.length, repeatedTokens,
        promptTokens: sum(calls.map((c) => c.promptTokens)), replyTokens: sum(calls.map((c) => c.replyTokens)), ms: sum(calls.map((c) => c.ms)),
      },
    },
    ...planner.map((s) => ({
      case: `${at} · ${s.step}`, arm,
      input: { ...turnInput(turn), ...(s.unreadable && { unreadable: s.unreadable }), ...(s.cut && { cut: 'at the token cap' }) },
      request: s.request, output: s.reply,
      metrics: { promptTokens: s.promptTokens, replyTokens: s.replyTokens, ms: s.ms },
    })),
  ];
}
