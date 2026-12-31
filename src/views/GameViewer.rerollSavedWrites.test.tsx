import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseFrame, sseReply, sseResponse } from '@/test/aiTextFixtures';
import { scriptWorldTool } from '@/test/worldToolFixtures';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { parseTurnContent } from '@/lib/turnDigest';
import type { Effect, Entity, Item, PlayerStat, Script, Tool, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** The Effect and Body writes a turn saves, in its re-rolls: they land again as saved, as the turn's did. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const ENDPOINT = 'http://127.0.0.1:5190/v1/chat/completions';
const MODEL = 'm';
const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const tool = (code: string): Tool => ({ ...scriptWorldTool('fetch', 'fetch', code, 'call'), offeredTo: ['narration'] });

const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [brave], stats: [stat('nerve', 'Nerve')] };
/** A turn with no clock write takes one hour, so a two-hour Effect outlasts it. */
const steady: Effect = {
  id: 'steady', name: 'Steady', description: '', duration: { kind: 'time', hours: 2 },
  modifiers: [{ id: 'n', kind: 'stat', statId: 'nerve', facet: 'value', amount: 5 }, { id: 'b', kind: 'trait', traitId: 'brave' }], scripts: [script('tick', 'eachTurn', 'stats.Luck.value += 1;')],
};
const GEM: Item = { id: 'gem', name: 'Gem', equipRequires: [], modifiers: [] };
const worldOf = (code: string, scripts: Script[] = []): World => ({
  ...harborWorld({ stats: [stat('vigor', 'Vigor'), stat('luck', 'Luck')], entities: [ash] }),
  effects: [steady], items: [GEM], tools: [tool(code)], scripts,
});

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const valueOf = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;
/** What the Tool's Effect moved, as the game holds it now. A re-roll gives a copy a new id, so ids are left out. */
const landed = () => ({
  nerve: gameplay().entityStats.ash?.[0].value, luck: valueOf('luck'), vigor: valueOf('vigor'),
  brave: !!gameplay().ownedTraits.ash?.granted?.includes('brave'),
  copies: (gameplay().modifiers.ash ?? []).map(({ origin, startedAt, endsAt, values }) => ({ origin, startedAt, endsAt, values })),
  gems: gameplay().itemInstances.length, hours: gameplay().gameTime,
});
const log = () => gameplay().logEntries.map(({ text }) => text);

/** How often the AI calls the Tool in each turn. */
let toolCalls = 1;
/** What each Inventory pass returns. */
let pass: object[] = [];
/** The lines of each stat request that name a stat. */
let asked: string[][] = [];
function stubEndpoint() {
  const calls = { stats: 0, choices: 0 };
  let called = 0;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: MODEL }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages, tools } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[]; tools?: unknown[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (tools?.length && messages.filter((m) => m.role === 'tool').length < toolCalls) {
      called += 1;
      return sseResponse([
        sseFrame({ tool_calls: [{ index: 0, id: `call-${called}`, type: 'function', function: { name: 'fetch', arguments: '{}' } }] }),
        sseFrame({}, 'tool_calls'),
        'data: [DONE]\n\n',
      ]);
    }
    if (system.includes('inventory keeper')) return sseResponse(sseReply(JSON.stringify({ operations: pass })));
    if (system.includes('stat tracker')) {
      calls.stats += 1;
      asked.push(messages.flatMap((m) => m.content.split('\n')).filter((line) => /Nerve|Luck|Vigor/.test(line)));
      return sseResponse(sseReply('{"Global Stats": {"Vigor": 0}}'));
    }
    if (system.includes('player choice writer')) {
      calls.choices += 1;
      return sseResponse(sseReply(`1. Walk ${calls.choices}\n2. Wait`));
    }
    return sseResponse(sseReply('The ferry bell rings twice.'));
  }));
  return calls;
}

