import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocale } from '@/i18n/formatLocale';
import { createWorkerClient, WorkerTimeoutError } from '@/lib/createWorkerClient';
import { useMountedRef } from '@/lib/useMountedRef';
import { BENCH_PHASE, createBenchPass, type BenchPassResult, type BenchReply } from './benchPass';
import { rememberFindingKeys } from './findingKeys';
import { createWorldPatcher } from './worldMirror';
import type { Finding, RuleWorld } from './rules';

/** How still the world has to go before the pass runs again. Long enough that typing a name never
 *  triggers a pass per keystroke, short enough that the badge answers while the edit is still fresh. */
export const PASS_DEBOUNCE_MS = 400;

/** The longest one Bench worker phase may stay silent: the slowest rule on a publish-limit world (2.5 s) × 4 × 2. */
export const BENCH_HEARTBEAT_MS = 20_000;

/** How many times one pass restarts the worker past a newly stuck rule before the pass fails. */
export const MAX_STUCK_RERUNS = 5;

/** A pass's findings and publish size, or null when the pass failed. */
type PassOutcome = Pick<BenchPassResult, 'findings' | 'bytes'> | null;

/** One run's end: an answer, a rule that went past the heartbeat, or a failure. */
type RunResult =
  | { kind: 'done'; outcome: NonNullable<PassOutcome> }
  | { kind: 'stuck'; ruleId: string }
  | { kind: 'failed' };

const FAILED: RunResult = { kind: 'failed' };

/** The rule a timed-out worker was running, or null when it stopped outside a rule. */
function stuckRule(error: unknown): string | null {
  if (!(error instanceof WorkerTimeoutError)) return null;
  const phase = error.lastProgress;
  const prefix = BENCH_PHASE.rulePrefix;
  return typeof phase === 'string' && phase.startsWith(prefix) ? phase.slice(prefix.length) : null;
}

/** Runs one pass: in the Bench worker, or in-thread only where no Worker exists. */
interface PassExecutor {
  /** Never rejects. */
  run(world: RuleWorld, uiLanguage: string, skip: ReadonlySet<string>): Promise<RunResult>;
  /** Drop the worker, so the next pass builds a new one and sends it the full world. */
  restart(): void;
  terminate(): void;
}

function createPassExecutor(): PassExecutor {
  if (typeof Worker === 'undefined') {
    let local: ReturnType<typeof createBenchPass> | null = null;
    return {
      async run(world, _uiLanguage, skip) {
        try {
          const { findings, bytes } = (local ??= createBenchPass())(world, { skip });
          return { kind: 'done', outcome: { findings, bytes } };
        } catch (error) {
          console.error('Test Bench check failed:', error);
          local = null;
          return FAILED;
        }
      },
      restart: () => { local = null; },
      terminate: () => {},
    };
  }
  const client = createWorkerClient(
    // type:'module' — required in dev, where Vite serves the worker with bare ESM imports a classic worker rejects.
    () => new Worker(new URL('./benchWorker.ts', import.meta.url), { type: 'module' }),
  );
  const patcher = createWorldPatcher();
  // The worker's last findings. Every reply arrives in order, so a reply without findings means these.
  let last: Finding[] = [];
  const restart = () => { client.terminate(); patcher.reset(); last = []; };
  // Set at teardown: the pass it rejects is dropped without a word.
  let disposed = false;
  return {
    async run(world, uiLanguage, skip) {
      try {
        const request = { patch: patcher.patch(world), formatLocale: formatLocale(), uiLanguage, skip: [...skip] };
        const reply = await client.run(request, undefined, [], { timeoutMs: BENCH_HEARTBEAT_MS }) as BenchReply;
        if (reply.findings && reply.keys) {
          reply.findings.forEach((finding, i) => rememberFindingKeys(finding, reply.keys![i]));
          last = reply.findings;
        }
        return { kind: 'done', outcome: { findings: last, bytes: reply.bytes } };
      } catch (error) {
        if (disposed) return FAILED;
        // A timed-out worker is already gone; the patcher must also forget the mirror it held.
        restart();
        const ruleId = stuckRule(error);
        if (ruleId !== null) return { kind: 'stuck', ruleId };
        console.error('Test Bench check failed:', error);
        return FAILED;
      }
    },
    restart,
    terminate: () => { disposed = true; restart(); },
  };
}

/** Single flight: one pass at a time, and only the newest world's outcome reaches `onOutcome`. */
interface BenchRunner {
  request(world: RuleWorld, uiLanguage: string, worldKey: string): void;
  /** Check the newest world again on a new worker, its stuck rules included. A pass in flight that skips
   *  rules is followed by that retry; any other pass in flight started after the failure, so it is the retry. */
  retry(): void;
  terminate(): void;
}

