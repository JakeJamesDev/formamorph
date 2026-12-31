// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import { sseTokens, sseResponse } from '@/test/aiTextFixtures';
import { committedTurn, hanging, laterEndpoint, setupTurnActions as setup, startEndpoint } from '@/test/turnActionsFixture';
import { yieldAfterRun } from '@/test/chainPace';
import { fillRunningGame, runKeys, viewKeys } from '@/test/viewLifetimeMap';
import { waitSoon } from '@/test/waitSoon';
import type { ChatMessage, PlayerStat, Script } from '@/types';

/** The embedding model, off until a test makes it ready; its answer waits for the test. */
const model = vi.hoisted(() => ({ ready: false, embed: vi.fn<() => Promise<Float32Array[]>>() }));
vi.mock('@/lib/embeddingWorkerClient', async (original) => ({
  ...await original<typeof import('@/lib/embeddingWorkerClient')>(),
  isEmbeddingModelReady: () => model.ready,
  embedTexts: () => model.embed(),
}));

// The turn end waits out the action row's open time; these tests read the order, not the timing.
beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
afterEach(() => { vi.unstubAllGlobals(); model.ready = false; });

const lastTurn = (history: readonly ChatMessage[]) => parseTurnContent(history.at(-1)?.content ?? '');

describe('view lifetimes at a send', () => {
  it.each<[string, (actions: ReturnType<typeof setup>['actions']) => void, string[]]>([
    ['a send', (actions) => { void actions.send('I wave.'); }, ['stopPreview']],
    ['a regenerate that sends at once', (actions) => actions.handleRegenerate(2), ['stopPreview', 'restoreState']],
  ])('carries no value of the last turn into %s, and keeps the new turn\'s own', async (_name, start, first) => {
    const t = setup({ history: [...committedTurn('t0'), ...committedTurn('t1')], narration: (signal) => hanging([], signal) });
    const filled = fillRunningGame(t.viewStore, t.run);
    // What a new turn sets to the same value the last one left.
    const own = ['choicesHeld', 'narrationSettled', 'userTurnAdded'];
    const carried: string[] = [];
    let atRequest: Record<string, unknown> = {};
    t.on((kind) => {
      if (kind !== 'narration') return;
      for (const key of viewKeys()) {
        if (filled.view[key][0] === 'turn' && !own.includes(key) && Object.is(t.viewStore.get(key), filled.view[key][1])) carried.push(key);
      }
      for (const key of runKeys()) {
        if (filled.handles[key][0] === 'turn' && !own.includes(key) && Object.is(t.run[key].current, filled.handles[key][1])) carried.push(key);
      }
      atRequest = {
        choicesHeld: t.run.choicesHeld.current, narrationSettled: t.viewStore.get('narrationSettled'),
        live: t.viewStore.get('liveTurnId'), current: t.run.currentTurnId.current, tell: t.run.tellTurn.current,
        unlanded: t.run.unlandedList.current?.turnId, redo: t.run.redoTurn.current,
        turn: t.run.runningTurn.current !== null, abort: t.run.abortController.current !== null,
      };
    });

    // The Script Landing ends first: a send waits behind the panel actions it holds.
    filled.release();
    start(t.actions);
    // The new turn marks its message only once the history holds it.
    expect(t.run.userTurnAdded.current).toBe(false);
    await waitSoon(() => expect(atRequest).not.toEqual({}));

    expect(carried).toEqual([]);
    const id = atRequest.current;
    expect(id).toEqual(expect.any(String));
    expect(atRequest).toEqual({
      choicesHeld: true, narrationSettled: false, live: id, current: id, tell: id, unlanded: id, redo: id, turn: true, abort: true,
    });
    expect(t.effects.slice(0, first.length)).toEqual(first);
    t.actions.abortGeneration();
  });
});

