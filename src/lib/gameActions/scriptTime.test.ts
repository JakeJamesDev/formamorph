// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queueSkill } from '@/lib/actionList';
import { parseTurnContent } from '@/lib/turnDigest';
import { bodyFixture } from '@/test/bodyFixture';
import { harborWorld } from '@/test/harborWorld';
import { callingTool } from '@/test/moveTurns';
import { playedGame, playedGameSuite, reopened, type PlayedGame, type PlayedGameOptions } from '@/test/playedGame';
import { hanging } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { AITurnResult, Effect, Entity, Item, PlayerStat, Requirement, Script, Trait, World } from '@/types';

/** The time a Script advances serves every later Script, requirement and Effect of the turn, and of its re-rolls. */

playedGameSuite();
afterEach(() => { vi.restoreAllMocks(); });

const stat = (id: string, name: string): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value: 0, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const atNight: Requirement[] = [{ all: [{ kind: 'time', dayparts: ['night'] }] }];

/** Dark needs night, and counts its own switch runs. */
const dark: Trait = {
  id: 'dark', name: 'Dark', modifiers: [], requires: atNight,
  scripts: [script('sw', 'switch', 'if (trait.enabled) stats.Runs.value += 1; else stats.Offs.value += 1;')],
};
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true };
/** A turn starts at 08:00 and takes a flat hour, so only an advance of 15 hours reaches night. */
const TO_NIGHT = 'clock.advance(900);';
/** What After the AI reads: the hours, the daypart, Dark's requirement, and whether Dark is on. */
const READ = 'turn.choices.push(`${clock.elapsedHours} ${clock.daypart} ${traits.Dark.available ? "open" : "shut"} ${traits.Dark.enabled ? "on" : "off"}`);';
/** Turns Dark on, then reads it back in a later Script, once the first one's requirements settled. */
const take = [script('take', 'after', 'traits.Dark.enabled = true;'), script('read', 'after', READ)];
const say = (id: string) => script(id, 'after', 'turn.choices.push(`${clock.elapsedHours}/${clock.deltaHours}`);');

const worldOf = (scripts: Script[], over: Partial<World> = {}): World => {
  const base = harborWorld({ stats: [stat('runs', 'Runs'), stat('offs', 'Offs'), stat('seen', 'Seen')], entities: [ash] });
  return { ...base, worldOverview: { ...base.worldOverview, defaultTime: 'morning' }, traits: [dark], scripts, ...over };
};
const onCall = (code: string): Partial<World> => ({ tools: [{ ...scriptWorldTool('call', 'call', code, 'call'), offeredTo: ['narration'] }] });
const OUTPUT_ONCE = (code: string) => script('w', 'output', `if (narration.index === 0) ${code}`);

/** What the story does to the player's items. */
let itemOp: Record<string, unknown> | undefined;
/** The Skill the story shows on the player. */
let used: string | undefined;
let holdStats = false;
beforeEach(() => {
  itemOp = undefined;
  used = undefined;
  holdStats = false;
});

let game: PlayedGame;
const options = (): PlayedGameOptions => ({
  offersTools: true,
  replies: {
    choices: '1. Wait\n2. Go', narration: 'The ferry bell rings. The wind drops.',
    stats: (_nth, signal) => (holdStats ? hanging([], signal) : 'No changes.'),
    inventory: () => JSON.stringify({ operations: itemOp ? [itemOp] : [] }),
    skillUses: () => JSON.stringify({ uses: used ? [{ skill: used, targets: ['Golem'] }] : [] }),
  },
});
function open(world: World) {
  game = playedGame(world, options());
  game.start({ persona: { ref: { source: 'world', entityId: 'ash' } } });
}
/** Plays one turn, whose narration calls the world's Tool when it has one. */
async function playTurn(world: World) {
  open(world);
  if (world.tools) callingTool('call');
  await game.send('I wait.');
}
/** Sends an action and stops the turn once its stat request is out. */
async function sendAndStop() {
  game.viewStore.set('playerInput', 'I wait.');
  game.actions.handleSendAction();
  await waitSoon(() => expect(game.calls('stats')).toBe(1));
  game.actions.abortGeneration();
  await game.settled();
}
const valueOf = (id: string) => game.state().globalStats.find((s) => s.id === id)?.value;
const isDark = () => game.state().globalTraits.some(({ id }) => id === 'dark') && !game.state().disabledTraitIds.includes('dark');
/** The lines a Script pushed, the AI's own choices left out. */
const pushed = () => game.state().choices.filter((choice) => !/^(Wait|Go)$/.test(choice));

