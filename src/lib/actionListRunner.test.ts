import { describe, expect, it } from 'vitest';
import { createActionListRunner, type ActionInput, type ActionListRunner, type Relanding } from '@/lib/actionListRunner';
import { fakeRunnerPort, recordingHandler, type FakeRunnerPort } from '@/lib/actionListRunnerFakePort';
import { entryLine, type ListedAction, type ListedActionFacts, type ListedActionKind, type SkillFacts } from '@/lib/actionList';
import { i18n } from '@/i18n/instance';
import { personaKey } from '@/lib/personaPick';
import type { GameState, PersonaRef } from '@/types';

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
const KINDS: { kind: 'clock' | 'trait' | 'option' | 'travel'; act: ActionInput; back: ActionInput }[] = [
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
const OPTION: ActionInput = { kind: 'option', option: { id: 'o', name: 'O' }, from: X, to: Y };
const ALL = [...KINDS, { kind: 'option' as const, act: OPTION }];

function setup(kind?: (typeof ALL)[number]['kind'], options: Parameters<typeof recordingHandler>[2] = {}) {
  const fake = fakeRunnerPort();
  for (const k of ['clock', 'trait', 'option', 'travel'] as const) {
    fake.handlers[k] = recordingHandler(fake.calls, k, k === kind ? options : {}) as never;
  }
  const runner = createActionListRunner(() => fake.port);
  return { fake, runner };
}
const entries = (fake: FakeRunnerPort) => fake.list().map((entry) => ({ facts: entry.facts, snapshots: entry.snapshots }));

describe.each(ALL)('a $kind action through the Runner', ({ kind, act }) => {
  it('snapshots before it lands and lists after, with that snapshot', () => {
    const { fake, runner } = setup(kind);
    expect(runner.act(act)).toBe('landed');
    expect(fake.calls).toEqual(['takeSnapshot', `land:${kind}`, 'write']);
    expect(entries(fake)).toEqual([{ facts: act, snapshots: ['s1'] }]);
  });

  it.each([['the AI runs', 'aiRuns'], ['a past page is open', 'viewingPast']] as const)(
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
    expect(fake.list()).toEqual([]);
  });
});

describe.each(KINDS)('a $kind action that reverses the newest entry', ({ kind, act, back }) => {
  it('restores that entry’s snapshot instead of landing, and drops it', () => {
    const { fake, runner } = setup(kind);
    runner.act(act);
    fake.calls.length = 0;
    expect(runner.act(back)).toBe('reversed');
    expect(fake.calls).toEqual(['write', 'restore:s1']);
    expect(fake.list()).toEqual([]);
  });

  it('lands when an entry of another kind is newest', () => {
    const { fake, runner } = setup(kind);
    runner.act(act);
    runner.act(OPTION);
    expect(runner.act(back)).toBe('landed');
    expect(fake.list()).toHaveLength(3);
  });
});