describe('a send', () => {
  it('lands the turn, then takes its page snapshot, counts it and autosaves it once', async () => {
    const t = setup();
    await t.actions.send('I wave.');

    const history = t.playStore.get('fullMessageHistory');
    expect(history.slice(2).map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(lastTurn(history)?.narration).toBe('The ferry bell rings twice.');
    // The second page's snapshot holds the landed turn.
    const states = t.playStore.get('gameStates');
    expect(states).toHaveLength(2);
    expect(states[1].choices).toEqual(['Walk on', 'Wait']);
    expect(states[1].isGameStarted).toBe(true);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.viewStore.get('landedTurns')).toBe(1);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:2']);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
    expect(t.run.runningTurn.current).toBeNull();
  });

  it('waits behind the panel actions a Script Landing holds, then sends (Q6)', async () => {
    const t = setup();
    const release = t.run.outsideActions.hold();
    const waitingAtClick: boolean[] = [];
    t.run.outsideActions.run(() => { waitingAtClick.push(t.playStore.get('isWaitingForAI')); });
    const sending = t.actions.send('I wave.');
    await Promise.resolve();
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.sent).toEqual([]);
    release();
    await sending;
    expect(waitingAtClick).toEqual([false]);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.viewStore.get('landedTurns')).toBe(1);
  });

  it('sends at once while a Script Landing holds with no click queued', async () => {
    const t = setup();
    const release = t.run.outsideActions.hold();
    const sending = t.actions.send('I wave.');
    expect(t.playStore.get('isWaitingForAI')).toBe(true);
    await sending;
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.viewStore.get('landedTurns')).toBe(1);
    release();
  });

  it('sends nothing when a loaded save replaces the play it waited in', async () => {
    const t = setup();
    t.run.outsideActions.hold();
    t.run.outsideActions.run(() => {});
    const sending = t.actions.send('I wave.');
    t.run.outsideActions.clear();
    await sending;
    expect(t.sent).toEqual([]);
    expect(t.viewStore.get('committedTurns')).toBe(0);
    expect(t.viewStore.get('landedTurns')).toBe(0);
  });

  it('sends every request of its turn to the endpoint it started on after a Settings change mid-turn', async () => {
    const t = setup();
    // The player moves the endpoint while the narration streams.
    t.on((kind) => {
      if (kind === 'narration') t.live.values = { ...t.live.values, transport: t.transportSettings(laterEndpoint) };
    });
    await t.actions.send('I wave.');

    expect(t.sent.map((s) => s.kind)).toContain('choices');
    expect(t.sent.filter((s) => s.url !== startEndpoint.url)).toEqual([]);
  });

  it('trims the narration history under the settings it started with after a Settings change mid-turn', async () => {
    const t = setup({ history: [
      { role: 'user', content: 'look' },
      { role: 'assistant', content: JSON.stringify({ narration: 'A gull lands. ![gull](gull.png)', choices: ['Wait'], stat_changes: [], turnId: 't0' }) },
    ] });
    const reads = t.live.values.reads;
    t.live.values = { ...t.live.values, reads: { ...reads, settings: { ...reads.settings, stripLinksAndImages: false } } };
    const sending = t.actions.send('I wave.');
    // The player turns Strip Links And Images on while the turn's runs before the AI are still going.
    t.live.values = { ...t.live.values, reads: { ...reads, settings: { ...reads.settings, stripLinksAndImages: true } } };
    await sending;

    expect(t.sent.find((s) => s.kind === 'narration')?.body).toContain('gull.png');
  });

  it('draws the scene image the settings it started with ask for after a Settings change mid-turn', async () => {
    const t = setup();
    const reads = t.live.values.reads;
    const withAuto = (sceneImageAuto: boolean) => ({ ...reads, settings: { ...reads.settings, sceneImageAuto, imageGenDisabled: false } });
    t.live.values = { ...t.live.values, reads: withAuto(true) };
    const sending = t.actions.send('I wave.');
    t.live.values = { ...t.live.values, reads: withAuto(false) };
    await sending;

    expect(t.effects).toContain('sceneImage');
  });

  it('waits for the paced reveal it started under after the Fade-in toggle turns it off mid-turn', async () => {
    const t = setup();
    t.live.values = { ...t.live.values, paced: true };
    const sending = t.actions.send('I wave.');
    // The player turns Fade-in off while the turn's runs before the AI are still going.
    t.live.values = { ...t.live.values, paced: false };
    await waitSoon(() => expect(t.sent.map((s) => s.kind)).toContain('choices'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(t.viewStore.get('narrationSettled')).toBe(false);
    expect(t.viewStore.get('choicesReady')).toBe(false);

    t.drain.release();
    await sending;
    expect(t.viewStore.get('narrationSettled')).toBe(true);
    expect(t.playStore.get('choices')).toEqual(['Walk on', 'Wait']);
  });

  it('streams the read-aloud it started with after the voice unloads mid-turn', async () => {
    const t = setup({ narration: () => sseResponse(sseTokens(['The bell rings. ', 'Gulls cry.'])) });
    t.live.values = { ...t.live.values, transport: t.transportSettings(startEndpoint, true) };
    t.viewStore.set('voiceLoaded', true);
    const sending = t.actions.send('I wave.');
    // The voice unloads while the turn's runs before the AI are still going.
    t.viewStore.set('voiceLoaded', false);
    await sending;

    expect(t.effects).toEqual(expect.arrayContaining(['read:start', 'read:The bell rings.', 'read:Gulls cry.', 'read:end']));
  });
});

