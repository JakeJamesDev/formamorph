// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { Component, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import type { Entity, WorldOverview } from '@/types';
import { createBenchReplier } from './benchPass';
import { createWorldMirror, type WorldPatch } from './worldMirror';
import type { RuleWorld } from './rules';

// Counts main-thread passes: the runner's in-thread pass is the only caller of createBenchPass here.
const localPasses = vi.hoisted(() => ({ ran: 0 }));
vi.mock('./benchPass', async (importOriginal) => {
  const real = await importOriginal<typeof import('./benchPass')>();
  return {
    ...real,
    createBenchPass: () => {
      const pass = real.createBenchPass();
      return (world: RuleWorld) => { localPasses.ran += 1; return pass(world); };
    },
  };
});

const { PASS_DEBOUNCE_MS, useBenchPass } = await import('./useBenchPass');

const world = (entities: Entity[], description = ''): RuleWorld => ({
  worldOverview: { name: 'Sedge Landing', description, systemPrompt: 'Narrate the fen.', readme: 'A fen primer.' } as WorldOverview,
  stats: [],
  locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }],
  entities: entities.map((e) => ({ locations: ['harbor'], playerDescription: 'Seen around.', aiDescription: 'A fen regular.', ...e })),
  traits: [], statUpdates: [], dictionaries: [], placeholders: [],
});

const clean = world([{ id: 'e1', name: 'Maren' }]);
const broken = world([{ id: 'e1', name: 'Maren', aliases: ['the visitor'] }]);

/** What the worker does with one request: answer, hold the answer, die, fail to load, or report an error. */
type Behavior = 'ok' | 'hold' | 'die' | 'failLoad' | 'errorReply';

/** The Bench worker in-thread, with the real mirror and replier. Each request takes the next queued behavior. */
class FakeWorker {
  static all: FakeWorker[] = [];
  static next: Behavior[] = [];
  patches: WorldPatch[] = [];
  terminated = false;
  private held: (() => void)[] = [];
  private listeners = new Map<string, ((event: unknown) => void)[]>();
  private mirror = createWorldMirror();
  private reply = createBenchReplier();

  constructor() { FakeWorker.all.push(this); }

  addEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }

  private emit(type: string, event: unknown) { this.listeners.get(type)?.forEach((fn) => fn(event)); }

  postMessage({ id, patch }: { id: string; patch: WorldPatch }) {
    this.patches.push(patch);
    const behavior = FakeWorker.next.shift() ?? 'ok';
    const fail = (event: unknown) => { const go = () => this.emit('error', event); if (behavior === 'hold') this.held.push(go); else queueMicrotask(go); };
    // A script that fails to load fires `error` with no message, as a blocked chunk fetch does.
    if (behavior === 'failLoad') { fail({ message: '' }); return; }
    if (behavior === 'die') { fail({ message: 'Uncaught RangeError: Maximum call stack size exceeded' }); return; }
    if (behavior === 'errorReply') {
      queueMicrotask(() => this.emit('message', { data: { type: 'error', id, error: { message: 'boom' } } }));
      return;
    }
    const result = this.reply(this.mirror.apply(patch));
    const send = () => this.emit('message', { data: { type: 'success', id, result: structuredClone(result) } });
    if (behavior === 'hold') this.held.push(send); else queueMicrotask(send);
  }

  release() { this.held.splice(0).forEach((send) => send()); }

  /** Hold the reply, then die instead of answering. */
  dieHeld() { this.held.splice(0); this.emit('error', { message: 'Worker crashed' }); }

  terminate() { this.terminated = true; }
}

const settle = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
const tick = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
const worldKeys = Object.keys(clean).sort();

