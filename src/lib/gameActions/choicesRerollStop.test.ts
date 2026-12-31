// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseTurnContent } from '@/lib/turnDigest';
import { sseReply } from '@/test/aiTextFixtures';
import { harborWorld } from '@/test/harborWorld';
import { callingTool } from '@/test/moveTurns';
import { drained, heldReply, playedGame, playedGameSuite, reopened, type PlayedGame, type PlayedGameOptions } from '@/test/playedGame';
import { hanging } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { PlayerStat, Script, Trait, World } from '@/types';

/** A Stop during a choices re-roll puts the turn's own choices back, and the stopped re-roll writes nothing more. The
 *  page reads and a toggle that ends under the re-roll are in `GameViewer.choicesRerollStop.test.tsx`. */

/** Holds the script runs of one kind open, as a slow script would, until the test lets them end. */
const gate = vi.hoisted(() => {
  const state: { on: string; started: number; open: () => void; opened: Promise<void> } = { on: '', started: 0, open: () => {}, opened: Promise.resolve() };
  return Object.assign(state, {
    hold(kind: string) {
      state.on = kind;
      state.started = 0;
      state.opened = new Promise<void>((resolve) => { state.open = resolve; });
    },
    async pass(kind: string) {
      if (state.on !== kind) return;
      state.started += 1;
      await state.opened;
    },
  });
});
vi.mock('@/lib/statCodeTurn', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/statCodeTurn')>();
  return {
    ...actual,
    runStatCodeTurn: async (...args: Parameters<typeof actual.runStatCodeTurn>) => {
      const result = await actual.runStatCodeTurn(...args);
      await gate.pass(String(args[0].timing));
      return result;
    },
    runSwitchScripts: async (...args: Parameters<typeof actual.runSwitchScripts>) => {
      const result = await actual.runSwitchScripts(...args);
      await gate.pass('switch');
      return result;
    },
  };
});
playedGameSuite();

const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: -1, max: 100, value: 50, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const brave: Trait = {
  id: 'brave', name: 'Brave', modifiers: [], playerToggle: true,
  scripts: [script('sw', 'switch', 'stats.Vigor.value = 80; stats.Seen.value = turn.narration.length; memory.add("Brave now.");')],
};
const BOARD = script('board', 'after', 'turn.choices.push("Board " + turn.number);');
/** An On Call run of a new turn switches Brave, whose script reads that turn's page: still empty, so any text is another turn's. */
const PEEK = { ...scriptWorldTool('peek', 'peek', 'traits.Brave.enabled = true;', 'call'), offeredTo: ['narration'] };
/** A before box gives the replay a run to be held in. */
const BOX = script('box', 'before', 'stats.Vigor.value += 1;');

// The world's older optional arrays have no place here, so the literal is cast.
const worldOf = (scripts: readonly Script[]): World => ({
  ...harborWorld({ stats: [stat('vigor', 'Vigor'), stat('seen', 'Seen')] }),
  traits: [brave],
  tools: [PEEK],
  scripts,
} as unknown as World);

let game: PlayedGame;
const gameplay = () => game.state();
const statValue = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;
/** The choices on screen, the turns as stored, and every page snapshot. */
const turnState = () => {
  const g = gameplay();
  return structuredClone({ choices: g.choices, history: g.fullMessageHistory, pages: g.gameStates, stats: g.globalStats });
};
const stored = (turn: ReturnType<typeof turnState>) => parseTurnContent(turn.history.at(-1)!.content)?.choices;

/** Whether the endpoint leaves each choices request open: 'bare' answers nothing, 'partial' streams one row first. */
let holdChoices: '' | 'bare' | 'partial' = '';
/** Holds every narration until `answer` is called. */
let heldNarration: { wait: Promise<void>; answer: () => void } | null = null;
const holdNarration = () => {
  let answer = () => {};
  heldNarration = { wait: new Promise<void>((resolve) => { answer = resolve; }), answer };
  return () => { answer(); heldNarration = null; };
};
/** The new turn's scripts before the AI ran, and its narration request is out. */
const narrating = () => waitSoon(() => expect(gameplay().fullMessageHistory.at(-1)?.role).toBe('user'));
const letGo = async () => {
  gate.on = '';
  gate.open();
  await drained();
};

const options = (): PlayedGameOptions => ({
  offersTools: true,
  replies: {
    choices: (nth, signal) => {
      const text = `1. Wait ${nth}\n2. Go ${nth}`;
      return holdChoices ? hanging(holdChoices === 'partial' ? sseReply(text).slice(0, -1) : [], signal) : text;
    },
    stats: 'No changes.',
    narration: () => (heldNarration ? heldReply(heldNarration.wait, 'The bell rings.') : 'The bell rings.'),
  },
});
/** A game whose second turn just ended. */
async function start(scripts: readonly Script[]) {
  game = playedGame(worldOf(scripts), options());
  game.start();
  await game.send('I wait.');
  await game.send('I wait again.');
  const turn = turnState();
  expect(turn.choices.length).toBeGreaterThan(0);
  expect(stored(turn)).toEqual(turn.choices);
  return turn;
}
async function rerollHeldAtRequest(how: 'bare' | 'partial' = 'bare') {
  const asked = game.calls('choices');
  holdChoices = how;
  game.actions.handleRegenerateChoices();
  await waitSoon(() => expect(game.calls('choices')).toBe(asked + 1));
  expect(gameplay().isWaitingForAI).toBe(true);
}
async function rerollHeldAt(kind: string) {
  gate.hold(kind);
  game.actions.handleRegenerateChoices();
  await waitSoon(() => expect(gate.started).toBe(1));
}

