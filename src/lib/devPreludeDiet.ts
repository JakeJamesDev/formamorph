// DEV only: the prelude-diet spike's probe and engine-by-need switch; both are off until a dev hook turns them on.

import { getQuickJS } from 'quickjs-emscripten';
import { registerDevHook } from './devRouter';

/** A line the executor puts before each prelude group in a DEV build; `prepare` strips it. */
export const SEG_MARK = '//@@seg:';

interface Segment { name: string; source: string }

/** Where each prelude's globals come from; a name here, reached by the code, keeps the prelude. */
const REACH: Readonly<Record<string, RegExp>> = {
  player: /\bplayer\b/,
  traits: /\btraits?\b/,
  entities: /\b(entities|persona|owner)\b/,
  placeholders: /\b(placeholders|owner)\b/,
  locations: /\blocations?\b/,
  opening: /\bopening\b/,
  dictionaries: /\bdictionaries\b/,
  items: /\b(items?|instance)\b/,
  currencies: /\b(currencies|balance|pay)\b/,
  effects: /\beffects?\b/,
  media: /\bworld\b/,
  world: /\b(discover|memories|clock)\b/,
};

/** The preludes a kept prelude calls while it builds, so they stay with it. */
const NEEDS: Readonly<Record<string, readonly string[]>> = {
  entities: ['placeholders', 'world', 'media'],
  items: ['placeholders', 'world', 'media'],
  dictionaries: ['placeholders'],
  locations: ['entities', 'placeholders', 'world', 'media'],
  opening: ['entities', 'locations', 'placeholders', 'world', 'media'],
  effects: ['entities', 'placeholders', 'world', 'media'],
  currencies: ['entities', 'placeholders', 'world', 'media'],
  media: ['world'],
  player: ['media', 'world'],
};

/** Any of these in the code can reach any global, so the run keeps the full program. */
const DYNAMIC = /\b(eval|Function|constructor|globalThis|this)\b/;

/** The preludes the code can reach, with what they need; null when it reaches dynamically. */
export function keptPreludes(code: string): Set<string> | null {
  if (DYNAMIC.test(code)) return null;
  const kept = new Set<string>();
  const keep = (name: string) => {
    if (kept.has(name)) return;
    kept.add(name);
    for (const needed of NEEDS[name] ?? []) keep(needed);
  };
  for (const [name, pattern] of Object.entries(REACH)) if (pattern.test(code)) keep(name);
  return kept;
}

const CANDIDATES = Object.keys(REACH);

export interface ProbeRecord {
  /** The run's user code size. */
  codeBytes: number;
  programBytes: number;
  segments: { name: string; bytes: number }[];
  dropped: string[];
  /** The code reaches dynamically, so the full program stays. */
  dynamic: boolean;
  fullMs: number;
  /** Without the preludes the code cannot reach. */
  dietMs: number;
  dietBytes: number;
  /** The unreached preludes kept as text, each evaluated on first read. */
  lazyMs: number;
  /** Each prelude's marginal cost, on the first run only. */
  marginal?: { name: string; bytes: number; ms: number }[];
  error?: string;
}

export const dietSettings = { engineByNeed: false, probe: false, probeMarginal: false };
const records: ProbeRecord[] = [];

export const segmentsOf = (raw: string): Segment[] => {
  const parts = raw.split(new RegExp(`^${SEG_MARK}(\\w+)\\n`, 'm'));
  const out: Segment[] = [];
  if (parts[0]) out.push({ name: 'head', source: parts[0] });
  for (let at = 1; at < parts.length; at += 2) out.push({ name: parts[at], source: parts[at + 1] });
  return out;
};

const join = (segments: readonly Segment[]) => segments.map((segment) => segment.source).join('\n');

type Host = (vm: never, ...args: never[]) => unknown;

