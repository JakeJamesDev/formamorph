// DEV only: the Worker spike's worker; both QuickJS engines replay a captured run, prompts go to the main thread.

import {
  getQuickJS, newQuickJSAsyncWASMModule,
  type QuickJSAsyncContext, type QuickJSAsyncWASMModule, type QuickJSContext, type QuickJSHandle, type QuickJSWASMModule,
} from 'quickjs-emscripten';

export interface SpikeHostData {
  /** HOST_READ answers by slot, as the host builds them. */
  reads: string[];
  readHook: string;
  /** Each other hook's answers in call order; null answers undefined. */
  calls: Record<string, (string | null)[]>;
  /** Hooks that wait on the main thread's reply. */
  promptHooks: string[];
}

export interface SpikeRunMessage {
  kind: 'run';
  id: number;
  engine: 'sync' | 'async';
  program: string;
  data: SpikeHostData;
  /** Wall clock of the post, so the worker can state the transit. */
  postedAt: number;
}
export interface SpikePromptReply { kind: 'promptReply'; id: number; seq: number; answer: string | null }
export type SpikeInMessage = SpikeRunMessage | SpikePromptReply | { kind: 'load' } | { kind: 'log'; token: string };

export interface SpikeTimings {
  /** Post to arrival, serialization on the main thread included. */
  transitMs: number;
  loadMs: number;
  /** The QuickJS evaluation without the waits on the main thread. */
  evalMs: number;
  waitMs: number;
  /** Reading the result into plain data. */
  readMs: number;
  /** Wall clock of the reply's post. */
  repliedAt: number;
}
export type SpikeOutMessage =
  | { kind: 'loaded'; syncMs: number; asyncMs: number }
  | { kind: 'prompt'; id: number; seq: number; name: string; request: string }
  | { kind: 'done'; id: number; ok: boolean; result: unknown; error: string | null; consoleOutput: string; timings: SpikeTimings; resultBytes: number };

const wall = () => performance.timeOrigin + performance.now();

let syncPromise: Promise<QuickJSWASMModule> | null = null;
let asyncPromise: Promise<QuickJSAsyncWASMModule> | null = null;
const loadSync = () => (syncPromise ??= getQuickJS());
const loadAsync = () => (asyncPromise ??= newQuickJSAsyncWASMModule());

const waiting = new Map<string, (answer: string | null) => void>();
const post = (message: SpikeOutMessage) => self.postMessage(message);

async function load(): Promise<void> {
  let at = performance.now();
  await loadSync();
  const syncMs = performance.now() - at;
  at = performance.now();
  await loadAsync();
  post({ kind: 'loaded', syncMs, asyncMs: performance.now() - at });
}

async function run(message: SpikeRunMessage): Promise<void> {
  const transitMs = wall() - message.postedAt;
  const { id, engine, program, data } = message;
  const loadStart = performance.now();
  const module = engine === 'sync' ? await loadSync() : await loadAsync();
  const loadMs = performance.now() - loadStart;
  const runtime = module.newRuntime();
  runtime.setMemoryLimit(64 * 1024 * 1024);
  runtime.setMaxStackSize(512 * 1024);
  const vm = runtime.newContext();
  let waitMs = 0;
  try {
    let consoleOutput = '';
    const logFn = vm.newFunction('log', (...args) => {
      consoleOutput += `${args.map((arg) => String(vm.dump(arg))).join(' ')}\n`;
    });
    const consoleObj = vm.newObject();
    vm.setProp(consoleObj, 'log', logFn);
    vm.setProp(vm.global, 'console', consoleObj);
    logFn.dispose();
    consoleObj.dispose();

    const cursor: Record<string, number> = {};
    const answerOf = (vmRef: QuickJSContext, text: string | null): QuickJSHandle | undefined => (text === null ? undefined : vmRef.newString(text));
    const asyncVm = engine === 'async' ? (vm as QuickJSAsyncContext) : null;
    const hooks: Record<string, (args: QuickJSHandle[]) => Promise<QuickJSHandle | undefined> | QuickJSHandle | undefined> = {
      [data.readHook]: ([slot]) => answerOf(vm, data.reads[vm.getNumber(slot)] ?? 'null'),
    };
    for (const name of Object.keys(data.calls)) {
      hooks[name] = (args) => {
        const seq = cursor[name] ?? 0;
        cursor[name] = seq + 1;
        if (data.promptHooks.includes(name) && asyncVm) {
          const started = performance.now();
          const request = args.length ? vm.getString(args[0]) : '';
          return new Promise<string | null>((resolve) => {
            waiting.set(`${id}:${seq}`, resolve);
            post({ kind: 'prompt', id, seq, name, request });
          }).then((answer) => {
            waitMs += performance.now() - started;
            return answerOf(vm, answer);
          });
        }
        return answerOf(vm, data.calls[name][seq] ?? null);
      };
    }
    for (const [name, hook] of Object.entries(hooks)) {
      const handle = asyncVm
        ? asyncVm.newAsyncifiedFunction(name, async (...args) => hook(args))
        : vm.newFunction(name, (...args) => {
          const answered = hook(args);
          if (answered instanceof Promise) throw new Error(`${name} waits on the sync engine`);
          return answered;
        });
      vm.setProp(vm.global, name, handle);
      handle.dispose();
    }

    const evalStart = performance.now();
    const result = asyncVm ? await asyncVm.evalCodeAsync(program) : vm.evalCode(program);
    const evalMs = performance.now() - evalStart - waitMs;
    const readStart = performance.now();
    let value: unknown = null;
    let error: string | null = null;
    if (result.error) {
      error = JSON.stringify(vm.dump(result.error));
      result.error.dispose();
    } else {
      value = vm.dump(result.value);
      result.value.dispose();
    }
    const readMs = performance.now() - readStart;
    const resultBytes = JSON.stringify(value)?.length ?? 0;
    post({
      kind: 'done', id, ok: error === null, result: value, error, consoleOutput, resultBytes,
      timings: { transitMs, loadMs, evalMs, waitMs, readMs, repliedAt: wall() },
    });
  } finally {
    vm.dispose();
    runtime.dispose();
  }
}

self.addEventListener('message', (event: MessageEvent<SpikeInMessage>) => {
  const message = event.data;
  if (message.kind === 'load') void load();
  else if (message.kind === 'log') console.log(`[spike worker] ${message.token}`);
  else if (message.kind === 'promptReply') {
    const key = `${message.id}:${message.seq}`;
    waiting.get(key)?.(message.answer);
    waiting.delete(key);
  } else {
    void run(message).catch((error: unknown) => {
      post({
        kind: 'done', id: message.id, ok: false, result: null, error: error instanceof Error ? error.message : String(error), consoleOutput: '',
        resultBytes: 0, timings: { transitMs: 0, loadMs: 0, evalMs: 0, waitMs: 0, readMs: 0, repliedAt: wall() },
      });
    });
  }
});
