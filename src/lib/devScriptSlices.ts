// DEV only: the Script Chain's slice recorder. A slice is one stretch of main-thread work with no task break
// inside it. Every call site sits behind `import.meta.env.DEV`, so production builds drop this module. Records go to
// the newest live chain, so two chains that overlap in time share their runs and host time.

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
  runs: RunRecord[];
  slices: SliceRecord[];
}

interface LiveChain {
  record: ChainRecord;
  open: SliceRecord | null;
  /** A task break passed since the last touch. */
  broken: boolean;
  pendingBytes: number;
  /** Host-call time since the last evaluation finished. */
  pendingHostMs: number;
  /** The part of it spent waiting on the player. */
  pendingWaitMs: number;
}

const KEPT_CHAINS = 40;

export interface SliceRecorderOptions {
  now?: () => number;
  /** Detect task breaks with a MessageChannel probe. The yield seam calls `broke()` for the breaks it makes. */
  probe?: boolean;
}

export function createSliceRecorder({ now = () => performance.now(), probe = false }: SliceRecorderOptions = {}) {
  const done: ChainRecord[] = [];
  const live: LiveChain[] = [];
  let channel: MessageChannel | null = null;
  let armed = false;

  const top = (): LiveChain | undefined => live[live.length - 1];
  const broke = () => {
    for (const chain of live) chain.broken = true;
  };
  const arm = () => {
    if (!channel || armed) return;
    armed = true;
    channel.port2.postMessage(0);
  };
  const close = (chain: LiveChain) => {
    const { open } = chain;
    if (!open) return;
    open.ms = open.end - open.start;
    open.runMs = open.ms - open.hostMs;
    chain.record.slices.push(open);
    chain.open = null;
  };
  /** Marks that work is running now, so the current slice reaches this moment, or a new one starts after a break. */
  const touch = () => {
    const chain = top();
    if (!chain) return;
    const t = now();
    if (chain.open && !chain.broken) chain.open.end = t;
    else {
      close(chain);
      chain.open = { start: t, end: t, ms: 0, hostMs: 0, runMs: 0, runs: 0 };
    }
    chain.broken = false;
    arm();
  };

  return {
    /** Starts a chain; call the result when it ends. */
    begin(timing: ScriptTiming): () => void {
      if (probe && !channel && typeof MessageChannel !== 'undefined') {
        channel = new MessageChannel();
        channel.port1.onmessage = () => {
          armed = false;
          broke();
        };
      }
      const t = now();
      const chain: LiveChain = { record: { timing, start: t, end: t, wallMs: 0, runs: [], slices: [] }, open: null, broken: false, pendingBytes: 0, pendingHostMs: 0, pendingWaitMs: 0 };
      live.push(chain);
      touch();
      return () => {
        touch();
        close(chain);
        chain.record.end = now();
        chain.record.wallMs = chain.record.end - chain.record.start;
        live.splice(live.indexOf(chain), 1);
        done.push(chain.record);
        if (done.length > KEPT_CHAINS) done.shift();
        if (!live.length && channel) {
          channel.port1.close();
          channel = null;
          armed = false;
        }
      };
    },
    touch,
    broke,
    /** The size of the program the next evaluation runs. */
    program(bytes: number) {
      const chain = top();
      if (chain) chain.pendingBytes = bytes;
    },
    /** A host function call; call the result when it returns. */
    hostCall(): () => void {
      touch();
      const chain = top();
      const slice = chain?.open;
      const t0 = now();
      return () => {
        touch();
        const ms = now() - t0;
        if (chain && slice && chain.open === slice) slice.hostMs += ms;
        if (chain) chain.pendingHostMs += ms;
      };
    },
    /** A wait on the player's answer, inside a host call; call the result when it returns. */
    waitCall(): () => void {
      const chain = top();
      const t0 = now();
      return () => {
        if (chain) chain.pendingWaitMs += now() - t0;
      };
    },
    /** One finished evaluation; `evalMs` still holds the waits, which the record takes out. */
    evaluated(evalMs: number) {
      const chain = top();
      if (!chain) return;
      touch();
      const waitMs = chain.pendingWaitMs;
      chain.record.runs.push({
        programBytes: chain.pendingBytes, evalMs: evalMs - waitMs, hostMs: Math.max(0, chain.pendingHostMs - waitMs), waitMs,
      });
      chain.pendingHostMs = 0;
      chain.pendingWaitMs = 0;
      if (chain.open) chain.open.runs += 1;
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
