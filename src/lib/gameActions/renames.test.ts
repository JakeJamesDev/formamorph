// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { sseReply } from '@/test/aiTextFixtures';
import { harborWorld } from '@/test/harborWorld';
import { callingTool, type MoveReplies } from '@/test/moveTurns';
import { phValues } from '@/test/placeholderValues';
import { playedGame, playedGameSuite, type PlayedGame } from '@/test/playedGame';
import { oneRoutine } from '@/test/routines';
import { hanging } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { BooleanWorldOption, Entity, GameLocation, PlayerStat, Script, World } from '@/types';

/** A character or place that Before the AI or On Call renames is found in the reply of the same turn. The passes that run
 *  between turns, In Scene and the panels are in `GameViewer.renames.test.tsx`. */

playedGameSuite();

const chip = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: `p-${id}` });
const renamed: BooleanWorldOption = {
  id: 'renamed', name: 'Renamed', type: 'boolean', shownToPlayer: true, midGame: true, default: false,
  onPins: [{ placeholderId: 'who', value: 'Vexora' }, { placeholderId: 'place', value: 'Skyhall' }],
  offPins: [{ placeholderId: 'who', value: 'Grumald' }, { placeholderId: 'place', value: 'Mudhut' }],
};
const taken: BooleanWorldOption = {
  ...renamed, id: 'taken', name: 'Taken',
  onPins: [{ placeholderId: 'second', value: 'Grumald' }], offPins: [{ placeholderId: 'second', value: 'Thessaly' }],
};
// Only the fields the turn reads.
const character = (id: string, name: string, over: Partial<Entity> = {}) =>
  ({ id, name, aiDescription: 'A quiet guard.', locations: ['square'], ...over }) as unknown as Entity;
const SQUARE = { id: 'square', name: 'Square', isStarting: true } as GameLocation;
const HALL = { id: 'hall', name: chip('place'), parentId: 'square' } as GameLocation;
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

const worldOf = (over: Partial<World> = {}): World => ({
  ...harborWorld({ entities: [character('guard', chip('who')), character('other', chip('second'))] }),
  locations: [SQUARE, HALL], options: [renamed, taken],
  placeholders: [
    { id: 'who', name: 'Who', values: phValues(['Grumald', 'Vexora']) }, { id: 'place', name: 'Place', values: phValues(['Mudhut', 'Skyhall']) },
    { id: 'second', name: 'Second', values: phValues(['Thessaly', 'Grumald']) },
  ],
  ...over,
} as unknown as World);

const OPTION = 'options.Renamed = true;';
const PIN = 'placeholders.Who.pin("Vexora"); placeholders.Place.pin("Skyhall");';
const before = (code: string): Partial<World> => ({ scripts: [script('b', 'before', code)] });
const onCall = (code: string): Partial<World> => ({
  tools: [{ ...scriptWorldTool('call', 'call', code, 'call'), offeredTo: ['narration'] }],
});
const WAYS: [string, Partial<World>][] = [
  ['an Option from Before the AI', before(OPTION)], ['an Option from an On Call Tool', onCall(OPTION)],
  ['a pin from Before the AI', before(PIN)], ['a pin from an On Call Tool', onCall(PIN)],
];

let game: PlayedGame;
/** The next requests' replies; each turn sets its own. */
let narrate: (signal: AbortSignal | null | undefined) => string | Response = () => '';
let moves: MoveReplies = {};
beforeEach(() => { moves = {}; });
const seen = () => game.state().visibleEntities.map(({ name, revealed }) => [name, revealed]);
/** The system prompt of the latest request of one kind. */
const asked = (kind: string) => (JSON.parse(game.bodies(kind).at(-1)!) as { messages: { role: string; content: string }[] })
  .messages.find((m) => m.role === 'system')!.content;

function open(world: World) {
  game = playedGame(world, {
    offersTools: !!world.tools, settings: { locationAutoApply: true, describeCharacters: true },
    replies: {
      narration: (_nth, signal) => narrate(signal), choices: '1. Look around\n2. Wait', stats: '',
      router: () => moves.router ?? 'NONE', playerPlace: () => moves.narrated ?? 'Square',
    },
  });
  game.start();
  if (world.tools) callingTool('call');
}
async function turn(narration: string, replies: MoveReplies = {}, action = 'I wait.') {
  narrate = () => narration;
  moves = replies;
  await game.send(action);
}
/** Sends the action of a turn that does not commit as usual. */
function sendOnly() {
  game.viewStore.set('playerInput', 'I wait.');
  game.actions.handleSendAction();
}

