import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { createActionListRunner } from '@/lib/actionListRunner';
import { watchBetweenTurnsCleanup } from '@/lib/gameActions/betweenTurnsCleanup';
import { saveActionsOver, type SaveActionsPort } from '@/lib/gameActions/saveActions';
import { itemKey } from '@/lib/inventory/panelOp';
import type { NewGamePicks } from '@/lib/newGamePicks';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import EntityStorageService from '@/services/EntityStorageService';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { newGameHost } from '@/test/newGameStart/harness';
import { setupTurnActions } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import type { AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import type { AITurnResult, SaveRecord, World } from '@/types';

type TurnOptions = NonNullable<Parameters<typeof setupTurnActions>[0]>;
type Settings = ReturnType<typeof setupTurnActions>['live']['values']['reads']['settings'];
/** One kind's reply: its text, or what its `nth` request (from 1) gets. */
type Reply = string | ((nth: number, signal: AbortSignal | null | undefined) => string | Response);

export interface PlayedGameOptions extends Pick<TurnOptions, 'offersTools' | 'playerTools'> {
  host?: Parameters<typeof newGameHost>[1];
  /** Each request kind's reply, in place of its canned one. */
  replies?: Partial<Record<string, Reply>>;
  settings?: Partial<Settings>;
  thinkingMode?: AiSettingsSnapshot['thinkingMode'];
  /** What the render of a loaded save waits for. */
  beforeLoadRender?: () => Promise<unknown>;
}

/** Sets up a suite of played games: no chrome delay, no saves left over, and no endpoint stub or spy after each test. */
export const playedGameSuite = () => {
  beforeAll(() => setTurnChromeEnterMsForTests(0));
  afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
  beforeEach(async () => { for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id); });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
};

/** A reply that sends `text` once `ready` settles. */
export const heldReply = (ready: Promise<unknown>, text: string) => new Response(new ReadableStream<Uint8Array>({
  async start(controller) {
    await ready;
    for (const frame of sseReply(text)) controller.enqueue(new TextEncoder().encode(frame));
    controller.close();
  },
}), { headers: { 'Content-Type': 'text/event-stream' } });

/** Lets the runs that a landing or a Stop left open finish, so a test can show that nothing more lands. */
export const drained = async () => {
  for (let n = 0; n < 50; n += 1) await new Promise((resolve) => { setImmediate(resolve); });
  await new Promise((resolve) => { setTimeout(resolve, 20); });
};

/**
 * One unmounted game over `world`: its new-game start, turns, re-rolls, panel actions and saves are the app's own
 * families. What only the game view holds is absent: its panels, its page reads, the Background Pass Queue, the stat
 * bar timers and the landing of writes held while a turn ran. A test of those mounts the view.
 */