beforeEach(() => {
  FakeWorker.all = [];
  FakeWorker.next = [];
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

describe('useBenchPass single flight', () => {
  it('keeps one request in flight and sends only the latest world when the pass settles', async () => {
    FakeWorker.next = ['hold'];
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w), { initialProps: { w: clean } });
    await tick(0);
    const edits = ['t', 'th', 'the visitor'].map((alias) => world([{ id: 'e1', name: 'Maren', aliases: [alias] }]));
    for (const w of edits) {
      rerender({ w });
      await tick(PASS_DEBOUNCE_MS);
    }
    expect(FakeWorker.all[0].patches).toHaveLength(1);

    await act(async () => { FakeWorker.all[0].release(); });
    await settle();
    expect(FakeWorker.all[0].patches).toHaveLength(2);
    expect(FakeWorker.all[0].patches[1].slices.entities).toMatchObject({ upserts: [edits[2].entities[0]] });
    expect(result.current.findings).toHaveLength(1);
    expect(result.current.findings?.[0].message).toContain('the visitor');
  });

  it('never shows the stale answer of a pass an edit overtook', async () => {
    FakeWorker.next = ['hold'];
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w), { initialProps: { w: broken } });
    await tick(0);
    rerender({ w: clean });
    await tick(PASS_DEBOUNCE_MS);
    FakeWorker.next = ['hold'];

    await act(async () => { FakeWorker.all[0].release(); });
    await settle();
    // The broken world's answer arrived, but the clean world was already waiting: nothing shows yet.
    expect(result.current.findings).toBeNull();

    await act(async () => { FakeWorker.all[0].release(); });
    await settle();
    expect(result.current.findings).toEqual([]);
  });

  it('drops a stale pass’s failure and checks the latest world on a new worker', async () => {
    FakeWorker.next = ['hold'];
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w), { initialProps: { w: clean } });
    await tick(0);
    rerender({ w: broken });
    await tick(PASS_DEBOUNCE_MS);

    FakeWorker.next = ['hold'];
    await act(async () => { FakeWorker.all[0].dieHeld(); });
    await settle();
    expect(result.current).toMatchObject({ failed: false, findings: null });
    expect(FakeWorker.all).toHaveLength(2);

    await act(async () => { FakeWorker.all[1].release(); });
    await settle();
    expect(result.current.failed).toBe(false);
    expect(result.current.findings).toHaveLength(1);
  });

  it('sends nothing again when the world goes back to the one in flight', async () => {
    FakeWorker.next = ['hold'];
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w), { initialProps: { w: clean } });
    await tick(0);
    rerender({ w: broken });
    await tick(PASS_DEBOUNCE_MS);
    rerender({ w: clean });
    await tick(PASS_DEBOUNCE_MS);

    await act(async () => { FakeWorker.all[0].release(); });
    await settle();
    expect(FakeWorker.all[0].patches).toHaveLength(1);
    expect(result.current.findings).toEqual([]);
  });
});

describe('useBenchPass failure', () => {
  it.each<[string, Behavior]>([
    ['dies', 'die'],
    ['fails to load', 'failLoad'],
    ['reports an error', 'errorReply'],
  ])('gives the failed state when the worker %s, and never checks in-thread', async (_, behavior) => {
    FakeWorker.next = [behavior];
    const { result } = renderHook(() => useBenchPass(broken));
    await tick(0);
    await settle();
    expect(result.current).toMatchObject({ findings: null, failed: true });
    expect(localPasses.ran).toBe(0);
    expect(FakeWorker.all[0].terminated).toBe(true);
  });

  it('never throws into render when a pass fails', async () => {
    const shown: unknown[] = [];
    class Boundary extends Component<{ children: ReactNode }, { error: unknown }> {
      state = { error: null as unknown };
      static getDerivedStateFromError(error: unknown) { return { error }; }
      componentDidCatch(error: unknown) { shown.push(error); }
      render() { return this.state.error ? null : this.props.children; }
    }
    FakeWorker.next = ['die'];
    const { result } = renderHook(() => useBenchPass(broken), { wrapper: Boundary });
    await tick(0);
    await settle();
    expect(result.current.failed).toBe(true);
    expect(shown).toHaveLength(0);
  });

  it('keeps the last byte count through a failure', async () => {
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w), { initialProps: { w: clean } });
    await tick(0);
    await settle();
    const bytes = result.current.bytes;
    expect(bytes).toBeGreaterThan(0);

    FakeWorker.next = ['die'];
    rerender({ w: broken });
    await tick(PASS_DEBOUNCE_MS);
    await settle();
    expect(result.current).toMatchObject({ failed: true, findings: null, bytes });
  });

  it('retries the next edit on a new worker that gets the full world', async () => {
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w), { initialProps: { w: clean } });
    await tick(0);
    await settle();
    FakeWorker.next = ['die'];
    rerender({ w: world([{ id: 'e1', name: 'Maren' }], 'A fen, grown.') });
    await tick(PASS_DEBOUNCE_MS);
    await settle();
    expect(result.current.failed).toBe(true);

    rerender({ w: broken });
    await tick(PASS_DEBOUNCE_MS);
    await settle();
    expect(FakeWorker.all).toHaveLength(2);
    expect(Object.keys(FakeWorker.all[1].patches[0].slices).sort()).toEqual(worldKeys);
    expect(result.current).toMatchObject({ failed: false });
    expect(result.current.findings).toHaveLength(1);
  });

  it('Check Again shows Checking, then checks on a new worker that gets the full world', async () => {
    const { result, rerender } = renderHook(({ w }) => useBenchPass(w), { initialProps: { w: clean } });
    await tick(0);
    await settle();
    FakeWorker.next = ['die'];
    rerender({ w: broken });
    await tick(PASS_DEBOUNCE_MS);
    await settle();
    expect(result.current.failed).toBe(true);

    FakeWorker.next = ['hold'];
    act(() => result.current.checkAgain());
    expect(result.current).toMatchObject({ failed: false, findings: null });
    expect(FakeWorker.all).toHaveLength(2);
    expect(Object.keys(FakeWorker.all[1].patches[0].slices).sort()).toEqual(worldKeys);

    await act(async () => { FakeWorker.all[1].release(); });
    await settle();
    expect(result.current.findings).toHaveLength(1);
  });
});
