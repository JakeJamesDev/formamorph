// The sandbox side of a run (both engines, the Asyncify queue, the channel), in the Worker or in-process.

import {
  getQuickJS, newQuickJSAsyncWASMModule, newQuickJSWASMModule,
  type QuickJSAsyncContext, type QuickJSAsyncWASMModule, type QuickJSContext, type QuickJSHandle, type QuickJSWASMModule,
} from 'quickjs-emscripten';

import { dataReader, startStateHook, type DataSlots, type SandboxAnswer, type ShippedState } from './sandboxRules';

// Untrusted scripts get a fresh QuickJS runtime per run: no page globals, a timeout interrupt, memory and stack caps.
const EXECUTION_TIMEOUT_MS = 1000;
const MEMORY_LIMIT_BYTES = 16 * 1024 * 1024;
const MAX_STACK_BYTES = 512 * 1024;

/** `sync` is the plain engine. `async` is the Asyncify build, where a host function that returns a promise
 *  suspends the VM until it settles; it is larger and slower, so a run takes it only when it needs a host answer. */
export type SandboxEngine = 'sync' | 'async';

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

/** A run as it crosses to the sandbox side: the main thread keeps the notify and round-trip functions, and sends their names. */
export interface RunMessage {
  kind: 'run';
  program: string;
  engine: SandboxEngine;
  state: Readonly<Record<string, ShippedState>>;
  data: Readonly<Record<string, DataSlots>>;
  notify: readonly string[];
  roundTrips: readonly string[];
}

export interface LoadMessage { kind: 'load'; async: boolean }

/** The main thread's answer to one round-trip call of run `run`. */
export interface AnswerMessage { kind: 'answer'; run: string; call: number; answer: SandboxAnswer }

export type SandboxInMessage = (RunMessage | LoadMessage) & { id: string } | AnswerMessage;

/** What a run posts before its result, in call order. */
export type RunProgress =
  | { kind: 'notify'; name: string; message: string }
  | { kind: 'ask'; run: string; call: number; name: string; request: string };

/** A finished run with its timings; both are 0 outside dev builds. */
export interface RunReply {
  result: SandboxResult;
  /** The evaluation, without the waits on the main thread's answers. */
  evalMs: number;
  /** The wait for this run's engine to load. */
  loadMs: number;
}

/** The reply to a request whose engine failed to load, with the load's error message. Only {@link engineLoader} failures post it. */
export interface LoadFailedReply { loadFailed: string }

export type SandboxOutMessage =
  | { type: 'progress'; id: string; progress: RunProgress }
  | { type: 'success'; id: string; result: RunReply | LoadFailedReply | null }
  | { type: 'error'; id: string; error: { name: string; message: string } };

/** One hook as the VM calls it: plain arguments in, an answer out. */
type BoundHook = (...args: unknown[]) => SandboxAnswer | Promise<SandboxAnswer>;

