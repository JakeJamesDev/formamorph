// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closedTurns } from '@/lib/memoryView';
import type { NewGamePicks } from '@/lib/newGamePicks';
import type { StatCodeTurn } from '@/lib/statCodeTurn';
import { parseTurnContent } from '@/lib/turnDigest';
import { sseReply } from '@/test/aiTextFixtures';
import { harborWorld } from '@/test/harborWorld';
import { playedGame, playedGameSuite, type PlayedGame } from '@/test/playedGame';
import { boxScripts } from '@/test/scriptFixtures';
import { hanging } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import type { AITurnResult, Effect, Entity, PlayerStat, Script, World } from '@/types';

/** An After the AI script's `turn.choices` write in a played game: the shown list, the stored turn, and the re-rolls. */

const { runTurn } = vi.hoisted(() => ({ runTurn: vi.fn() }));
// Counted, so a test can tell whether a re-roll ran the scripts.
vi.mock('@/lib/statCodeTurn', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/statCodeTurn')>();
  runTurn.mockImplementation(actual.runStatCodeTurn);
  return { ...actual, runStatCodeTurn: runTurn };
});
playedGameSuite();
beforeEach(() => {
  firstStats = 'No changes.';
  laterStats = 'No changes.';
  holdRedraw = false;
  runTurn.mockClear();
});

const AI = ['Ring the bell', 'Wait at the dock'];
const REDRAWN = ['Swim across', 'Turn back'];
const after = (id: string, code: string): Script => ({ id, timing: 'after', code });
const BOARD = after('board', 'turn.choices.push("Board the ferry");');
// A stat, so the turn asks the stat tracker and offers its re-roll.
const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };
const worldWith = (scripts: Script[]): World => ({ ...harborWorld({ stats: [vigor] }), scripts });

/** What the first stat request answers, and every one after it. */
let firstStats = 'No changes.';
let laterStats = 'No changes.';
/** A reply whose stream ends a task after its frames, as a network reply does. */
function lateEndingSse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      setTimeout(() => controller.close(), 20);
    },
  }), { headers: { 'Content-Type': 'text/event-stream' } });
}
/** Whether the redraw waits until the request is stopped. */
let holdRedraw = false;
const choiceReply = (nth: number, signal: AbortSignal | null | undefined) => {
  if (nth > 1 && holdRedraw) return hanging([], signal);
  const reply = (nth === 1 ? AI : REDRAWN).map((choice, i) => `${i + 1}. ${choice}`).join('\n');
  return nth === 1 ? reply : lateEndingSse(sseReply(reply));
};

let game: PlayedGame;
function enter(world: World, picks: NewGamePicks = {}) {
  game = playedGame(world, {
    replies: { choices: choiceReply, stats: (nth) => (nth > 1 ? laterStats : firstStats), narration: 'The ferry bell rings twice across the water.' },
  });
  game.start(picks);
}

describe('the shown choices', () => {
  it('show the scripted list once the After the AI batch lands, and the turn keeps the AI’s beside it', async () => {
    enter(worldWith([BOARD]));
    await game.send('I walk the pier.');
    expect(game.state().choices).toEqual([...AI, 'Board the ferry']);
    expect(game.turn()).toMatchObject({ choices: [...AI, 'Board the ferry'], aiChoices: AI });
  });

  it('show none after a script clears them, and the game still takes an action', async () => {
    enter(worldWith([after('clear', 'turn.choices = [];')]));
    await game.send('I walk the pier.');
    expect(game.state().choices).toEqual([]);
    expect(game.turn()).toMatchObject({ choices: [], aiChoices: AI });
    await game.send('I wait.');
    expect(closedTurns(game.state().fullMessageHistory)).toBe(2);
  });

  it('stay as stored with the player’s choices off, where the write drops', async () => {
    enter(worldWith([BOARD]));
    game.setSettings({ choicesEnabled: false });
    await game.send('I walk the pier.');
    expect(game.turn()).not.toHaveProperty('aiChoices');
    expect(game.turn()?.choices ?? []).not.toContain('Board the ferry');
  });
});

