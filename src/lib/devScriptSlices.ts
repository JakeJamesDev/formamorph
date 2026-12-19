// DEV only: the Script Chain's slice recorder. A slice is one stretch of main-thread work with no task break
// inside it. Every call site sits behind `import.meta.env.DEV`, so production builds drop this module. Each chain
// records through its own handle, so two chains that overlap in time keep their runs and host time apart.

import type { ScriptTiming } from '@/types';
import { registerDevHook } from './devRouter';

export interface RunRecord {
  programBytes: number;
  /** The QuickJS evaluation, host calls included. */
  evalMs: number;
  /** Time inside host functions other than the wait on the player. */
  hostMs: number;
  /** Time the run waited on the player's answers; `evalMs` leaves it out. */
  waitMs: number;
}

export interface SliceRecord {
  start: number;
  end: number;
  ms: number;
  /** Host-call time that began and ended inside this slice. */
  hostMs: number;
  /** `ms` without the host calls. */
  runMs: number;
  runs: number;
}

export interface ChainRecord {
  timing: ScriptTiming;
  start: number;
  end: number;
  wallMs: number;
  /** Time the chain waited for a QuickJS engine to load. */
  engineLoadMs: number;
  runs: RunRecord[];
  slices: SliceRecord[];
}

/** One live chain's side of the recorder. */
export interface ChainSlices {
  /** Marks that work is running now, so the current slice reaches this moment, or a new one starts after a break. */
  touch(): void;
  /** Makes this chain the one the next sandbox run records to; the run takes it before its first await. */
  enter(): void;
  /** The size of the program the next evaluation runs. */
  program(bytes: number): void;
  /** A host function call; call the result when it returns. */
  hostCall(): () => void;
  /** A wait on the player's answer, inside a host call; call the result when it returns. */
  waitCall(): () => void;
  /** One finished evaluation, without its waits on the player; the record takes those waits out of the host time. */
  evaluated(evalMs: number): void;
  /** A wait for an engine to load. */
  engineLoad(ms: number): void;
  /** Ends the chain. */
  end(): void;
}

const KEPT_CHAINS = 40;

export interface SliceRecorderOptions {
  now?: () => number;
  /** Detect task breaks with a MessageChannel probe. The yield seam calls `broke()` for the breaks it makes. */
  probe?: boolean;
}