describe('an Option change back to its start', () => {
  it('drops the entry through the merge, with no restore', () => {
    const { fake, runner } = setup('option');
    runner.act(OPTION);
    fake.calls.length = 0;
    expect(runner.act({ kind: 'option', option: { id: 'o', name: 'O' }, from: Y, to: X })).toBe('landed');
    expect(fake.calls).not.toContain('restore:s1');
    expect(fake.list()).toEqual([]);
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
    expect(fake.list()).toHaveLength(1);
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

});

describe('two acts in one tick', () => {
  it('both list', () => {
    const { fake, runner } = setup();
    runner.act({ kind: 'travel', from: A, to: B });
    runner.act({ kind: 'travel', from: B, to: C });
    expect(fake.list().map((entry) => entry.facts)).toEqual([{ kind: 'travel', from: A, to: B }, { kind: 'travel', from: B, to: C }]);
  });

  it('reverse the first one when the second goes straight back', () => {
    const { fake, runner } = setup();
    runner.act({ kind: 'travel', from: A, to: B });
    runner.act({ kind: 'travel', from: B, to: C });
    expect(runner.act({ kind: 'travel', from: C, to: B })).toBe('reversed');
    expect(fake.calls.at(-1)).toBe('restore:s2');
    expect(fake.list().map((entry) => entry.facts)).toEqual([{ kind: 'travel', from: A, to: B }]);
  });
});

describe('undo', () => {
  it('restores the newest entry’s snapshot, runs its kind’s undo extra, and answers its facts', () => {
    const { fake, runner } = setup('trait', { extras: true });
    runner.act(KINDS[0].act);
    runner.act(KINDS[1].act);
    fake.calls.length = 0;
    expect(runner.undo()).toEqual(KINDS[1].act);
    expect(fake.calls).toEqual(['write', 'restore:s2', 'undo:trait']);
    expect(fake.list().map((entry) => entry.facts)).toEqual([KINDS[0].act]);
  });

  it('answers null on an empty list', () => {
    const { fake, runner } = setup();
    expect(runner.undo()).toBeNull();
    expect(fake.calls).toEqual([]);
  });

  it('is refused on a past page', () => {
    const { fake, runner } = setup();
    runner.act(KINDS[0].act);
    fake.flags.viewingPast = true;
    expect(runner.undo()).toBeNull();
    expect(fake.list()).toHaveLength(1);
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
    runner.dispose();
    expect(runner.act(KINDS[1].act)).toBe('refused');
    expect(runner.undo()).toBeNull();
    expect(fake.list()).toHaveLength(1);
  });
});

describe('a re-land after a stat re-roll', () => {
  const ASH: PersonaRef = { source: 'world', entityId: 'ash' };
  const MIRA: PersonaRef = { source: 'world', entityId: 'mira' };
  const BOLD: ActionInput = { kind: 'trait', trait: { id: 'bold', name: 'Bold' }, owner: null, enabled: true };
  const TO_MIRA: ActionInput = { kind: 'persona', from: { id: personaKey(ASH), name: 'Ash' }, to: { id: personaKey(MIRA), name: 'Mira' } };
  const TRAVEL: ActionInput = { kind: 'travel', from: A, to: B };
  /** Only the fields the re-land and the page reads touch. */
  const state = (fields: Partial<GameState>) => fields as unknown as GameState;
  const entry = (id: string, facts: ListedActionFacts, snapshots: string[]): ListedAction<string> =>
    ({ id, facts, count: snapshots.length, hidden: false, snapshots });

  type Landed = { kind: string; persona: string; signal: AbortSignal | undefined };
  /**
   * A Runner over `list`, its first snapshot at the harbor under Ash, the persona Mira live. Every kind lands
   * through a handler that records the persona after it; `unlanded` kinds answer "unlanded", `runs` gate each land.
   */
  function relandSetup(list: ListedAction<string>[], options: { unlanded?: ListedActionKind[]; runs?: () => Promise<unknown> } = {}) {
    const fake = fakeRunnerPort(list);
    fake.states.b1 = state({ locationId: 'harbor', weather: 'rain' });
    for (const id of ['b1', 'b2']) fake.personas[id] = ASH;
    fake.personas.b3 = MIRA;
    fake.game.persona = MIRA;
    const landed: Landed[] = [];
    for (const kind of ['clock', 'trait', 'option', 'travel', 'persona'] as const) {
      fake.handlers[kind] = {
        land: (facts: ListedActionFacts, again?: Relanding<string>) => {
          fake.calls.push(`land:${kind}`);
          landed.push({ kind, persona: again ? personaKey(again.persona) : 'first land', signal: again?.signal });
          return options.unlanded?.includes(kind) ? 'unlanded' : { facts: facts as never, runs: options.runs?.() };
        },
        actOnly: () => { fake.calls.push(`actOnly:${kind}`); },
      } as never;
    }
    const runner = createActionListRunner(() => fake.port);
    return { fake, runner, landed };
  }
  const LIST = [entry('e1', BOLD, ['b1']), entry('e2', TO_MIRA, ['b2']), entry('e3', TRAVEL, ['b3'])];

  it('lays the world from before the list, then lands each entry in order with the persona after it', async () => {
    const { fake, runner, landed } = relandSetup(LIST);
    await runner.reland(new AbortController().signal);
    expect(fake.calls).toEqual([
      'lay:harbor',
      `takeSnapshot:${personaKey(ASH)}`, 'land:trait',
      `takeSnapshot:${personaKey(ASH)}`, 'land:persona',
      `takeSnapshot:${personaKey(MIRA)}`, 'land:travel',
      'write',
    ]);
    expect(landed.map((l) => [l.kind, l.persona])).toEqual([
      ['trait', personaKey(ASH)], ['persona', personaKey(MIRA)], ['travel', personaKey(MIRA)],
    ]);
    expect(fake.list().map((e) => [e.id, e.facts, e.snapshots])).toEqual([['e1', BOLD, ['s1']], ['e2', TO_MIRA, ['s2']], ['e3', TRAVEL, ['s3']]]);
  });

  it('never runs an act-only extra', async () => {
    const { fake, runner } = relandSetup(LIST);
    await runner.reland(new AbortController().signal);
    expect(fake.calls.filter((call) => call.startsWith('actOnly'))).toEqual([]);
  });

  it('drops an entry that cannot land again, with one log line for its repeats', async () => {
    const { fake, runner } = relandSetup([entry('e1', BOLD, ['b1', 'b2']), entry('e2', TRAVEL, ['b3'])], { unlanded: ['trait'] });
    await runner.reland(new AbortController().signal);
    expect(fake.calls.filter((call) => call === 'land:trait')).toHaveLength(2);
    expect(fake.calls.filter((call) => call.startsWith('log:'))).toEqual([`log:${i18n.t(($) => $.play.gameView.log.notLandedAgain, { action: entryLine({ facts: BOLD, count: 1 }) })}`]);
    expect(fake.list().map((e) => e.facts)).toEqual([TRAVEL]);
  });

  it('chains a clock entry from the re-rolled turn’s end, through the clock handler with the stop signal', async () => {
    const { fake, runner, landed } = relandSetup([entry('e1', { kind: 'clock', from: 8, to: 10 }, ['b1'])]);
    fake.game.now = 20;
    const play = new AbortController();
    await runner.reland(play.signal);
    expect(landed).toEqual([{ kind: 'clock', persona: personaKey(MIRA), signal: play.signal }]);
    expect(fake.list().map((e) => e.facts)).toEqual([{ kind: 'clock', from: 20, to: 22 }]);
  });

  it('is busy while it runs, with no guard', async () => {
    const run = deferred();
    const { fake, runner } = relandSetup([entry('e1', BOLD, ['b1'])], { runs: () => run.promise });
    fake.flags.aiRuns = true;
    const done = runner.reland(new AbortController().signal);
    expect(runner.busy()).toBe(true);
    await settle();
    expect(runner.busy()).toBe(true);
    run.resolve();
    await done;
    await settle();
    expect(runner.busy()).toBe(false);
  });

  const STOPS = [
    ['the stop signal', (play: AbortController) => play.abort()],
    ['the view leaving', (_: AbortController, fake: FakeRunnerPort) => { fake.flags.viewLeft = true; }],
    ['dispose', (_: AbortController, __: FakeRunnerPort, runner: ActionListRunner) => runner.dispose()],
  ] as const;

  it.each(STOPS)('leaves the list as it was at %s during the last entry’s runs', async (_, stop) => {
    const run = deferred();
    const one = [entry('e1', BOLD, ['b1'])];
    const { fake, runner } = relandSetup(one, { runs: () => run.promise });
    const play = new AbortController();
    const done = runner.reland(play.signal);
    await settle();
    stop(play, fake, runner);
    run.resolve();
    await done;
    expect(fake.calls).not.toContain('write');
    expect(fake.list()).toEqual(one);
  });

  it.each(STOPS)('logs no drop at %s during the runs of an entry’s last repeat after an unlanded one', async (_, stop) => {
    const run = deferred();
    const twice = [entry('e1', BOLD, ['b1', 'b2'])];
    const { fake, runner } = relandSetup(twice);
    let repeats = 0;
    fake.handlers.trait = { land: (facts) => (++repeats === 1 ? 'unlanded' : { facts, runs: run.promise }) };
    const play = new AbortController();
    const done = runner.reland(play.signal);
    await settle();
    expect(repeats).toBe(2);
    stop(play, fake, runner);
    run.resolve();
    await done;
    expect(fake.calls.filter((call) => call.startsWith('log:'))).toEqual([]);
  });

  it.each(STOPS)('stops at %s, lands nothing more and leaves the list as it was', async (_, stop) => {
    const run = deferred();
    const { fake, runner } = relandSetup(LIST, { runs: () => run.promise });
    const play = new AbortController();
    const done = runner.reland(play.signal);
    await settle();
    expect(fake.calls.filter((call) => call.startsWith('land:'))).toEqual(['land:trait']);
    stop(play, fake, runner);
    run.resolve();
    await done;
    expect(fake.calls.filter((call) => call.startsWith('land:'))).toEqual(['land:trait']);
    expect(fake.calls).not.toContain('write');
    expect(fake.list()).toEqual(LIST);
  });

  it('lands nothing when the list is empty', async () => {
    const { fake, runner } = relandSetup([]);
    await runner.reland(new AbortController().signal);
    expect(fake.calls).toEqual([]);
  });
});

describe('the page reads', () => {
  const state = (fields: Partial<GameState>) => fields as unknown as GameState;
  const live = state({
    locationId: 'market', entityPositions: { ash: 'market' }, gameTime: 30, playerNotes: 'mine', choices: ['Go'],
    fullMessageHistory: [], gameplayText: 'typed',
  });
  const entry = (id: string, facts: ListedActionFacts, snapshot: string): ListedAction<string> =>
    ({ id, facts, count: 1, hidden: false, snapshots: [snapshot] });
  function pages(list: ListedAction<string>[]) {
    const fake = fakeRunnerPort(list);
    fake.states.b1 = state({ locationId: 'harbor', weather: 'rain', entityPositions: { ash: 'harbor' }, gameTime: 10, playerNotes: 'old' });
    fake.states.b2 = state({ locationId: 'harbor', weather: 'fog', gameTime: 12, playerNotes: 'old' });
    return createActionListRunner(() => fake.port);
  }

  it('gives a stat re-roll’s page the location, weather and cast from before the list, the rest live', () => {
    const page = pages([entry('e1', { kind: 'travel', from: A, to: B }, 'b1'), entry('e2', { kind: 'clock', from: 10, to: 12 }, 'b2')]).statRerollPage(live);
    expect(page).toMatchObject({ locationId: 'harbor', weather: 'rain', entityPositions: { ash: 'harbor' }, gameTime: 30, playerNotes: 'mine' });
  });

  it('gives a choices re-roll’s page the state before the first clock entry, with the turn and the hand-written text live', () => {
    const page = pages([entry('e1', { kind: 'travel', from: A, to: B }, 'b1'), entry('e2', { kind: 'clock', from: 10, to: 12 }, 'b2')]).choicesRerollPage(live);
    expect(page).toEqual({ ...state({ locationId: 'harbor', weather: 'fog', gameTime: 12 }), playerNotes: 'mine', gameplayText: 'typed', fullMessageHistory: [], choices: ['Go'] });
  });

  it('leave the live state as it is with no list, or no clock entry for the choices page', () => {
    expect(pages([]).statRerollPage(live)).toBe(live);
    expect(pages([entry('e1', { kind: 'travel', from: A, to: B }, 'b1')]).choicesRerollPage(live)).toBe(live);
  });
});

describe('a Skill queued through the Runner', () => {
  const HEAL: SkillFacts = { kind: 'skill', skill: { id: 'heal', name: 'Heal' }, user: { kind: 'you' }, targets: [] };

  it('is listed with no landing and no snapshot, and leaves by its id', () => {
    const { fake, runner } = setup();
    runner.queue(HEAL);
    expect(fake.calls).toEqual(['write']);
    expect(entries(fake)).toEqual([{ facts: HEAL, snapshots: [] }]);
    runner.act(KINDS[1].act);
    runner.cancel(fake.list()[0].id);
    expect(entries(fake)).toEqual([{ facts: KINDS[1].act, snapshots: ['s1'] }]);
  });

  it.each([['the AI runs', 'aiRuns'], ['a past page is open', 'viewingPast']] as const)('neither queues nor leaves while %s', (_, flag) => {
    const { fake, runner } = setup();
    runner.queue(HEAL);
    fake.flags[flag] = true;
    runner.cancel(fake.list()[0].id);
    runner.queue({ ...HEAL, skill: { id: 'burn', name: 'Burn' } });
    expect(fake.list().map(({ facts }) => facts)).toEqual([HEAL]);
  });

  it('stays listed when Undo takes back the action before it', () => {
    const { fake, runner } = setup('travel', { extras: true });
    runner.act(KINDS[2].act);
    runner.queue(HEAL);
    expect(runner.undo()).toEqual(KINDS[2].act);
    expect(fake.calls).toContain('undo:travel');
    expect(entries(fake)).toEqual([{ facts: HEAL, snapshots: [] }]);
  });
});