/** Both re-rolls in turn, with `expected` checked after each. */
async function rerollBoth(expected: () => void) {
  await game.rerollStats();
  expected();
  await game.rerollChoices();
  expected();
}
const patchTurn = (patch: (turn: AITurnResult) => AITurnResult) => game.playStore.set('fullMessageHistory', (history) => history.map((message) => (
  message.role === 'assistant' ? { ...message, content: JSON.stringify(patch(parseTurnContent(message.content)!)) } : message)));

describe('time a Script advances', () => {
  const writers: { name: string; world: World }[] = [
    { name: 'At Game Start', world: worldOf([script('w', 'start', TO_NIGHT), ...take]) },
    { name: 'Before the AI', world: worldOf([script('w', 'before', TO_NIGHT), ...take]) },
    { name: 'On Call', world: worldOf(take, onCall(TO_NIGHT)) },
    { name: 'During AI Output', world: worldOf([OUTPUT_ONCE(TO_NIGHT), ...take]) },
  ];
  it.each(writers)('gives After the AI its hours and requirements, and both re-rolls the same, from $name', async ({ world }) => {
    await playTurn(world);
    const same = () => {
      expect(pushed()).toEqual(['15 night open on']);
      expect([game.state().gameTime, game.turn().timeDelta, isDark(), valueOf('offs')]).toEqual([15, 15, true, 0]);
    };
    same();
    await rerollBoth(same);
  });

  it('leaves After the AI in the morning when no Script advances', async () => {
    await playTurn(worldOf(take));
    expect(pushed()).toEqual(['1 morning shut off']);
  });

  it.each([
    ['Before the AI', worldOf([script('w', 'before', 'clock.advance(60);'), say('a'), script('b', 'after', 'clock.advance(60);'), say('c')]), ['1/1', '2/2']],
    ['On Call', worldOf([say('a'), script('b', 'after', 'clock.advance(60);'), say('c')], onCall('clock.advance(180);')), ['3/3', '4/4']],
    ['During AI Output', worldOf([OUTPUT_ONCE('clock.advance(180);'), say('a'), script('b', 'after', 'clock.advance(60);'), say('c')]), ['3/3', '4/4']],
  ])('adds an After the AI advance to one from %s, and the turn lands the hours the last Script read', async (_name, world, reads) => {
    await playTurn(world);
    const same = () => {
      expect(pushed()).toEqual(reads);
      expect(game.state().gameTime).toBe(Number(reads[1].split('/')[0]));
    };
    same();
    await rerollBoth(same);
  });

  it('adds an After the AI advance to one a During AI Output switch makes, live and in both re-rolls', async () => {
    const slow: Trait = { id: 'slow', name: 'Slow', modifiers: [], scripts: [script('sl', 'switch', 'if (trait.enabled) clock.advance(60);')] };
    await playTurn(worldOf(
      [OUTPUT_ONCE('traits.Slow.enabled = true;'), say('a'), script('b', 'after', 'clock.advance(60);'), say('c')], { traits: [slow] },
    ));
    const same = () => {
      expect(pushed()).toEqual(['1/1', '2/2']);
      expect([game.state().gameTime, game.turn().timeDelta]).toEqual([2, 2]);
    };
    same();
    await rerollBoth(same);
  });

  it('reaches Before the AI from At Game Start, live and in a stat re-roll', async () => {
    const before = script('b', 'before', 'stats.Seen.value = Math.round(clock.elapsedHours) * 10 + (traits.Dark.available ? 1 : 2); traits.Dark.enabled = true;');
    await playTurn(worldOf([script('w', 'start', TO_NIGHT), before]));
    const same = () => expect([valueOf('seen'), isDark(), game.state().gameTime]).toEqual([151, true, 15]);
    same();
    await rerollBoth(same);
  });

  const wear = 'traits.Dark.enabled = true; persona.items.find((one) => one.item === "Hat").equip();';
  it.each([
    ['Before the AI', [script('w', 'before', `${TO_NIGHT} ${wear}`)]],
    ['During AI Output', [script('w', 'output', `if (narration.index === 0) ${TO_NIGHT} else { ${wear} }`)]],
  ])('keeps a trait and an equipped item the night from %s allows through an Inventory pass, with one switch run', async (_name, scripts) => {
    const hat: Item = { id: 'hat', name: 'Hat', modifiers: [], equipRequires: atNight, slotRule: { mode: 'either', slotIds: ['head'] } };
    const gem: Item = { id: 'gem', name: 'Gem', modifiers: [], equipRequires: [] };
    itemOp = { op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'player' };
    const read = 'turn.choices.push(`${traits.Dark.enabled ? "on" : "off"} ${persona.items.find((one) => one.item === "Hat").equipped ? "worn" : "bare"}`);';
    await playTurn(worldOf([
      ...scripts, script('r', 'after', read),
    ], {
      items: [hat, gem], slots: [{ id: 'head', name: 'Head' }], bodies: [bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'head' }] })],
      placements: [{ id: 'p-hat', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'hat' } }],
    }));
    expect(game.state().itemInstances).toHaveLength(2);
    const same = () => {
      expect(pushed()).toEqual(['on worn']);
      expect([isDark(), valueOf('runs'), valueOf('offs')]).toEqual([true, 1, 0]);
    };
    same();
    await rerollBoth(same);
  });

  const boon: Effect = { id: 'boon', name: 'Boon', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [] };
  const left = (id: string) => script(id, 'after', 'turn.choices.push(`${persona.effects[0].hoursLeft} left`);');
  const boonTimes = () => Object.values(game.state().modifiers ?? {}).flat().map(({ startedAt, endsAt }) => [startedAt, endsAt]);

  it('leaves an Effect of the turn its own hours, in the chain and after the turn lands', async () => {
    const scripts = [OUTPUT_ONCE('{ effects.Boon.apply(persona); clock.advance(180); }'), left('r'), script('w', 'after', 'clock.advance(480);'), left('r2')];
    await playTurn(worldOf(scripts, { effects: [boon] }));
    const same = () => {
      expect(pushed()).toEqual(['2 left', '2 left']);
      expect([game.state().gameTime, boonTimes()]).toEqual([11, [[11, 13]]]);
    };
    same();
    await rerollBoth(same);
  });

  it('keeps a trait the night allows through a Skill the story uses, whose Effect starts at the turn’s end', async () => {
    used = 'Golem/Mend';
    // Only the fields the turn reads.
    const skilled = {
      effects: [boon], entities: [ash, { id: 'golem', name: 'Golem', aiDescription: 'A golem.', locations: ['harbor'], skills: ['mend'] }],
      skills: [{ id: 'mend', name: 'Mend', description: '', target: 'one', rows: [{ id: 'r', kind: 'effect', on: 'user', effectId: 'boon', when: 'hit' }], requires: [] }],
    } as unknown as Partial<World>;
    const read = script('r', 'after', 'turn.choices.push(`${traits.Dark.enabled ? "on" : "off"} ${entities.Golem.effects[0].hoursLeft} left`);');
    await playTurn(worldOf([OUTPUT_ONCE(TO_NIGHT), script('t', 'output', 'traits.Dark.enabled = true;'), read, script('w', 'after', 'clock.advance(60);'), { ...read, id: 'r2' }], skilled));
    expect(game.turn().skillUses).toHaveLength(1);
    const same = () => {
      expect(pushed()).toEqual(['on 2 left', 'on 2 left']);
      expect([game.state().gameTime, boonTimes(), isDark(), valueOf('offs')]).toEqual([16, [[16, 18]], true, 0]);
    };
    same();
    await rerollBoth(same);
  });

  it('starts the Effect of an item the story uses at the turn’s end, where the trait it ends reads the clock', async () => {
    const tonic: Item = {
      id: 'tonic', name: 'Tonic', uses: 1, equipRequires: [], modifiers: [{ id: 'sip', when: 'used', kind: 'effect', effectId: 'boon' }],
    };
    const keen: Trait = { ...dark, id: 'keen', name: 'Keen', requires: [{ all: [{ kind: 'item', id: 'tonic', owner: { kind: 'you' }, status: 'owned' }] }], scripts: [script('sk', 'switch', 'if (!trait.enabled) stats.Seen.value = clock.elapsedHours + 1;')] };
    itemOp = { op: 'use', item: 'Tonic', quantity: 1, owner: 'you' };
    await playTurn(worldOf([script('k', 'before', 'traits.Keen.enabled = true;'), left('r'), script('w', 'after', 'clock.advance(480);'), left('r2')], {
      traits: [dark, keen], effects: [boon], items: [tonic], placements: [{ id: 'p', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'tonic' } }],
    }));
    const same = () => {
      expect(pushed()).toEqual(['2 left', '2 left']);
      expect([valueOf('seen'), game.state().gameTime, boonTimes()]).toEqual([2, 8, [[8, 10]]]);
    };
    same();
    await rerollBoth(same);
  });
});

