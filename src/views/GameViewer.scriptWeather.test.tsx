import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseFrame, sseResponse, sseReply } from '@/test/aiTextFixtures';
import { callingTool, offerToolsToNarration } from '@/test/moveTurns';
import { scriptWorldTool } from '@/test/worldToolFixtures';

import { isDaylight, type WeatherChange } from '@/lib/weather';
import { closedTurns } from '@/lib/memoryView';
import { DEFAULT_PRESET_ID } from '@/lib/promptPresets';
import { queueSkill } from '@/lib/actionList';
import { parseTurnContent } from '@/lib/turnDigest';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import type { Entity, Item, PlayerStat, Requirement, Script, Trait, WeatherKind, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A weather a Script sets serves every later Script and requirement of the turn, and of its re-rolls. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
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
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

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

let play: TestGameplay | null = null;
const Probe = () => { play = useTestGameplay(); return null; };
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};
const valueOf = (id: string) => live().globalStats.find((s) => s.id === id)?.value;
const isWet = () => live().globalTraits.some(({ id }) => id === 'wet') && !live().disabledTraitIds.includes('wet');
const log = () => live().logEntries.map(({ text }) => text);
/** The lines for Wet's own switches; its script's stat lines name it too. */
const switchesOf = (lines: string[]) => lines.filter((line) => /Wet/.test(line) && !/Runs|Offs/.test(line));
const storedTurn = () => parseTurnContent(live().fullMessageHistory.filter((m) => m.role === 'assistant').at(-1)!.content)!;

let statCalls = 0;
let choiceCalls = 0;
let statReply = 'No changes.';
let holdStats = false;
/** What the stat reply waits for, as a real reply takes time. */
let beforeStats: (() => Promise<void>) | undefined;
/** The item the story gives the player, and the Skill it shows. */
let gained: string | undefined;
let used: string | undefined;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      statCalls += 1;
      await beforeStats?.();
      if (holdStats) {
        return new Response(new ReadableStream<Uint8Array>({
          start(controller) { init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError'))); },
        }), { headers: { 'Content-Type': 'text/event-stream' } });
      }
      return sseResponse(sseReply(statReply));
    }
    if (system.includes('You track the weather')) return sseResponse(sseReply('rain'));
    if (system.includes('inventory keeper')) {
      return sseResponse(sseReply(JSON.stringify({ operations: gained ? [{ op: 'gain', item: gained, quantity: 1, owner: '', to: 'player' }] : [] })));
    }
    if (system.includes('skill spotter')) return sseResponse(sseReply(JSON.stringify({ uses: used ? [{ skill: used, targets: ['Golem'] }] : [] })));
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      return sseResponse(sseReply('1. Wait\n2. Go'));
    }
    return sseResponse(sseReply('The ferry bell rings. The wind drops.'));
  }));
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  play = null;
  statCalls = 0;
  choiceCalls = 0;
  statReply = 'No changes.';
  holdStats = false;
  beforeStats = undefined;
  outputSentences.ran = 0;
  gained = undefined;
  used = undefined;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const ready = (name = 'Regenerate Stats') => waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());
async function mount(world: World) {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
}
function send() {
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
}
async function finishTurn(turn = 1) {
  await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(turn));
  await ready();
  await ready('Regenerate Choices');
}
async function playTurn(world: World, tool = !!world.tools) {
  if (tool) offerToolsToNarration();
  await mount(world);
  if (tool) callingTool('call');
  send();
  await finishTurn();
}
async function rerollStats(calls: number) {
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
  await waitFor(() => expect(statCalls).toBe(calls));
  await ready();
}
async function rerollChoices(calls: number) {
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
  await waitFor(() => expect(choiceCalls).toBe(calls));
  await ready('Regenerate Choices');
}

const writers: { name: string; world: World }[] = [
  { name: 'At Game Start', world: worldOf([script('w', 'start', STORM), ...take]) },
  { name: 'Before the AI', world: worldOf([script('w', 'before', STORM), ...take]) },
  { name: 'On Call', world: worldOf(take, onCall(STORM)) },
  { name: 'During AI Output', world: worldOf([script('w', 'output', STORM), ...take]) },
];

