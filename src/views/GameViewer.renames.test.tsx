import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { callingTool, offerToolsToNarration, playTurn as playOneTurn, resetMoveTurnStorage, stubMoveEndpoint, type MoveReplies } from '@/test/moveTurns';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { phValues } from '@/test/placeholderValues';
import { scriptWorldTool } from '@/test/worldToolFixtures';

import { encodePlaceholderToken } from '@/lib/placeholders';
import { useSettings } from '@/contexts/SettingsContext';
import { turnWork } from '@/lib/turnActivity';
import { parseTurnContent } from '@/lib/turnDigest';
import type { Presence } from '@/lib/presence';
import { usePresence } from '@/lib/usePresence';
import type { BooleanWorldOption, Entity, GameLocation, PlayerStat, Script, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A character or place that Before the AI or On Call renames is found in the reply of the same turn. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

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

let play: TestGameplay;
let settings: ReturnType<typeof useSettings>;
let presence: Presence;
const Probe = () => { play = useTestGameplay(); settings = useSettings(); presence = usePresence(); return null; };
const storedTurn = () => parseTurnContent(play.fullMessageHistory.filter((m) => m.role === 'assistant').at(-1)!.content)!;
const seen = () => play.visibleEntities.map(({ name, revealed }) => [name, revealed]);
/** The bodies of the requests sent since the endpoint was stubbed, by a text their system prompt holds. */
const bodiesWith = (text: string) => vi.mocked(fetch).mock.calls.map(([, init]) => String(init?.body ?? '')).filter((body) => body.includes(text));

/** The request that describes a character the game does not know. */
const DESCRIBES = 'You are writing the lasting reference note';

beforeEach(async () => {
  await resetMoveTurnStorage();
  localStorage.setItem('FORMAMORPH_describeCharacters', 'true');
});

async function mount(world: World) {
  if (world.tools) offerToolsToNarration();
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
}
async function turn(world: World, narration: string, replies: MoveReplies = { narrated: 'Square' }, action = 'I wait.') {
  const endpoint = stubMoveEndpoint(narration, replies, 'Square');
  if (world.tools) callingTool('call');
  await playOneTurn(() => play, action);
  return endpoint;
}

/** The endpoint answers each narration request with `reply`, and the rest as usual. */
function answerNarration(reply: (init: RequestInit) => Response) {
  stubMoveEndpoint('', {}, 'Square');
  const others = vi.mocked(fetch);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (
    init && String(init.body).includes('You are the narrator stage') ? reply(init) : others(url, init)
  )));
}
function send() {
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
}

