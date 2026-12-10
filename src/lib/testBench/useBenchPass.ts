import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocale } from '@/i18n/formatLocale';
import { createWorkerClient } from '@/lib/createWorkerClient';
import { useMountedRef } from '@/lib/useMountedRef';
import { createBenchPass, type BenchPassResult, type BenchReply } from './benchPass';
import { rememberFindingKeys } from './findingKeys';
import { createWorldPatcher } from './worldMirror';
import type { Finding, RuleWorld } from './rules';

/** How still the world has to go before the pass runs again. Long enough that typing a name never
 *  triggers a pass per keystroke, short enough that the badge answers while the edit is still fresh. */
export const PASS_DEBOUNCE_MS = 400;

/** A pass's findings and publish size, or null when the pass failed. */
type PassOutcome = Pick<BenchPassResult, 'findings' | 'bytes'> | null;

/** Runs one pass: in the Bench worker, or in-thread only where no Worker exists. */
interface PassExecutor {
  /** Never rejects: a failure resolves null. */
  run(world: RuleWorld, uiLanguage: string): Promise<PassOutcome>;
  /** Drop the worker, so the next pass builds a new one and sends it the full world. */
  restart(): void;
  terminate(): void;
}

function createPassExecutor(): PassExecutor {
  if (typeof Worker === 'undefined') {
    let local: ((world: RuleWorld) => BenchPassResult) | null = null;
    return {
      async run(world) {
        try {
          const { findings, bytes } = (local ??= createBenchPass())(world);
          return { findings, bytes };
        } catch (error) {
          console.error('Test Bench check failed:', error);
          local = null;
          return null;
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
    async run(world, uiLanguage) {
      try {
        const reply = await client.run({ patch: patcher.patch(world), formatLocale: formatLocale(), uiLanguage }) as BenchReply;
        if (reply.findings && reply.keys) {
          reply.findings.forEach((finding, i) => rememberFindingKeys(finding, reply.keys![i]));
          last = reply.findings;
        }
        return { findings: last, bytes: reply.bytes };
      } catch (error) {
        if (disposed) return null;
        console.error('Test Bench check failed:', error);
        restart();
        return null;
      }
    },
    restart,
    terminate: () => { disposed = true; restart(); },
  };
}

/** Single flight: one pass at a time, and only the newest world's outcome reaches `onOutcome`. */
interface BenchRunner {
  request(world: RuleWorld, uiLanguage: string): void;
  /** Check the newest world again on a new worker. A pass in flight started after the failure, so it is
   *  already that retry. */
  retry(): void;
  terminate(): void;
}

interface PassRequest { world: RuleWorld; uiLanguage: string }

function createBenchRunner(onOutcome: (outcome: PassOutcome, uiLanguage: string) => void): BenchRunner {
  const executor = createPassExecutor();
  let newest: PassRequest | null = null;
  let inFlight: PassRequest | null = null;
  let disposed = false;
  const send = (request: PassRequest) => {
    inFlight = request;
    void executor.run(request.world, request.uiLanguage).then((outcome) => {
      inFlight = null;
      if (disposed || !newest) return;
      // An edit arrived during the pass: this outcome is stale, so the newest world goes next.
      if (newest !== request) send(newest);
      else onOutcome(outcome, request.uiLanguage);
    });
  };
  return {
    request(world, uiLanguage) {
      if (inFlight && inFlight.world === world && inFlight.uiLanguage === uiLanguage) { newest = inFlight; return; }
      newest = { world, uiLanguage };
      if (!inFlight) send(newest);
    },
    retry() {
      if (disposed || inFlight || !newest) return;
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
  /** Clear the failure and check the world again on a new worker. */
  checkAgain: () => void;
}

type BenchState = Omit<BenchCheck, 'checkAgain'>;

/**
 * The rule findings and publish size for `world`, worked out off the main thread. The first pass starts at
 * mount; later ones wait until the world has been still for `delayMs`, and the last answer stays in place
 * while one is pending. Pass a value whose identity changes only when the world data does — the editor's
 * memoized payload — because that identity is what schedules the pass. A UI Language change schedules one too,
 * since the findings are worded in it.
 */
export function useBenchPass(world: RuleWorld, delayMs = PASS_DEBOUNCE_MS): BenchCheck {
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
      runner.current?.request(world, language);
    };
    const timer = setTimeout(run, ran.current ? delayMs : 0);
    return () => clearTimeout(timer);
  }, [world, delayMs, language]);

  const checkAgain = useCallback(() => {
    setState((prev) => (prev.failed ? { ...prev, failed: false } : prev));
    runner.current?.retry();
  }, []);

  return useMemo(() => ({ ...state, checkAgain }), [state, checkAgain]);
}