describe('a weather a Script sets', () => {
  it.each(writers)('reaches After the AI and stays for both re-rolls, from $name', async ({ world }) => {
    await playTurn(world);
    expect(live().choices.at(-1)).toBe('storm open on');
    expect(live().weather).toBe('storm');
    expect(isWet()).toBe(true);
    for (const calls of [2, 3]) {
      await rerollStats(calls);
      await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on'));
      expect([live().weather, isWet(), valueOf('offs')]).toEqual(['storm', true, 0]);
    }
    for (const calls of [2, 3]) {
      await rerollChoices(calls);
      await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on'));
    }
  }, 30_000);

  it('leaves After the AI on the weather of the turn’s start when no Script sets one', async () => {
    await playTurn(worldOf(take));
    expect(live().choices.at(-1)).toBe('rain shut off');
  });

  // A turn that ends at night: the script reads Bright Sun, and the commit lands Clear.
  it('lands Bright Sun as Clear at night, and turns off a trait that needs it, with a log line', async () => {
    const tanned: Trait = { ...wet, requires: inWeather('brightSun') };
    const base = worldOf([script('w', 'before', 'world.weather = "brightSun"; traits.Wet.enabled = true;'), script('r', 'after', READ)], { traits: [tanned] });
    await playTurn({ ...base, worldOverview: { ...base.worldOverview, defaultTime: 'night' } });
    expect(isDaylight(live().gameTime, live().calendar)).toBe(false);
    expect(live().choices.at(-1)).toBe('brightSun open on');
    expect(live().weather).toBe('clear');
    expect(isWet()).toBe(false);
    expect(switchesOf(log()).at(-1)).toMatch(/off/i);
  });

  it('waits for the end of the reply when a During AI Output Script sets it, as an Option does', async () => {
    offerToolsToNarration();
    const lit = { id: 'lit', name: 'Lit', type: 'boolean' as const, shownToPlayer: true, midGame: true, default: false };
    const seen = 'stats.Seen.value += (world.weather === "storm" ? 1 : 10) + (options.Lit ? 100 : 200) + (traits.Wet.available ? 300 : 500);';
    const output = script('o', 'output', `if (narration.index === 0) { ${STORM} options.Lit = true; }`);
    await mount(worldOf([output, script('a', 'after', `turn.choices.push([world.weather, options.Lit, traits.Wet.available, stats.Seen.value].join(" "));`)], {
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
          await waitFor(() => expect(outputSentences.ran).toBeGreaterThan(0));
          controller.enqueue(bytes.encode([
            sseFrame({ tool_calls: [{ index: 0, id: 'call-0', type: 'function', function: { name: 'call', arguments: '{}' } }] }),
            sseFrame({}, 'tool_calls'), 'data: [DONE]\n\n',
          ].join('')));
          controller.close();
        },
      }), { headers: { 'Content-Type': 'text/event-stream' } });
    }));
    send();
    await finishTurn();
    expect(storedTurn().toolCalls).toHaveLength(1);
    // The Tool read rain, Lit off and Wet shut: 10 + 200 + 500.
    expect(live().choices.at(-1)).toBe('storm true true 710');
  });
});