describe('the save', () => {
  it('keeps the shown list and the AI’s own through a save and a load', async () => {
    const world = worldWith([BOARD]);
    enter(world);
    await game.send('I walk the pier.');
    expect(game.state().choices).toEqual([...AI, 'Board the ferry']);
    const { id } = await game.save();
    // Wiped, so the load alone can bring the turn back.
    game.playStore.set('fullMessageHistory', []);
    expect(closedTurns(game.state().fullMessageHistory)).toBe(0);
    await game.load(id);
    expect(closedTurns(game.state().fullMessageHistory)).toBe(1);
    expect(game.turn()).toMatchObject({ choices: [...AI, 'Board the ferry'], aiChoices: AI });
    expect(game.state().choices).toEqual([...AI, 'Board the ferry']);
  });
});

describe('the re-rolls', () => {
  it('start a stats re-roll’s choice writes from the AI’s list, twice in a row', async () => {
    enter(worldWith([BOARD]));
    await game.send('I walk the pier.');
    await game.rerollStats();
    await game.rerollStats();
    expect(game.state().choices).toEqual([...AI, 'Board the ferry']);
    expect(game.turn()).toMatchObject({ choices: [...AI, 'Board the ferry'], aiChoices: AI });
  });

  it('start a stats re-roll from the draw Re-Roll Choices made', async () => {
    enter(worldWith([BOARD]));
    await game.send('I walk the pier.');
    await game.rerollChoices();
    await game.rerollStats();
    expect(game.turn()).toMatchObject({ choices: [...REDRAWN, 'Board the ferry'], aiChoices: REDRAWN });
  });
});

const ranChoicesOnly = () => runTurn.mock.calls.some(([turn]) => (turn as StatCodeTurn).choicesOnly);

