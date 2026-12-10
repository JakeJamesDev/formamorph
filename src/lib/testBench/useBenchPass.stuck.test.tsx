// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { Entity, WorldOverview } from '@/types';
import { withoutStackFrames } from '@/test/stackFrames';
import { BENCH_PHASE, createBenchReplier } from './benchPass';
import { createWorldMirror, type WorldPatch } from './worldMirror';
import { BENCH_CHECK_FAILED, RULES, TRAIT_GATE_REPORT, runRules, type Finding, type RuleWorld } from './rules';

// Counts main-thread passes: the runner's in-thread pass is the only caller of createBenchPass here.
const localPasses = vi.hoisted(() => ({ ran: 0 }));
vi.mock('./benchPass', async (importOriginal) => {
  const real = await importOriginal<typeof import('./benchPass')>();
  return {
    ...real,
    createBenchPass: () => {
      const pass = real.createBenchPass();
      return (...args: Parameters<typeof pass>) => { localPasses.ran += 1; return pass(...args); };
    },
  };
});

const { BENCH_HEARTBEAT_MS, MAX_STUCK_RERUNS, PASS_DEBOUNCE_MS, useBenchPass } = await import('./useBenchPass');
// The uncounted pass, for what a test expects.
const { createBenchPass } = await vi.importActual<typeof import('./benchPass')>('./benchPass');

const world = (entities: Entity[], description = ''): RuleWorld => ({
  worldOverview: { name: 'Sedge Landing', description, systemPrompt: 'Narrate the fen.', readme: 'A fen primer.' } as WorldOverview,
  stats: [],
  locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }],
  entities: entities.map((e) => ({ locations: ['harbor'], playerDescription: 'Seen around.', aiDescription: 'A fen regular.', ...e })),
  traits: [], statUpdates: [], dictionaries: [], placeholders: [],
});

const broken = world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }]);
const worldKeys = Object.keys(broken).sort();

interface Sent { id: string; patch: WorldPatch; skip?: string[] }

/**
 * The Bench worker in-thread, with the real mirror and pass. It posts each phase as progress, the way the
 * real worker does, and goes silent at any phase in `hangAt`, as a rule stuck in a regex would.
 */
class FakeWorker {
  static all: FakeWorker[] = [];
  static hangAt = new Set<string>();
  /** Post nothing at all for a request: a worker that hangs before its first phase. */
  static silent = false;
  sent: Sent[] = [];
  /** Each request's phases, in the order the pass reached them. */
  phases: string[][] = [];
  terminated = false;
  private listeners = new Map<string, ((event: unknown) => void)[]>();
  private mirror = createWorldMirror();
  private reply = createBenchReplier();

  constructor() { FakeWorker.all.push(this); }

  addEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }

  private emit(data: unknown) { if (!this.terminated) this.listeners.get('message')?.forEach((fn) => fn({ data })); }

  postMessage(message: Sent) {
    this.sent.push(message);
    if (FakeWorker.silent) return;
    const { id, patch, skip } = message;
    const phases: string[] = [BENCH_PHASE.received, BENCH_PHASE.received];
    const result = this.reply(this.mirror.apply(patch), { skip: new Set(skip ?? []), onPhase: (p) => phases.push(p) });
    this.phases.push(phases);
    const hangAt = new Set(FakeWorker.hangAt);
    queueMicrotask(() => {
      for (const progress of phases) {
        this.emit({ type: 'progress', id, progress });
        if (hangAt.has(progress)) return;
      }
      this.emit({ type: 'success', id, result: structuredClone(result) });
    });
  }

  terminate() { this.terminated = true; }
}

const settle = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
/** Long enough for every rerun a pass can make to time out in turn. */
const waitOutHangs = (count: number) => tick(BENCH_HEARTBEAT_MS * count + 1);

const failures = (findings: Finding[] | null) => (findings ?? []).filter((f) => f.ruleId === BENCH_CHECK_FAILED.id);
const failedIds = (findings: Finding[] | null) => failures(findings).map((f) => [f.failedRuleId, f.failureKind]);
/** What the pass finds with `skip` held out: every other rule's findings plus a timed-out finding per skip. */
const expected = (w: RuleWorld, skip: string[]) => createBenchPass()(w, { skip: new Set(skip) }).findings;

// Rules the broken world raises nothing for, so a hang there hides no finding the test also expects.
const alias = createBenchPass()(broken).findings[0].ruleId;
const quiet = RULES.map((rule) => rule.id).filter((id) => id !== alias);

