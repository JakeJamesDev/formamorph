// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calendarFrom } from '@/lib/gameClock';
import { isDaylight } from '@/lib/weather';
import { sseFrame, sseResponse } from '@/test/aiTextFixtures';
import { bodyFixture } from '@/test/bodyFixture';
import { harborWorld } from '@/test/harborWorld';
import { callingTool } from '@/test/moveTurns';
import { heldReply, playedGame, playedGameSuite, reopened, type PlayedGame, type PlayedGameOptions } from '@/test/playedGame';
import { hanging } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { Entity, Item, PlayerStat, Requirement, Script, Tool, Trait, WeatherKind, World } from '@/types';

/** A weather a Script sets serves every later Script and requirement of the turn, and of its re-rolls. The Weather Change
 *  and a weather held until the turn ends are in `GameViewer.scriptWeather.test.tsx`. */

/** How many of the reply's sentences the During AI Output Scripts finished. */
const outputSentences = vi.hoisted(() => ({ ran: 0 }));
vi.mock('@/lib/outputRun', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/outputRun')>();
  return {
    ...actual,
    openOutputRun: (...args: Parameters<typeof actual.openOutputRun>) => {
      const opened = actual.openOutputRun(...args);
      return opened && { ...opened, rewrite: async (...sentence: Parameters<typeof opened.rewrite>) => {
        const shown = await opened.rewrite(...sentence);
        outputSentences.ran += 1;
        return shown;
      } };
    },
  };
});
playedGameSuite();
afterEach(() => { vi.restoreAllMocks(); });

const stat = (id: string, name: string): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value: 0, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const inWeather = (kind: WeatherKind): Requirement[] => [{ all: [{ kind: 'weather', kinds: [kind] }] }];

/** Wet needs a storm, and counts its own switch runs. */
const wet: Trait = {
  id: 'wet', name: 'Wet', modifiers: [], requires: inWeather('storm'),
  scripts: [script('sw', 'switch', 'if (trait.enabled) stats.Runs.value += 1; else stats.Offs.value += 1;')],
};
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true };
const STORM = 'world.weather = "storm";';
/** What After the AI reads: the weather, Wet's requirement, and whether Wet is on. */
const READ = 'turn.choices.push(`${world.weather} ${traits.Wet.available ? "open" : "shut"} ${traits.Wet.enabled ? "on" : "off"}`);';
/** Turns Wet on, then reads it back in a later Script, once the first one's requirements settled. */
const take = [script('take', 'after', 'traits.Wet.enabled = true;'), script('read', 'after', READ)];

const worldOf = (scripts: Script[], over: Partial<World> = {}): World => {
  const base = harborWorld({ stats: [stat('runs', 'Runs'), stat('offs', 'Offs'), stat('seen', 'Seen')], entities: [ash] });
  return {
    ...base, worldOverview: { ...base.worldOverview, weather: { allowed: ['clear', 'rain', 'storm', 'brightSun'], defaultWeather: 'rain' } },
    traits: [wet], scripts, ...over,
  };
};
const onCall = (code: string): Partial<World> => ({ tools: [{ ...scriptWorldTool('call', 'call', code, 'call'), offeredTo: ['narration'] }] });

let statReply = 'No changes.';
let holdStats = false;
/** What the stat reply waits for, as a real reply takes time. */
let beforeStats: (() => Promise<unknown>) | undefined;
/** The item the story gives the player, and the Skill it shows. */
let gained: string | undefined;
let used: string | undefined;
beforeEach(() => {
  statReply = 'No changes.';
  holdStats = false;
  beforeStats = undefined;
  outputSentences.ran = 0;
  gained = undefined;
  used = undefined;
});