describe('a character renamed in the turn', () => {
  it.each(WAYS)('takes part and is on screen under the new name, by %s', async (_way, over) => {
    const world = worldOf(over);
    open(world);
    await turn('Vexora lifts the lantern.');
    expect(game.turn().entities).toEqual(['Vexora']);
    expect(seen()).toEqual([['Vexora', true]]);
    expect(asked('choices')).toContain('**Vexora**');
    expect(game.calls('discoverEntity')).toBe(0);
  });

  it('lets no later script find them under the old name, when no stored turn names them', async () => {
    open(worldOf({
      ...onCall(OPTION),
      scripts: [
        script('found', 'after', "discover('Grumald', 'A guard.');"),
        script('read', 'after', "memories.append(Object.keys(entities).join(','));"),
      ],
    }));
    await turn('The wind drops.');
    // Code reads an entity by its authored name; a discovered one would add a third.
    expect(game.turn().codeMemory).toEqual(['Who,Second']);
    expect(game.state().discoveredEntities).toEqual([]);
  });

  it.each(WAYS)('takes part under the new name when the reply uses the old one, by %s', async (_way, over) => {
    const world = worldOf(over);
    open(world);
    await turn('Grumald lifts the lantern.');
    expect(game.turn().entities).toEqual(['Vexora']);
    expect(seen()).toEqual([['Vexora', true]]);
    expect(asked('choices')).toContain('**Vexora**');
    expect(game.calls('discoverEntity')).toBe(0);
  });

  describe('from a name of everyday words', () => {
    const toIlsa: BooleanWorldOption = {
      ...renamed, onPins: [{ placeholderId: 'who', value: 'Ilsa' }], offPins: [{ placeholderId: 'who', value: 'Guard' }],
    };
    const guardWorld = (over: Partial<World>) => worldOf({
      entities: [character('guard', chip('who'))], ...over, options: [toIlsa],
      placeholders: [{ id: 'who', name: 'Who', values: phValues(['Guard', 'Ilsa']) }],
    });
    const acts = (name: string) => `The wind drops. ${name} nods and says, "I am ${name}." The wind thanks ${name}, then ${name} smiles at the wind.`;

    it.each(WAYS.slice(0, 2))('leaves a longer name to a new character, by %s', async (_way, over) => {
      open(guardWorld(over));
      await turn(acts('Guard Vorn'));
      expect(game.turn().entities).toEqual(['Guard Vorn']);
      expect(seen()).toEqual([['Guard Vorn', true]]);
    });

    it.each(WAYS.slice(0, 2))('still finds them by the whole name, by %s', async (_way, over) => {
      open(guardWorld(over));
      await turn(acts('Guard'));
      expect(game.turn().entities).toEqual(['Ilsa']);
      expect(seen()).toEqual([['Ilsa', true]]);
    });

    it('lists no renamed character while a longer name streams in', async () => {
      open(guardWorld(before(OPTION)));
      narrate = (signal) => hanging(sseReply('Guard Vorn lifts the lantern. The wind').slice(0, -1), signal);
      sendOnly();
      await waitSoon(() => expect(game.state().fullMessageHistory.at(-1)?.content).toContain('The wind'));
      expect(seen()).toEqual([]);
      game.actions.abortGeneration();
      await game.settled();
    });

    it.each([['Guard Vorn', ['Guard Vorn']], ['Guard', []]])('lets a script discover the longer name only: %s', async (name, added) => {
      open(guardWorld({ scripts: [script('b', 'before', OPTION), script('a', 'after', `discover('${name}', 'A stranger.');`)] }));
      await turn('The wind drops.');
      expect(game.state().discoveredEntities.map(({ entity }) => entity.name)).toEqual(added);
    });

    it.each([['Guard Vorn', 'yard'], ['Guard', 'square']])('calls them over from a place next door by the whole name only: %s', async (name, place) => {
      const away = character('guard', chip('who'), {
        kind: 'unique', locations: ['yard'], routines: oneRoutine([{ id: 'start', place: 'yard', weight: 1, schedule: [] }], 'anywhere'),
      });
      open(guardWorld({
        ...before(OPTION), entities: [away], locations: [SQUARE, HALL, { id: 'yard', name: 'Yard', parentId: 'square' } as GameLocation],
      }));
      await turn(`${name} lifts the lantern.`);
      expect(game.state().entityPositions.guard).toBe(place);
    });

    it('meets nobody by a longer name', async () => {
      open(guardWorld({ ...before(OPTION), entities: [character('guard', chip('who'), { strangerName: 'a hooded figure' })] }));
      await turn(acts('Guard Vorn'));
      expect(game.state().metEntities).toEqual([]);
    });
  });

  it('stays in the scene through the turns before, under the new name', async () => {
    const world = worldOf(before(`if (turn.number === 2) { ${OPTION} }`));
    open(world);
    await turn('Grumald lifts the lantern.');
    expect(game.turn().entities).toEqual(['Grumald']);
    await turn('The wind drops.');
    expect(game.turn().entities).toEqual([]);
    expect(asked('choices')).toContain('**Vexora**');
    expect(asked('choices')).not.toContain('**Thessaly**');
  });

  it('stays in the scene of a choices re-roll through the turns before', async () => {
    const world = worldOf(before(`if (turn.number === 2) { ${OPTION} }`));
    open(world);
    await turn('Grumald lifts the lantern.');
    await turn('The wind drops.');
    await game.rerollChoices();
    expect(asked('choices')).toContain('**Vexora**');
    expect(asked('choices')).not.toContain('**Thessaly**');
  });

  it('is on screen once when a Stop keeps the reply so far', async () => {
    const world = worldOf(before(`if (turn.number === 2) { ${OPTION} }`));
    open(world);
    await turn('Grumald lifts the lantern.');
    narrate = (signal) => hanging(sseReply('Vexora lifts the lantern. The wind').slice(0, -1), signal);
    sendOnly();
    await waitSoon(() => expect(game.state().fullMessageHistory.at(-1)?.content).toContain('Vexora'));
    game.actions.abortGeneration();
    await game.settled();
    expect(seen()).toEqual([['Vexora', true]]);
  });

  it('is on screen under the old name again when the turn fails', async () => {
    const world = worldOf({ ...onCall(`if (turn.number === 2) { ${OPTION} }`) });
    open(world);
    await turn('Grumald lifts the lantern.');
    const failed = vi.fn(() => new Response('no', { status: 400 }));
    narrate = failed;
    sendOnly();
    await waitSoon(() => expect(failed).toHaveBeenCalled());
    await game.settled();
    expect(game.state().worldOptionValues.renamed).toBeFalsy();
    expect(seen()).toEqual([['Grumald', true]]);
  });

  it('is met by the name the reply gives', async () => {
    const world = worldOf({ ...before(OPTION), entities: [character('guard', chip('who'), { strangerName: 'a hooded figure' })] });
    open(world);
    await turn('Vexora lifts the lantern.');
    expect(game.state().metEntities).toEqual(['guard']);
  });
});

