// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { OPENING_SCENE_CUE } from '@/components/game/GamePrompts';
import { closedTurns } from '@/lib/memoryView';
import { harborWorld } from '@/test/harborWorld';
import { playedGame, playedGameSuite, type PlayedGame } from '@/test/playedGame';
import type { PlayerStat, Script, ScriptTiming, Trait, World } from '@/types';

/** What `turn` reads in each script timing, on the live turn, its re-rolls and a switch run between turns. */

playedGameSuite();

const TIMINGS = ['start', 'before', 'output', 'after', 'switch'] as const satisfies readonly ScriptTiming[];
type Seen = Record<(typeof TIMINGS)[number], number>;

const statOf = (id: string): PlayerStat => ({ id, name: id, type: 'number', description: '', min: -1, max: 999999, value: -1, regen: 0, descriptors: [] });

/** Each timing writes its own stat: the turn number times 1000, plus the action's length. */
const recorder = (timing: ScriptTiming): Script => ({
  id: `read:${timing}`, timing, code: `stats.${timing}.value = turn.number * 1000 + turn.action.length;`,
});
const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [], playerToggle: true };

const worldWith = (extra: Script[] = []): World => ({
  ...harborWorld({ stats: TIMINGS.map(statOf) }), traits: [brave], scripts: [...TIMINGS.map(recorder), ...extra],
});

/** The page the player sees: the reply below with its During AI Output rewrite. */
const PAGE = 'The ferry gong rings twice across the water.';
const CHOICES = ['Ring the bell', 'Wait at the dock'];
const gong: Script = { id: 'gong', timing: 'output', code: "narration.sentence = narration.sentence.replace('bell', 'gong');" };

/** Each timing writes its `r_` stat: 10 for the rewritten page (20 for any other), plus 1 for the choices in order (2 for any other). */
const replyRecorder = (timing: ScriptTiming): Script => ({
  id: `reply:${timing}`, timing, code: [
    `const page = turn.narration === ${JSON.stringify(PAGE)} ? 1 : turn.narration === '' ? 0 : 2;`,
    `const picks = JSON.stringify(turn.choices) === ${JSON.stringify(JSON.stringify(CHOICES))} ? 1 : turn.choices.length === 0 ? 0 : 2;`,
    `stats.r_${timing}.value = page * 10 + picks;`,
  ].join('\n'),
});

const replyWorld = (extra: Script[] = []): World => ({
  ...harborWorld({ stats: [...TIMINGS.map(statOf), ...TIMINGS.map((timing) => statOf(`r_${timing}`))] }),
  traits: [brave], scripts: [...TIMINGS.map(recorder), ...TIMINGS.map(replyRecorder), gong, ...extra],
});

let game: PlayedGame;
const readings = (prefix: string) => Object.fromEntries(TIMINGS.map((id) => [id, game.state().globalStats.find((s) => s.id === `${prefix}${id}`)?.value ?? NaN])) as Seen;
const seen = () => readings('');
const replies = () => readings('r_');

function enter(world: World) {
  game = playedGame(world, {
    replies: { choices: '1. Ring the bell\n2. Wait at the dock', stats: 'No changes.', narration: 'The ferry bell rings twice across the water.' },
  });
  game.start();
}

const OPENING = '  [OOC: keep it short] I walk the pier.  ';
const TRIMMED = OPENING.trim();

describe('turn on the live turn', () => {
  it('reads the trimmed action with its OOC brackets, one number across a turn’s timings, on the memories scale', async () => {
    enter(worldWith());
    await game.send(OPENING);
    expect(seen()).toMatchObject({ start: 1000 + TRIMMED.length, before: 1000 + TRIMMED.length, output: 1000 + TRIMMED.length, after: 1000 + TRIMMED.length });

    await game.send('I ring the bell.');
    expect(seen()).toMatchObject({ before: 2016, output: 2016, after: 2016 });
    // The committed turn is turn 2 on the memories scale.
    expect(closedTurns(game.state().fullMessageHistory)).toBe(2);
  });

  it('reads the drawn opening on an untouched opening turn', async () => {
    enter(worldWith());
    expect(game.viewStore.get('playerInput')).toBe(OPENING_SCENE_CUE);
    await game.send();
    expect(seen().before).toBe(1000 + OPENING_SCENE_CUE.trim().length);
  });
});