it('leaves the turn’s time as it was when a queued Skill advances it', async () => {
  // Only the fields the turn reads.
  const skilled = {
    entities: [{ ...ash, skills: ['mend'] }],
    skills: [{ id: 'mend', name: 'Mend', description: '', target: 'self', rows: [], requires: [], scripts: [script('u', 'used', `${TO_NIGHT} stats.Seen.value = 1;`)] }],
  } as unknown as Partial<World>;
  open(worldOf(take, skilled));
  game.playStore.set('actionList', (list) => queueSkill(list, { kind: 'skill', skill: { id: 'mend', name: 'Mend' }, user: { kind: 'you' }, targets: [] }, 'w1'));
  await game.send('I wait.');
  expect(valueOf('seen')).toBe(1);
  expect(pushed()).toEqual(['1 morning shut off']);
  expect(game.state().gameTime).toBe(1);
});

it('drops the time of a stopped turn, and the next settle turns its trait off', async () => {
  holdStats = true;
  open(worldOf([script('w', 'before', `if (stats.Seen.value === 0) { stats.Seen.value = 1; ${TO_NIGHT} traits.Dark.enabled = true; }`), script('r', 'after', READ)]));
  await sendAndStop();
  expect([game.state().gameTime, isDark()]).toEqual([0, true]);
  holdStats = false;
  await game.send('I wait.');
  // The turn's end time breaks its requirement, so the settle before After the AI turns it off.
  expect(pushed()).toEqual(['1 morning shut off']);
  expect([game.state().gameTime, isDark()]).toEqual([1, false]);
});