beforeEach(async () => {
  live = null;
  pass = [];
  asked = [];
  toolCalls = 1;
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', ENDPOINT);
  localStorage.setItem('FORMAMORPH_modelName', MODEL);
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  localStorage.setItem('FORMAMORPH_toolsEnabled', 'true');
  localStorage.setItem('FORMAMORPH_reasoningSupport', JSON.stringify({
    [`${ENDPOINT}|${MODEL}`]: { ...UNKNOWN_REASONING_CAPABILITY, reasons: false, levels: [], tools: true, sources: { reasons: 'native', levels: 'native', tools: 'native' } },
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const statsButton = () => screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)!;
async function sendTurn() {
  fireEvent.change(await screen.findByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
  await waitFor(() => expect(statsButton()).toBeEnabled());
}
async function playTurn(world: World) {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  const calls = stubEndpoint();
  const from = log().length;
  await sendTurn();
  return { calls, lines: () => log().slice(from) };
}
async function rerollStats(calls: { stats: number }) {
  const before = calls.stats;
  fireEvent.click(statsButton());
  await waitFor(() => expect(calls.stats).toBe(before + 1));
  await waitFor(() => expect(statsButton()).toBeEnabled());
}
/** Lets the runs that a landing starts and nobody awaits finish. */
const rest = () => act(() => new Promise((resolve) => { setTimeout(resolve, 80); }));
/** Plays the turn and re-rolls its stats: the state and log lines that each left. */
async function playAndReroll(world: World) {
  const { calls, lines } = await playTurn(world);
  await rest();
  const turn = { state: landed(), lines: lines() };
  const from = log().length;
  await rerollStats(calls);
  await rest();
  return { turn, again: { state: landed(), lines: log().slice(from) } };
}
const storedTurn = () => parseTurnContent(gameplay().fullMessageHistory.filter((m) => m.role === 'assistant').at(-1)!.content)!;
/** Rewrites the stored turns as a save written before its On Call calls stored `field` holds them. */
const dropSaved = (field: 'effects' | 'bodies') => act(() => gameplay().setFullMessageHistory((history) => history.map((message) => {
  const turn = message.role === 'assistant' ? parseTurnContent(message.content) : null;
  if (!turn?.toolCalls) return message;
  const calls = turn.toolCalls.map(({ writes, ...call }) => {
    const { [field]: _gone, ...old } = writes ?? {};
    return { ...call, writes: old };
  });
  return { ...message, content: JSON.stringify({ ...turn, toolCalls: calls }) };
})));

/** Rewrites the stored turns as a save from before an Effect call kept its place among the item calls. */
const dropPlaces = () => act(() => gameplay().setFullMessageHistory((history) => history.map((message) => (
  { ...message, content: String(message.content).replace(/,"itemCallsBefore":\d+/g, '') }
))));

const APPLY = 'effects.Steady.apply(persona);';
const hit = script('b', 'before', 'persona.stats.Nerve.value -= 10;');
const readNerve = script('a', 'after', 'stats.Vigor.value = persona.stats.Nerve.value;');
const outLuck = script('o', 'output', 'if (narration.index === 0) stats.Luck.value += 2;');
const gain = [{ op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'player' }];
const HELD = { origin: { kind: 'effect', effectId: 'steady' }, startedAt: 0, endsAt: 2, values: { nerve: 5 } };

describe('a stat re-roll of a turn whose On Call Tool wrote Effects', () => {
  it('lands the copy, its end, its stat change, its trait and its Each Turn script as the turn did', async () => {
    const { turn, again } = await playAndReroll(worldOf(APPLY));
    expect(turn.state).toMatchObject({ nerve: 55, brave: true, luck: 51, copies: [HELD] });
    expect(again).toEqual(turn);
  });

  it.each<[string, string, Script[], object[], number]>([
    ['over a Before the AI stat change, with an Inventory pass', APPLY, [hit, readNerve], gain, 45],
    ['beside the Tool’s own stat change', `persona.stats.Nerve.value -= 3; ${APPLY}`, [hit, readNerve], [], 42],
    ['with a During AI Output stat change', APPLY, [hit, outLuck, readNerve], [], 45],
    ['as an instant, over a Before the AI stat change', 'effects.Steady.apply(persona, "instant");', [hit, readNerve], [], 45],
  ])('matches the turn when it applies %s', async (_name, code, scripts, ops, nerve) => {
    pass = ops;
    const { turn, again } = await playAndReroll(worldOf(code, scripts));
    expect(turn.state).toMatchObject({ nerve, gems: ops.length });
    expect(again).toEqual(turn);
    // The re-roll asks after the pass, where the turn asked before it (Q42).
    if (!ops.length) expect(asked[1]).toEqual(asked[0]);
  });

  it('lands a later call over an earlier call’s Effect', async () => {
    toolCalls = 2;
    const { turn, again } = await playAndReroll(worldOf(`if (persona.effects.length) persona.stats.Nerve.value = 20; else { ${APPLY} }`));
    expect(storedTurn().toolCalls).toHaveLength(2);
    expect(turn.state).toMatchObject({ nerve: 20, copies: [HELD] });
    expect(again.state).toEqual(turn.state);
  });

  it('ends a copy shorter than the turn, with the turn’s log lines', async () => {
    const { turn, again } = await playAndReroll(worldOf(APPLY, [script('b', 'before', 'clock.advance(240);')]));
    expect(turn.state).toMatchObject({ nerve: 50, brave: false, copies: [], hours: 4 });
    expect(turn.lines).toEqual(expect.arrayContaining(['Steady started', 'Steady ended', 'Steady: Nerve -5']));
    expect(again).toEqual(turn);
  });

  it('keeps an Effect that the script removed off', async () => {
    const { turn, again } = await playAndReroll(worldOf(
      'effects.Steady.remove(persona);', [script('s', 'start', 'effects.Steady.apply(persona, "permanent");')],
    ));
    expect(turn.lines).toEqual(expect.arrayContaining(['Steady started', 'Steady ended']));
    expect(turn.state).toMatchObject({ nerve: 50, brave: false, copies: [] });
    expect(again).toEqual(turn);
  });

  it('shows its message and its image once', async () => {
    const world = worldOf(`player.show("Harbor"); player.tell("Steady now."); ${APPLY}`);
    const { calls } = await playTurn({
      ...world,
      worldOverview: { ...world.worldOverview, mediaList: { 'm-harbor': { id: 'm-harbor', name: 'Harbor', kind: 'image', data: 'data:image/png;base64,AAAA' } } },
    });
    await rest();
    const shown = Object.values(gameplay().scriptTells).flat();
    expect(shown).toHaveLength(2);
    await rerollStats(calls);
    await rest();
    expect(Object.values(gameplay().scriptTells).flat()).toEqual(shown);
    expect(landed().copies).toEqual([HELD]);
  });

  it('changes no Effect for a call saved without Effect writes', async () => {
    const { calls } = await playTurn(worldOf(`stats.Vigor.value += 1; ${APPLY}`));
    await rest();
    expect(landed().copies).toEqual([HELD]);
    dropSaved('effects');
    const errors = vi.spyOn(console, 'error');
    await rerollStats(calls);
    await rest();
    expect(landed()).toMatchObject({ nerve: 50, vigor: 51, luck: 50, brave: false, copies: [] });
    expect(errors.mock.calls.filter(([text]) => String(text).includes('stat code'))).toEqual([]);
  });

  it.each([['with', true], ['without', false]])('loads a save %s the writes, and re-rolls it', async (_name, kept) => {
    const world = worldOf(`stats.Vigor.value += 1; if (persona.stats.Nerve.value === 50) { ${APPLY} }`, [
      script('b', 'before', 'if (stats.Vigor.value > 50) effects.Steady.remove(persona);'),
    ]);
    await playTurn(world);
    await rest();
    // A loaded save re-rolls a turn whose page before it was saved.
    await sendTurn();
    await rest();
    const saves = async () => (await getAllSaveRecords()).map((record) => record.messageHistory?.filter(({ content }) => String(content).includes('"effects"')).length);
    await waitFor(async () => expect(await saves()).toEqual([2]));
    const [record] = await getAllSaveRecords();
    cleanup();
    live = null;
    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: record.id });
    const calls = stubEndpoint();
    await waitFor(() => expect(statsButton()).toBeEnabled());
    const then = landed();
    expect(then).toMatchObject({ nerve: 55, vigor: 52, copies: [{ startedAt: 1, endsAt: 3 }] });
    if (!kept) dropSaved('effects');
    await rerollStats(calls);
    await rest();
    expect(landed()).toEqual(kept ? then : { ...then, nerve: 50, luck: 51, brave: false, copies: [] });
  });
});

describe('the settles of a stat re-roll’s other runs', () => {
  it('start After the AI from a Before the AI Effect, as the turn did', async () => {
    const { turn, again } = await playAndReroll(worldOf('1;', [script('b', 'before', `persona.stats.Nerve.value -= 10; ${APPLY}`), readNerve]));
    expect(turn.state).toMatchObject({ nerve: 45, vigor: 45 });
    expect(again).toEqual(turn);
  });

  it('start After the AI from the other writes of a Before the AI script that applied an Effect', async () => {
    const { turn, again } = await playAndReroll({
      ...worldOf('1;', [
        script('b', 'before', `placeholders.Tone.pin("bright"); ${APPLY}`),
        script('a', 'after', 'if (placeholders.Tone.value === "bright") stats.Luck.value += 4;'),
      ]),
      placeholders: [{ id: 'tone', name: 'Tone', values: [{ id: 'v1', value: 'plain' }, { id: 'v2', value: 'bright' }] }],
    } as unknown as World);
    expect(turn.state).toMatchObject({ luck: 55, nerve: 55 });
    expect(again).toEqual(turn);
  });

  it('start After the AI from an At Game Start Effect under a Before the AI stat change', async () => {
    const { turn, again } = await playAndReroll(worldOf('1;', [script('s', 'start', APPLY), script('b', 'before', 'stats.Luck.value += 2;'), readNerve]));
    expect(turn.state).toMatchObject({ nerve: 55, vigor: 55 });
    expect(again.state).toEqual(turn.state);
  });

  it('leave a player stat that After the AI moves at the turn’s value', async () => {
    pass = gain;
    const { turn, again } = await playAndReroll(worldOf('1;', [
      script('o', 'output', `if (narration.index === 0) ${APPLY}`), script('a', 'after', 'stats.Luck.value += 4;'),
    ]));
    expect(turn.state).toMatchObject({ luck: 54, gems: 1 });
    expect(again.state).toEqual(turn.state);
  });
});

describe('item and Effect calls in one script', () => {
  const venom: Effect = { id: 'venom', name: 'Venom', description: '', duration: { kind: 'permanent' }, modifiers: [] };
  /** Each landing adds a copy, so a call that lands twice shows. */
  const heap: Effect = { ...venom, id: 'heap', name: 'Heap', stackMode: 'stack' };
  const vial: Item = { id: 'vial', name: 'Vial', uses: 5, equipRequires: [], modifiers: [{ id: 'v', kind: 'effect', when: 'used', effectId: 'venom' }] };
  const END_THEN_DRINK = 'effects.Venom.remove(persona); for (const held of persona.items) held.use(); effects.Heap.apply(persona);';
  const started = script('s', 'start', 'effects.Venom.apply(persona);');
  const orderWorld = (code: string, scripts: Script[] = []): World => ({
    ...worldOf(code, [started, ...scripts]), effects: [venom, heap], items: [vial],
    placements: [{ id: 'p-vial', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'vial' } }],
  });
  const output = script('o', 'output', `if (narration.index === 0) { ${END_THEN_DRINK} }`);
  /** How many copies of each Effect the persona has. */
  const held = () => {
    const ids = (gameplay().modifiers.ash ?? []).map(({ origin }) => (origin.kind === 'effect' ? origin.effectId : ''));
    return { venom: ids.filter((id) => id === 'venom').length, heap: ids.filter((id) => id === 'heap').length };
  };

  it.each<[string, World]>([
    ['an On Call Tool', orderWorld(END_THEN_DRINK)], ['a During AI Output script', orderWorld('1;', [output])],
    ['an After the AI script', orderWorld('1;', [script('a', 'after', END_THEN_DRINK)])],
  ])('land once and in order from %s, in the turn and in its re-roll', async (_name, world) => {
    const { calls } = await playTurn(world);
    await rest();
    expect(held()).toEqual({ venom: 1, heap: 1 });
    await rerollStats(calls);
    await rest();
    expect(held()).toEqual({ venom: 1, heap: 1 });
  });

  it.each<[string, boolean, World, number]>([
    ['an On Call Tool', true, orderWorld(END_THEN_DRINK), 1], ['an On Call Tool', false, orderWorld(END_THEN_DRINK), 0],
    ['a During AI Output script', true, orderWorld('1;', [output]), 1], ['a During AI Output script', false, orderWorld('1;', [output]), 0],
  ])('from %s re-roll in a loaded save, their places saved: %s', async (_name, placed, world, venoms) => {
    await playTurn(world);
    await rest();
    // A loaded save re-rolls a turn whose page before it was saved.
    await sendTurn();
    await rest();
    const placedIn = async () => (await getAllSaveRecords()).map((record) => record.messageHistory?.filter(({ content }) => String(content).includes('"itemCallsBefore"')).length);
    await waitFor(async () => expect(await placedIn()).toEqual([2]));
    const [record] = await getAllSaveRecords();
    cleanup();
    live = null;
    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: record.id });
    const calls = stubEndpoint();
    await waitFor(() => expect(statsButton()).toBeEnabled());
    expect(held()).toEqual({ venom: 1, heap: 2 });
    if (!placed) dropPlaces();
    await rerollStats(calls);
    await rest();
    expect(held()).toEqual({ venom: venoms, heap: 2 });
  });

  it('leave the turn\u2019s state in a choices re-roll', async () => {
    const { calls } = await playTurn(orderWorld('1;', [script('a', 'after', END_THEN_DRINK)]));
    await rest();
    const uses = () => gameplay().itemInstances.map((one) => one.state?.uses);
    const before = { held: held(), uses: uses() };
    expect(before.held).toEqual({ venom: 1, heap: 1 });
    fireEvent.click(await screen.findByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(calls.choices).toBe(2));
    await waitFor(() => expect(gameplay().choices).toEqual(['Walk 2', 'Wait']));
    await rest();
    expect({ held: held(), uses: uses() }).toEqual(before);
  });
});

