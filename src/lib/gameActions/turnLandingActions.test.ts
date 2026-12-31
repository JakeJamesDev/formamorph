// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGameViewStore } from '@/lib/gameViewState';
import { routedLandTarget, storeLandTarget } from '@/lib/turnPipeline/landTarget';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import { startRunningTurn, turnLandTarget } from '@/lib/turnPipeline/runningTurn';
import { landingCommit, landingInput, STORED_TURN } from '@/test/turnLandingFakePort';
import { phValues } from '@/test/placeholderValues';
import { stat, strength } from '@/test/scriptLandingFixture';
import type { ChatMessage, GameLocation, PlayerStat, Script } from '@/types';
import { createPlayContext, type PlayInputs } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import { createRunControl } from './runControl';
import type { SceneJob } from './sceneImageActions';
import { turnLandingOver, type CommitTurn, type TurnLandingPort } from './turnLandingActions';

const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const hall: GameLocation = { id: 'hall', name: 'Guild Hall' };

const world: PlayWorld = {
  traits: [], traitGroups: [], locations: [harbor, hall], connections: [],
  playEntities: [], playStats: [strength(0)], statGroups: [], options: [], items: [], worldOverview: null,
  stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [], placeholderOwners: new Map(), dictionaries: [],
};

const turnPair = (turnId: string): ChatMessage[] => [
  { role: 'user', content: 'wave' },
  { role: 'assistant', content: JSON.stringify({ ...STORED_TURN, turnId }) },
];

const inputsOf = (worldScripts: Script[]): PlayInputs => ({
  gameData: { worldScripts }, libraryPersona: { libraryPersona: null, personaPending: false }, placeholderSession: {},
  listRunner: null, listLanding: {}, passQueue: null,
  playWorld: world, playSession: { placeholders: [], rolls: {} }, narrationVerbatimTurns: 1, characterMentions: false,
  sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
} as unknown as PlayInputs);

const before = (code: string): Script => ({ id: 'before0', timing: 'before', code });

const setup = (options: { history?: ChatMessage[]; scripts?: Script[]; sceneImageAuto?: boolean; stats?: PlayerStat[] } = {}) => {
  const playStore = createPlaythroughStore({
    ...emptyPlaythrough(), currentLocation: harbor, gameTime: 10, globalStats: options.stats ?? [strength(6)],
    fullMessageHistory: options.history ?? turnPair('t1'),
  });
  const viewStore = createGameViewStore();
  const { play, set } = createPlayContext();
  set(inputsOf(options.scripts ?? []));
  const run = createRunControl();
  const settings = { choicesEnabled: true, sceneImageAuto: options.sceneImageAuto ?? true, imageGenDisabled: false, narrationIsDemoAI: false, narrationIsBuiltInEngine: false };
  const calls: string[] = [];
  const drawn: Omit<SceneJob, 'signal'>[] = [];
  const reveal = { release: () => {} };
  const port: TurnLandingPort = {
    // A render hands out a new settings object, so a value read at build time goes stale.
    settings: () => ({ ...settings }) as unknown as ReturnType<TurnLandingPort['settings']>,
    mounted: () => true,
    callouts: () => {},
    chipsShown: () => {},
    weatherChange: () => {},
    prompts: () => ({}) as never,
    // The reveal drains when the test releases it.
    landNarration: () => new Promise<void>((resolve) => { reveal.release = resolve; }),
    restoreFailed: () => {},
  };
  const family = turnLandingOver({
    playStore, viewStore, play, run, target: routedLandTarget(storeLandTarget(playStore), () => null),
    reads: {
      positionWorldAt: (at, now, playerAt) => playReadsFrom(at, play, run).positionWorld(now, playerAt),
      standalonePassInput: () => { throw new Error('A landing with no send start reads the pass input itself'); },
    },
    sceneImage: { run: async ({ signal: _signal, ...job }) => { drawn.push(job); } },
    port,
  });
  return { playStore, viewStore, run, play, set, family, settings, calls, drawn, reveal };
};