describe('a re-roll of a saved turn whose Script advanced time', () => {
  const after = [say('a'), script('b', 'after', 'clock.advance(120);'), say('c')];
  it.each([
    // An older save counts the On Call minutes in the hours before After the AI, and leaves the reply's out.
    { name: 'an On Call Tool', world: worldOf(after, onCall('clock.advance(180);')), hoursBefore: 3, reads: ['3/3', '2/2'] },
    { name: 'a During AI Output Script', world: worldOf([OUTPUT_ONCE('clock.advance(180);'), ...after]), hoursBefore: 1, reads: ['1/1', '2/2'] },
  ])('starts over with the first After the AI advance when the save lacks the minutes from $name', async ({ world, hoursBefore, reads }) => {
    await playTurn(world);
    expect(JSON.stringify(game.turn())).toContain('"minutes":180');
    patchTurn((turn) => ({ ...JSON.parse(JSON.stringify(turn).replaceAll(/,?"minutes":180/g, '')) as AITurnResult, timeDeltaBeforeCode: hoursBefore }));
    expect(JSON.stringify(game.turn())).not.toContain('"minutes"');
    const errors = vi.spyOn(console, 'error');
    await rerollBoth(() => {
      expect(pushed()).toEqual(reads);
      // The turn keeps its own length.
      expect([game.state().gameTime, game.turn().timeDelta]).toEqual([5, 5]);
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it('reads the minutes of an On Call Tool and a During AI Output Script out of a loaded save', async () => {
    const world = worldOf([OUTPUT_ONCE('clock.advance(180);'), ...take], onCall('clock.advance(720);'));
    await playTurn(world);
    expect(pushed()).toEqual(['15 night open on']);
    // The next turn waits for morning, so only the saved minutes hold the night.
    await game.send('I wait.');
    const save = await game.save();
    expect(save.messageHistory?.filter(({ content }) => String(content).includes('"minutes":180'))).toHaveLength(2);
    const reads = pushed();
    const { gameTime } = game.state();
    game.unmount();
    game = await reopened(save, world, options());
    await rerollBoth(() => {
      expect(pushed()).toEqual(reads);
      expect(game.state().gameTime).toBe(gameTime);
    });
  });
});