describe('turn on a re-roll', () => {
  it('reads the same action and number on the stats re-roll', async () => {
    enter(worldWith());
    await game.send(OPENING);
    await game.send('I ring the bell.');
    await game.rerollStats();
    expect(seen()).toMatchObject({ before: 2016, after: 2016 });
  });

  it('reads the opening cue again on a page-one stats re-roll', async () => {
    enter(worldWith());
    await game.send(OPENING);
    await game.rerollStats();
    expect(seen()).toMatchObject({ before: 1000 + TRIMMED.length, after: 1000 + TRIMMED.length });
  });

  it('reads the same action and number on the full re-roll', async () => {
    enter(worldWith());
    await game.send(OPENING);
    await game.send('I ring the bell.');
    await game.rerollNarration();
    expect(seen()).toMatchObject({ before: 2016, after: 2016 });
    expect(closedTurns(game.state().fullMessageHistory)).toBe(2);
  });
});

describe('turn in a switch run', () => {
  it('reads turn 0 and an empty action on a toggle before the opening turn', async () => {
    enter(worldWith());
    await game.toggle('brave', true);
    expect(seen().switch).toBe(0);
  });

  it('reads the last turn that ended and an empty action on a toggle between turns', async () => {
    enter(worldWith());
    await game.send(OPENING);
    await game.send('I ring the bell.');
    await game.toggle('brave', true);
    expect(seen().switch).toBe(2000);
  });

  it('reads that turn’s action and number on a switch a script fires inside the turn', async () => {
    const switcher: Script = { id: 'switcher', timing: 'after', code: 'if (turn.number === 2) traits.Brave.enabled = true;' };
    enter(worldWith([switcher]));
    await game.send(OPENING);
    await game.send('I ring the bell.');
    expect(seen().switch).toBe(2016);
  });
});

describe('turn.narration and turn.choices', () => {
  it('reads the rewritten page and the choices in order at After the AI, and empty at the earlier timings', async () => {
    enter(replyWorld());
    await game.send(OPENING);
    expect(replies()).toMatchObject({ start: 0, before: 0, output: 0, after: 11 });
    await game.send('I ring the bell.');
    expect(replies()).toMatchObject({ before: 0, output: 0, after: 11 });
  });

  it('reads no choices at After the AI with the player’s choices off', async () => {
    enter(replyWorld());
    game.setSettings({ choicesEnabled: false });
    await game.send(OPENING);
    expect(replies().after).toBe(10);
  });

  it('reads the re-rolled turn’s page and choices on a stats re-roll’s After the AI run', async () => {
    enter(replyWorld());
    await game.send(OPENING);
    // Page one's re-roll starts from the pre-start stats, where every r_ stat is -1, so 11 is the re-roll's own write.
    await game.rerollStats();
    expect(replies()).toMatchObject({ before: 0, after: 11 });
  });

  it('reads empty on a switch a stats re-roll’s Before the AI script fires', async () => {
    const switcher: Script = { id: 'switcher', timing: 'before', code: 'traits.Brave.enabled = true;' };
    enter(replyWorld([switcher]));
    await game.send(OPENING);
    // Page one's re-roll restores Brave off and r_switch to -1, so 0 is the replayed switch's own read.
    await game.rerollStats();
    expect(replies().switch).toBe(0);
  });

  it('reads empty on a toggle before the opening turn', async () => {
    enter(replyWorld());
    await game.toggle('brave', true);
    expect(replies().switch).toBe(0);
  });

  it('reads the last turn’s page and choices on a toggle between turns', async () => {
    enter(replyWorld());
    await game.send(OPENING);
    await game.toggle('brave', true);
    expect(replies().switch).toBe(11);
  });

  it('reads no choices on a toggle between turns once the player turns choices off', async () => {
    enter(replyWorld());
    await game.send(OPENING);
    game.setSettings({ choicesEnabled: false });
    await game.toggle('brave', true);
    expect(replies().switch).toBe(10);
  });

  it('reads the turn’s page and choices on a switch an After the AI script fires', async () => {
    const switcher: Script = { id: 'switcher', timing: 'after', code: 'traits.Brave.enabled = true;' };
    enter(replyWorld([switcher]));
    await game.send(OPENING);
    expect(replies().switch).toBe(11);
  });
});