/** Fastest of `reps` fresh evaluations, in ms; the error text of a failing one. */
async function timeEval(source: string, hosts: Readonly<Record<string, Host>>, reps: number): Promise<{ ms: number; error?: string }> {
  const QuickJS = await getQuickJS();
  let best = Infinity;
  let error: string | undefined;
  for (let rep = 0; rep < reps; rep += 1) {
    const runtime = QuickJS.newRuntime();
    runtime.setMemoryLimit(64 * 1024 * 1024);
    runtime.setMaxStackSize(512 * 1024);
    const vm = runtime.newContext();
    try {
      for (const [name, fn] of Object.entries(hosts)) {
        const handle = vm.newFunction(name, (...args) => {
          const returned = (fn as (vm: unknown, ...a: unknown[]) => unknown)(vm, ...args);
          return returned instanceof Promise ? undefined : (returned as undefined);
        });
        vm.setProp(vm.global, name, handle);
        handle.dispose();
      }
      const start = performance.now();
      const result = vm.evalCode(source);
      const ms = performance.now() - start;
      if (result.error) {
        error = JSON.stringify(vm.dump(result.error));
        result.error.dispose();
      } else {
        result.value.dispose();
        best = Math.min(best, ms);
      }
    } finally {
      vm.dispose();
      runtime.dispose();
    }
  }
  return error ? { ms: NaN, error } : { ms: best };
}

/** The program with its markers out; with the probe on, also times the diet and lazy forms of its preludes first.
 *  `stubs` is the source a dropped prelude leaves behind for the groups that always run. */
export async function prepareProgram(
  raw: string, code: string, hosts: Readonly<Record<string, Host>>, stubs: Readonly<Record<string, string>> = {},
): Promise<string> {
  const segments = segmentsOf(raw);
  const program = join(segments);
  if (!dietSettings.probe) return program;
  const body = segments.filter((segment) => segment.name !== 'wrapper');
  const kept = keptPreludes(code);
  const dropped = kept ? CANDIDATES.filter((name) => !kept.has(name) && segments.some((segment) => segment.name === name)) : [];
  const reps = 4;
  const full = await timeEval(join(body), hosts, reps);
  const dietBody = body.flatMap((segment) => (!dropped.includes(segment.name) ? [segment] : stubs[segment.name] ? [{ name: segment.name, source: stubs[segment.name] }] : []));
  const diet = await timeEval(join(dietBody), hosts, reps);
  const lazyBody = body.map((segment) => (dropped.includes(segment.name)
    ? { name: segment.name, source: `${stubs[segment.name] ?? ''}\nconst __lazy_${segment.name} = ${JSON.stringify(segment.source)};` } : segment));
  const lazy = await timeEval(join(lazyBody), hosts, reps);
  const record: ProbeRecord = {
    codeBytes: code.length, programBytes: program.length,
    segments: segments.map((segment) => ({ name: segment.name, bytes: segment.source.length })),
    dropped, dynamic: kept === null,
    fullMs: full.ms, dietMs: diet.ms, dietBytes: join(dietBody).length, lazyMs: lazy.ms,
    ...(full.error || diet.error || lazy.error ? { error: full.error ?? diet.error ?? lazy.error } : {}),
  };
  if (dietSettings.probeMarginal) {
    // Prefix costs: each prelude's time is the step from the prefix before it.
    const marginal: NonNullable<ProbeRecord['marginal']> = [];
    let before = 0;
    for (let at = 1; at <= body.length; at += 1) {
      const prefix = await timeEval(join(body.slice(0, at)), hosts, reps);
      const { ms } = prefix;
      marginal.push({ name: body[at - 1].name, bytes: body[at - 1].source.length, ms: ms - before });
      if (!Number.isNaN(ms)) before = ms;
    }
    record.marginal = marginal;
  }
  records.push(record);
  return program;
}

/** A `player.ask`, `confirm` or `input` call waits on the player's answer; `tell`, toasts and `show` do not. */
export const namesAnswerCall = (code: string): boolean => /\bplayer\s*\.\s*(ask|confirm|input)\b/.test(code);

/** The player prelude with every call one-way: it reads no answer. */
export const oneWayPlayer = (prelude: string): string => {
  const reading = 'const call = (request) => parse(prompt(stringify(request)));';
  if (!prelude.includes(reading)) throw new Error('The player prelude no longer holds the call line the spike rewrites');
  return prelude.replace(reading, 'const call = (request) => { prompt(stringify(request)); };');
};

if (typeof window !== 'undefined') {
  registerDevHook('setScriptDiet', (next: Partial<typeof dietSettings>) => Object.assign(dietSettings, next));
  registerDevHook('preludeProbe', () => records.slice());
  registerDevHook('resetPreludeProbe', () => { records.length = 0; });
}