describe('a place renamed in the turn', () => {
  it.each(WAYS)('is where a narrated move takes the player, by %s', async (_way, over) => {
    const world = worldOf(over);
    open(world);
    await turn('You climb into the hall.', { narrated: 'Skyhall' });
    expect(game.state().currentLocation?.id).toBe('hall');
    expect(game.bodies('playerPlace')[0]).toContain('Skyhall');
  });

  it('is where a narrated move takes the player when the answer has the old name', async () => {
    const world = worldOf(before(OPTION));
    open(world);
    await turn('You climb into the hall.', { narrated: 'Mudhut' });
    expect(game.state().currentLocation?.id).toBe('hall');
  });

  it('is where the router takes the player, and where the story starts from', async () => {
    const world = worldOf(before(`if (turn.number === 2) { ${OPTION} }`));
    open(world);
    await turn('The wind drops.');
    await turn('The wind drops.', { router: 'Skyhall', narrated: 'Skyhall' }, 'I go up.');
    expect(game.state().currentLocation?.id).toBe('hall');
  });
});

describe('a turn stored before a rename between turns', () => {
  const nerve: PlayerStat = { id: 'nerve', name: 'Nerve', type: 'number', description: 'Courage.', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };
  const cast = [
    character('guard', chip('who'), { aiDescription: 'A quiet guard.', stats: [nerve] }),
    character('other', chip('second'), { aiDescription: 'A loud baker.', stats: [nerve] }),
  ];

  it('asks about its character in its own choices re-roll', async () => {
    const world = worldOf({ entities: cast });
    open(world);
    await turn('Grumald lifts the lantern.');
    game.playStore.set('worldOptionValues', (values) => ({ ...values, renamed: true, taken: true }));
    await game.rerollChoices();
    expect(asked('choices')).toContain('**Vexora**');
  });

  it("asks for its character's stats again, by the name before its own After the AI", async () => {
    const world = worldOf({ entities: cast, scripts: [script('a', 'after', OPTION)] });
    open(world);
    await turn('Grumald lifts the lantern.');
    expect(game.turn().entities).toEqual(['Vexora']);
    await game.rerollStats();
    expect(asked('stats')).toContain('**Grumald**');
    expect(asked('stats')).not.toContain('**Thessaly**');
  });
});
