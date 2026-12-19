import {
  getQuickJS, newQuickJSAsyncWASMModule,
  type QuickJSAsyncContext, type QuickJSAsyncWASMModule, type QuickJSContext, type QuickJSHandle, type QuickJSWASMModule,
} from 'quickjs-emscripten';

import { sliceRecorder, type ChainSlices } from './devScriptSlices';
import { dataReader, startStateHook, type DataSlots, type SandboxAnswer, type ShippedState } from './sandboxRules';

export type { SandboxAnswer } from './sandboxRules';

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

/** A run's host hooks, each a global the program calls, by how it crosses to the host. Every argument and answer
 *  is plain data. The run's time budget pauses during every hook call (Q49). */
export interface SandboxHooks {
  /** Shipped state: a rule the sandbox side runs over state that ships with the run; its settled state comes back. */
  state?: Readonly<Record<string, ShippedState>>;
  /** Shipped data: answers built before the run, read by slot. */
  data?: Readonly<Record<string, DataSlots>>;
  /** Round trips: the host answers and the program waits, with no `await`. The async engine only. */
  roundTrips?: Readonly<Record<string, (request: string) => Promise<SandboxAnswer>>>;
  /** Notify: one-way calls the program never waits on. */
  notify?: Readonly<Record<string, (message: string) => void>>;
}

export interface SandboxRun {
  program: string;
  engine?: SandboxEngine;
  hooks?: SandboxHooks;
}

/** A VM value read into plain data. Its `typeof` and every primitive survive, so `undefined` and `NaN` stay apart;
 *  any other value carries its dump. A top-level value with a numeric `length` also reads item by item. */
export type SandboxValue =
  | { type: 'undefined' }
  | { type: 'number'; number: number }
  | { type: 'string'; text: string }
  | { type: 'boolean'; flag: boolean }
  | { type: 'object' | 'function' | 'symbol' | 'bigint'; dump: unknown; items?: SandboxValue[] };

/** One finished run. */
export interface SandboxResult {
  /** The program's completion value, or the dump of what it threw. */
  completion: { ok: true; value: SandboxValue } | { ok: false; error: unknown };
  /** Every `console.log` line, each ending in a newline. */
  consoleOutput: string;
  /** Whether the timeout interrupt stopped the program. */
  timedOut: boolean;
  engine: SandboxEngine;
  /** What each state hook settled, by hook name. */
  settled: Record<string, unknown>;
  /** Every hook call, by hook name, in call order; dev builds only, for the host-call tests. */
  hookCalls: string[];
}

/** Evaluate `run.program` in a fresh sandbox with `console.log` and the run's hooks as its only host globals. */
// eslint-disable-next-line no-restricted-syntax -- an engine id
export async function runInSandbox({ program, engine = 'sync', hooks = {} }: SandboxRun): Promise<SandboxResult> {
  // The chain that entered this run, taken before the first await.
  const slices = import.meta.env.DEV ? sliceRecorder.take() : undefined;
  slices?.touch();
  if (engine === 'sync') {
    const QuickJS = await loaded(loadQuickJS, quickJSLoaded, slices);
    slices?.touch();
    return runOn(QuickJS, program, hooks, engine, slices);
  }
  const QuickJS = await loaded(loadAsyncQuickJS, asyncQuickJSLoaded, slices);
  const run = () => {
    slices?.touch();
    return runOn(QuickJS, program, hooks, engine, slices);
  };
  const turn = asyncTurn.then(run, run);
  asyncTurn = turn.catch(() => undefined);
  return turn;
}

/** One hook as the VM calls it: plain arguments in, an answer out. */
type BoundHook = (...args: unknown[]) => SandboxAnswer | Promise<SandboxAnswer>;