let game: PlayedGame;
const options = (playerTools: Tool[] = []): PlayedGameOptions => ({
  offersTools: true, playerTools,
  replies: {
    choices: '1. Wait\n2. Go', narration: 'The ferry bell rings. The wind drops.',
    weather: 'rain',
    stats: (_nth, signal) => {
      if (holdStats) return hanging([], signal);
      return beforeStats ? heldReply(beforeStats(), statReply) : statReply;
    },
    inventory: () => JSON.stringify({ operations: gained ? [{ op: 'gain', item: gained, quantity: 1, owner: '', to: 'player' }] : [] }),
    skillUses: () => JSON.stringify({ uses: used ? [{ skill: used, targets: ['Golem'] }] : [] }),
  },
});
function open(world: World, playerTools?: Tool[]) {
  game = playedGame(world, options(playerTools));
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
const isWet = () => game.state().globalTraits.some(({ id }) => id === 'wet') && !game.state().disabledTraitIds.includes('wet');
const log = () => game.state().logEntries.map(({ text }) => text);
/** The lines for Wet's own switches; its script's stat lines name it too. */
const switchesOf = (lines: string[]) => lines.filter((line) => /Wet/.test(line) && !/Runs|Offs/.test(line));

const writers: { name: string; world: World }[] = [
  { name: 'At Game Start', world: worldOf([script('w', 'start', STORM), ...take]) },
  { name: 'Before the AI', world: worldOf([script('w', 'before', STORM), ...take]) },
  { name: 'On Call', world: worldOf(take, onCall(STORM)) },
  { name: 'During AI Output', world: worldOf([script('w', 'output', STORM), ...take]) },
];

describe('a weather a Script sets', () => {
  it.each(writers)('reaches After the AI and stays for both re-rolls, from $name', async ({ world }) => {
    await playTurn(world);
    expect(game.state().choices.at(-1)).toBe('storm open on');
    expect(game.state().weather).toBe('storm');
    expect(isWet()).toBe(true);
    for (let again = 0; again < 2; again += 1) {
      await game.rerollStats();
      expect(game.state().choices.at(-1)).toBe('storm open on');
      expect([game.state().weather, isWet(), valueOf('offs')]).toEqual(['storm', true, 0]);
    }
    for (let again = 0; again < 2; again += 1) {
      await game.rerollChoices();
      expect(game.state().choices.at(-1)).toBe('storm open on');
    }
  });

  it('leaves After the AI on the weather of the turn’s start when no Script sets one', async () => {
    await playTurn(worldOf(take));
    expect(game.state().choices.at(-1)).toBe('rain shut off');
  });

  // A turn that ends at night: the script reads Bright Sun, and the commit lands Clear.
  it('lands Bright Sun as Clear at night, and turns off a trait that needs it, with a log line', async () => {
    const tanned: Trait = { ...wet, requires: inWeather('brightSun') };
    const base = worldOf([script('w', 'before', 'world.weather = "brightSun"; traits.Wet.enabled = true;'), script('r', 'after', READ)], { traits: [tanned] });
    await playTurn({ ...base, worldOverview: { ...base.worldOverview, defaultTime: 'night' } });
    expect(isDaylight(game.state().gameTime, calendarFrom(game.state().startHour))).toBe(false);
    expect(game.state().choices.at(-1)).toBe('brightSun open on');
    expect(game.state().weather).toBe('clear');
    expect(isWet()).toBe(false);
    expect(switchesOf(log()).at(-1)).toMatch(/off/i);
  });

  it('waits for the end of the reply when a During AI Output Script sets it, as an Option does', async () => {
    const lit = { id: 'lit', name: 'Lit', type: 'boolean' as const, shownToPlayer: true, midGame: true, default: false };
    const seen = 'stats.Seen.value += (world.weather === "storm" ? 1 : 10) + (options.Lit ? 100 : 200) + (traits.Wet.available ? 300 : 500);';
    const output = script('o', 'output', `if (narration.index === 0) { ${STORM} options.Lit = true; }`);
    open(worldOf([output, script('a', 'after', `turn.choices.push([world.weather, options.Lit, traits.Wet.available, stats.Seen.value].join(" "));`)], {
      ...onCall(seen), options: [lit],
    }));
    const answer = vi.mocked(fetch);
    // The first round writes two sentences, waits for the output Script, then calls the Tool.
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(init.body as string) as { messages: { role: string }[]; tools?: unknown[] } : null;
      if (!body?.tools?.length || body.messages.some((m) => m.role === 'tool')) return answer(url, init);
      const bytes = new TextEncoder();
      return new Response(new ReadableStream<Uint8Array>({
        async start(controller) {
          controller.enqueue(bytes.encode(sseFrame({ content: 'The ferry bell rings. The wind rises. ' })));
          await waitSoon(() => expect(outputSentences.ran).toBeGreaterThan(0));
          controller.enqueue(bytes.encode([
            sseFrame({ tool_calls: [{ index: 0, id: 'call-0', type: 'function', function: { name: 'call', arguments: '{}' } }] }),
            sseFrame({}, 'tool_calls'), 'data: [DONE]\n\n',
          ].join('')));
          controller.close();
        },
      }), { headers: { 'Content-Type': 'text/event-stream' } });
    }));
    await game.send('I wait.');
    expect(game.turn().toolCalls).toHaveLength(1);
    // The Tool read rain, Lit off and Wet shut: 10 + 200 + 500.
    expect(game.state().choices.at(-1)).toBe('storm true true 710');
  });
});