describe('Stop', () => {
  it('keeps a narration that came through, starts the game and snapshots the page without counting a turn', async () => {
    const t = setup({ history: [], narration: (signal) => hanging(sseTokens(['The fog ']).slice(0, -1), signal) });
    t.playStore.set('isGameStarted', false);
    const sending = t.actions.send('I wave.');
    await waitSoon(() => expect(t.playStore.get('fullMessageHistory').at(-1)?.role).toBe('assistant'));

    t.actions.abortGeneration();
    await sending;

    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.narration).toBe('The fog ');
    expect(t.playStore.get('isGameStarted')).toBe(true);
    expect(t.playStore.get('gameStates')).toHaveLength(1);
    expect(t.viewStore.get('committedTurns')).toBe(0);
    expect(t.viewStore.get('landedTurns')).toBe(0);
    expect(t.effects.some((e) => e.startsWith('autosave'))).toBe(false);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
  });

  it('drops a turn stopped before its narration came through and puts the last choices back', async () => {
    const t = setup({ narration: (signal) => hanging([], signal) });
    const pagesBefore = t.playStore.get('gameStates');
    const sending = t.actions.send('I wave.');
    await waitSoon(() => expect(t.sent.map((s) => s.kind)).toContain('narration'));
    expect(t.playStore.get('choices')).toEqual([]);

    t.actions.abortGeneration();
    await sending;

    expect(t.playStore.get('fullMessageHistory')).toEqual(committedTurn('t0'));
    expect(t.playStore.get('choices')).toEqual(['Wait']);
    expect(t.viewStore.get('debugTurns').at(-1)?.aborted).toBe(true);
    expect(t.playStore.get('gameStates')).toBe(pagesBefore);
  });
});

describe('an action the embedding model still reads', () => {
  const sentWhileEmbedding = async () => {
    const t = setup();
    let answer: (vectors: Float32Array[]) => void = () => {};
    model.ready = true;
    model.embed.mockReset().mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const sending = t.actions.send('I wave.');
    await waitSoon(() => expect(model.embed).toHaveBeenCalled());
    return { t, finish: () => { answer([new Float32Array([1])]); return sending; } };
  };

  it('stays out of the story of a save that loads', async () => {
    const { t, finish } = await sentWhileEmbedding();
    // The load's block: the save's story goes in, then the play and its turn end.
    const loaded = committedTurn('saved', 'The lamp burns low.');
    t.playStore.set('fullMessageHistory', loaded);
    t.run.playController.current?.abort();
    t.run.abortController.current?.abort();
    await finish();
    expect(t.playStore.get('fullMessageHistory')).toEqual(loaded);
    expect(t.sent.map((s) => s.kind)).not.toContain('narration');
  });

  it('stays out of the story after a Stop', async () => {
    const { t, finish } = await sentWhileEmbedding();
    t.actions.abortGeneration();
    await finish();
    expect(t.playStore.get('fullMessageHistory')).toEqual(committedTurn('t0'));
  });
});

describe('Stop while the turn lands', () => {
  it('lets the landing finish, then snapshots, counts and autosaves the turn', async () => {
    // The After script asks the player, so the landing waits on the answer.
    const ask: Script = { id: 'after0', timing: 'after', code: "player.ask('Door?', ['Left', 'Right']); return 0;" };
    const t = setup({ scripts: [ask] });
    // The prompt panel the player answers in.
    onTestFinished(scriptPrompts.subscribe(() => {}));
    const sending = t.actions.send('I wave.');
    await waitSoon(() => expect(scriptPrompts.pending()).toHaveLength(1));
    expect(t.run.landingController.current).not.toBeNull();

    t.actions.abortGeneration();
    expect(t.playStore.get('isWaitingForAI')).toBe(true);
    expect(t.run.abortController.current).not.toBeNull();
    await sending;

    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.narration).toBe('The ferry bell rings twice.');
    expect(t.playStore.get('gameStates')).toHaveLength(2);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.viewStore.get('landedTurns')).toBe(1);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:2']);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
  });

  it('runs the After chain on through the yield a Stop lands in, and commits every script’s write', async () => {
    const count: PlayerStat = {
      id: 'count', name: 'Count', type: 'number', description: '', min: 0, max: 10, value: 0, regen: 0, descriptors: [],
    };
    const bump = (id: string): Script => ({ id, timing: 'after', code: 'stats.Count.value += 1;' });
    let t: ReturnType<typeof setup> | null = null;
    t = setup({
      stats: [count], scripts: [bump('a0'), bump('a1'), bump('a2')],
      chainPace: () => yieldAfterRun(1, () => { if (t!.playStore.get('isWaitingForAI')) t!.actions.abortGeneration(); }),
    });
    await t.actions.send('I wave.');

    expect(t.playStore.get('globalStats').find((s) => s.id === 'count')?.value).toBe(3);
    expect(t.playStore.get('gameStates')).toHaveLength(2);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.viewStore.get('landedTurns')).toBe(1);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
  });
});

describe('a written page one', () => {
  it('stands after a later failure and takes its snapshot once the turn has reset', async () => {
    // The read-aloud of page one fails, after the page is already the story.
    const t = setup({ history: [], voiceFails: true });
    t.playStore.set('isGameStarted', false);
    t.viewStore.set('voiceLoaded', true);
    await t.actions.send('START', { writtenNarration: 'The tide is out.' });

    expect(t.effects).toContain('voiceOver');
    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.narration).toBe('The tide is out.');
    expect(t.playStore.get('isGameStarted')).toBe(true);
    expect(t.playStore.get('gameStates')).toHaveLength(1);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.viewStore.get('landedTurns')).toBe(0);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:1']);
  });
});