/** The sandbox side of the channel: `receive` takes each message from the main thread, and `post` sends each reply. */
export function createSandboxRunner(post: (message: SandboxOutMessage) => void) {
  // Each engine is shared; each run gets its own disposable runtime and context. getQuickJS shares one sync module per
  // thread but keeps a failed load, so a load after a failure starts a module of its own.
  let quickJSFailed = false;
  const quickJS = engineLoader<QuickJSWASMModule>(() => (quickJSFailed
    ? newQuickJSWASMModule()
    : getQuickJS().catch((error: unknown) => { quickJSFailed = true; throw error; })));
  const asyncQuickJS = engineLoader<QuickJSAsyncWASMModule>(() => newQuickJSAsyncWASMModule());
  // An Asyncify module suspends for one host call at a time, so async runs take turns on the shared module.
  let asyncTurn: Promise<unknown> = Promise.resolve();
  // The round-trip calls waiting on the main thread, by run id and call number.
  const waiting = new Map<string, (answer: SandboxAnswer) => void>();
  let calls = 0;

  /** Awaits `load`, and how long that took when the engine was not loaded yet. */
  const loading = async <M>(engine: EngineLoader<M>): Promise<[M, number]> => {
    const started = import.meta.env.DEV && !engine.loaded() ? performance.now() : 0;
    const module = await engine.load();
    return [module, started ? performance.now() - started : 0];
  };

  const run = async (id: string, message: RunMessage): Promise<RunReply> => {
    // Time spent waiting on the main thread's answers, which is no evaluation.
    let waitedMs = 0;
    const hooks: [string, BoundHook][] = [
      ...message.notify.map((name): [string, BoundHook] => [name, (text) => {
        post({ type: 'progress', id, progress: { kind: 'notify', name, message: String(text) } });
        return undefined;
      }]),
      // The sync engine refuses any promise: its round trips ask nothing of the main thread.
      ...message.roundTrips.map((name): [string, BoundHook] => [name, message.engine === 'sync' ? () => Promise.resolve(undefined) : (request) => new Promise<SandboxAnswer>((resolve) => {
        calls += 1;
        const asked = import.meta.env.DEV ? performance.now() : 0;
        waiting.set(`${id}:${calls}`, (answer) => {
          if (import.meta.env.DEV) waitedMs += performance.now() - asked;
          resolve(answer);
        });
        post({ type: 'progress', id, progress: { kind: 'ask', run: id, call: calls, name, request: String(request) } });
      })]),
    ];
    if (message.engine === 'sync') {
      const [module, loadMs] = await loading(quickJS);
      const { result, evalMs } = await runOn(module, message, hooks);
      return { result, evalMs, loadMs };
    }
    const [module, loadMs] = await loading(asyncQuickJS);
    const ran = () => runOn(module, message, hooks);
    const turn = asyncTurn.then(ran, ran);
    asyncTurn = turn.catch(() => undefined);
    const { result, evalMs } = await turn;
    return { result, evalMs: evalMs - waitedMs, loadMs };
  };

  const receive = (message: SandboxInMessage): void => {
    if (message.kind === 'answer') {
      const key = `${message.run}:${message.call}`;
      const resolve = waiting.get(key);
      waiting.delete(key);
      resolve?.(message.answer);
      return;
    }
    const { id } = message;
    const work: Promise<RunReply | null> = message.kind === 'load'
      ? Promise.all([quickJS.load(), ...(message.async ? [asyncQuickJS.load()] : [])]).then(() => null)
      : run(id, message);
    work.then(
      (result) => post({ type: 'success', id, result }),
      (error: unknown) => post(error instanceof EngineLoadFailed
        ? { type: 'success', id, result: { loadFailed: error.message } }
        : { type: 'error', id, error: errorRecord(error) }),
    );
  };

  return { receive };
}

/** An engine that failed to load; `cause` is the load's own error. */
interface EngineLoader<M> {
  load: () => Promise<M>;
  loaded: () => boolean;
}

/** Loads an engine on first use and shares it. A failed load is forgotten, so the next call loads again. */
function engineLoader<M>(start: () => Promise<M>): EngineLoader<M> {
  let module: Promise<M> | null = null;
  let loaded = false;
  return {
    load: () => (module ??= start().then(
      (ready) => { loaded = true; return ready; },
      (error: unknown) => { module = null; throw new EngineLoadFailed(error); },
    )),
    loaded: () => loaded,
  };
}

class EngineLoadFailed extends Error {
  override name = 'EngineLoadFailed';
  constructor(cause: unknown) {
    super(errorRecord(cause).message, { cause });
  }
}