interface PassRequest { world: RuleWorld; uiLanguage: string; worldKey: string }

function createBenchRunner(onOutcome: (outcome: PassOutcome, uiLanguage: string) => void): BenchRunner {
  const executor = createPassExecutor();
  // Per world, the rules that went past the heartbeat. Every later pass of that world skips them.
  const stuck = new Map<string, Set<string>>();
  let newest: PassRequest | null = null;
  let inFlight: PassRequest | null = null;
  // Check Again arrived while a pass that skips rules was in flight: run again once it settles.
  let retryAfter = false;
  let disposed = false;
  const send = (request: PassRequest, reruns = 0) => {
    inFlight = request;
    const skip = new Set(stuck.get(request.worldKey));
    void executor.run(request.world, request.uiLanguage, skip).then((result) => {
      inFlight = null;
      if (disposed || !newest) return;
      let rerun = false;
      if (result.kind === 'stuck') {
        rerun = !skip.has(result.ruleId) && reruns < MAX_STUCK_RERUNS;
        const rules = stuck.get(request.worldKey) ?? new Set<string>();
        stuck.set(request.worldKey, rules.add(result.ruleId));
      }
      if (retryAfter) {
        retryAfter = false;
        stuck.delete(newest.worldKey);
        executor.restart();
        send(newest = { ...newest });
      // An edit arrived during the pass: this outcome is stale, so the newest world goes next. A stuck rule
      // still counts against the rerun cap.
      } else if (newest !== request) send(newest, result.kind === 'stuck' ? reruns + 1 : 0);
      else if (rerun) send(request, reruns + 1);
      else onOutcome(result.kind === 'done' ? result.outcome : null, request.uiLanguage);
    });
  };
  return {
    request(world, uiLanguage, worldKey) {
      if (inFlight?.world === world && inFlight.uiLanguage === uiLanguage && inFlight.worldKey === worldKey) {
        newest = inFlight;
        return;
      }
      newest = { world, uiLanguage, worldKey };
      if (!inFlight) send(newest);
    },
    retry() {
      if (disposed || !newest) return;
      if (inFlight) {
        if (stuck.get(inFlight.worldKey)?.size) retryAfter = true;
        return;
      }
      stuck.delete(newest.worldKey);
      executor.restart();
      send(newest = { ...newest });
    },
    terminate: () => { disposed = true; executor.terminate(); },
  };
}

export interface BenchCheck {
  /** The rule findings, null until the first pass finishes and while the last pass failed. */
  findings: Finding[] | null;
  /** The world's publish size in bytes, null until the first pass finishes. A failed pass keeps the last one. */
  bytes: number | null;
  /** The UI Language the findings are worded in, null until the first pass finishes. */
  language: string | null;
  /** The last pass failed. The next world edit, or `checkAgain`, retries on a new worker. */
  failed: boolean;
  /** Clear the failure and the stuck rules, and check the world again on a new worker. */
  checkAgain: () => void;
}

type BenchState = Omit<BenchCheck, 'checkAgain'>;

/**
 * The rule findings and publish size for `world`, worked out off the main thread. The first pass starts at
 * mount; later ones wait until the world has been still for `delayMs`, and the last answer stays in place
 * while one is pending. Pass a value whose identity changes only when the world data does — the editor's
 * memoized payload — because that identity is what schedules the pass. A UI Language change schedules one too,
 * since the findings are worded in it. A rule that runs past the heartbeat stays skipped for `worldKey`'s world
 * until `checkAgain`, and shows as a timed-out finding.
 */
export function useBenchPass(world: RuleWorld, worldKey = '', delayMs = PASS_DEBOUNCE_MS): BenchCheck {
  const { i18n: { language } } = useTranslation();
  const [state, setState] = useState<BenchState>({ findings: null, bytes: null, language: null, failed: false });
  const mounted = useMountedRef();
  const runner = useRef<BenchRunner | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    const own = createBenchRunner((outcome, uiLanguage) => {
      if (!mounted.current) return;
      setState((prev) => (outcome
        ? { findings: outcome.findings, bytes: outcome.bytes, language: uiLanguage, failed: false }
        : { ...prev, findings: null, failed: true }));
    });
    runner.current = own;
    return () => { own.terminate(); runner.current = null; };
  }, [mounted]);

  useEffect(() => {
    const run = () => {
      ran.current = true;
      runner.current?.request(world, language, worldKey);
    };
    const timer = setTimeout(run, ran.current ? delayMs : 0);
    return () => clearTimeout(timer);
  }, [world, worldKey, delayMs, language]);

  const checkAgain = useCallback(() => {
    setState((prev) => (prev.failed ? { ...prev, failed: false } : prev));
    runner.current?.retry();
  }, []);

  return useMemo(() => ({ ...state, checkAgain }), [state, checkAgain]);
}