// The sandbox reports a failing script on the console; a test asserts the result instead.
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('the stat-code run', () => {
  const clock = { deltaHours: 0, elapsedHours: 10 };

  it('lands the before box on the store and hands back what it wrote', async () => {
    const ctx = setup({ scripts: [before('stats.Strength.value = 9;')] });
    const ran = await ctx.family.runBeforeAI(ctx.playStore.get('globalStats'), clock, undefined, false);
    expect(ctx.playStore.get('globalStats').find((s) => s.id === 'strength')?.value).toBe(9);
    expect(ran.written?.globalStats.find((s) => s.id === 'strength')?.value).toBe(9);
  });

  it('runs the scripts the play context holds when it runs, not when the family was built', async () => {
    const ctx = setup({ scripts: [before('stats.Strength.value = 9;')] });
    ctx.set(inputsOf([before('stats.Strength.value = 2;')]));
    await ctx.family.runBeforeAI(ctx.playStore.get('globalStats'), clock, undefined, false);
    expect(ctx.playStore.get('globalStats').find((s) => s.id === 'strength')?.value).toBe(2);
  });
});

describe('a script at a location with a Placeholder Chip in its name', () => {
  const clock = { deltaHours: 0, elapsedHours: 10 };
  const gate: GameLocation = { id: 'gate', name: '{{ph:ph-town:world:p1}} Gate' };
  const town = { id: 'ph-town', name: 'Town', values: phValues(['Oakham', 'Millford']) };

  it('moves and reads back by the fixed name, past a pin, while the player reads the rolled one', async () => {
    const ctx = setup();
    ctx.set({
      ...inputsOf([
        before('placeholders.Town.pin("Millford"); location.move("Town Gate");'),
        { id: 'before1', timing: 'before', code: 'if (location.name === "Town Gate" && locations["Town Gate"].id === "gate") stats.Strength.value = 9;' },
      ]),
      playWorld: { ...world, locations: [harbor, gate], placeholders: [town] },
      playSession: { placeholders: [town], rolls: {} },
    } as PlayInputs);
    const ran = await ctx.family.runBeforeAI(ctx.playStore.get('globalStats'), clock, undefined, false);
    expect(ran.world?.location).toBe('gate');
    expect(ctx.playStore.get('globalStats').find((s) => s.id === 'strength')?.value).toBe(9);
    const moved = { ...ctx.playStore.snapshot(), currentLocation: gate, codePins: ran.written?.codePins ?? {} };
    expect(playReadsFrom(moved, ctx.play, ctx.run).location()?.name).toBe('Millford Gate');
  });
});