describe('a choices re-roll of a turn whose On Call Tool applied an Effect', () => {
  it('lets the After the AI scripts read it as the turn did, and applies none', async () => {
    const push = script('a', 'after', 'turn.choices.push(`Nerve ${persona.stats.Nerve.value}, left ${persona.effects.map((held) => held.hoursLeft)}`);');
    const { calls } = await playTurn(worldOf(APPLY, [hit, push]));
    await waitFor(() => expect(gameplay().choices).toHaveLength(3));
    const line = gameplay().choices[2];
    expect(line).toBe('Nerve 45, left 1');
    await rest();
    const before = landed();
    fireEvent.click(await screen.findByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(calls.choices).toBe(2));
    await waitFor(() => expect(gameplay().choices).toEqual(['Walk 2', 'Wait', line]));
    expect(landed()).toEqual(before);
  });
});

describe('a script’s base Body write in a turn’s re-rolls', () => {
  const ring: Item = { id: 'ring', name: 'Ring', slotRule: { mode: 'either', slotIds: ['finger'] }, equipRequires: [], modifiers: [] };
  const collar: Item = { id: 'collar', name: 'Collar', slotRule: { mode: 'either', slotIds: ['neck'] }, equipRequires: [], modifiers: [] };
  const bodyWorld = (code: string, scripts: Script[] = []): World => ({
    ...worldOf(code, scripts), items: [ring, collar], slots: [{ id: 'finger', name: 'Finger' }, { id: 'neck', name: 'Neck' }],
    bodies: [
      bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'finger' }] }), bodyFixture({ id: 'wolf', name: 'Wolf', entries: [{ slotId: 'neck' }] }),
    ],
    placements: [
      { id: 'p-ring', where: { kind: 'you' }, quantity: 1, equipped: true, source: { kind: 'item', itemId: 'ring' } },
      { id: 'p-collar', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'collar' } },
    ],
  });
  const WOLF = 'persona.body = "Wolf"; items.Collar.instances[0].equip();';
  /** The base Bodies and what is worn. */
  const body = () => ({
    base: gameplay().saveCurrentGameState().bodies?.base,
    worn: gameplay().itemInstances.flatMap(({ equipped, item }) => (equipped && item.kind === 'item' ? [item.itemId] : [])),
  });
  const LEFT = { base: { '': { kind: 'body', id: 'wolf' } }, worn: ['collar'] };
  const onCall = bodyWorld(WOLF);
  const output = bodyWorld('1;', [script('o', 'output', `if (narration.index === 0) { ${WOLF} }`)]);

  it.each([['an On Call Tool', onCall], ['a During AI Output script', output]])('keeps the Body and what is worn that %s set', async (_name, world) => {
    const { calls } = await playTurn(world);
    await rest();
    expect(body()).toEqual(LEFT);
    // The log joins equal lines in a row and counts them.
    const bodyLines = () => gameplay().logEntries.filter(({ text }) => text.startsWith('Body:')).map(({ text, repeat }) => [text, 1 + (repeat ?? 0)]);
    expect(bodyLines()).toEqual([['Body: Wolf. Unequipped Ring', 1]]);
    for (let again = 0; again < 2; again += 1) {
      await rerollStats(calls);
      await rest();
      expect(body()).toEqual(LEFT);
    }
    expect(bodyLines()).toEqual([['Body: Wolf. Unequipped Ring', 3]]);
  });

  it.each([['an On Call Tool', onCall], ['a During AI Output script', output]])('is read by After the AI in a choices re-roll, from %s', async (_name, world) => {
    const push = script('a', 'after', 'turn.choices.push(`${persona.body.name}, ${persona.items.filter((held) => held.equipped).map((held) => held.item)}`);');
    const { calls } = await playTurn({ ...world, scripts: [...world.scripts ?? [], push] });
    await waitFor(() => expect(gameplay().choices).toEqual(['Walk 1', 'Wait', 'Wolf, Collar']));
    fireEvent.click(await screen.findByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(calls.choices).toBe(2));
    await waitFor(() => expect(gameplay().choices).toEqual(['Walk 2', 'Wait', 'Wolf, Collar']));
    expect(body()).toEqual(LEFT);
  });

  it('keeps a During AI Output script’s Body over an On Call Tool’s item, in a loaded save’s re-roll', async () => {
    const pelt: Item = { id: 'pelt', name: 'Pelt', equipRequires: [], modifiers: [{ id: 'f', kind: 'body', when: 'used', pick: { kind: 'body', id: 'wolf' } }] };
    const base = bodyWorld('for (const held of persona.items) if (held.item === "Pelt") held.use();', [
      script('o', 'output', 'if (narration.index === 0) persona.body = "Humanoid";'),
    ]);
    const world: World = {
      ...base, items: [ring, collar, pelt],
      placements: [...base.placements ?? [], { id: 'p-pelt', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'pelt' } }],
    };
    // The Tool's Wolf takes the ring off as it lands, and it stays off.
    const HUMAN = { base: { '': { kind: 'body', id: 'human' } }, worn: [] };
    await playTurn(world);
    await rest();
    // A loaded save re-rolls a turn whose page before it was saved.
    await sendTurn();
    await rest();
    const saves = async () => (await getAllSaveRecords()).map((record) => record.messageHistory?.filter(({ content }) => String(content).includes('"bodies"')).length);
    await waitFor(async () => expect(await saves()).toEqual([2]));
    const [record] = await getAllSaveRecords();
    cleanup();
    live = null;
    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: record.id });
    const calls = stubEndpoint();
    await waitFor(() => expect(statsButton()).toBeEnabled());
    expect(body()).toEqual(HUMAN);
    await rerollStats(calls);
    await rest();
    expect(body()).toEqual(HUMAN);
  });

  it('replays a call saved without it with no Body change', async () => {
    const { calls } = await playTurn(bodyWorld('persona.body = "Wolf"; stats.Vigor.value += 1;'));
    await rest();
    expect(body()).toEqual({ ...LEFT, worn: [] });
    dropSaved('bodies');
    await rerollStats(calls);
    await rest();
    expect(body()).toMatchObject({ worn: ['ring'] });
    expect(body().base?.['']).not.toEqual(LEFT.base['']);
    expect(valueOf('vigor')).toBe(51);
  });
});
