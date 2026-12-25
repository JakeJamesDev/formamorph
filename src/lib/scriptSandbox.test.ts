/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DataSlots } from './sandboxRules';
import {
  InProcessSandboxWorker, isSandboxFailed, runInSandbox, setSandboxWorker, type SandboxEngine, type SandboxHooks, type SandboxResult, type SandboxValue,
} from './scriptSandbox';

afterEach(() => { vi.restoreAllMocks(); });

const ENGINES: SandboxEngine[] = ['sync', 'async'];

/** The completion value, or the dump of what the program threw. */
const outcome = ({ completion }: SandboxResult): SandboxValue | { thrown: unknown } =>
  (completion.ok ? completion.value : { thrown: completion.error });

/** The items of a completion that is a list. */
const itemsOf = (result: SandboxResult): SandboxValue[] => {
  const value = outcome(result);
  return 'type' in value && value.type === 'object' ? value.items ?? [] : [];
};

/** A program whose first call takes five seconds of the clock the budget reads; the loop after it gives the
 *  interrupt a turn. `slow` moves that clock. */
async function runAfterSlowCall(engine: SandboxEngine, call: string, slow: (advance: () => void) => void) {
  const realNow = Date.now.bind(Date);
  let offset = 0;
  vi.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
  slow(() => { offset += 5000; });
  const program = `${call}; let n = 0; for (let i = 0; i < 300000; i++) n += i; 'done';`;
  const result = await runInSandbox({ program, engine, hooks: { notify: { slowHost: () => { offset += 5000; } } } });
  return { timedOut: result.timedOut, value: outcome(result) };
}

describe('the run budget', () => {
  it.each(ENGINES)('pauses while a hook runs on the %s engine (Q49)', async (engine) => {
    expect(await runAfterSlowCall(engine, 'slowHost()', () => {})).toEqual({ timedOut: false, value: { type: 'string', text: 'done' } });
  });

});

describe('console output', () => {
  it.each(ENGINES)('comes back with the result on the %s engine, and the sandbox logs none of it itself', async (engine) => {
    const logged = vi.spyOn(console, 'log').mockImplementation(() => {});
    const result = await runInSandbox({ program: 'console.log("a", 1); console.log({ b: 2 }); 0', engine });
    expect(result.consoleOutput).toBe('a 1\n[object Object]\n');
    expect(logged).not.toHaveBeenCalled();
  });
});

describe('the result encoding', () => {
  it.each(ENGINES)('keeps every primitive apart on the %s engine', async (engine) => {
    const program = '[undefined, NaN, null, 0, -0, Infinity, "", "text", true, false, 1n, Symbol("s")]';
    const items = itemsOf(await runInSandbox({ program, engine }));
    expect(items).toEqual([
      { type: 'undefined' }, { type: 'number', number: NaN }, { type: 'object', dump: null }, { type: 'number', number: 0 },
      { type: 'number', number: -0 }, { type: 'number', number: Infinity }, { type: 'string', text: '' },
      { type: 'string', text: 'text' }, { type: 'boolean', flag: true }, { type: 'boolean', flag: false },
      { type: 'bigint', dump: 1n }, { type: 'symbol', dump: undefined },
    ]);
    expect(Object.is((items[4] as { number: number }).number, -0)).toBe(true);
  });

  it('reads a list item by item and dumps what each item holds', async () => {
    const items = itemsOf(await runInSandbox({ program: '[{ a: 1, b: [2, undefined] }, [3, NaN], () => 4]' }));
    expect(items).toEqual([
      { type: 'object', dump: { a: 1, b: [2, null] } },
      { type: 'object', dump: [3, null] },
      { type: 'function', dump: expect.anything() },
    ]);
  });

  it('dumps a completion that is no list', async () => {
    expect(outcome(await runInSandbox({ program: '({ a: 1 })' }))).toEqual({ type: 'object', dump: { a: 1 } });
  });

  it('survives a structured clone', async () => {
    const result = await runInSandbox({ program: '[undefined, NaN, "x", { a: 1 }, 2n, Symbol()]' });
    expect(structuredClone(result)).toEqual(result);
  });

  it('dumps what the program threw', async () => {
    expect(outcome(await runInSandbox({ program: 'throw new TypeError("bad")' })))
      .toEqual({ thrown: expect.objectContaining({ name: 'TypeError', message: 'bad' }) });
  });
});