beforeEach(() => {
  holdChoices = '';
  heldNarration = null;
  gate.on = '';
});
afterEach(() => { gate.open(); heldNarration?.answer(); });

describe('a Stop while the choices request runs', () => {
  it.each<[string, Script[], 'bare' | 'partial']>([
    ['partial reply, no choices script', [], 'partial'], ['bare reply, a choices script', [BOARD], 'bare'],
  ])('puts the turn’s choices back at the press (%s)', async (_label, scripts, how) => {
    const turn = await start(scripts);
    await rerollHeldAtRequest(how);
    await waitSoon(() => expect(gameplay().choices).toEqual(how === 'partial' ? ['Wait 3', 'Go 3'] : []));
    game.actions.abortGeneration();
    expect(gameplay().isWaitingForAI).toBe(false);
    expect(turnState()).toEqual(turn);
    await drained();
    expect(turnState()).toEqual(turn);
  });

});

describe('a stopped choices re-roll', () => {
  it.each([['before'], ['after']])('writes nothing when the %s run the Stop found open ends', async (kind) => {
    const turn = await start([BOX, BOARD]);
    await rerollHeldAt(kind);
    game.actions.abortGeneration();
    expect(turnState()).toEqual(turn);
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it.each([['before'], ['after']])('writes nothing into a turn sent after it, when its %s run ends under that turn', async (kind) => {
    const turn = await start([BOX, BOARD]);
    await rerollHeldAt(kind);
    game.actions.abortGeneration();
    await game.settled();
    callingTool('peek', () => heldNarration?.wait);
    const release = holdNarration();
    // The new turn's own runs pass; the old re-roll's run stays held.
    gate.on = '';
    const sent = game.send('I leave.');
    await narrating();
    expect(gameplay().choices).toEqual([]);
    await letGo();
    expect(gameplay().choices).toEqual([]);
    expect(gameplay().isWaitingForAI).toBe(true);
    release();
    await sent;
    const after = turnState();
    expect(after.choices).toEqual(['Wait 4', 'Go 4', 'Board 3']);
    expect(stored(after)).toEqual(after.choices);
    expect(after.pages[2].choices).toEqual(after.choices);
    expect(statValue('seen')).toBe(0);
    // The stopped turn is in the past as it was.
    expect(after.history.slice(0, 4)).toEqual(turn.history);
  });

  it('shows nothing of a new turn’s scripted choices before its scripts set them', async () => {
    await start([BOX, BOARD]);
    await rerollHeldAt('before');
    game.actions.abortGeneration();
    await game.settled();
    const release = holdNarration();
    const open = gate.open;
    gate.hold('after');
    const sent = game.send('I leave.');
    await narrating();
    // The re-roll's run ends while the new turn holds its choices for its script batch.
    open();
    await drained();
    release();
    await waitSoon(() => expect(gate.started).toBe(1));
    await drained();
    expect(gameplay().choices).toEqual([]);
    await letGo();
    await sent;
    expect(gameplay().choices).toEqual(['Wait 4', 'Go 4', 'Board 3']);
  });

  it('leaves a script run between turns the finished turn to read, while the stopped replay is still open', async () => {
    await start([BOX, BOARD]);
    await rerollHeldAt('before');
    game.actions.abortGeneration();
    await game.settled();
    void game.toggle('brave', true);
    await waitSoon(() => expect(statValue('seen')).toBe('The bell rings.'.length));
    await letGo();
  });

  it('lands nothing and puts nothing back over a save loaded while the re-roll ran', async () => {
    await start([BOX, BOARD]);
    const { id } = await game.save();
    await game.send('I go on.');
    await rerollHeldAt('before');
    await game.load(id);
    await drained();
    const loaded = turnState();
    expect(loaded.choices).toEqual(['Wait 2', 'Go 2', 'Board 2']);
    await letGo();
    expect(turnState()).toEqual(loaded);
    expect(gameplay().isWaitingForAI).toBe(false);
  });

  it('leaves the AI context entries of a loaded save alone', async () => {
    const turn = await start([]);
    const save = await game.save();
    game.unmount();
    game = await reopened(save, worldOf([]), options());
    expect(gameplay().gameStates).toHaveLength(2);
    const entries = structuredClone(game.viewStore.get('debugTurns'));
    await rerollHeldAtRequest();
    game.actions.abortGeneration();
    expect(gameplay().choices).toEqual(turn.choices);
    await drained();
    expect(game.viewStore.get('debugTurns')).toEqual(entries);
    expect(gameplay().choices).toEqual(turn.choices);
  });
});