beforeEach(() => {
  FakeWorker.all = [];
  FakeWorker.hangAt = new Set();
  FakeWorker.silent = false;
  localPasses.ran = 0;
  vi.stubGlobal('Worker', FakeWorker);
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useBenchPass stuck rule', () => {
  it('gives every other finding plus a timed-out finding for a rule that hangs', async () => {
    const stuck = quiet[3];
    FakeWorker.hangAt = new Set([`rule:${stuck}`]);
    const { result } = renderHook(() => useBenchPass(broken, 'w1'));
    await tick(0);
    await waitOutHangs(1);
    await settle();

    expect(result.current.failed).toBe(false);
    expect(result.current.findings).toEqual(expected(broken, [stuck]));
    expect(failedIds(result.current.findings)).toEqual([[stuck, 'timed-out']]);
    expect(result.current.findings!.some((f) => f.ruleId === alias)).toBe(true);
    expect(FakeWorker.all).toHaveLength(2);
    expect(FakeWorker.all[0].terminated).toBe(true);
    expect(FakeWorker.all[1].sent[0].skip).toEqual([stuck]);
    expect(localPasses.ran).toBe(0);
  });

  it('gives the restarted worker the full world', async () => {
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w, 'w1'), { initialProps: { w: broken } });
    await tick(0);
    await settle();
    expect(result.current.findings).not.toBeNull();

    FakeWorker.hangAt = new Set([`rule:${quiet[0]}`]);
    // An edit that replaces one record: the live worker gets a one-slice patch.
    rerender({ w: { ...broken, worldOverview: { ...broken.worldOverview, description: 'A fen, grown.' } } });
    await tick(PASS_DEBOUNCE_MS);
    expect(Object.keys(FakeWorker.all[0].sent[1].patch.slices)).toEqual(['worldOverview']);
    await waitOutHangs(1);
    await settle();

    expect(FakeWorker.all).toHaveLength(2);
    expect(Object.keys(FakeWorker.all[1].sent[0].patch.slices).sort()).toEqual(worldKeys);
    expect(failedIds(result.current.findings)).toEqual([[quiet[0], 'timed-out']]);
  });

  it('skips two hanging rules and shows a timed-out finding for each', async () => {
    const [a, b] = [quiet[1], quiet[5]];
    FakeWorker.hangAt = new Set([`rule:${a}`, `rule:${b}`]);
    const { result } = renderHook(() => useBenchPass(broken, 'w1'));
    await tick(0);
    await waitOutHangs(2);
    await settle();

    expect(result.current.failed).toBe(false);
    expect(failedIds(result.current.findings)).toEqual([[a, 'timed-out'], [b, 'timed-out']]);
    expect(result.current.findings).toEqual(expected(broken, [a, b]));
    expect(FakeWorker.all).toHaveLength(3);
  });

  it('fails the pass at the hanging rule past the rerun cap, and the next edit skips them all', async () => {
    const six = quiet.slice(0, MAX_STUCK_RERUNS + 1);
    FakeWorker.hangAt = new Set(six.map((id) => `rule:${id}`));
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w, 'w1'), { initialProps: { w: broken } });
    await tick(0);
    await waitOutHangs(MAX_STUCK_RERUNS + 1);
    await settle();

    expect(result.current).toMatchObject({ failed: true, findings: null });
    expect(FakeWorker.all).toHaveLength(MAX_STUCK_RERUNS + 1);
    expect(FakeWorker.all[MAX_STUCK_RERUNS].sent[0].skip).toEqual(six.slice(0, MAX_STUCK_RERUNS));
    expect(localPasses.ran).toBe(0);

    rerender({ w: world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }], 'A fen, grown.') });
    await tick(PASS_DEBOUNCE_MS);
    await settle();
    expect(FakeWorker.all[MAX_STUCK_RERUNS + 1].sent[0].skip).toEqual(six);
    expect(result.current.failed).toBe(false);
    expect(failedIds(result.current.findings).map(([id]) => id)).toEqual(six);
  });

  it.each(['received', 'bytes'])('fails the whole pass on a hang in the %s phase, and skips no rule', async (phase) => {
    FakeWorker.hangAt = new Set([phase]);
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w, 'w1'), { initialProps: { w: broken } });
    await tick(0);
    await waitOutHangs(1);
    await settle();
    expect(result.current).toMatchObject({ failed: true, findings: null });
    expect(FakeWorker.all).toHaveLength(1);
    expect(FakeWorker.all[0].terminated).toBe(true);

    FakeWorker.hangAt = new Set();
    rerender({ w: world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }], 'A fen, grown.') });
    await tick(PASS_DEBOUNCE_MS);
    await settle();
    expect(FakeWorker.all[1].sent[0].skip).toEqual([]);
    expect(failures(result.current.findings)).toEqual([]);
    expect(result.current.failed).toBe(false);
  });

  it('keeps the rule skipped on the next edit, and Check Again runs it again', async () => {
    const stuck = quiet[2];
    FakeWorker.hangAt = new Set([`rule:${stuck}`]);
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w, 'w1'), { initialProps: { w: broken } });
    await tick(0);
    await waitOutHangs(1);
    await settle();
    expect(failedIds(result.current.findings)).toEqual([[stuck, 'timed-out']]);

    // The rule would no longer hang, but it stays skipped until the author asks.
    FakeWorker.hangAt = new Set();
    rerender({ w: world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }], 'A fen, grown.') });
    await tick(PASS_DEBOUNCE_MS);
    await settle();
    expect(FakeWorker.all[1].sent.at(-1)!.skip).toEqual([stuck]);
    expect(failedIds(result.current.findings)).toEqual([[stuck, 'timed-out']]);

    act(() => result.current.checkAgain());
    await settle();
    expect(FakeWorker.all).toHaveLength(3);
    expect(FakeWorker.all[2].sent[0].skip).toEqual([]);
    expect(failures(result.current.findings)).toEqual([]);
  });

  it('keeps each world’s stuck rules to that world', async () => {
    const stuck = quiet[4];
    FakeWorker.hangAt = new Set([`rule:${stuck}`]);
    const { result, rerender } = renderHook(({ w, key }) => useBenchPass(w, key), { initialProps: { w: broken, key: 'w1' } });
    await tick(0);
    await waitOutHangs(1);
    await settle();
    expect(failedIds(result.current.findings)).toEqual([[stuck, 'timed-out']]);

    FakeWorker.hangAt = new Set();
    rerender({ w: world([{ id: 'e2', name: 'Oswin' }]), key: 'w2' });
    await tick(PASS_DEBOUNCE_MS);
    await settle();
    expect(FakeWorker.all[1].sent.at(-1)!.skip).toEqual([]);
    expect(failures(result.current.findings)).toEqual([]);
  });

  it('frees single flight when a worker hangs silently: the next edit and Check Again both start a pass', async () => {
    FakeWorker.silent = true;
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w, 'w1'), { initialProps: { w: broken } });
    await tick(0);
    const edited = world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }], 'A fen, grown.');
    rerender({ w: edited });
    await tick(PASS_DEBOUNCE_MS);
    expect(FakeWorker.all[0].sent).toHaveLength(1);

    // The hung pass times out; the waiting edit goes to a new worker, which hangs too.
    await waitOutHangs(1);
    await settle();
    expect(FakeWorker.all).toHaveLength(2);
    expect(FakeWorker.all[1].sent[0].patch.slices.worldOverview).toMatchObject({ changed: { description: 'A fen, grown.' } });
    await waitOutHangs(1);
    await settle();
    expect(result.current).toMatchObject({ failed: true, findings: null });

    FakeWorker.silent = false;
    act(() => result.current.checkAgain());
    await settle();
    expect(FakeWorker.all).toHaveLength(3);
    expect(result.current.failed).toBe(false);
    expect(result.current.findings).toEqual(expected(edited, []));
    expect(localPasses.ran).toBe(0);
  });

  it('runs Check Again once a pass in flight that skips rules settles', async () => {
    const [first, second] = [quiet[2], quiet[3]];
    FakeWorker.hangAt = new Set([`rule:${first}`, `rule:${second}`]);
    const { result } = renderHook(() => useBenchPass(broken, 'w1'));
    await tick(0);
    // The first timeout reruns with one rule skipped; that rerun hangs on the second when Check Again lands.
    await tick(BENCH_HEARTBEAT_MS);
    expect(FakeWorker.all).toHaveLength(2);
    expect(FakeWorker.all[1].sent[0].skip).toEqual([first]);
    FakeWorker.hangAt = new Set();
    act(() => result.current.checkAgain());
    await waitOutHangs(1);
    await settle();

    expect(FakeWorker.all).toHaveLength(3);
    expect(FakeWorker.all[2].sent[0].skip).toEqual([]);
    expect(result.current.failed).toBe(false);
    expect(failures(result.current.findings)).toEqual([]);
  });

  it('counts a stuck rule an edit overtook against the rerun cap', async () => {
    const hanging = quiet.slice(0, MAX_STUCK_RERUNS + 2);
    FakeWorker.hangAt = new Set(hanging.map((id) => `rule:${id}`));
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w, 'w1'), { initialProps: { w: broken } });
    await tick(0);
    // An edit waits behind each of the first cap + 1 hung passes, so each of those timeouts is overtaken.
    for (let i = 0; i <= MAX_STUCK_RERUNS; i++) {
      rerender({ w: { ...broken, worldOverview: { ...broken.worldOverview, description: `Edit ${i}` } } });
      await tick(PASS_DEBOUNCE_MS);
      await tick(BENCH_HEARTBEAT_MS);
    }
    // The last edit's pass is past the cap, so its own stuck rule fails the pass instead of a rerun.
    await waitOutHangs(1);
    await settle();
    expect(result.current).toMatchObject({ failed: true, findings: null });
    expect(FakeWorker.all).toHaveLength(MAX_STUCK_RERUNS + 2);
  });
});

