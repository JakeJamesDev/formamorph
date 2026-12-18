// DEV only: the Worker spike's capture; each real run keeps its program, every HOST_READ answer and its other hook answers.

import { registerDevHook } from './devRouter';
import type { SpikeHostData } from './devWorkerSpike.worker';
import type { SandboxEngine, SandboxHostFunction } from './scriptSandbox';

export const spikeSettings = { capture: false };

export interface CapturedRun {
  engine: SandboxEngine;
  program: string;
  data: SpikeHostData;
  slots: number;
  /** Bytes of every slot's answer: what shipping all of them carries. */
  shippedBytes: number;
  /** Bytes of the slots the run read. */
  readBytes: number;
  readSlots: number;
  /** Building every slot's answer on the main thread, before the run. */
  buildAllMs: number;
  /** The share of it for the slots the run read, which the run builds today too. */
  demandBuildMs: number;
  slotErrors: number;
  /** The run on the main thread with its answers shipped, waits on the player left out. */
  mainEvalMs: number;
  /** What the run returned, to compare with the Worker's. */
  result: unknown;
}

const KEPT = 120;
const runs: CapturedRun[] = [];

const textOf = (vm: Parameters<SandboxHostFunction>[0], returned: Awaited<ReturnType<SandboxHostFunction>>): string | null => {
  if (!returned || 'error' in returned) return null;
  return vm.typeof(returned) === 'string' ? vm.getString(returned) : null;
};

export interface SpikeCaptureInput {
  engine: SandboxEngine;
  program: string;
  hostFunctions: Readonly<Record<string, SandboxHostFunction>>;
  readHook: string;
  slotCount: number;
  answerSlot: (at: number) => string;
}

/** Null while capture is off. `begin` builds every slot; `end` stores the run, reading its result through `dump`. */
export function beginSpikeCapture(input: SpikeCaptureInput) {
  if (!spikeSettings.capture) return null;
  const { engine, program, readHook, slotCount, answerSlot } = input;
  const reads: string[] = new Array<string>(slotCount);
  const buildMs: number[] = new Array<number>(slotCount).fill(0);
  const readSlots = new Set<number>();
  const calls: Record<string, (string | null)[]> = {};
  const promptHooks = new Set<string>();
  let waitedMs = 0;
  let slotErrors = 0;
  let buildAllMs = 0;
  let startedAt = 0;

  const hostFunctions: Record<string, SandboxHostFunction> = {};
  for (const [name, fn] of Object.entries(input.hostFunctions)) {
    if (name === readHook) continue;
    calls[name] = [];
    hostFunctions[name] = (vm, ...args) => {
      const returned = fn(vm, ...args);
      if (returned instanceof Promise) {
        promptHooks.add(name);
        const started = performance.now();
        return returned.then((answer) => {
          waitedMs += performance.now() - started;
          calls[name].push(textOf(vm, answer));
          return answer;
        });
      }
      calls[name].push(textOf(vm, returned));
      return returned;
    };
  }
  hostFunctions[readHook] = (vm, slot) => {
    const at = vm.getNumber(slot);
    readSlots.add(at);
    return vm.newString(reads[at] ?? 'null');
  };

  return {
    hostFunctions,
    begin: () => {
      const start = performance.now();
      // From the last slot down: a lazy map's "all" slot comes after its entries' slots and reads as null for any
      // entry already sent, so it must build first.
      for (let at = slotCount - 1; at >= 0; at -= 1) {
        const slotStart = performance.now();
        try {
          reads[at] = answerSlot(at);
        } catch {
          reads[at] = 'null';
          slotErrors += 1;
        }
        buildMs[at] = performance.now() - slotStart;
      }
      buildAllMs = performance.now() - start;
      startedAt = performance.now();
    },
    end: (dump: () => unknown) => {
      const mainEvalMs = performance.now() - startedAt - waitedMs;
      const result = dump();
      const bytes = (at: number) => reads[at].length;
      runs.push({
        engine, program, slots: slotCount, slotErrors, buildAllMs, mainEvalMs, result,
        shippedBytes: reads.reduce((sum, answer) => sum + answer.length, 0),
        readBytes: [...readSlots].reduce((sum, at) => sum + bytes(at), 0),
        readSlots: readSlots.size,
        demandBuildMs: [...readSlots].reduce((sum, at) => sum + buildMs[at], 0),
        data: { reads, readHook, calls, promptHooks: [...promptHooks] },
      });
      if (runs.length > KEPT) runs.shift();
    },
  };
}

export type Summary = Omit<CapturedRun, 'program' | 'data' | 'result'> & { programBytes: number };
const summaryOf = ({ program, data: _data, result: _result, ...rest }: CapturedRun): Summary => ({ ...rest, programBytes: program.length });

// The Worker is built in a module loaded on first use, so no production build reaches its `new Worker`.
const replayModule = () => import('./devWorkerSpikeReplay');

if (import.meta.env.DEV && typeof window !== 'undefined') {
  registerDevHook('setWorkerSpike', (next: Partial<typeof spikeSettings>) => Object.assign(spikeSettings, next));
  registerDevHook('resetWorkerSpike', () => { runs.length = 0; });
  registerDevHook('workerSpikeReplay', async () => (await replayModule()).replay(runs, summaryOf));
  registerDevHook('workerSpikeChannel', async () => (await replayModule()).channelTest());
  registerDevHook('workerSpikeLog', async (token: string) => (await replayModule()).log(token));
}