it('reaches a user Tool that already ran in the reply when an On Call Tool sets only the weather', async () => {
  offerToolsToNarration();
  const look = {
    id: 'look', name: 'look', description: '', params: [], emptyResult: '{}', offeredTo: ['narration'],
    handler: { kind: 'script', code: 'return `sky ${world.weather}`;' },
  };
  localStorage.setItem('FORMAMORPH_tools', JSON.stringify([look]));
  localStorage.setItem('FORMAMORPH_builtinPresetTools', JSON.stringify({ [DEFAULT_PRESET_ID]: { look: true } }));
  await mount(worldOf([], onCall(STORM)));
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
  send();
  await finishTurn();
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
  const worn = () => live().itemInstances.find((instance) => instance.item.kind === 'item' && instance.item.itemId === 'hat')?.equipped?.slotId;

  const steps: { name: string; item?: string; skill?: string }[] = [
    { name: 'an Inventory pass', item: 'Gem' },
    { name: 'a Skill Use', skill: 'Golem/Mend' },
  ];
  it.each(steps)('stay on through $name, with one switch run', async ({ item, skill }) => {
    gained = item;
    used = skill;
    await playTurn(dressedIn([before, after]));
    if (item) await waitFor(() => expect(live().itemInstances).toHaveLength(2));
    if (skill) expect(storedTurn().skillUses).toHaveLength(1);
    expect(isWet()).toBe(true);
    expect(worn()).toBe('head');
    expect([valueOf('runs'), valueOf('offs')]).toEqual([1, 0]);
    expect(switchesOf(log())).toHaveLength(1);
    // Both re-rolls replay the pass and the Skill, and After the AI reads the same trait and hat.
    expect(live().choices.at(-1)).toBe('storm open on worn');
    await rerollStats(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on worn'));
    expect([isWet(), worn(), valueOf('offs')]).toEqual([true, 'head', 0]);
    await rerollChoices(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on worn'));
  });

  // The last Script ends the storm, so the live weather no longer allows what the replayed steps must keep.
  it.each(steps)('stay on for a choices re-roll through $name when the turn ended in other weather', async ({ item, skill }) => {
    gained = item;
    used = skill;
    await playTurn(dressedIn([before, after, script('end', 'after', 'world.weather = "rain";')]));
    expect([live().weather, isWet(), worn()]).toEqual(['rain', false, undefined]);
    expect(live().choices.at(-1)).toBe('storm open on worn');
    await rerollChoices(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on worn'));
  });
});

describe('a re-roll of a turn whose Script set a weather', () => {
  it.each([
    ['an On Call Tool', worldOf(take, onCall(STORM))],
    ['a During AI Output Script', worldOf([script('w', 'output', STORM), ...take])],
  ])('starts from the weather before the turn when the save lacks the one from %s', async (_name, world) => {
    await playTurn(world);
    expect(JSON.stringify(storedTurn())).toContain('"weather":"storm"');
    act(() => live().setFullMessageHistory((history) => history.map((message) => (message.role === 'assistant'
      ? { ...message, content: message.content.replaceAll(/,?"weather":"storm"/g, '') } : message))));
    expect(JSON.stringify(storedTurn())).not.toContain('"weather"');
    const errors = vi.spyOn(console, 'error');
    await rerollStats(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('rain shut off'));
    // The turn's own weather stays.
    expect(live().weather).toBe('storm');
    await rerollChoices(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('rain shut off'));
    expect(errors).not.toHaveBeenCalled();
  });

  // The last Script ends the storm, so each turn starts in rain and only the saved writes hold the storm.
  it.each([
    ['an On Call Tool', worldOf([...take, script('end', 'after', 'world.weather = "rain";')], onCall(STORM))],
    ['a During AI Output Script', worldOf([script('w', 'output', STORM), ...take, script('end', 'after', 'world.weather = "rain";')])],
  ])('reads the weather from %s out of a loaded save', async (_name, world) => {
    await playTurn(world);
    // A loaded save re-rolls a turn whose page before it was saved.
    send();
    await finishTurn(2);
    const saved = async () => (await getAllSaveRecords()).filter((save) =>
      save.messageHistory?.filter(({ content }) => String(content).includes('"weather":"storm"')).length === 2);
    await waitFor(async () => expect(await saved()).toHaveLength(1));
    const [save] = await saved();
    cleanup();
    play = null;
    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: save.id });
    stubEndpoint();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());
    expect(live().weather).toBe('rain');
    await rerollStats(3);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on'));
    await rerollChoices(3);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on'));
  });

  it('turns off a trait that only the re-rolled weather allows, with a log line', async () => {
    // The stat reply decides what After the AI sets, so the re-roll sets a weather the turn did not.
    await playTurn(worldOf([script('w', 'after', `if (stats.Seen.value > 0) { ${STORM} traits.Wet.enabled = true; }`), script('r', 'after', READ)]));
    expect(live().weather).toBe('rain');
    expect(isWet()).toBe(false);
    const from = log().length;
    statReply = '{"Global Stats": {"Seen": 5}}';
    await rerollStats(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on'));
    expect(live().weather).toBe('rain');
    await waitFor(() => expect(isWet()).toBe(false));
    expect(switchesOf(log().slice(from)).at(-1)).toMatch(/off/i);
  });
});

it('drops the weather of a stopped turn, and the next settle turns its trait off', async () => {
  holdStats = true;
  await mount(worldOf([script('w', 'before', `if (stats.Seen.value === 0) { stats.Seen.value = 1; ${STORM} traits.Wet.enabled = true; }`)]));
  send();
  await waitFor(() => expect(statCalls).toBe(1));
  fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
  await ready();
  expect(live().weather).toBe('rain');
  expect(isWet()).toBe(true);
  holdStats = false;
  send();
  await finishTurn(2);
  expect(live().weather).toBe('rain');
  expect(isWet()).toBe(false);
});

it('keeps a trait on that an item Script’s weather allows between turns', async () => {
  const horn: Item = { id: 'horn', name: 'Horn', modifiers: [], equipRequires: [], scripts: [script('u', 'used', `${STORM} traits.Wet.enabled = true;`)] };
  await playTurn(worldOf([], { items: [horn], placements: [{ id: 'p', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'horn' } }] }));
  act(() => live().setActiveTab('inventory'));
  fireEvent.click(await screen.findByRole('button', { name: 'Use Horn' }));
  await waitFor(() => expect(live().weather).toBe('storm'));
  await waitFor(() => expect(valueOf('runs')).toBe(1));
  expect(isWet()).toBe(true);
  expect(valueOf('offs')).toBe(0);
  expect(switchesOf(log())).toHaveLength(1);
});

