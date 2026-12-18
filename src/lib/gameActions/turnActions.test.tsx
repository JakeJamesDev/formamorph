// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import { sseTokens, sseResponse } from '@/test/aiTextFixtures';
import { committedTurn, hanging, laterEndpoint, setupTurnActions as setup, startEndpoint } from '@/test/turnActionsFixture';
import type { ChatMessage, Script } from '@/types';

// The turn end waits out the action row's open time; these tests read the order, not the timing.
beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
afterEach(() => { vi.unstubAllGlobals(); });

const lastTurn = (history: readonly ChatMessage[]) => parseTurnContent(history.at(-1)?.content ?? '');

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
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:2']);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
    expect(t.run.runningTurn.current).toBeNull();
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
    await vi.waitFor(() => expect(t.sent.map((s) => s.kind)).toContain('choices'));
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
    await vi.waitFor(() => expect(t.playStore.get('fullMessageHistory').at(-1)?.role).toBe('assistant'));

    t.actions.abortGeneration();
    await sending;

    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.narration).toBe('The fog ');
    expect(t.playStore.get('isGameStarted')).toBe(true);
    expect(t.playStore.get('gameStates')).toHaveLength(1);
    expect(t.viewStore.get('committedTurns')).toBe(0);
    expect(t.effects.some((e) => e.startsWith('autosave'))).toBe(false);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
  });

  it('drops a turn stopped before its narration came through and puts the last choices back', async () => {
    const t = setup({ narration: (signal) => hanging([], signal) });
    const pagesBefore = t.playStore.get('gameStates');
    const sending = t.actions.send('I wave.');
    await vi.waitFor(() => expect(t.sent.map((s) => s.kind)).toContain('narration'));
    expect(t.playStore.get('choices')).toEqual([]);

    t.actions.abortGeneration();
    await sending;

    expect(t.playStore.get('fullMessageHistory')).toEqual(committedTurn('t0'));
    expect(t.playStore.get('choices')).toEqual(['Wait']);
    expect(t.viewStore.get('debugTurns').at(-1)?.aborted).toBe(true);
    expect(t.playStore.get('gameStates')).toBe(pagesBefore);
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
    await vi.waitFor(() => expect(scriptPrompts.pending()).toHaveLength(1));
    expect(t.run.landingController.current).not.toBeNull();

    t.actions.abortGeneration();
    expect(t.playStore.get('isWaitingForAI')).toBe(true);
    expect(t.run.abortController.current).not.toBeNull();
    await sending;

    expect(lastTurn(t.playStore.get('fullMessageHistory'))?.narration).toBe('The ferry bell rings twice.');
    expect(t.playStore.get('gameStates')).toHaveLength(2);
    expect(t.viewStore.get('committedTurns')).toBe(1);
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:2']);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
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
    expect(t.effects.filter((e) => e.startsWith('autosave'))).toEqual(['autosave:1']);
  });
});