describe('the turn commit', () => {
  /** A live turn whose narration has streamed into the latest assistant message. */
  const liveTurn = (ctx: ReturnType<typeof setup>) => {
    const running = startRunningTurn('live');
    ctx.run.runningTurn.current = running;
    ctx.run.abortController.current = new AbortController();
    ctx.run.currentTurnId.current = 't1';
    const facts = landingInput(landingCommit(), { location: harbor });
    const turn: CommitTurn = {
      signal: ctx.run.abortController.current.signal, location: harbor, participants: [], destinationNamed: (name) => [harbor, hall].find((place) => place.name === name), written: false,
      isNewTurn: true, context: facts.context, entityMove: facts.entityMove, prose: '', told: [], action: 'wave', running,
      start: ctx.playStore.snapshot(),
      // Records where the snapshot step falls: after the opening flag, before the scene draw.
      landed: () => { ctx.calls.push(`landed: started ${ctx.playStore.get('isGameStarted')}, drawn ${ctx.drawn.length}`); },
    };
    return { running, turn };
  };

  it('offers the move, waits for the reveal, then lands the turn, starts the game and draws the scene', async () => {
    const ctx = setup();
    const { turn } = liveTurn(ctx);
    const landing = ctx.family.commit(landingCommit({ isOpeningTurn: true, suggestedLocation: 'Guild Hall' }), turn);
    // The move offer shows while the narration still fades; nothing else lands until the reveal drains.
    expect(ctx.viewStore.get('suggestedLocation')).toEqual(hall);
    expect(ctx.playStore.get('isGameStarted')).toBe(false);
    ctx.reveal.release();
    await landing;
    expect(ctx.playStore.get('isGameStarted')).toBe(true);
    expect(ctx.playStore.get('gameTime')).toBe(11);
    expect(ctx.calls).toEqual(['landed: started true, drawn 0']);
    expect(ctx.run.runningTurn.current).toBeNull();
    expect(ctx.drawn).toEqual([{ turnId: 't1', narration: STORED_TURN.narration, participants: [], locationId: harbor.id, playerInFrame: undefined }]);
  });

  it('thresholds starvation on the stats the turn was sent with, not on what its scripts wrote since', async () => {
    const hunger = (value: number) => stat({ id: 'hunger', name: 'Hunger', value });
    const ctx = setup({ stats: [hunger(10), stat({ id: 'health', name: 'Health', value: 50 })] });
    const { running, turn } = liveTurn(ctx);
    // The before box feeds the player through the turn's own target, after the send started starving.
    turnLandTarget(storeLandTarget(ctx.playStore), running).land((step) => step.set('globalStats', (now) => now.map((s) => (s.id === 'hunger' ? hunger(60) : s))));
    const landing = ctx.family.commit(landingCommit(), turn);
    ctx.reveal.release();
    await landing;
    expect(ctx.playStore.get('globalStats').find((s) => s.id === 'health')?.value).toBe(45);
  });

  it('draws no scene when the setting is off as the turn lands', async () => {
    const ctx = setup();
    const { turn } = liveTurn(ctx);
    const landing = ctx.family.commit(landingCommit(), turn);
    ctx.settings.sceneImageAuto = false;
    ctx.reveal.release();
    await landing;
    expect(ctx.calls).toEqual(['landed: started false, drawn 0']);
    expect(ctx.drawn).toEqual([]);
  });

  it('lands nothing after a Stop while the reveal drains', async () => {
    const ctx = setup();
    const { turn, running } = liveTurn(ctx);
    const landing = ctx.family.commit(landingCommit({ isOpeningTurn: true }), turn);
    ctx.run.abortController.current?.abort();
    ctx.reveal.release();
    await landing;
    expect(ctx.playStore.get('isGameStarted')).toBe(false);
    expect(ctx.playStore.get('gameTime')).toBe(10);
    expect(ctx.calls).toEqual([]);
    expect(ctx.drawn).toEqual([]);
    expect(ctx.run.runningTurn.current).toBe(running);
  });
});

describe('the cleanup between turns', () => {
  it('gives a turn that never landed its list and box back, and prunes what belongs to turns no longer in history', () => {
    const ctx = setup();
    const { playStore, viewStore, run, family } = ctx;
    const list = [{ id: 'act-1' }] as never;
    playStore.set('scriptTells', { t1: [{ kind: 'toast', text: 'kept' }], t9: [{ kind: 'toast', text: 'stale' }] } as never);
    playStore.set('itemRedos', { sword: [] });
    viewStore.set('playerInput', '');
    run.unlandedList.current = { turnId: 't2', list, sent: {}, box: { text: 'wave again', images: [] } };
    run.redoTurn.current = 't1';
    // History is written after the family is built: the step reads it when it runs.
    playStore.set('fullMessageHistory', [...turnPair('t1')]);
    family.cleanupBetweenTurns();
    expect(playStore.get('actionList')).toBe(list);
    expect(viewStore.get('playerInput')).toBe('wave again');
    expect(Object.keys(playStore.get('scriptTells'))).toEqual(['t1']);
    expect(playStore.get('itemRedos')).toEqual(emptyPlaythrough().itemRedos);
    expect(run.unlandedList.current).toBeNull();
    expect(run.redoTurn.current).toBeNull();
  });

  it('keeps the list and the typed box when the sent turn landed', () => {
    const ctx = setup({ history: [...turnPair('t1'), ...turnPair('t2')] });
    const { playStore, viewStore, run, family } = ctx;
    const live = playStore.get('actionList');
    viewStore.set('playerInput', 'typed during the wait');
    run.unlandedList.current = { turnId: 't2', list: [{ id: 'act-1' }] as never, sent: {}, box: { text: 'wave again', images: [] } };
    family.cleanupBetweenTurns();
    expect(playStore.get('actionList')).toBe(live);
    expect(viewStore.get('playerInput')).toBe('typed during the wait');
  });
});
