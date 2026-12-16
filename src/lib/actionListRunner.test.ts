import { describe, expect, it } from 'vitest';
import { createActionListRunner, type ActionListRunner } from '@/lib/actionListRunner';
import { fakeRunnerPort, recordingHandler, type FakeRunnerPort } from '@/lib/actionListRunnerFakePort';
import type { ListedActionFacts } from '@/lib/actionList';

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
/** Lets the Runner's run callbacks fire. */
const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });

const A = { id: 'a', name: 'A' };
const B = { id: 'b', name: 'B' };
const C = { id: 'c', name: 'C' };

/** Each kind with an action and the action that exactly reverses it. */
const KINDS: { kind: 'clock' | 'trait' | 'option' | 'travel'; act: ListedActionFacts; back: ListedActionFacts }[] = [
  { kind: 'clock', act: { kind: 'clock', from: 8, to: 10 }, back: { kind: 'clock', from: 10, to: 8 } },
  {
    kind: 'trait',
    act: { kind: 'trait', trait: { id: 'bold', name: 'Bold' }, owner: null, enabled: true },
    back: { kind: 'trait', trait: { id: 'bold', name: 'Bold' }, owner: null, enabled: false },
  },
  { kind: 'travel', act: { kind: 'travel', from: A, to: B }, back: { kind: 'travel', from: B, to: A } },
];
const X = { id: 'x', name: 'X' };
const Y = { id: 'y', name: 'Y' };
const OPTION: ListedActionFacts = { kind: 'option', option: { id: 'o', name: 'O' }, from: X, to: Y };
const ALL = [...KINDS, { kind: 'option' as const, act: OPTION }];

function setup(kind?: (typeof ALL)[number]['kind'], options: Parameters<typeof recordingHandler>[2] = {}) {
  const fake = fakeRunnerPort();
  for (const k of ['clock', 'trait', 'option', 'travel'] as const) {
    fake.handlers[k] = recordingHandler(fake.calls, k, k === kind ? options : {}) as never;
  }
  const runner = createActionListRunner(() => fake.port);
  return { fake, runner };
}
const entries = (fake: FakeRunnerPort) => fake.render().map((entry) => ({ facts: entry.facts, snapshots: entry.snapshots }));

describe.each(ALL)('a $kind action through the Runner', ({ kind, act }) => {
  it('snapshots before it lands and lists after, with that snapshot', () => {
    const { fake, runner } = setup(kind);
    expect(runner.act(act)).toBe('landed');
    expect(fake.calls).toEqual(['takeSnapshot', `land:${kind}`, 'write']);
    expect(entries(fake)).toEqual([{ facts: act, snapshots: ['s1'] }]);
  });

  it.each([['the AI runs', 'aiRuns'], ['a past page is open', 'viewingPast'], ['a persona still loads', 'waitsForPersona']] as const)(
    'is refused while %s', (_, flag) => {
      const { fake, runner } = setup(kind);
      fake.flags[flag] = true;
      expect(runner.act(act)).toBe('refused');
      expect(fake.calls).toEqual([]);
    },
  );

  it('is refused while an earlier action’s runs go on', () => {
    const run = deferred();
    const { fake, runner } = setup(kind, { runs: () => run.promise });
    runner.act(act);
    fake.calls.length = 0;
    expect(runner.act(act)).toBe('refused');
    expect(fake.calls).toEqual([]);
  });

  it('lists nothing when the handler answers unlanded', () => {
    const { fake, runner } = setup(kind, { unlanded: true });
    expect(runner.act(act)).toBe('unlanded');
    expect(fake.calls).not.toContain('write');
    expect(fake.render()).toEqual([]);
  });
});

describe.each(KINDS)('a $kind action that reverses the newest entry', ({ kind, act, back }) => {
  it('restores that entry’s snapshot instead of landing, and drops it', () => {
    const { fake, runner } = setup(kind);
    runner.act(act);
    fake.render();
    fake.calls.length = 0;
    expect(runner.act(back)).toBe('reversed');
    expect(fake.calls).toEqual(['write', 'restore:s1']);
    expect(fake.render()).toEqual([]);
  });

  it('lands when an entry of another kind is newest', () => {
    const { fake, runner } = setup(kind);
    runner.act(act);
    runner.act(OPTION);
    fake.render();
    expect(runner.act(back)).toBe('landed');
    expect(fake.render()).toHaveLength(3);
  });
});

describe('an Option change back to its start', () => {
  it('drops the entry through the merge, with no restore', () => {
    const { fake, runner } = setup('option');
    runner.act(OPTION);
    fake.calls.length = 0;
    expect(runner.act({ kind: 'option', option: { id: 'o', name: 'O' }, from: Y, to: X })).toBe('landed');
    expect(fake.calls).not.toContain('restore:s1');
    expect(fake.render()).toEqual([]);
  });
});

describe('a clock edit after a clock edit', () => {
  it('merges into the newest entry, which keeps its first snapshot', () => {
    const { fake, runner } = setup('clock');
    runner.act({ kind: 'clock', from: 8, to: 10 });
    runner.act({ kind: 'clock', from: 10, to: 12 });
    expect(entries(fake)).toEqual([{ facts: { kind: 'clock', from: 8, to: 12 }, snapshots: ['s1'] }]);
  });
});