describe('Re-Roll Choices in a world that scripts them', () => {
  it('shows the new draw once, with the script’s removal applied, and the turn keeps both lists', async () => {
    enter(worldWith([after('drop', 'turn.choices = turn.choices.filter((choice) => choice !== "Turn back");')]));
    await game.send('I walk the pier.');
    const shownLists: string[][] = [];
    game.playStore.subscribe(() => shownLists.push(game.state().choices));
    await game.rerollChoices();
    expect(game.state().choices).toEqual(['Swim across']);
    expect(game.turn()).toMatchObject({ choices: ['Swim across'], aiChoices: REDRAWN });
    // The draw stayed off screen until the rerun landed.
    expect(shownLists.flat()).not.toContain('Turn back');
    expect(ranChoicesOnly()).toBe(true);
  });

  it('reruns a script that advances the clock over the hours the turn charged it', async () => {
    enter(worldWith([after('clocked', 'turn.choices.push(`Wait ${clock.deltaHours} until ${clock.elapsedHours}`); clock.advance(240);')]));
    await game.send('I walk the pier.');
    expect(game.state().choices).toEqual([...AI, 'Wait 1 until 1']);
    expect(game.state().gameTime).toBe(4);
    await game.rerollChoices();
    expect(game.state().choices).toEqual([...REDRAWN, 'Wait 1 until 1']);
    expect(game.state().gameTime).toBe(4);
  });

  it('reruns over the turn\'s start as sent when the live clock moved since, and leaves the live clock', async () => {
    enter(worldWith([after('at', 'turn.choices.push(`At ${clock.elapsedHours}`);')]));
    await game.send('I walk the pier.');
    expect(game.state().choices).toEqual([...AI, 'At 1']);
    game.playStore.set('gameTime', 7);
    await game.rerollChoices();
    expect(game.state().choices).toEqual([...REDRAWN, 'At 1']);
    expect(game.state().gameTime).toBe(7);
  });

  it('reruns a script that reads an Effect at the time left it read in the turn', async () => {
    const ward: Effect = { id: 'ward', name: 'Ward', description: '', duration: { kind: 'time', hours: 6 }, modifiers: [] };
    const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [], stats: [] };
    const scripts = [
      ...boxScripts({ before: 'effects.Ward.apply(persona);' }),
      after('left', 'turn.choices.push(`Ward ${persona.effects[0].hoursLeft}`); clock.advance(240);'),
    ];
    const world = { ...harborWorld({ stats: [vigor], entities: [ash] }), scripts, effects: [ward] };
    enter(world, { persona: { ref: { source: 'world', entityId: 'ash' } } });
    await game.send('I walk the pier.');
    expect(game.state().choices).toEqual([...AI, 'Ward 5']);
    await game.rerollChoices();
    expect(game.state().choices).toEqual([...REDRAWN, 'Ward 5']);
  });

  describe('a script that gates a choice on its stat’s delta', () => {
    const gated = (): World => ({
      ...harborWorld({ stats: [{ ...vigor, scripts: boxScripts({ after: 'if (self.delta.ai.value < 0) turn.choices.push("Rest");' }) }] }),
      scripts: [],
    });

    it('reads the turn’s delta on the rerun, as the original run did', async () => {
      firstStats = 'Vigor: -5';
      enter(gated());
      await game.send('I walk the pier.');
      expect(game.state().choices).toEqual([...AI, 'Rest']);
      await game.rerollChoices();
      expect(game.state().choices).toEqual([...REDRAWN, 'Rest']);
    });

    it('reads it from the stored changes on a turn saved without its asks', async () => {
      firstStats = 'Vigor: -5';
      enter(gated());
      await game.send('I walk the pier.');
      expect(game.turn()).toHaveProperty('statAsks');
      game.playStore.set('fullMessageHistory', (prev) => prev.map((message, i) => {
        if (i !== prev.length - 1) return message;
        const { statAsks: _dropped, ...older } = parseTurnContent(message.content) as AITurnResult;
        return { ...message, content: JSON.stringify(older) };
      }));
      expect(game.turn()).not.toHaveProperty('statAsks');
      await game.rerollChoices();
      expect(game.state().choices).toEqual([...REDRAWN, 'Rest']);
    });
  });

  it('puts the turn’s lists back when stopped', async () => {
    enter(worldWith([BOARD]));
    await game.send('I walk the pier.');
    expect(game.state().choices).toEqual([...AI, 'Board the ferry']);
    holdRedraw = true;
    game.actions.handleRegenerateChoices();
    await waitSoon(() => expect(game.calls('choices')).toBe(2));
    game.actions.abortGeneration();
    await game.settled();
    expect(game.state().choices).toEqual([...AI, 'Board the ferry']);
    expect(game.turn()).toMatchObject({ choices: [...AI, 'Board the ferry'], aiChoices: AI });
  });
});

describe('Re-Roll Choices in a world whose After the AI boxes name no turn', () => {
  it('sends the plain request and runs no script', async () => {
    enter(worldWith([after('tick', 'stats.Vigor.value = stats.Vigor.value - 1;')]));
    await game.send('I walk the pier.');
    runTurn.mockClear();
    await game.rerollChoices();
    expect(game.state().choices).toEqual(REDRAWN);
    expect(game.turn()?.choices).toEqual(REDRAWN);
    expect(game.turn()).not.toHaveProperty('aiChoices');
    expect(runTurn).not.toHaveBeenCalled();
  });
});

describe('the turn’s asks', () => {
  it('are saved with the turn, and a stats re-roll replaces them', async () => {
    firstStats = 'Vigor: -5';
    enter(worldWith([]));
    await game.send('I walk the pier.');
    expect(game.turn()?.statAsks).toEqual([{ ownerId: null, id: 'vigor', value: -5, max: 0 }]);
    laterStats = 'Vigor: +3';
    await game.rerollStats();
    expect(game.turn()?.statAsks).toEqual([{ ownerId: null, id: 'vigor', value: 3, max: 0 }]);
    laterStats = 'No changes.';
    await game.rerollStats();
    expect(game.turn()).not.toHaveProperty('statAsks');
  });
});