/** One run on `QuickJS`, with `console.log` and the run's hooks as the only host globals. */
function runOn(
  QuickJS: QuickJSWASMModule,
  { program, engine, state, data }: RunMessage,
  calls: readonly [string, BoundHook][],
): Omit<RunReply, 'loadMs'> | Promise<Omit<RunReply, 'loadMs'>> {
  const runtime = QuickJS.newRuntime();
  // The budget moves out by the time each host call takes, so a prompt held open never times out.
  let deadline = Date.now() + EXECUTION_TIMEOUT_MS;
  let timedOut = false;
  runtime.setInterruptHandler(() => (timedOut ||= Date.now() > deadline));
  runtime.setMemoryLimit(MEMORY_LIMIT_BYTES);
  runtime.setMaxStackSize(MAX_STACK_BYTES);
  const vm = runtime.newContext();
  const dispose = () => {
    vm.dispose();
    runtime.dispose();
  };
  let disposeLater = false;
  try {
    // QuickJS has no console: collect the output, which the main thread logs.
    let consoleOutput = '';
    /* eslint-disable i18next/no-literal-string -- the sandbox's console global and its method names, code */
    const logFn = vm.newFunction('log', (...args) => {
      consoleOutput += args.map((arg) => String(vm.dump(arg))).join(' ') + '\n';
    });
    const consoleObj = vm.newObject();
    vm.setProp(consoleObj, 'log', logFn);
    vm.setProp(vm.global, 'console', consoleObj);
    /* eslint-enable i18next/no-literal-string */
    logFn.dispose();
    consoleObj.dispose();

    const hookCalls: string[] = [];
    const states = Object.entries(state).map(([name, shipped]) => [name, startStateHook(shipped)] as const);
    const bound: [string, BoundHook][] = [
      ...states.map(([name, hook]): [string, BoundHook] => [name, hook.call]),
      ...Object.entries(data).map(([name, slots]): [string, BoundHook] => [name, dataReader(slots)]),
      ...calls,
    ];
    const answer = (returned: SandboxAnswer): QuickJSHandle | { error: QuickJSHandle } | undefined =>
      (returned === undefined ? undefined : typeof returned === 'string' ? vm.newString(returned) : { error: vm.newError(returned.error) });

    const asyncVm = engine === 'async' ? (vm as QuickJSAsyncContext) : null;
    for (const [name, fn] of bound) {
      const handle = asyncVm
        ? asyncVm.newAsyncifiedFunction(name, async (...args) => {
          const started = Date.now();
          if (import.meta.env.DEV) hookCalls.push(name);
          try {
            return answer(await fn(...args.map((arg) => vm.dump(arg))));
          } finally {
            deadline += Date.now() - started;
          }
        })
        : vm.newFunction(name, (...args) => {
          const started = Date.now();
          if (import.meta.env.DEV) hookCalls.push(name);
          try {
            const returned = fn(...args.map((arg) => vm.dump(arg)));
            if (returned instanceof Promise) throw new Error(`${name} returned a promise on the sync engine`);
            return answer(returned);
          } finally {
            deadline += Date.now() - started;
          }
        });
      vm.setProp(vm.global, name, handle);
      handle.dispose();
    }

    const evalStart = import.meta.env.DEV ? performance.now() : 0;
    const finish = (result: ReturnType<QuickJSContext['evalCode']>): Omit<RunReply, 'loadMs'> => {
      const evalMs = import.meta.env.DEV ? performance.now() - evalStart : 0;
      const completion: SandboxResult['completion'] = result.error
        ? { ok: false, error: reading(result.error, (error) => vm.dump(error)) }
        : { ok: true, value: reading(result.value, (value) => readValue(vm, value, true)) };
      return {
        evalMs,
        result: {
          completion, consoleOutput, timedOut, engine, hookCalls,
          settled: Object.fromEntries(states.map(([name, hook]) => [name, hook.settle()])),
        },
      };
    };
    if (!asyncVm) return finish(vm.evalCode(program));
    disposeLater = true;
    return asyncVm.evalCodeAsync(program).then(finish).finally(dispose);
  } finally {
    if (!disposeLater) dispose();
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

/** A thrown value as the name and message that cross the channel. */
export const errorRecord = (error: unknown): { name: string; message: string } => (error instanceof Error
  ? { name: error.name, message: error.message }
  : { name: Error.name, message: String(error) });