describe('busy', () => {
  it('lists the entry at once and holds until its runs finish, refusing a second act and an undo meanwhile', async () => {
    const run = deferred();
    const { fake, runner } = setup('clock', { runs: () => run.promise });
    let notes = 0;
    runner.subscribe(() => { notes += 1; });
    runner.act(KINDS[0].act);
    expect(fake.render()).toHaveLength(1);
    expect(runner.busy()).toBe(true);
    expect(runner.act(KINDS[2].act)).toBe('refused');
    expect(runner.undo()).toBeNull();
    run.resolve();
    await settle();
    expect(runner.busy()).toBe(false);
    expect(notes).toBe(2);
    expect(runner.act(KINDS[2].act)).toBe('landed');
  });

  it('ends when a run fails', async () => {
    const run = deferred();
    const { runner } = setup('trait', { runs: () => run.promise });
    runner.act(KINDS[1].act);
    run.reject(new Error('script threw'));
    await settle();
    expect(runner.busy()).toBe(false);
  });

  it('counts a tracked run with no guard', async () => {
    const run = deferred();
    const { fake, runner } = setup();
    fake.flags.aiRuns = true;
    runner.track(run.promise);
    expect(runner.busy()).toBe(true);
    run.resolve();
    await settle();
    expect(runner.busy()).toBe(false);
  });
});

describe('two acts in one tick', () => {
  it('both list', () => {
    const { fake, runner } = setup();
    runner.act({ kind: 'travel', from: A, to: B });
    runner.act({ kind: 'travel', from: B, to: C });
    expect(fake.render().map((entry) => entry.facts)).toEqual([{ kind: 'travel', from: A, to: B }, { kind: 'travel', from: B, to: C }]);
  });

  it('reverse the first one when the second goes straight back', () => {
    const { fake, runner } = setup();
    runner.act({ kind: 'travel', from: A, to: B });
    runner.act({ kind: 'travel', from: B, to: C });
    expect(runner.act({ kind: 'travel', from: C, to: B })).toBe('reversed');
    expect(fake.calls.at(-1)).toBe('restore:s2');
    expect(fake.render().map((entry) => entry.facts)).toEqual([{ kind: 'travel', from: A, to: B }]);
  });
});

describe('undo', () => {
  it('restores the newest entry’s snapshot, runs its kind’s undo extra, and answers its facts', () => {
    const { fake, runner } = setup('trait', { extras: true });
    runner.act(KINDS[0].act);
    runner.act(KINDS[1].act);
    fake.render();
    fake.calls.length = 0;
    expect(runner.undo()).toEqual(KINDS[1].act);
    expect(fake.calls).toEqual(['write', 'restore:s2', 'undo:trait']);
    expect(fake.render().map((entry) => entry.facts)).toEqual([KINDS[0].act]);
  });

  it('answers null on an empty list', () => {
    const { fake, runner } = setup();
    expect(runner.undo()).toBeNull();
    expect(fake.calls).toEqual([]);
  });

  it('is refused on a past page', () => {
    const { fake, runner } = setup();
    runner.act(KINDS[0].act);
    fake.render();
    fake.flags.viewingPast = true;
    expect(runner.undo()).toBeNull();
    expect(fake.render()).toHaveLength(1);
  });
});

describe('the act-only extra', () => {
  it('runs on a first land, not on a reverse', () => {
    const { fake, runner } = setup('travel', { extras: true });
    runner.act(KINDS[2].act);
    expect(fake.calls).toEqual(['takeSnapshot', 'land:travel', 'write', 'actOnly:travel']);
    fake.calls.length = 0;
    runner.act(KINDS[2].back);
    expect(fake.calls).not.toContain('actOnly:travel');
  });
});

describe('an unlisted run', () => {
  it('is guarded, counts as busy and adds no entry', async () => {
    const run = deferred();
    const { fake, runner } = setup();
    fake.flags.viewingPast = true;
    expect(runner.runUnlisted(() => run.promise)).toBe(false);
    expect(runner.busy()).toBe(false);
    fake.flags.viewingPast = false;
    expect(runner.runUnlisted(() => run.promise)).toBe(true);
    expect(runner.busy()).toBe(true);
    expect(fake.calls).toEqual([]);
    run.resolve();
    await settle();
    expect(runner.busy()).toBe(false);
  });
});

describe('dispose', () => {
  it('ignores a run that finishes later: busy, its listeners and the list stay', async () => {
    const run = deferred();
    const { fake, runner } = setup('clock', { runs: () => run.promise });
    let notes = 0;
    runner.subscribe(() => { notes += 1; });
    runner.act(KINDS[0].act);
    const writes = fake.calls.filter((call) => call === 'write').length;
    runner.dispose();
    run.resolve();
    await settle();
    expect(runner.busy()).toBe(true);
    expect(notes).toBe(1);
    expect(fake.calls.filter((call) => call === 'write')).toHaveLength(writes);
  });

  it('refuses acts and undo after it', () => {
    const { fake, runner }: { fake: FakeRunnerPort; runner: ActionListRunner } = setup();
    runner.act(KINDS[2].act);
    fake.render();
    runner.dispose();
    expect(runner.act(KINDS[1].act)).toBe('refused');
    expect(runner.undo()).toBeNull();
    expect(fake.render()).toHaveLength(1);
  });
});
