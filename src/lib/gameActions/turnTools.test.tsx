// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import { harborWorld } from '@/test/harborWorld';
import { callingTool } from '@/test/moveTurns';
import { newGameHost } from '@/test/newGameStart/harness';
import { setupTurnActions } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { PlayerStat, Script, Tool, World } from '@/types';

// The world's AI Tools over a whole game: the narration calls one, its script writes, and a re-roll keeps the write.

beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
afterEach(() => { vi.unstubAllGlobals(); });

const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };
const before: Script = { id: 'before', timing: 'before', code: 'stats.Vigor.value -= 10;' };
/** The Tool halves what it reads, so a write that starts from the wrong state shows as another number. */
const HALVE = 'stats.Vigor.value = stats.Vigor.value / 2; player.tell("Halved."); return "Vigor is " + stats.Vigor.value;';
const world = (): World => ({
  ...harborWorld({ stats: [vigor] }), scripts: [before],
  tools: [{ ...scriptWorldTool('halve', 'halve', HALVE, 'call'), offeredTo: ['narration'] }],
});

async function played({ call = 'halve', ...options }: { call?: string; offersTools?: boolean; playerTools?: Tool[] }) {
  const game = newGameHost(world());
  const t = setupTurnActions({ game, ...options });
  callingTool(call);
  const settled = () => waitSoon(() => {
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
    expect(t.run.abortController.current).toBeNull();
  });
  game.newGame.start({});
  game.rendered();
  t.viewStore.set('playerInput', 'I wait.');
  t.actions.handleSendAction();
  await settled();
  const turn = () => parseTurnContent(t.playStore.get('fullMessageHistory').at(-1)?.content ?? '');
  return {
    ...t, settled, turn,
    vigor: () => t.playStore.get('globalStats').find(({ id }) => id === 'vigor')?.value,
    tells: () => Object.values(t.playStore.get('scriptTells')).flat(),
    answers: () => t.sent.flatMap(({ body }) => (JSON.parse(body) as { messages: { role: string; content: string }[] }).messages)
      .filter(({ role }) => role === 'tool').map(({ content }) => content),
    asked: (kind: string) => t.sent.filter((request) => request.kind === kind),
  };
}

describe('a turn whose narration calls an AI Tool', () => {
  it('runs its script on the turn state, answers the narration and shows the message', async () => {
    const game = await played({ offersTools: true });
    expect(game.vigor()).toBe(20);
    expect(game.turn()?.toolCalls).toHaveLength(1);
    expect(game.tells()).toEqual([{ text: 'Halved.', timing: 'call' }]);
    expect(game.answers()).toEqual([expect.stringContaining('Vigor is 20')]);
  });

  it('keeps the write in a stat re-roll, with no second message', async () => {
    const game = await played({ offersTools: true });
    const stats = game.asked('stats').length;
    game.actions.handleRegenerateStats();
    await waitSoon(() => expect(game.asked('stats')).toHaveLength(stats + 1));
    await game.settled();
    expect(game.vigor()).toBe(20);
    expect(game.tells()).toHaveLength(1);
  });

  it('reads the turn state from a Tool the player installed', async () => {
    const look: Tool = { ...scriptWorldTool('look', 'look', 'return "Vigor is " + stats.Vigor.value;', 'call'), offeredTo: ['narration'] };
    const game = await played({ call: 'look', offersTools: true, playerTools: [look] });
    expect(game.answers()).toEqual([expect.stringContaining('Vigor is 40')]);
    expect(game.vigor()).toBe(40);
  });

  it('is offered no Tool with the Tools switch off', async () => {
    const game = await played({ offersTools: false });
    expect(game.vigor()).toBe(40);
    expect(game.asked('narration').some(({ body }) => 'tools' in (JSON.parse(body) as object))).toBe(false);
  });
});