describe('a character renamed in the turn', () => {
  it.each(WAYS)('takes part and is on screen under the new name, by %s', async (_way, over) => {
    const world = worldOf(over);
    await mount(world);
    const { after } = await turn(world, 'Vexora lifts the lantern.');
    expect(storedTurn().entities).toEqual(['Vexora']);
    expect(seen()).toEqual([['Vexora', true]]);
    expect(after.choices).toContain('**Vexora**');
    // The game knows them, so the turn describes nobody new.
    expect(play.discoveredEntities).toEqual([]);
    expect(bodiesWith(DESCRIBES)).toEqual([]);
  });

  it.each(WAYS)('takes part under the new name when the reply uses the old one, by %s', async (_way, over) => {
    const world = worldOf(over);
    await mount(world);
    const { after } = await turn(world, 'Grumald lifts the lantern.');
    expect(storedTurn().entities).toEqual(['Vexora']);
    expect(seen()).toEqual([['Vexora', true]]);
    expect(after.choices).toContain('**Vexora**');
    expect(play.discoveredEntities).toEqual([]);
  });

  it('gives an old name that another character took to that one', async () => {
    const world = worldOf(before(`${OPTION} options.Taken = true;`));
    await mount(world);
    await turn(world, 'Grumald lifts the lantern. Doctor Vance nods at Grumald.');
    expect(storedTurn().entities).toEqual(['Grumald', 'Doctor Vance']);
    expect(seen()).toEqual([['Grumald', true], ['Doctor Vance', true]]);
    // Only the stranger the reply made up is new to the game.
    expect(bodiesWith(DESCRIBES)).toHaveLength(1);
  });

  it('stays in the scene through the turns before, under the new name', async () => {
    const world = worldOf(before(`if (turn.number === 2) { ${OPTION} }`));
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    expect(storedTurn().entities).toEqual(['Grumald']);
    const { after } = await turn(world, 'The wind drops.');
    expect(storedTurn().entities).toEqual([]);
    expect(after.choices).toContain('**Vexora**');
    expect(after.choices).not.toContain('**Thessaly**');
  });

  it('stays in the scene of a choices re-roll through the turns before', async () => {
    const world = worldOf(before(`if (turn.number === 2) { ${OPTION} }`));
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    await turn(world, 'The wind drops.');
    const { after } = stubMoveEndpoint('', {}, 'Square');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(after.choices).toContain('**Vexora**'));
    expect(after.choices).not.toContain('**Thessaly**');
  });

  it('is on screen once when a Stop keeps the reply so far', async () => {
    const world = worldOf(before(`if (turn.number === 2) { ${OPTION} }`));
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    answerNarration((init) => new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        for (const frame of sseReply('Vexora lifts the lantern. The wind').slice(0, -1)) controller.enqueue(new TextEncoder().encode(frame));
        init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError')));
      },
    })));
    send();
    await waitFor(() => expect(play.fullMessageHistory.at(-1)?.content).toContain('Vexora'));
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await waitFor(() => expect(screen.getByPlaceholderText(/Type your action/)).toBeEnabled());
    expect(seen()).toEqual([['Vexora', true]]);
  });

  it('is on screen under the old name again when the turn fails', async () => {
    const world = worldOf({ ...onCall(`if (turn.number === 2) { ${OPTION} }`) });
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    const failed = vi.fn(() => new Response('no', { status: 400 }));
    answerNarration(failed);
    callingTool('call');
    send();
    await waitFor(() => expect(failed).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Stop generating' })).toBeNull());
    expect(play.worldOptionValues.renamed).toBeFalsy();
    expect(seen()).toEqual([['Grumald', true]]);
  });

  it('is met by the name the reply gives', async () => {
    const world = worldOf({ ...before(OPTION), entities: [character('guard', chip('who'), { strangerName: 'a hooded figure' })] });
    await mount(world);
    await turn(world, 'Vexora lifts the lantern.');
    expect(play.metEntities).toEqual(['guard']);
  });
});

describe('a place renamed in the turn', () => {
  it.each(WAYS)('is where a narrated move takes the player, by %s', async (_way, over) => {
    const world = worldOf(over);
    await mount(world);
    await turn(world, 'You climb into the hall.', { narrated: 'Skyhall' });
    await waitFor(() => expect(play.currentLocation?.id).toBe('hall'));
    expect(bodiesWith('You keep track of where the player character is')[0]).toContain('Skyhall');
  });

  it('is where a narrated move takes the player when the answer has the old name', async () => {
    const world = worldOf(before(OPTION));
    await mount(world);
    await turn(world, 'You climb into the hall.', { narrated: 'Mudhut' });
    await waitFor(() => expect(play.currentLocation?.id).toBe('hall'));
  });

  it('is where the router takes the player, and where the story starts from', async () => {
    const world = worldOf(before(`if (turn.number === 2) { ${OPTION} }`));
    await mount(world);
    await turn(world, 'The wind drops.');
    await turn(world, 'The wind drops.', { router: 'Skyhall', narrated: 'Skyhall' }, 'I go up.');
    await waitFor(() => expect(play.currentLocation?.id).toBe('hall'));
  });
});