describe('useBenchPass stuck trait gate report', () => {
  // The broken world plus two traits that only require each other, so the gate rules have findings.
  const gated: RuleWorld = {
    ...broken,
    traits: [
      { id: 'a', name: 'A', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'b' }] }] },
      { id: 'b', name: 'B', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'a' }] }] },
    ],
  };
  const report = TRAIT_GATE_REPORT.id;
  const gateIds = RULES.filter((rule) => rule.reads === TRAIT_GATE_REPORT).map((rule) => rule.id);
  const gatePhases = gateIds.map((id) => BENCH_PHASE.rule(id));

  it('gives one timed-out row for a report that hangs, every other finding, and runs no gate rule', async () => {
    expect(expected(gated, []).some((f) => gateIds.includes(f.ruleId))).toBe(true);
    FakeWorker.hangAt = new Set([BENCH_PHASE.rule(report)]);
    const { result } = renderHook(() => useBenchPass(gated, 'w1'));
    await tick(0);
    await waitOutHangs(1);
    await settle();

    expect(result.current.failed).toBe(false);
    expect(failedIds(result.current.findings)).toEqual([[report, 'timed-out']]);
    expect(failures(result.current.findings)[0].message).toContain(TRAIT_GATE_REPORT.summary(1));
    expect(result.current.findings).toEqual(expected(gated, [report]));
    expect(result.current.findings!.some((f) => f.ruleId === alias)).toBe(true);
    expect(result.current.findings!.some((f) => gateIds.includes(f.ruleId))).toBe(false);
    // Every finding a full pass raises outside the gate rules.
    const nonGate = runRules(gated).filter((f) => !gateIds.includes(f.ruleId));
    expect(result.current.findings!.filter((f) => f.ruleId !== BENCH_CHECK_FAILED.id)).toEqual(nonGate);
    expect(FakeWorker.all).toHaveLength(2);
    expect(FakeWorker.all[1].sent[0].skip).toEqual([report]);
    expect(FakeWorker.all[1].phases[0].filter((p) => gatePhases.includes(p) || p === BENCH_PHASE.rule(report))).toEqual([]);
  });

  it('runs the report and the ten gate rules again on Check Again', async () => {
    FakeWorker.hangAt = new Set([BENCH_PHASE.rule(report)]);
    const { result } = renderHook(() => useBenchPass(gated, 'w1'));
    await tick(0);
    await waitOutHangs(1);
    await settle();
    expect(failedIds(result.current.findings)).toEqual([[report, 'timed-out']]);

    FakeWorker.hangAt = new Set();
    act(() => result.current.checkAgain());
    await settle();

    expect(FakeWorker.all).toHaveLength(3);
    expect(FakeWorker.all[2].sent[0].skip).toEqual([]);
    const phases = FakeWorker.all[2].phases[0];
    expect(phases.filter((p) => gatePhases.includes(p))).toEqual(gatePhases);
    expect(phases.indexOf(BENCH_PHASE.rule(report))).toBe(phases.indexOf(gatePhases[0]) - 1);
    expect(failures(result.current.findings)).toEqual([]);
    expect(result.current.findings).toEqual(expected(gated, []));
  });

  it('gives the same rows on the in-thread path as on the worker path', async () => {
    const thrown: RuleWorld = { ...gated, worldOverview: { ...gated.worldOverview, name: `__benchThrow:${report}` } };
    const worker = renderHook(() => useBenchPass(thrown, 'w1'));
    await tick(0);
    await settle();
    expect(failedIds(worker.result.current.findings)).toEqual([[report, 'failed']]);

    vi.unstubAllGlobals();
    const local = renderHook(() => useBenchPass(thrown, 'w2'));
    await tick(0);
    await settle();
    expect(localPasses.ran).toBe(1);
    // Stack frames name the thread that ran the check, so the rows compare without them.
    const rows = (findings: Finding[] | null) =>
      (findings ?? []).map((f) => (f.details ? { ...f, details: withoutStackFrames(f.details) } : f));
    expect(rows(local.result.current.findings)).toEqual(rows(worker.result.current.findings));
  });
});