export function createSliceRecorder({ now = () => performance.now(), probe = false }: SliceRecorderOptions = {}) {
  const done: ChainRecord[] = [];
  const live = new Set<ChainSlices>();
  const broken = new WeakMap<ChainSlices, boolean>();
  let entered: ChainSlices | undefined;
  // The chains inside a host call now, newest last.
  const inHost: ChainSlices[] = [];
  let channel: MessageChannel | null = null;
  let armed = false;

  const broke = () => {
    for (const chain of live) broken.set(chain, true);
  };
  const arm = () => {
    if (!channel || armed) return;
    armed = true;
    channel.port2.postMessage(0);
  };

  const begin = (timing: ScriptTiming): ChainSlices => {
    if (probe && !channel && typeof MessageChannel !== 'undefined') {
      channel = new MessageChannel();
      channel.port1.onmessage = () => {
        armed = false;
        broke();
      };
    }
    const t0 = now();
    const record: ChainRecord = { timing, start: t0, end: t0, wallMs: 0, engineLoadMs: 0, runs: [], slices: [] };
    let open: SliceRecord | null = null;
    let pendingBytes = 0;
    // Host-call time since the last evaluation finished, and the part of it spent waiting on the player.
    let pendingHostMs = 0;
    let pendingWaitMs = 0;
    let ended = false;
    const close = () => {
      if (!open) return;
      open.ms = open.end - open.start;
      open.runMs = open.ms - open.hostMs;
      record.slices.push(open);
      open = null;
    };
    const chain: ChainSlices = {
      touch() {
        if (ended) return;
        const t = now();
        if (open && !broken.get(chain)) open.end = t;
        else {
          close();
          open = { start: t, end: t, ms: 0, hostMs: 0, runMs: 0, runs: 0 };
        }
        broken.set(chain, false);
        arm();
      },
      enter() { entered = chain; },
      program(bytes) { pendingBytes = bytes; },
      hostCall() {
        chain.touch();
        const slice = open;
        const started = now();
        inHost.push(chain);
        return () => {
          inHost.splice(inHost.lastIndexOf(chain), 1);
          chain.touch();
          const ms = now() - started;
          if (slice && open === slice) slice.hostMs += ms;
          pendingHostMs += ms;
        };
      },
      waitCall() {
        const started = now();
        return () => { pendingWaitMs += now() - started; };
      },
      evaluated(evalMs) {
        chain.touch();
        const waitMs = pendingWaitMs;
        record.runs.push({ programBytes: pendingBytes, evalMs, hostMs: Math.max(0, pendingHostMs - waitMs), waitMs });
        pendingHostMs = 0;
        pendingWaitMs = 0;
        if (open) open.runs += 1;
      },
      engineLoad(ms) { record.engineLoadMs += ms; },
      end() {
        if (ended) return;
        chain.touch();
        close();
        ended = true;
        record.end = now();
        record.wallMs = record.end - record.start;
        live.delete(chain);
        if (entered === chain) entered = undefined;
        done.push(record);
        if (done.length > KEPT_CHAINS) done.shift();
        if (!live.size && channel) {
          channel.port1.close();
          channel = null;
          armed = false;
        }
      },
    };
    live.add(chain);
    chain.touch();
    return chain;
  };

  return {
    /** Starts a chain; end it through its handle. */
    begin,
    /** A task break passed: every live chain starts a new slice at its next touch. */
    broke,
    /** Takes the chain that entered last, so a run outside any chain records to none. */
    take(): ChainSlices | undefined {
      const chain = entered;
      entered = undefined;
      return chain;
    },
    /** The size of the program the next evaluation runs, for the chain that entered last. */
    program(bytes: number) {
      entered?.program(bytes);
    },
    /** A wait on the player's answer, for the chain whose host call it sits in. */
    waitCall(): () => void {
      return inHost.at(-1)?.waitCall() ?? (() => {});
    },
    chains: (): readonly ChainRecord[] => done,
    reset() {
      done.length = 0;
    },
  };
}

export const sliceRecorder = createSliceRecorder({ probe: true });

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

/** Runs, program size and evaluation time per Timing, and the longest slice, over `chains`. */
export function summarize(chains: readonly ChainRecord[]) {
  const timings = [...new Set(chains.map((chain) => chain.timing))];
  return {
    timings: Object.fromEntries(timings.map((timing) => {
      const runs = chains.filter((chain) => chain.timing === timing).flatMap((chain) => chain.runs);
      return [timing, {
        runs: runs.length,
        avgProgramKb: mean(runs.map((run) => run.programBytes)) / 1024,
        avgEvalMs: mean(runs.map((run) => run.evalMs)),
      }];
    })),
    longestSliceMs: Math.max(0, ...chains.flatMap((chain) => chain.slices.map((slice) => slice.ms))),
    engineLoadMs: chains.reduce((sum, chain) => sum + chain.engineLoadMs, 0),
  };
}

let hooked = false;

/** Exposes the record on `window.__fmDev`; call when a chain starts. */
export function hookSliceRecorder() {
  if (hooked) return;
  hooked = true;
  registerDevHook('scriptSlices', () => ({ chains: sliceRecorder.chains(), summary: summarize(sliceRecorder.chains()) }));
  registerDevHook('resetScriptSlices', () => sliceRecorder.reset());
}

/** Brackets one Script Landing with performance marks and a measure named after its Timing. */
export function markLanding(timing: ScriptTiming): () => void {
  const name = `scriptLanding:${timing}`;
  performance.mark(`${name}:start`);
  return () => {
    performance.mark(`${name}:end`);
    performance.measure(name, `${name}:start`, `${name}:end`);
  };
}