describe('the four hook kinds', () => {
  const data = (over: Partial<DataSlots> = {}): DataSlots => ({ answers: [], groups: {}, ...over });

  it('reads shipped data by slot, and a missing slot as null', async () => {
    const hooks: SandboxHooks = { data: { read: data({ answers: ['"one"', '[2]'] }) } };
    const items = itemsOf(await runInSandbox({ program: '[read(0), read(1), read(5)]', hooks }));
    expect(items.map((item) => (item.type === 'string' ? item.text : item))).toEqual(['"one"', '[2]', 'null']);
  });

  it('throws a slot’s build error in the program with its name and message', async () => {
    const hooks: SandboxHooks = { data: { read: data({ answers: [{ error: { name: 'RangeError', message: 'too deep' } }] }) } };
    const result = await runInSandbox({ program: 'try { read(0) } catch (e) { [e.name, e.message] }', hooks });
    expect(itemsOf(result)).toEqual([{ type: 'string', text: 'RangeError' }, { type: 'string', text: 'too deep' }]);
  });

  it('joins a list group with null for each part a read already sent', async () => {
    const hooks: SandboxHooks = { data: { read: data({ answers: ['{"a":1}', '{"b":2}', '"c"', null], groups: { 3: { parts: [0, 1, 2], join: 'list' } } }) } };
    const result = await runInSandbox({ program: 'read(1); read(3)', hooks });
    expect(outcome(result)).toEqual({ type: 'string', text: '[{"a":1},null,"c"]' });
  });

  it('joins a concat group from the lists of the parts no read sent, a part named twice twice', async () => {
    const hooks: SandboxHooks = { data: { read: data({ answers: ['[1,2]', '[3]', '[4]', null], groups: { 3: { parts: [0, 1, 2, 0], join: 'concat' } } }) } };
    expect(outcome(await runInSandbox({ program: 'read(3)', hooks }))).toEqual({ type: 'string', text: '[1,2,3,4,1,2]' });
    expect(outcome(await runInSandbox({ program: 'read(1); read(3)', hooks }))).toEqual({ type: 'string', text: '[1,2,4,1,2]' });
  });

  it('throws a group’s error when an unsent part failed to build', async () => {
    const failed = { error: { name: 'Error', message: 'broken' } };
    const hooks: SandboxHooks = { data: { read: data({ answers: ['1', failed, null], groups: { 2: { parts: [0, 1], join: 'list' } } }) } };
    const result = await runInSandbox({ program: 'try { read(2) } catch (e) { e.message }', hooks });
    expect(outcome(result)).toEqual({ type: 'string', text: 'broken' });
  });

  it('rolls shipped draws by index, and an index with no draw as empty', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const draw = { values: [{ id: 'a', text: 'a' }, { id: 'b', text: 'b' }], resolved: ['A', 'B'] };
    const hooks: SandboxHooks = { state: { roll: { rule: 'roll', state: { draws: JSON.stringify([null, draw]) } } } };
    const result = await runInSandbox({ program: '[roll(1), roll(0)]', hooks });
    expect(itemsOf(result)).toEqual([{ type: 'string', text: 'B' }, { type: 'string', text: '' }]);
    expect(result.settled).toEqual({ roll: undefined });
  });

  it('parses the shipped draws once on the first roll, and never in a run that does not roll', async () => {
    const draws = JSON.stringify([{ values: [{ id: 'a', text: 'a' }], resolved: ['A'] }]);
    const hooks: SandboxHooks = { state: { roll: { rule: 'roll', state: { draws } } } };
    const parse = vi.spyOn(JSON, 'parse');
    const parsesOfDraws = () => parse.mock.calls.filter(([text]) => text === draws).length;
    await runInSandbox({ program: '1 + 1', hooks });
    expect(parsesOfDraws()).toBe(0);
    await runInSandbox({ program: '[roll(0), roll(0), roll(0)]', hooks });
    expect(parsesOfDraws()).toBe(1);
  });

  it('settles money in the run and hands the ledger back', async () => {
    const credits = { id: 'credits', name: 'Credits', backing: { kind: 'stat' as const, statId: 'funds' } };
    const funds = { id: 'funds', name: 'Funds', type: 'number' as const, description: '', min: 0, max: 100, value: 40, regen: 0, descriptors: [] };
    const own = { stats: [], ownerStats: [], ownerId: null, entities: [], selfStatId: null };
    const hooks: SandboxHooks = {
      state: {
        money: {
          rule: 'money',
          state: {
            readOnly: false, own,
            money: {
              currencies: [credits], items: [], itemNames: [], slots: [], placements: [], instances: [], runtimeItems: [],
              stats: { globalStats: [funds], entityStats: {} }, playedIds: [],
            },
          },
        },
      },
    };
    const call = (args: unknown[]) => JSON.stringify(JSON.stringify({ own: ['[]', '[]', '[]', undefined, []], args }));
    const program = `[money(${call(['pay', 'credits', { kind: 'you' }, null, 15])}), money(${call(['pay', 'credits', { kind: 'you' }, null, 15])})]`;
    const result = await runInSandbox({ program, hooks });
    expect(itemsOf(result).map((item) => (item.type === 'string' ? JSON.parse(item.text) as unknown : item)))
      .toEqual([{ paid: true, reason: '' }, { paid: true, reason: '' }]);
    expect(result.settled.money).toMatchObject({ stats: [{ ownerId: null, write: { id: 'funds', value: 10 }, delta: -30 }] });
  });

  it('waits on a round trip and throws its error in the program', async () => {
    const roundTrips = {
      ask: async (request: string) => (request === 'fail' ? { error: { name: 'Error', message: 'closed' } } : `"${request}!"`),
    };
    const result = await runInSandbox({ program: '[ask("hi"), (() => { try { ask("fail") } catch (e) { return e.message } })()]', engine: 'async', hooks: { roundTrips } });
    expect(itemsOf(result)).toEqual([{ type: 'string', text: '"hi!"' }, { type: 'string', text: 'closed' }]);
  });

  it('refuses a round trip on the sync engine', async () => {
    const result = await runInSandbox({ program: 'ask("hi")', hooks: { roundTrips: { ask: async () => '1' } } });
    expect(outcome(result)).toEqual({ thrown: expect.objectContaining({ message: 'ask returned a promise on the sync engine' }) });
  });

  it.each(ENGINES)('hands a notice over in call order with nothing back on the %s engine', async (engine) => {
    const told: string[] = [];
    const result = await runInSandbox({ program: '[tell("a"), tell("b")]', engine, hooks: { notify: { tell: (message) => { told.push(message); } } } });
    expect(told).toEqual(['a', 'b']);
    expect(itemsOf(result)).toEqual([{ type: 'undefined' }, { type: 'undefined' }]);
    expect(result.hookCalls).toEqual(['tell', 'tell']);
  });
});

