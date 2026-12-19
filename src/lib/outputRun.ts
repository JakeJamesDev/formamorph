import type { PlayerStat } from '@/types';
import type { NarrationListener } from './aiRequest/narrationStream';
import type { SentenceRewrite } from './aiRequest/narrationRewrite';
import { filledScriptsAt } from './scripts';
import { noticeHost, silentPrompts } from './scriptPrompts';
import type { ScriptImageTell } from './scriptTells';
import { landsNothingOn, reportChainFailure } from './chainFailure';
import { isSandboxFailed } from './scriptSandbox';
import {
  afterRun, chainedResult, runStatCodeTurn, timingStartOf, withSwitchRuns, type ReplayedTrigger, type ScriptTrigger, type StatCodeTurn, type StatCodeTurnResult,
} from './statCodeTurn';

/**
 * One reply's During AI Output run. Each completed sentence runs the turn's armed output triggers, then the
 * world's and every owner's output scripts one by one, each over what the scripts and sentences before it left, so
 * what they write sums across the reply. The run holds those writes back: `result` lays them out as one result, which
 * lands with the turn's After batch.
 */
export interface OutputRun {
  /** Rewrites one sentence. Calls must not overlap, which the sentence rewrite's queue guarantees. */
  rewrite: SentenceRewrite;
  /** Hears the Narration Stream: a retract drops every write so far, a run still in progress included (Q9). */
  listener: NarrationListener;
  /** What every sentence so far wrote, as one run's result over the turn's starting state. Null before the
   *  first sentence ran. */
  result: () => StatCodeTurnResult | null;
  /** `result` with the switch runs its trait switches fire, which land with it in the After batch (Q42, Q47). */
  landing: () => Promise<StatCodeTurnResult | null>;
  /** An On Call run landed during the reply: later sentences and the landing read what it left. */
  onCallLanded: (result: StatCodeTurnResult) => void;
  /** The images the reply's sentences showed so far, in call order, each anchored to its sentence. */
  shows: () => readonly ScriptImageTell[];
}

/** Whether any script of the timing has code to run: the world's, or an enabled stat's of any owner. */
const hasOutputScripts = ({ worldScripts, state }: StatCodeTurn): boolean => {
  const enabledStat = (enabled: Readonly<Record<string, boolean>>) => (stat: PlayerStat) =>
    enabled[stat.id] !== false && filledScriptsAt(stat, 'output').length > 0;
  return filledScriptsAt({ scripts: worldScripts }, 'output').length > 0
    || state.stats.some(enabledStat(state.enabled))
    || (state.owners ?? []).some((owner) => owner.stats.some(enabledStat(owner.enabled)));
};

export interface OutputRunOptions {
  /** How many of the reply's sentences the reveal has put on screen. Absent, each sentence shows as it passes. */
  released?: () => number;
  /** The turn's armed output triggers, read at each sentence. Present ⇒ the run opens with no output script. */
  triggers?: () => readonly ScriptTrigger[];
  /** Hears the shown images whenever they change: a sentence showed one, or a retract dropped them (Q24). */
  onShows?: (shows: readonly ScriptImageTell[]) => void;
}

/** The run of one reply's sentences over `turn`; null when the turn has no output script and no trigger source. */
export function openOutputRun(
  turn: StatCodeTurn, { released = () => Number.POSITIVE_INFINITY, triggers, onShows }: OutputRunOptions = {},
): OutputRun | null {
  if (!triggers && !hasOutputScripts(turn)) return null;
  let start = turn;
  let now = turn;
  // The timing begins at the reply's first sentence, so every sentence's `previous` reads it (Q27).
  const began = timingStartOf(turn.state);
  const steps: StatCodeTurnResult[] = [];
  let shows: readonly ScriptImageTell[] = [];
  // Bumped on a retract, so a sentence run that was in progress then leaves no write.
  let round = 0;
  // The round a failed sandbox stopped: its sentences stay as streamed, and it lands nothing.
  let failedRound: number | null = null;

  const listener: NarrationListener = (event) => {
    if (event.type !== 'retract') return;
    round += 1;
    now = start;
    steps.length = 0;
    if (shows.length) {
      shows = [];
      onShows?.(shows);
    }
  };

  const rewrite: SentenceRewrite = async (sentence, { index, full, earlier }) => {
    const mine = round;
    if (failedRound === mine) return sentence;
    const shown = Math.min(released(), earlier.length);
    const narration = { sentence, full, index, sent: earlier.slice(0, shown), buffered: earlier.slice(shown) };
    // A show keeps its image when its script later fails, as a tell does (Q25).
    const showed: ScriptImageTell[] = [];
    const prompts = noticeHost(silentPrompts, {
      onTell: () => {},
      onToast: () => {},
      onShow: ({ mediaId, size, wrap }) => { showed.push({ image: mediaId, size, wrap, sentence: index, timing: 'output' }); },
    });
    const retracted = () => mine !== round;
    let step: StatCodeTurnResult;
    try {
      step = await runStatCodeTurn({ ...now, timing: 'output', narration, triggers: triggers?.(), timingStart: began, prompts, stop: retracted });
    } catch (error) {
      if (isSandboxFailed(error) && mine === round) {
        failedRound = mine;
        steps.length = 0;
        reportChainFailure('Error running During AI Output scripts:', error);
      }
      if (landsNothingOn(error)) return sentence;
      throw error;
    }
    if (retracted()) return sentence;
    if (showed.length) {
      shows = [...shows, ...showed];
      onShows?.(shows);
    }
    steps.push(step);
    now = afterRun(now, step);
    return step.sentence ?? sentence;
  };

  const result = (): StatCodeTurnResult | null => (steps.length && failedRound !== round ? chainedResult(start, steps, now) : null);
  const landing = async (): Promise<StatCodeTurnResult | null> => {
    const ran = result();
    return ran && withSwitchRuns(start, ran);
  };
  const onCallLanded = (landed: StatCodeTurnResult) => {
    start = afterRun(start, landed);
    now = afterRun(now, landed);
  };

  return { rewrite, listener, result, landing, onCallLanded, shows: () => shows };
}

/** A finished run's saved `writes` laid on over `turn` with no output script run, and the runs its switches and
 *  inventory writes fire, as `landing` answers them. */
export const replayOutputRun = async (turn: StatCodeTurn, writes: readonly ReplayedTrigger[]): Promise<StatCodeTurnResult> =>
  withSwitchRuns(turn, await runStatCodeTurn({ ...turn, timing: 'output', replayed: writes, triggersOnly: true }));
