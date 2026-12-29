import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { callingTool, offerToolsToNarration } from '@/test/moveTurns';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import { closedTurns } from '@/lib/memoryView';
import { queueSkill } from '@/lib/actionList';
import { parseTurnContent } from '@/lib/turnDigest';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import type { AITurnResult, Effect, Entity, Item, PlayerStat, Requirement, Script, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** The time a Script advances serves every later Script, requirement and Effect of the turn, and of its re-rolls. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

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

let play: TestGameplay | null = null;
const Probe = () => { play = useTestGameplay(); return null; };
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};
const valueOf = (id: string) => live().globalStats.find((s) => s.id === id)?.value;
const isDark = () => live().globalTraits.some(({ id }) => id === 'dark') && !live().disabledTraitIds.includes('dark');
const storedTurn = () => parseTurnContent(live().fullMessageHistory.filter((m) => m.role === 'assistant').at(-1)!.content)!;
/** The lines a Script pushed, the AI's own choices left out. */
const pushed = () => live().choices.filter((choice) => !/^(Wait|Go)$/.test(choice));

let statCalls = 0;
let choiceCalls = 0;
/** What the story does to the player's items. */
let itemOp: Record<string, unknown> | undefined;
/** The Skill the story shows on the player. */
let used: string | undefined;
let holdStats = false;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      statCalls += 1;
      if (holdStats) {
        return new Response(new ReadableStream<Uint8Array>({
          start(controller) { init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError'))); },
        }), { headers: { 'Content-Type': 'text/event-stream' } });
      }
      return sseResponse(sseReply('No changes.'));
    }
    if (system.includes('inventory keeper')) {
      return sseResponse(sseReply(JSON.stringify({ operations: itemOp ? [itemOp] : [] })));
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
  itemOp = undefined;
  used = undefined;
  holdStats = false;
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
/** Both re-rolls in turn, with `expected` checked after each. */
async function rerollBoth(expected: () => void, calls = 2) {
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
  await waitFor(() => expect(statCalls).toBe(calls));
  await ready();
  await waitFor(expected);
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
  await waitFor(() => expect(choiceCalls).toBe(calls));
  await ready('Regenerate Choices');
  await waitFor(expected);
}
const patchTurn = (patch: (turn: AITurnResult) => AITurnResult) => act(() => live().setFullMessageHistory((history) => history.map((message) => (
  message.role === 'assistant' ? { ...message, content: JSON.stringify(patch(parseTurnContent(message.content)!)) } : message))));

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
      expect([live().gameTime, storedTurn().timeDelta, isDark(), valueOf('offs')]).toEqual([15, 15, true, 0]);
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
      expect(live().gameTime).toBe(Number(reads[1].split('/')[0]));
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
      expect([live().gameTime, storedTurn().timeDelta]).toEqual([2, 2]);
    };
    same();
    await rerollBoth(same);
  });

  it('reaches Before the AI from At Game Start, live and in a stat re-roll', async () => {
    const before = script('b', 'before', 'stats.Seen.value = Math.round(clock.elapsedHours) * 10 + (traits.Dark.available ? 1 : 2); traits.Dark.enabled = true;');
    await playTurn(worldOf([script('w', 'start', TO_NIGHT), before]));
    const same = () => expect([valueOf('seen'), isDark(), live().gameTime]).toEqual([151, true, 15]);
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
    await waitFor(() => expect(live().itemInstances).toHaveLength(2));
    const same = () => {
      expect(pushed()).toEqual(['on worn']);
      expect([isDark(), valueOf('runs'), valueOf('offs')]).toEqual([true, 1, 0]);
    };
    same();
    await rerollBoth(same);
  });

  const boon: Effect = { id: 'boon', name: 'Boon', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [] };
  const left = (id: string) => script(id, 'after', 'turn.choices.push(`${persona.effects[0].hoursLeft} left`);');
  const boonTimes = () => Object.values(live().modifiers ?? {}).flat().map(({ startedAt, endsAt }) => [startedAt, endsAt]);

  it('leaves an Effect of the turn its own hours, in the chain and after the turn lands', async () => {
    const scripts = [OUTPUT_ONCE('{ effects.Boon.apply(persona); clock.advance(180); }'), left('r'), script('w', 'after', 'clock.advance(480);'), left('r2')];
    await playTurn(worldOf(scripts, { effects: [boon] }));
    const same = () => {
      expect(pushed()).toEqual(['2 left', '2 left']);
      expect([live().gameTime, boonTimes()]).toEqual([11, [[11, 13]]]);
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
    expect(storedTurn().skillUses).toHaveLength(1);
    const same = () => {
      expect(pushed()).toEqual(['on 2 left', 'on 2 left']);
      expect([live().gameTime, boonTimes(), isDark(), valueOf('offs')]).toEqual([16, [[16, 18]], true, 0]);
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
      expect([valueOf('seen'), live().gameTime, boonTimes()]).toEqual([2, 8, [[8, 10]]]);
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
  await mount(worldOf(take, skilled));
  act(() => live().setActionList((list) => queueSkill(list, { kind: 'skill', skill: { id: 'mend', name: 'Mend' }, user: { kind: 'you' }, targets: [] }, 'w1')));
  send();
  await finishTurn();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument());
  expect(valueOf('seen')).toBe(1);
  expect(pushed()).toEqual(['1 morning shut off']);
  expect(live().gameTime).toBe(1);
});

it('drops the time of a stopped turn, and the next settle turns its trait off', async () => {
  holdStats = true;
  await mount(worldOf([script('w', 'before', `if (stats.Seen.value === 0) { stats.Seen.value = 1; ${TO_NIGHT} traits.Dark.enabled = true; }`), script('r', 'after', READ)]));
  send();
  await waitFor(() => expect(statCalls).toBe(1));
  fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
  await ready();
  expect([live().gameTime, isDark()]).toEqual([0, true]);
  holdStats = false;
  send();
  await finishTurn(2);
  // The turn's end time breaks its requirement, so the settle before After the AI turns it off.
  expect(pushed()).toEqual(['1 morning shut off']);
  expect([live().gameTime, isDark()]).toEqual([1, false]);
});

describe('a re-roll of a saved turn whose Script advanced time', () => {
  const after = [say('a'), script('b', 'after', 'clock.advance(120);'), say('c')];
  it.each([
    // An older save counts the On Call minutes in the hours before After the AI, and leaves the reply's out.
    { name: 'an On Call Tool', world: worldOf(after, onCall('clock.advance(180);')), hoursBefore: 3, reads: ['3/3', '2/2'] },
    { name: 'a During AI Output Script', world: worldOf([OUTPUT_ONCE('clock.advance(180);'), ...after]), hoursBefore: 1, reads: ['1/1', '2/2'] },
  ])('starts over with the first After the AI advance when the save lacks the minutes from $name', async ({ world, hoursBefore, reads }) => {
    await playTurn(world);
    expect(JSON.stringify(storedTurn())).toContain('"minutes":180');
    patchTurn((turn) => ({ ...JSON.parse(JSON.stringify(turn).replaceAll(/,?"minutes":180/g, '')) as AITurnResult, timeDeltaBeforeCode: hoursBefore }));
    expect(JSON.stringify(storedTurn())).not.toContain('"minutes"');
    const errors = vi.spyOn(console, 'error');
    await rerollBoth(() => {
      expect(pushed()).toEqual(reads);
      // The turn keeps its own length.
      expect([live().gameTime, storedTurn().timeDelta]).toEqual([5, 5]);
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it('reads the minutes of an On Call Tool and a During AI Output Script out of a loaded save', async () => {
    const world = worldOf([OUTPUT_ONCE('clock.advance(180);'), ...take], onCall('clock.advance(720);'));
    await playTurn(world);
    expect(pushed()).toEqual(['15 night open on']);
    // The next turn waits for morning, so only the saved minutes hold the night.
    send();
    await finishTurn(2);
    const saved = async () => (await getAllSaveRecords()).filter((save) =>
      save.messageHistory?.filter(({ content }) => String(content).includes('"minutes":180')).length === 2);
    await waitFor(async () => expect(await saved()).toHaveLength(1));
    const [save] = await saved();
    const reads = pushed();
    const { gameTime } = live();
    cleanup();
    play = null;
    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: save.id });
    stubEndpoint();
    await ready();
    await rerollBoth(() => {
      expect(pushed()).toEqual(reads);
      expect(live().gameTime).toBe(gameTime);
    }, 3);
  });
});