describe('a character renamed after a turn named them', () => {
  const VANCE = 'Doctor Vance nods at Doctor Vance.';
  const met = () => play.discoveredEntities.map((d) => d.entity.name);
  /** Every request that described a character since the endpoint was stubbed, by the name it asked about. */
  const described = () => bodiesWith(DESCRIBES).map((body) => /Character name: ([^\\"]*)/.exec(body)?.[1]);
  /** Waits out the silent passes: a stranger beside the renamed character shows that they ran. */
  const passesEnd = async (...names: string[]) => {
    await waitFor(() => expect(met()).toEqual(names));
    await waitFor(() => expect(turnWork.get()).toBe(false));
  };
  const rename = (on: boolean) => act(() => { play.setWorldOptionValues((values) => ({ ...values, renamed: on })); });

  it.each([
    ['Before the AI', before(`if (turn.number === 2) { ${OPTION} }`)], ['On Call', onCall(`if (turn.number === 2) { ${OPTION} }`)],
    ['After the AI', { scripts: [script('a', 'after', `if (turn.number === 2) { ${OPTION} }`)] }],
    ['a pin', before(`if (turn.number === 2) { ${PIN} }`)],
  ] as [string, Partial<World>][])('is nobody new after a Script renames them, by %s', async (_way, over) => {
    await mount(worldOf(over));
    await turn(worldOf(over), 'Grumald lifts the lantern.');
    await turn(worldOf(over), `Grumald lifts the lantern. ${VANCE}`);
    await passesEnd('Doctor Vance');
    expect(described()).toEqual(['Doctor Vance']);
    await turn(worldOf(over), 'The wind drops.');
    await passesEnd('Doctor Vance');
    expect(described()).toEqual([]);
  });

  it('is nobody new after the player renames them between turns', async () => {
    const world = worldOf();
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    rename(true);
    await turn(world, `The wind drops. ${VANCE}`);
    await passesEnd('Doctor Vance');
    expect(described()).toEqual(['Doctor Vance']);
  });

  it.each([
    ['back', OPTION, 'options.Renamed = false;', 'Grumald'],
    ['to a third name', OPTION, 'placeholders.Who.pin("Odrin");', 'Odrin'],
  ])('is nobody new when a turn renames them twice, %s', async (_way, first, second, last) => {
    const world = worldOf({
      placeholders: worldOf().placeholders!.map((p) => (p.id === 'who' ? { ...p, values: phValues(['Grumald', 'Vexora', 'Odrin']) } : p)),
      scripts: [script('b', 'before', first), script('a', 'after', second)],
    });
    await mount(world);
    await turn(world, `Vexora lifts the lantern. ${VANCE}`);
    await passesEnd('Doctor Vance');
    expect(described()).toEqual(['Doctor Vance']);
    expect(storedTurn().entities).toEqual([last, 'Doctor Vance']);
    await turn(world, 'The wind drops.');
    await passesEnd('Doctor Vance');
    expect(described()).toEqual([]);
  });

  it('is nobody new when Describe New Characters is turned on later', async () => {
    localStorage.setItem('FORMAMORPH_describeCharacters', 'false');
    const world = worldOf();
    await mount(world);
    await turn(world, `Grumald lifts the lantern. ${VANCE}`);
    rename(true);
    await turn(world, 'The wind drops.');
    expect(met()).toEqual([]);
    act(() => { settings.setDescribeCharacters(true); });
    await passesEnd('Doctor Vance');
    expect(described()).toEqual(['Doctor Vance']);
  });

  it.each(['Grumald', 'Grumald Stone'])('leaves the old name to a new character of a later turn: %s', async (name) => {
    // The queue decides who is new only for a turn that described nobody itself.
    localStorage.setItem('FORMAMORPH_describeCharacters', 'false');
    const world = worldOf();
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    rename(true);
    await turn(world, 'The wind drops.');
    await turn(world, `The baker waves. ${name} nods and says, "I am ${name}." The baker thanks ${name}, then ${name} smiles at the baker.`);
    expect(met()).toEqual([]);
    act(() => { settings.setDescribeCharacters(true); });
    await passesEnd(name);
    expect(described()).toEqual([name]);
    expect(play.discoveredEntities[0].sourceTurnId).toBe(storedTurn().turnId);
  });

  it('gives the old name to the character who took it', async () => {
    const world = worldOf();
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    act(() => { play.setWorldOptionValues((values) => ({ ...values, renamed: true, taken: true })); });
    await turn(world, `Grumald nods at Grumald. ${VANCE}`);
    await passesEnd('Doctor Vance');
    expect(described()).toEqual(['Doctor Vance']);
    expect(storedTurn().entities).toEqual(['Grumald', 'Doctor Vance']);
    expect(seen()).toContainEqual(['Grumald', true]);
  });
});

describe('a turn stored before a rename between turns', () => {
  const nerve: PlayerStat = { id: 'nerve', name: 'Nerve', type: 'number', description: 'Courage.', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };
  const cast = [
    character('guard', chip('who'), { aiDescription: 'A quiet guard.', stats: [nerve] }),
    character('other', chip('second'), { aiDescription: 'A loud baker.', stats: [nerve] }),
  ];
  const inScene = () => presence.inScene.map(({ entity }) => entity.id);
  /** The guard becomes Vexora, and the baker takes the name Grumald. */
  const swap = () => act(() => { play.setWorldOptionValues((values) => ({ ...values, renamed: true, taken: true })); });
  /** The user message of every diary request since the endpoint was stubbed. */
  const diariesAsked = () => bodiesWith('writing a private diary')
    .map((body) => (JSON.parse(body) as { messages: { role: string; content: string }[] }).messages.findLast((m) => m.role === 'user')!.content);
  const idle = () => waitFor(() => expect(turnWork.get()).toBe(false));

  it('keeps its character In Scene, in the next turn and in its re-rolls', async () => {
    const world = worldOf({ entities: cast });
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    swap();
    expect(inScene()).toEqual(['guard']);
    const { after } = await turn(world, 'The wind drops.');
    expect(inScene()).toEqual(['guard']);
    expect(after.choices).toContain('**Vexora**');
    expect(after.choices).not.toContain('**Grumald**');
    const again = stubMoveEndpoint('', {}, 'Square');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(again.after.choices).toContain('**Vexora**'));
    expect(again.after.choices).not.toContain('**Grumald**');
  });

  it('asks about its character in its own choices re-roll', async () => {
    const world = worldOf({ entities: cast });
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    swap();
    const { after } = stubMoveEndpoint('', {}, 'Square');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(after.choices).toContain('**Vexora**'));
  });

  it("asks for its character's stats again, by the name before its own After the AI", async () => {
    const world = worldOf({ entities: cast, scripts: [script('a', 'after', OPTION)] });
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    expect(storedTurn().entities).toEqual(['Vexora']);
    stubMoveEndpoint('', {}, 'Square');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    await waitFor(() => expect(bodiesWith('stat tracker')).toHaveLength(1));
    expect(bodiesWith('stat tracker')[0]).toContain('**Grumald**');
    expect(bodiesWith('stat tracker')[0]).not.toContain('**Thessaly**');
  });

  it.each([['', true], [' when nobody took the name', false]])('gets its missing diary once, from its own character%s', async (_when, taken) => {
    localStorage.setItem('FORMAMORPH_thinkingMode', 'staged');
    const world = worldOf({ entities: cast });
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    act(() => { play.setWorldOptionValues((values) => ({ ...values, renamed: true, taken })); });
    await turn(world, 'The wind drops.');
    expect(diariesAsked()).toEqual([]);
    act(() => { settings.setCharacterDiaries(true); });
    await waitFor(() => expect(diariesAsked()).toHaveLength(1));
    await idle();
    expect(diariesAsked()).toHaveLength(1);
    expect(diariesAsked()[0]).toContain('A quiet guard.');
    expect(diariesAsked()[0]).not.toContain('A loud baker.');
  });

  it('keeps its diary with its character, and asks for no second one', async () => {
    localStorage.setItem('FORMAMORPH_thinkingMode', 'staged');
    localStorage.setItem('FORMAMORPH_characterDiaries', 'true');
    const world = worldOf({ entities: cast });
    await mount(world);
    /** Plays a turn whose diary requests get `entry`. */
    const diaryTurn = async (narration: string, entry: string) => {
      stubMoveEndpoint(narration, { narrated: 'Square' }, 'Square');
      const others = vi.mocked(fetch);
      vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (
        String(init?.body).includes('writing a private diary') ? sseResponse(sseReply(entry)) : others(url, init)
      )));
      await playOneTurn(() => play, 'I wait.');
    };
    await diaryTurn('Grumald lifts the lantern.', 'I kept my watch.');
    await waitFor(() => expect(Object.keys(storedTurn().diaries ?? {})).toEqual(['Grumald']));
    await idle();
    swap();
    // The narration answers the director too, so its Cast calls on both characters.
    await diaryTurn('The wind drops.\nCast:\n- Vexora - by the well\n- Grumald - at the oven', 'I felt the wind.');
    await idle();
    const [guard, baker] = ['A quiet guard.', 'A loud baker.'].map((who) => bodiesWith('You ARE').filter((body) => body.includes(who) && body.includes('decide what I want')));
    expect(guard).toHaveLength(1);
    expect(guard[0]).toContain('I kept my watch.');
    expect(baker).toHaveLength(1);
    expect(baker[0]).not.toContain('I kept my watch.');
    expect(diariesAsked().filter((asked) => asked.includes('lifts the lantern'))).toEqual([]);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Memory' }), { button: 0 });
    fireEvent.click(await screen.findByRole('button', { name: 'Manage Memories' }));
    fireEvent.mouseDown(await screen.findByRole('tab', { name: "Vexora's Diary" }), { button: 0 });
    const manager = within(screen.getByRole('dialog', { name: /Memories/ }));
    expect(manager.getByText('I kept my watch.')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: "Grumald's Diary" }), { button: 0 });
    expect(manager.queryByText('I kept my watch.')).toBeNull();
  });

  it.each(['true', 'false'])('stays out of the story of a new character who took the name, with Character Diaries %s', async (diaries) => {
    localStorage.setItem('FORMAMORPH_thinkingMode', 'staged');
    localStorage.setItem('FORMAMORPH_characterDiaries', diaries);
    const world = worldOf({ entities: cast });
    await mount(world);
    await turn(world, 'Grumald lifts the lantern.');
    await idle();
    act(() => { play.setWorldOptionValues((values) => ({ ...values, renamed: true })); });
    const introduced = 'The baker waves. Grumald nods and says, "I am Grumald." The baker thanks Grumald, then Grumald smiles at the baker.';
    await turn(world, introduced);
    await waitFor(() => expect(play.discoveredEntities.map((d) => d.entity.name)).toEqual(['Grumald']));
    await idle();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Entities' }), { button: 0 });
    const panel = await screen.findByRole('tabpanel', { name: 'Entities' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Vexora' }));
    await screen.findByRole('dialog');
    expect(screen.queryAllByRole('button', { name: "Vexora's diary · 1 entry" })).toHaveLength(diaries === 'true' ? 1 : 0);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // The first click selects the row, and the second opens it.
    fireEvent.click(within(panel).getByRole('button', { name: 'Grumald' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Grumald' }));
    stubMoveEndpoint('A tall stranger.', {}, 'Square');
    fireEvent.click(await screen.findByRole('button', { name: 'Regenerate' }));
    await waitFor(() => expect(bodiesWith(DESCRIBES)).toHaveLength(1));
    expect(bodiesWith(DESCRIBES)[0]).toContain('The baker thanks Grumald');
    expect(bodiesWith(DESCRIBES)[0]).not.toContain('lifts the lantern');
  });
});