async function runOn(
  QuickJS: QuickJSWASMModule,
  program: string,
  hooks: SandboxHooks,
  engine: SandboxEngine,
  slices: ChainSlices | undefined,
): Promise<SandboxResult> {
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

    const hookCalls: string[] = [];
    const states = Object.entries(hooks.state ?? {}).map(([name, shipped]) => [name, startStateHook(shipped)] as const);
    const bound: [string, BoundHook][] = [
      ...states.map(([name, hook]): [string, BoundHook] => [name, hook.call]),
      ...Object.entries(hooks.data ?? {}).map(([name, data]): [string, BoundHook] => [name, dataReader(data)]),
      ...Object.entries(hooks.notify ?? {}).map(([name, notify]): [string, BoundHook] => [name, (message) => { notify(String(message)); return undefined; }]),
      ...Object.entries(hooks.roundTrips ?? {}).map(([name, ask]): [string, BoundHook] => [name, (request) => ask(String(request))]),
    ];
    const answer = (returned: SandboxAnswer): QuickJSHandle | { error: QuickJSHandle } | undefined =>
      (returned === undefined ? undefined : typeof returned === 'string' ? vm.newString(returned) : { error: vm.newError(returned.error) });

    const asyncVm = engine === 'async' ? (vm as QuickJSAsyncContext) : null;
    for (const [name, fn] of bound) {
      const handle = asyncVm
        ? asyncVm.newAsyncifiedFunction(name, async (...args) => {
          const started = Date.now();
          const hosted = slices?.hostCall();
          if (import.meta.env.DEV) hookCalls.push(name);
          try {
            return answer(await fn(...args.map((arg) => vm.dump(arg))));
          } finally {
            hosted?.();
            deadline += Date.now() - started;
          }
        })
        : vm.newFunction(name, (...args) => {
          const started = Date.now();
          const hosted = slices?.hostCall();
          if (import.meta.env.DEV) hookCalls.push(name);
          try {
            const returned = fn(...args.map((arg) => vm.dump(arg)));
            if (returned instanceof Promise) throw new Error(`${name} returned a promise on the sync engine`);
            return answer(returned);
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
    const completion: SandboxResult['completion'] = result.error
      ? { ok: false, error: reading(result.error, (error) => vm.dump(error)) }
      : { ok: true, value: reading(result.value, (value) => readValue(vm, value, true)) };
    return {
      completion, consoleOutput, timedOut, engine, hookCalls,
      settled: Object.fromEntries(states.map(([name, hook]) => [name, hook.settle()])),
    };
  } finally {
    vm.dispose();
    runtime.dispose();
  }
}

/** `read(handle)`, then `handle` disposed. A dump of a promise disposes it first. */
function reading<T>(handle: QuickJSHandle, read: (handle: QuickJSHandle) => T): T {
  try {
    return read(handle);
  } finally {
    if (handle.alive) handle.dispose();
  }
}

/** `handle` as plain data; `top` also reads a list item by item. */
function readValue(vm: QuickJSContext, handle: QuickJSHandle, top: boolean): SandboxValue {
  const type = vm.typeof(handle);
  if (type === 'undefined') return { type };
  if (type === 'number') return { type, number: vm.getNumber(handle) };
  if (type === 'string') return { type, text: vm.getString(handle) };
  if (type === 'boolean') return { type, flag: vm.dump(handle) === true };
  // A symbol would not survive a structured clone; JSON reads it as nothing anyway.
  if (type === 'symbol') return { type, dump: undefined };
  const kind = type as 'object' | 'function' | 'bigint';
  // eslint-disable-next-line i18next/no-literal-string -- a VM property name
  const length = top && kind === 'object' ? reading(vm.getProp(handle, 'length'), (it) => (vm.typeof(it) === 'number' ? vm.getNumber(it) : null)) : null;
  if (length === null) return { type: kind, dump: vm.dump(handle) };
  const items: SandboxValue[] = [];
  for (let at = 0; at < length; at += 1) items.push(reading(vm.getProp(handle, at), (item) => readValue(vm, item, false)));
  return { type: kind, dump: undefined, items };
}
