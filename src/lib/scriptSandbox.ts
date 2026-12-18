import {
  getQuickJS, newQuickJSAsyncWASMModule,
  type QuickJSAsyncContext, type QuickJSAsyncWASMModule, type QuickJSContext, type QuickJSHandle, type QuickJSWASMModule,
} from 'quickjs-emscripten';

import { sliceRecorder, type ChainSlices } from './devScriptSlices';

// Untrusted scripts get a fresh QuickJS runtime per run: no page globals, a timeout interrupt, memory and stack caps.
const EXECUTION_TIMEOUT_MS = 1000;
const MEMORY_LIMIT_BYTES = 16 * 1024 * 1024;
const MAX_STACK_BYTES = 512 * 1024;

/** `sync` is the plain engine. `async` is the Asyncify build, where a host function that returns a promise
 *  suspends the VM until it settles; it is larger and slower, so a run takes it only when it needs a host answer. */
export type SandboxEngine = 'sync' | 'async';

// Each engine loads once and is shared; each run gets its own disposable runtime and context.
let quickJSPromise: Promise<QuickJSWASMModule> | null = null;
let quickJSLoaded = false;
const loadQuickJS = () => (quickJSPromise ??= getQuickJS().then((module) => { quickJSLoaded = true; return module; }));
let asyncQuickJSPromise: Promise<QuickJSAsyncWASMModule> | null = null;
let asyncQuickJSLoaded = false;
const loadAsyncQuickJS = () => (asyncQuickJSPromise ??= newQuickJSAsyncWASMModule().then((module) => { asyncQuickJSLoaded = true; return module; }));

/** Starts loading the engines ahead of the first run: the sync one, and the Asyncify one when `withAsync`. Resolves
 *  once both loaded; a failed load surfaces at the first run, which awaits the same promise. */
export function preloadSandbox(withAsync: boolean): Promise<void> {
  const loads: Promise<unknown>[] = [loadQuickJS(), ...(withAsync ? [loadAsyncQuickJS()] : [])];
  return Promise.all(loads).then(() => undefined, () => undefined);
}

/** Awaits `load`, and records the wait on `slices` when the engine was not loaded yet. */
async function loaded<M>(load: () => Promise<M>, ready: boolean, slices: ChainSlices | undefined): Promise<M> {
  if (!import.meta.env.DEV || ready || !slices) return load();
  const started = performance.now();
  const module = await load();
  slices.engineLoad(performance.now() - started);
  return module;
}

// An Asyncify module suspends for one host call at a time, so async runs take turns on the shared module.
let asyncTurn: Promise<unknown> = Promise.resolve();

/** A host function a program calls as a global. It may return a handle for the program to read, or a call
 *  result whose `error` the program sees thrown. On the async engine it may return a promise of either, and
 *  the program waits for it with no `await`. The run's time budget pauses during every host call (Q49). */
export type SandboxHostFunction = (vm: QuickJSContext, ...args: QuickJSHandle[]) => SandboxHostReturn | Promise<SandboxHostReturn>;

export type SandboxHostReturn = QuickJSHandle | { error: QuickJSHandle } | undefined;

/** One finished run, live until `read` returns. */
export interface SandboxOutcome {
  vm: QuickJSContext;
  /** The program's completion value, or what it threw. */
  result: { value: QuickJSHandle; error?: undefined } | { error: QuickJSHandle; value?: undefined };
  /** Every `console.log` line, each ending in a newline. */
  consoleOutput: string;
  /** Whether the timeout interrupt stopped the program. */
  timedOut: boolean;
  engine: SandboxEngine;
}

/** Evaluate `program` in a fresh sandbox with `console.log` and `hostFunctions` as its only host globals, then
 *  hand the outcome to `read`. Every handle is disposed when `read` returns. */
export async function runInSandbox<T>(
  program: string,
  read: (outcome: SandboxOutcome) => T,
  hostFunctions: Readonly<Record<string, SandboxHostFunction>> = {},
  // eslint-disable-next-line no-restricted-syntax -- an engine id
  engine: SandboxEngine = 'sync',
): Promise<T> {
  // The chain that entered this run, taken before the first await.
  const slices = import.meta.env.DEV ? sliceRecorder.take() : undefined;
  slices?.touch();
  if (engine === 'sync') {
    const QuickJS = await loaded(loadQuickJS, quickJSLoaded, slices);
    slices?.touch();
    return runOn(QuickJS, program, read, hostFunctions, engine, slices);
  }
  const QuickJS = await loaded(loadAsyncQuickJS, asyncQuickJSLoaded, slices);
  const run = () => {
    slices?.touch();
    return runOn(QuickJS, program, read, hostFunctions, engine, slices);
  };
  const turn = asyncTurn.then(run, run);
  asyncTurn = turn.catch(() => undefined);
  return turn;
}

async function runOn<T>(
  QuickJS: QuickJSWASMModule,
  program: string,
  read: (outcome: SandboxOutcome) => T,
  hostFunctions: Readonly<Record<string, SandboxHostFunction>>,
  engine: SandboxEngine,
  slices: ChainSlices | undefined,
): Promise<T> {
  const runtime = QuickJS.newRuntime();
  // The budget moves out by the time each host call takes, so a prompt held open never times out.
  let deadline = Date.now() + EXECUTION_TIMEOUT_MS;
  let timedOut = false;
  runtime.setInterruptHandler(() => (timedOut ||= Date.now() > deadline));
  runtime.setMemoryLimit(MEMORY_LIMIT_BYTES);
  runtime.setMaxStackSize(MAX_STACK_BYTES);
  const vm = runtime.newContext();
  try {
    // QuickJS has no console: collect the output and forward it to the host console.
    let consoleOutput = '';
    /* eslint-disable i18next/no-literal-string -- the sandbox's console global and its method names, code */
    const logFn = vm.newFunction('log', (...args) => {
      const started = Date.now();
      const parts = args.map((arg) => vm.dump(arg));
      consoleOutput += parts.map(String).join(' ') + '\n';
      console.log(...parts);
      deadline += Date.now() - started;
    });
    const consoleObj = vm.newObject();
    vm.setProp(consoleObj, 'log', logFn);
    vm.setProp(vm.global, 'console', consoleObj);
    /* eslint-enable i18next/no-literal-string */
    logFn.dispose();
    consoleObj.dispose();

    const asyncVm = engine === 'async' ? (vm as QuickJSAsyncContext) : null;
    for (const [name, fn] of Object.entries(hostFunctions)) {
      const handle = asyncVm
        ? asyncVm.newAsyncifiedFunction(name, async (...args) => {
          const started = Date.now();
          const hosted = slices?.hostCall();
          try {
            return await fn(vm, ...args);
          } finally {
            hosted?.();
            deadline += Date.now() - started;
          }
        })
        : vm.newFunction(name, (...args) => {
          const started = Date.now();
          const hosted = slices?.hostCall();
          try {
            const returned = fn(vm, ...args);
            if (returned instanceof Promise) throw new Error(`${name} returned a promise on the sync engine`);
            return returned;
          } finally {
            hosted?.();
            deadline += Date.now() - started;
          }
        });
      vm.setProp(vm.global, name, handle);
      handle.dispose();
    }

    const evalStart = import.meta.env.DEV ? performance.now() : 0;
    const result = asyncVm ? await asyncVm.evalCodeAsync(program) : vm.evalCode(program);
    slices?.evaluated(performance.now() - evalStart);
    try {
      return read({ vm, result, consoleOutput, timedOut, engine });
    } finally {
      if (result.alive) result.dispose();
    }
  } finally {
    vm.dispose();
    runtime.dispose();
  }
}