describe('a run that a turn lands before its commit', () => {
  const mend = { id: 'mend', name: 'Mend', description: '', target: 'self', rows: [], requires: [], scripts: [script('u', 'used', STORM)] };
  // Only the fields the turn reads.
  const skilled = { entities: [{ ...ash, skills: ['mend'] }], skills: [mend] } as unknown as Partial<World>;
  const queueMend = () => act(() => live().setActionList((list) =>
    queueSkill(list, { kind: 'skill', skill: { id: 'mend', name: 'Mend' }, user: { kind: 'you' }, targets: [] }, 'w1')));
  const wetBefore = script('b', 'before', 'if (world.weather === "storm") traits.Wet.enabled = true;');

  it('gives the turn and both re-rolls the weather a queued Skill set', async () => {
    await mount(worldOf([wetBefore, script('r', 'after', READ)], skilled));
    const { weatherChange } = (window as unknown as { __fmDev: { weatherChange: () => { change: WeatherChange | null; seq: number } | null } }).__fmDev; // a dev hook
    const reported = weatherChange()?.seq ?? 0;
    queueMend();
    send();
    await finishTurn();
    expect([live().choices.at(-1), live().weather, isWet()]).toEqual(['storm open on', 'storm', true]);
    // One Weather Change. An opening turn shows no foreground.
    expect(weatherChange()).toEqual({ change: { from: 'rain', to: 'storm', foreground: false }, seq: reported + 1 });
    await rerollStats(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on'));
    await rerollChoices(2);
    await waitFor(() => expect(live().choices.at(-1)).toBe('storm open on'));
    expect([live().weather, isWet()]).toEqual(['storm', true]);
  });

  it('lands the weather After the AI set over a queued Skill’s', async () => {
    await mount(worldOf([script('c', 'after', 'if (world.weather === "storm") world.weather = "clear";')], skilled));
    queueMend();
    send();
    await finishTurn();
    // The turn closed, so any weather held for its end has landed too.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument());
    expect(live().heldWrites?.weather).toBeUndefined();
    expect(live().weather).toBe('clear');
  });

  it('keeps a queued Skill’s weather when the player stops the turn', async () => {
    holdStats = true;
    await mount(worldOf([wetBefore], skilled));
    queueMend();
    send();
    await waitFor(() => expect(statCalls).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await ready();
    await waitFor(() => expect(live().weather).toBe('storm'));
    expect(isWet()).toBe(true);
  });

  it('holds a weather set after the commit until the turn ends, so the next run reads the landed one', async () => {
    gained = 'Gem';
    used = 'Golem/Mend';
    // The story's item script runs first, then the story's Skill script. Both run after the commit.
    const gem: Item = { id: 'gem', name: 'Gem', modifiers: [], equipRequires: [], scripts: [script('g', 'gained', `${STORM} stats.Runs.value = 1;`)] };
    const reads = script('u', 'used', 'stats.Seen.value = stats.Runs.value * 10 + (world.weather === "storm" ? 1 : 2);');
    // Only the fields the turn reads.
    const golem = { id: 'golem', name: 'Golem', aiDescription: 'A golem.', locations: ['harbor'], skills: ['mend'] } as unknown as Entity;
    await playTurn(worldOf([], { items: [gem], entities: [ash, golem], skills: [{ ...mend, target: 'one', scripts: [reads] }] } as unknown as Partial<World>));
    await waitFor(() => expect(valueOf('seen')).toBe(12));
    await waitFor(() => expect(live().weather).toBe('storm'));
  });

  it('gives After the AI the weather a granted trait’s switch Script set', async () => {
    const ring: Item = {
      id: 'ring', name: 'Ring', equipRequires: [], slotRule: { mode: 'either', slotIds: ['head'] },
      modifiers: [{ id: 'g', kind: 'trait', traitId: 'calm', when: 'equipped' }],
    };
    const calm: Trait = { id: 'calm', name: 'Calm', modifiers: [], scripts: [script('sw', 'switch', `if (trait.enabled) { ${STORM} stats.Seen.value += 1; }`)] };
    beforeStats = () => waitFor(() => expect(valueOf('seen')).toBe(1));
    await playTurn(worldOf([script('e', 'before', 'persona.items.find((instance) => instance.item === "Ring").equip();'), ...take], {
      entities: [{ ...ash, traits: [calm] }], items: [ring], slots: [{ id: 'head', name: 'Head' }],
      bodies: [bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'head' }] })],
      placements: [{ id: 'p', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'ring' } }],
    }));
    expect([live().choices.at(-1), live().weather, isWet()]).toEqual(['storm open on', 'storm', true]);
  });
});