it('reaches a user Tool that already ran in the reply when an On Call Tool sets only the weather', async () => {
  const look = {
    id: 'look', name: 'look', description: '', params: [], emptyResult: '{}', offeredTo: ['narration'],
    handler: { kind: 'script', code: 'return `sky ${world.weather}`;' },
  } as Tool;
  open(worldOf([], onCall(STORM)), [look]);
  const answer = vi.mocked(fetch);
  let replies: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(init.body as string) as { messages: { role: string; content: string }[]; tools?: unknown[] } : null;
    if (!body?.tools?.length) return answer(url, init);
    replies = body.messages.filter((m) => m.role === 'tool').map((m) => m.content);
    const name = ['look', 'call', 'look'].at(replies.length);
    if (!name) return answer(url, init);
    return sseResponse([
      sseFrame({ tool_calls: [{ index: 0, id: `call-${replies.length}`, type: 'function', function: { name, arguments: '{}' } }] }),
      sseFrame({}, 'tool_calls'), 'data: [DONE]\n\n',
    ]);
  }));
  await game.send('I wait.');
  expect(replies.filter((text) => text.startsWith('sky'))).toEqual(['sky rain', 'sky storm']);
});

describe('a trait and an equipped item that a Script’s weather allows', () => {
  const hat: Item = { id: 'hat', name: 'Hat', modifiers: [], equipRequires: inWeather('storm'), slotRule: { mode: 'either', slotIds: ['head'] } };
  const gem: Item = { id: 'gem', name: 'Gem', modifiers: [], equipRequires: [] };
  const before = script('w', 'before', `${STORM} traits.Wet.enabled = true; persona.items.find((instance) => instance.item === "Hat").equip();`);
  // Only the fields the turn reads.
  const golem = { id: 'golem', name: 'Golem', aiDescription: 'A golem.', locations: ['harbor'], skills: ['mend'] } as unknown as Entity;
  const after = script('r', 'after', `turn.choices.push([world.weather, traits.Wet.available ? "open" : "shut", traits.Wet.enabled ? "on" : "off",
    persona.items.find((instance) => instance.item === "Hat").equipped ? "worn" : "bare"].join(" "));`);
  const dressedIn = (scripts: Script[]) => worldOf(scripts, {
    items: [hat, gem], slots: [{ id: 'head', name: 'Head' }], bodies: [bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'head' }] })],
    placements: [{ id: 'p-hat', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'hat' } }],
    entities: [ash, golem],
    // Only the fields the turn reads.
    skills: [{ id: 'mend', name: 'Mend', description: '', target: 'one', rows: [{ id: 'r', kind: 'stat', on: 'user', statId: 'seen', facet: 'value', amount: 3, when: 'hit' }], requires: [] }],
  } as unknown as Partial<World>);
  const worn = () => game.state().itemInstances.find((instance) => instance.item.kind === 'item' && instance.item.itemId === 'hat')?.equipped?.slotId;

  const steps: { name: string; item?: string; skill?: string }[] = [
    { name: 'an Inventory pass', item: 'Gem' },
    { name: 'a Skill Use', skill: 'Golem/Mend' },
  ];
  it.each(steps)('stay on through $name, with one switch run', async ({ item, skill }) => {
    gained = item;
    used = skill;
    await playTurn(dressedIn([before, after]));
    if (item) expect(game.state().itemInstances).toHaveLength(2);
    if (skill) expect(game.turn().skillUses).toHaveLength(1);
    expect(isWet()).toBe(true);
    expect(worn()).toBe('head');
    expect([valueOf('runs'), valueOf('offs')]).toEqual([1, 0]);
    expect(switchesOf(log())).toHaveLength(1);
    // Both re-rolls replay the pass and the Skill, and After the AI reads the same trait and hat.
    expect(game.state().choices.at(-1)).toBe('storm open on worn');
    await game.rerollStats();
    expect(game.state().choices.at(-1)).toBe('storm open on worn');
    expect([isWet(), worn(), valueOf('offs')]).toEqual([true, 'head', 0]);
    await game.rerollChoices();
    expect(game.state().choices.at(-1)).toBe('storm open on worn');
  });

  // The last Script ends the storm, so the live weather no longer allows what the replayed steps must keep.
  it.each(steps)('stay on for a choices re-roll through $name when the turn ended in other weather', async ({ item, skill }) => {
    gained = item;
    used = skill;
    await playTurn(dressedIn([before, after, script('end', 'after', 'world.weather = "rain";')]));
    expect([game.state().weather, isWet(), worn()]).toEqual(['rain', false, undefined]);
    expect(game.state().choices.at(-1)).toBe('storm open on worn');
    await game.rerollChoices();
    expect(game.state().choices.at(-1)).toBe('storm open on worn');
  });
});