export const playedGame = (world: World, { host: hostOptions, replies = {}, settings, thinkingMode, beforeLoadRender, ...turnOptions }: PlayedGameOptions = {}) => {
  const host = newGameHost(world, hostOptions);
  const { playStore, viewStore, play, run } = host;
  const bodies = (kind: string) => t.sent.filter((request) => request.kind === kind).map(({ body }) => body);
  const calls = (kind: string) => bodies(kind).length;
  const t: ReturnType<typeof setupTurnActions> = setupTurnActions({
    ...turnOptions, game: host,
    reply: Object.fromEntries(Object.entries(replies).map(([kind, reply]) => [kind, (signal: AbortSignal | null | undefined) => {
      const answer = typeof reply === 'function' ? reply(calls(kind), signal) : reply!;
      return typeof answer === 'string' ? sseResponse(sseReply(answer)) : answer;
    }])),
  });
  /** Changes settings, as the Settings window does while the game runs. */
  const setSettings = (over: Partial<Settings>) => {
    const { reads } = t.live.values;
    t.live.values = { ...t.live.values, reads: { ...reads, settings: { ...reads.settings, ...over } } };
  };
  if (settings) setSettings(settings);
  if (thinkingMode) {
    const { reads, transport } = t.live.values;
    t.live.values = {
      ...t.live.values, reads: { ...reads, settings: { ...reads.settings, thinkingMode }, aiSnapshot: { ...reads.aiSnapshot, thinkingMode } }, transport: { ...transport, settings: { ...transport.settings, thinkingMode } },
    };
  }
  const gate = { mounted: true };
  const stopCleanup = watchBetweenTurnsCleanup({ playStore, run, cleanup: t.landing.cleanupBetweenTurns });

  /** The render after a change: the persona's entity comes from the library, as the app reads it. */
  const render = async () => {
    const ref = playStore.get('personaRef');
    const stored = ref?.source === 'library' ? await EntityStorageService.getEntityData(ref.entityId).catch(() => null) : null;
    host.holdPersona(stored);
  };
  const saves = saveActionsOver({
    playStore, viewStore, play, run,
    port: {
      settings: () => ({ autosaveEnabled: true, autosaveSlots: 3 }), log: () => {}, saveFailed: (error) => { throw error; }, autosaveFailed: () => {},
      toasts: { processing: () => () => {}, converted: () => {}, error: (error) => { throw error; }, contentUpdate: () => {} },
      worldReadFailed: () => {}, mounted: () => gate.mounted, swapWorld: () => {}, clearWeatherChange: () => {}, cancelSceneImage: () => {},
      abortPasses: () => {}, stopCommandPreview: () => {}, resetReveal: () => {}, stopReadAloud: () => {}, clearStatDeltas: () => {}, rebaseDots: () => {}, placeCast: () => {},
      loadRendered: async () => { await beforeLoadRender?.(); await render(); return gate.mounted; },
    } satisfies SaveActionsPort,
    flatten: () => Promise.reject(new Error('No save here is a legacy one')),
    endTurn: t.landing.endTurn,
    scriptLanding: t.landing.scriptLanding,
  });
  const settled = () => waitSoon(() => {
    expect(playStore.get('isWaitingForAI')).toBe(false);
    expect(run.abortController.current).toBeNull();
  });
  const runner = createActionListRunner(() => t.landing.listLanding.port);
  /** Waits out an action's runs: the list takes no other action while it is busy. */
  const listIdle = () => waitSoon(() => expect(runner.busy()).toBeFalsy());
  /** Runs `reroll`, which sends one more `kind` request, to its end. */
  const rerolled = async (kind: string, reroll: () => void) => {
    const before = calls(kind);
    reroll();
    await waitSoon(() => expect(calls(kind)).toBe(before + 1));
    await settled();
  };

  return {
    ...t, host, render, runner, listIdle, settled, bodies, calls, setSettings,
    /** The playthrough as the store holds it now. */
    state: () => playStore.snapshot(),
    /** The newest committed turn. */
    turn: (): AITurnResult => parseTurnContent(playStore.get('fullMessageHistory').findLast((message) => message.role === 'assistant')!.content)!,
    start: (picks: NewGamePicks = {}) => { host.newGame.start(picks); host.rendered(); },
    /** Sends what the action box holds, as the Send button does. */
    send: async (text = viewStore.get('playerInput')) => {
      viewStore.set('playerInput', text);
      const messages = playStore.get('fullMessageHistory').length;
      t.actions.handleSendAction();
      await settled();
      expect(playStore.get('fullMessageHistory')).toHaveLength(messages + 2);
    },
    rerollNarration: () => rerolled('narration', () => t.actions.handleRegenerate()),
    rerollStats: () => rerolled('stats', () => t.actions.handleRegenerateStats()),
    rerollChoices: () => rerolled('choices', () => t.actions.handleRegenerateChoices()),
    /** Flips a trait as the trait panel does; `owner` is null for a global trait. */
    toggle: async (id: string, enabled: boolean, owner: string | null = null) => {
      await runner.act({ kind: 'trait', trait: { id, name: id }, owner: owner ? { id: owner, name: owner } : null, enabled });
      await listIdle();
    },
    setOption: async (id: string, from: string, to: string) => {
      await runner.act({ kind: 'option', option: { id, name: id }, from: { id: from, name: from }, to: { id: to, name: to } });
      await listIdle();
    },
    /** Uses the player's copy of item `itemId`, as the Inventory panel does. */
    use: async (itemId: string) => {
      const held = playStore.get('itemInstances').find(({ item, where }) => item.kind === 'item' && item.itemId === itemId && where.kind === 'you')!;
      await runner.act({
        kind: 'use', item: { key: itemKey(held), name: itemId }, instanceId: held.id, op: { kind: 'use', instanceId: held.id },
      });
      await listIdle();
    },
    save: async (name = 'Slot'): Promise<SaveRecord> => {
      await saves.save(name);
      return (await getAllSaveRecords()).find((record) => record.name === name)!;
    },
    /** Loads a save, and leaves the steps that follow it to run. */
    startLoad: async (id: string) => { expect(await saves.load(id)).toBe(true); },
    /** Loads a save, up to the end of the steps that follow it. */
    load: async (id: string) => {
      expect(await saves.load(id)).toBe(true);
      await waitSoon(() => expect(viewStore.get('idsPending')).toBe(false));
      await render();
    },
    unmount: () => { gate.mounted = false; stopCleanup(); runner.dispose(); t.unmount(); },
  };
};
export type PlayedGame = ReturnType<typeof playedGame>;

/** `record` opened in a game of its own, as a fresh launch of the app does. */
export const reopened = async (record: SaveRecord, world: World, options?: PlayedGameOptions): Promise<PlayedGame> => {
  const game = playedGame(world, options);
  await game.load(record.id);
  return game;
};