describe('the channel', () => {
  it('replies to a sync run while an Asyncify run waits on a prompt, each with its own result', async () => {
    let answer!: (text: string) => void;
    let started!: () => void;
    const asked = new Promise<void>((resolve) => { started = resolve; });
    const roundTrips = { ask: () => new Promise<string>((resolve) => { answer = resolve; started(); }) };
    const waiting = runInSandbox({ program: '"waited " + ask("q")', engine: 'async', hooks: { roundTrips } });
    await asked;
    const quick = await runInSandbox({ program: '"quick"' });
    expect(outcome(quick)).toEqual({ type: 'string', text: 'quick' });
    answer('"yes"');
    expect(outcome(await waiting)).toEqual({ type: 'string', text: 'waited "yes"' });
  });

  it('keeps notices and prompts in call order on the async engine', async () => {
    const seen: string[] = [];
    const hooks: SandboxHooks = {
      notify: { tell: (message) => { seen.push(`tell ${message}`); } },
      roundTrips: { ask: async (request) => { seen.push(`ask ${request}`); return '1'; } },
    };
    await runInSandbox({ program: 'tell("a"); ask("b"); tell("c"); ask("d")', engine: 'async', hooks });
    expect(seen).toEqual(['tell a', 'ask b', 'tell c', 'ask d']);
  });

  it('throws a round trip that throws or rejects into the Script, which can catch it', async () => {
    const roundTrips = {
      ask: () => { throw new Error('no answer'); },
      confirm: () => Promise.reject(new Error('canceled')),
    };
    const program = 'const seen = []; for (const call of [ask, confirm]) { try { call("q"); } catch (e) { seen.push(e.message); } } seen.join("|")';
    const result = await runInSandbox({ program, engine: 'async', hooks: { roundTrips } });
    expect(outcome(result)).toEqual({ type: 'string', text: 'no answer|canceled' });
  });

  it('fails every waiting run as the sandbox failing when the Worker crashes, and the next run starts a fresh one', async () => {
    const built: InProcessSandboxWorker[] = [];
    const restore = setSandboxWorker(() => {
      const worker = new InProcessSandboxWorker();
      built.push(worker);
      return worker as unknown as Worker;
    });
    try {
      let crash!: () => void;
      let answer!: (text: string) => void;
      const asked = new Promise<void>((started) => { crash = started; });
      const ask = () => { crash(); return new Promise<string>((resolve) => { answer = resolve; }); };
      const run = runInSandbox({ program: 'ask("q")', engine: 'async', hooks: { roundTrips: { ask } } });
      await asked;
      built[0].fail('out of memory');
      await expect(run).rejects.toSatisfy(isSandboxFailed);
      // The player answers the prompt the crash left open: nothing waits, so no Worker starts for it.
      answer('"late"');
      await new Promise((settle) => setTimeout(settle, 0));
      expect(built).toHaveLength(1);
      expect(outcome(await runInSandbox({ program: '1 + 1' }))).toEqual({ type: 'number', number: 2 });
      expect(built).toHaveLength(2);
    } finally {
      restore();
    }
  });

  it('fails every waiting run as the sandbox failing when a reply cannot be read, and the next run starts a fresh Worker', async () => {
    const built: InProcessSandboxWorker[] = [];
    const restore = setSandboxWorker(() => {
      const worker = new InProcessSandboxWorker();
      built.push(worker);
      return worker as unknown as Worker;
    });
    try {
      let asked!: () => void;
      const waiting = new Promise<void>((started) => { asked = started; });
      // The prompt is never answered: the run waits in the Worker's Asyncify queue.
      const ask = () => { asked(); return new Promise<string>(() => {}); };
      const run = runInSandbox({ program: 'ask("q")', engine: 'async', hooks: { roundTrips: { ask } } });
      await waiting;
      built[0].failMessage();
      await expect(run).rejects.toSatisfy(isSandboxFailed);
      // A kept Worker would hold the stuck run ahead of this one in its Asyncify queue.
      expect(outcome(await runInSandbox({ program: '1 + 1', engine: 'async' }))).toEqual({ type: 'number', number: 2 });
      expect(built).toHaveLength(2);
    } finally {
      restore();
    }
  });

  it.each(['SandboxFailed', 'EngineLoadFailed'])('keeps an error reply named %s a plain error', async (name) => {
    // A Worker whose reply to every request is an error that only carries the name.
    const restore = setSandboxWorker(() => {
      const listeners: ((event: unknown) => void)[] = [];
      return {
        addEventListener: (type: string, listener: (event: unknown) => void) => { if (type === 'message') listeners.push(listener); },
        postMessage: ({ id }: { id: string }) => queueMicrotask(() => listeners.forEach((listener) => listener({
          data: { type: 'error', id, error: { name, message: 'named alike' } },
        }))),
        terminate: () => {},
      } as unknown as Worker;
    });
    try {
      const error = await runInSandbox({ program: '0' }).catch((thrown: unknown) => thrown);
      expect(error).toMatchObject({ name, message: 'named alike' });
      expect(isSandboxFailed(error)).toBe(false);
    } finally {
      restore();
    }
  });

  it('fails as a Script error, not the sandbox failing, when a run cannot cross to the sandbox', async () => {
    // A function slot no structured clone can carry, which the slot types forbid.
    const hooks: SandboxHooks = { data: { slots: { answers: [() => 'no clone'] } as unknown as DataSlots } };
    const error = await runInSandbox({ program: '0', hooks }).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(Error);
    expect(isSandboxFailed(error)).toBe(false);
  });
});