describe('a re-roll of a turn whose Script set a weather', () => {
  it.each([
    ['an On Call Tool', worldOf(take, onCall(STORM))],
    ['a During AI Output Script', worldOf([script('w', 'output', STORM), ...take])],
  ])('starts from the weather before the turn when the save lacks the one from %s', async (_name, world) => {
    await playTurn(world);
    expect(JSON.stringify(game.turn())).toContain('"weather":"storm"');
    game.playStore.set('fullMessageHistory', (history) => history.map((message) => (message.role === 'assistant'
      ? { ...message, content: message.content.replaceAll(/,?"weather":"storm"/g, '') } : message)));
    expect(JSON.stringify(game.turn())).not.toContain('"weather"');
    const errors = vi.spyOn(console, 'error');
    await game.rerollStats();
    expect(game.state().choices.at(-1)).toBe('rain shut off');
    // The turn's own weather stays.
    expect(game.state().weather).toBe('storm');
    await game.rerollChoices();
    expect(game.state().choices.at(-1)).toBe('rain shut off');
    expect(errors).not.toHaveBeenCalled();
  });

  // The last Script ends the storm, so each turn starts in rain and only the saved writes hold the storm.
  it.each([
    ['an On Call Tool', worldOf([...take, script('end', 'after', 'world.weather = "rain";')], onCall(STORM))],
    ['a During AI Output Script', worldOf([script('w', 'output', STORM), ...take, script('end', 'after', 'world.weather = "rain";')])],
  ])('reads the weather from %s out of a loaded save', async (_name, world) => {
    await playTurn(world);
    // A loaded save re-rolls a turn whose page before it was saved.
    await game.send('I wait.');
    const save = await game.save();
    expect(save.messageHistory?.filter(({ content }) => String(content).includes('"weather":"storm"'))).toHaveLength(2);
    game.unmount();
    game = await reopened(save, world, options());
    expect(game.state().weather).toBe('rain');
    await game.rerollStats();
    expect(game.state().choices.at(-1)).toBe('storm open on');
    await game.rerollChoices();
    expect(game.state().choices.at(-1)).toBe('storm open on');
  });

  it('turns off a trait that only the re-rolled weather allows, with a log line', async () => {
    // The stat reply decides what After the AI sets, so the re-roll sets a weather the turn did not.
    await playTurn(worldOf([script('w', 'after', `if (stats.Seen.value > 0) { ${STORM} traits.Wet.enabled = true; }`), script('r', 'after', READ)]));
    expect(game.state().weather).toBe('rain');
    expect(isWet()).toBe(false);
    const from = log().length;
    statReply = '{"Global Stats": {"Seen": 5}}';
    await game.rerollStats();
    expect(game.state().choices.at(-1)).toBe('storm open on');
    expect(game.state().weather).toBe('rain');
    expect(isWet()).toBe(false);
    expect(switchesOf(log().slice(from)).at(-1)).toMatch(/off/i);
  });
});

it('drops the weather of a stopped turn, and the next settle turns its trait off', async () => {
  holdStats = true;
  open(worldOf([script('w', 'before', `if (stats.Seen.value === 0) { stats.Seen.value = 1; ${STORM} traits.Wet.enabled = true; }`)]));
  await sendAndStop();
  expect(game.state().weather).toBe('rain');
  expect(isWet()).toBe(true);
  holdStats = false;
  await game.send('I wait.');
  expect(game.state().weather).toBe('rain');
  expect(isWet()).toBe(false);
});

it('keeps a trait on that an item Script’s weather allows between turns', async () => {
  const horn: Item = { id: 'horn', name: 'Horn', modifiers: [], equipRequires: [], scripts: [script('u', 'used', `${STORM} traits.Wet.enabled = true;`)] };
  await playTurn(worldOf([], { items: [horn], placements: [{ id: 'p', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'horn' } }] }));
  await game.use('horn');
  expect(game.state().weather).toBe('storm');
  expect(valueOf('runs')).toBe(1);
  expect(isWet()).toBe(true);
  expect(valueOf('offs')).toBe(0);
  expect(switchesOf(log())).toHaveLength(1);
});

it('gives After the AI the weather a granted trait’s switch Script set', async () => {
  const ring: Item = {
    id: 'ring', name: 'Ring', equipRequires: [], slotRule: { mode: 'either', slotIds: ['head'] },
    modifiers: [{ id: 'g', kind: 'trait', traitId: 'calm', when: 'equipped' }],
  };
  const calm: Trait = { id: 'calm', name: 'Calm', modifiers: [], scripts: [script('sw', 'switch', `if (trait.enabled) { ${STORM} stats.Seen.value += 1; }`)] };
  beforeStats = () => waitSoon(() => expect(valueOf('seen')).toBe(1));
  await playTurn(worldOf([script('e', 'before', 'persona.items.find((instance) => instance.item === "Ring").equip();'), ...take], {
    entities: [{ ...ash, traits: [calm] }], items: [ring], slots: [{ id: 'head', name: 'Head' }],
    bodies: [bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'head' }] })],
    placements: [{ id: 'p', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'ring' } }],
  }));
  expect([game.state().choices.at(-1), game.state().weather, isWet()]).toEqual(['storm open on', 'storm', true]);
});
