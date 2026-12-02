import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { parseTurnContent } from '@/lib/turnDigest';
import type { AITurnResult, Effect, Entity, PlayerStat, Script, Trait, World } from '@/types';

/** A turn's saved During AI Output writes in its re-rolls: the stat re-roll lands them again, the choices re-roll's scripts read them. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
const gate = vi.hoisted(() => ({ hold: false, started: 0, open: () => {} }));
vi.mock('@/lib/outputRun', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/outputRun')>();
  return {
    ...actual,
    replayOutputRun: async (...args: Parameters<typeof actual.replayOutputRun>) => {
      const result = await actual.replayOutputRun(...args);
      gate.started += 1;
      if (gate.hold) await new Promise<void>((resolve) => { gate.open = resolve; });
      return result;
    },
  };
});
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
// The switch script tells, so a doubled run would show a second message.
const brave: Trait = {
  id: 'brave', name: 'Brave', modifiers: [],
  scripts: [script('sw', 'switch', 'stats.Luck.value += 5; player.tell("Brave now.");')],
};
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [], stats: [stat('nerve', 'Nerve')] };
/** Each sentence costs a Vigor; the first one turns Brave on, pins Tone, gives a Gem and costs Nerve. */
const INK = script('ink', 'output', [
  'stats.Vigor.value -= 1;',
  'if (narration.index === 0) { traits.Brave.enabled = true; placeholders.Tone.pin("bright"); items.Gem.give(persona); persona.stats.Nerve.value -= 4; }',
].join('\n'));
const bleed: Effect = {
  id: 'bleed', name: 'Bleed', description: '', duration: { kind: 'time', hours: 6 }, traitRows: [],
  statRows: [{ id: 'n', statId: 'nerve', facet: 'value', amount: -5 }],
};
const worldOf = (...scripts: Script[]): World => ({
  ...harborWorld({ stats: [stat('vigor', 'Vigor'), stat('luck', 'Luck')], entities: [ash] }),
  traits: [brave],
  placeholders: [{ id: 'tone', name: 'Tone', values: [{ id: 'v1', value: 'plain' }, { id: 'v2', value: 'bright' }] }],
  items: [{ id: 'gem', name: 'Gem', equipRequires: [], modifiers: [] }],
  effects: [bleed],
  scripts,
} as unknown as World);

let play: ReturnType<typeof useGameplay> | null = null;
const Probe = () => { play = useGameplay(); return null; };
const gameplay = () => {
  if (!play) throw new Error('no gameplay yet');
  return play;
};
const valueOf = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;
const turn = (): AITurnResult => parseTurnContent(gameplay().fullMessageHistory.filter((m) => m.role === 'assistant').at(-1)!.content)!;
/** What the output writes moved, as the game holds it now. */
const landed = () => ({
  vigor: valueOf('vigor'), luck: valueOf('luck'), nerve: gameplay().entityStats.ash?.[0].value,
  traits: gameplay().globalTraits.map(({ id }) => id), pins: gameplay().codePins, gems: gameplay().itemInstances.reduce((sum, { quantity }) => sum + quantity, 0),
});
const tells = () => Object.values(gameplay().scriptTells).flat().length;

let bodies: string[] = [];
let choiceCalls = 0;
let inventoryReply = '{"operations":[]}';
function stubEndpoint() {
  bodies = [];
  choiceCalls = 0;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = init.body as string;
    const { messages } = JSON.parse(body) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      bodies.push(body);
      return sseResponse(sseReply('{"Global Stats": {"Vigor": 0}}'));
    }
    if (system.includes('inventory keeper')) return sseResponse(sseReply(inventoryReply));
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      return sseResponse(sseReply(`1. Wait ${choiceCalls}\n2. Go ${choiceCalls}`));
    }
    return sseResponse(sseReply('The bell rings. Gulls rise. Rain falls.'));
  }));
}

const regenerateStats = () => screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)!;
const playTurn = (...scripts: Script[]) => playTurnIn(worldOf(...scripts));
async function playTurnIn(world: World) {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  stubEndpoint();
  await sendTurn();
}
async function sendTurn() {
  fireEvent.change(await screen.findByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
  await waitFor(() => expect(regenerateStats()).toBeEnabled());
}
async function rerollStats() {
  const before = bodies.length;
  fireEvent.click(regenerateStats());
  await waitFor(() => expect(bodies.length).toBe(before + 1));
  await waitFor(() => expect(regenerateStats()).toBeEnabled());
}
/** Rewrites the stored turn as a save written before the field holds it. */
const dropField = () => act(() => gameplay().setFullMessageHistory((history) => history.map((message) => {
  if (message.role !== 'assistant') return message;
  const { outputWrites: _gone, ...old } = parseTurnContent(message.content)!;
  return { ...message, content: JSON.stringify(old) };
})));

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  Object.assign(gate, { hold: false, started: 0 });
  play = null;
  inventoryReply = '{"operations":[]}';
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const LANDED = { vigor: 47, luck: 55, nerve: 46, traits: ['brave'], pins: { tone: 'bright' }, gems: 1 };

describe('a stat re-roll of a turn with During AI Output writes', () => {
  it('lands them again, once, with no message doubled', async () => {
    await playTurn(INK);
    await waitFor(() => expect(landed()).toEqual(LANDED));
    const messages = tells();
    expect(messages).toBe(1);
    for (let again = 0; again < 2; again += 1) {
      await rerollStats();
      await waitFor(() => expect(landed()).toEqual(LANDED));
      expect(tells()).toBe(messages);
    }
    expect(gate.started).toBe(2);
  });

  it('starts the After the AI batch from them', async () => {
    await playTurn(INK, script('read', 'after', 'stats.Luck.value = stats.Vigor.value;'));
    await waitFor(() => expect(valueOf('luck')).toBe(47));
    await rerollStats();
    expect(valueOf('luck')).toBe(47);
  });

  it('asks for the stats as the turn did, without them', async () => {
    await playTurn(INK);
    await waitFor(() => expect(landed()).toEqual(LANDED));
    await rerollStats();
    const asked = (body: string) => {
      const { messages, response_format: format } = JSON.parse(body) as { messages: unknown; response_format?: unknown };
      return JSON.stringify({ messages, format }).replace(/\\n/g, '\n').split('\n').filter((line) => /Vigor|Nerve|Luck/.test(line));
    };
    expect(asked(bodies[0]).join()).toMatch(/Vigor.*50[\s\S]*Nerve.*50/);
    expect(asked(bodies[1])).toEqual(asked(bodies[0]));
  });

  it('lands none for a turn saved before the field', async () => {
    await playTurn(INK);
    await waitFor(() => expect(landed()).toEqual(LANDED));
    dropField();
    await rerollStats();
    await waitFor(() => expect(landed()).toEqual({ vigor: 50, luck: 50, nerve: 50, traits: [], pins: {}, gems: 0 }));
    expect(gate.started).toBe(0);
  });

  it('puts the turn back when a Stop comes while they land', async () => {
    await playTurn(INK);
    await waitFor(() => expect(landed()).toEqual(LANDED));
    const stored = turn();
    gate.hold = true;
    fireEvent.click(regenerateStats());
    await waitFor(() => expect(gate.started).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: /^Stop/ }));
    await waitFor(() => expect(landed()).toEqual(LANDED));
    const lines = gameplay().logEntries.length;
    gate.open();
    await waitFor(() => expect(regenerateStats()).toBeEnabled());
    await act(() => new Promise((resolve) => { setTimeout(resolve, 50); }));
    expect(gameplay().logEntries).toHaveLength(lines);
    expect(landed()).toEqual(LANDED);
    expect(turn()).toEqual(stored);
    expect(bodies).toHaveLength(1);
  });

  it('settles an Effect over what the replayed Before the AI script wrote, as the turn did', async () => {
    await playTurn(
      script('b', 'before', 'persona.stats.Nerve.value -= 10;'), script('o', 'output', 'if (narration.index === 0) effects.Bleed.apply(persona);'),
      script('a', 'after', 'stats.Luck.value = persona.stats.Nerve.value;'),
    );
    const state = () => ({ nerve: landed().nerve, luck: valueOf('luck'), held: gameplay().modifiers.ash?.length });
    await waitFor(() => expect(state().nerve).toBe(35));
    const live = state();
    await rerollStats();
    await waitFor(() => expect(state()).toEqual(live));
  });

  it.each([
    ['alone', []],
    ['after a Before the AI write', [script('b', 'before', 'persona.stats.Nerve.value -= 10;')]],
  ])('keeps an Effect-only write %s through an Inventory pass, as the turn did', async (_name, before) => {
    inventoryReply = JSON.stringify({ operations: [{ op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'player' }] });
    await playTurn(
      ...before, script('o', 'output', 'if (narration.index === 0) effects.Bleed.apply(persona);'), script('a', 'after', 'stats.Luck.value = persona.stats.Nerve.value;'),
    );
    const state = () => ({ nerve: landed().nerve, luck: valueOf('luck'), gems: landed().gems, held: gameplay().modifiers.ash?.length });
    await waitFor(() => expect(state()).toMatchObject({ gems: 1, held: 1 }));
    const live = state();
    await rerollStats();
    await waitFor(() => expect(state()).toEqual(live));
  });

  it('hands After the AI the state the turn handed it when an Effect was the output run\'s only write', async () => {
    await playTurn(
      script('o', 'output', 'if (narration.index === 0) effects.Bleed.apply(persona);'), script('a', 'after', 'stats.Luck.value = persona.stats.Nerve.value;'),
    );
    const state = () => ({ nerve: landed().nerve, luck: valueOf('luck') });
    await waitFor(() => expect(state().nerve).toBe(45));
    const live = state();
    await rerollStats();
    await waitFor(() => expect(state()).toEqual(live));
  });

  it('runs the switch scripts on the clock the turn ran them on', async () => {
    const late = { ...brave, scripts: [script('sw', 'switch', 'stats.Luck.value = clock.elapsedHours * 10;')] };
    await playTurnIn({ ...worldOf(script('b', 'before', 'clock.advance(30);'), INK, script('a', 'after', 'clock.advance(60);')), traits: [late] });
    await waitFor(() => expect(landed().traits).toEqual(['brave']));
    const live = valueOf('luck');
    expect(live).toBe(5);
    expect(gameplay().gameTime).toBeGreaterThan(0.5);
    await rerollStats();
    expect(valueOf('luck')).toBe(live);
  });

  it('lands the writes of a loaded save', async () => {
    await playTurn(INK);
    await waitFor(() => expect(landed()).toEqual(LANDED));
    // A loaded save re-rolls a turn whose page before it was saved.
    await sendTurn();
    const second = { ...LANDED, vigor: 44, nerve: 42, gems: 2 };
    await waitFor(() => expect(landed()).toEqual(second));
    await waitFor(async () => expect((await getAllSaveRecords()).map((save) => save.messageHistory?.filter(({ content }) => String(content).includes('"outputWrites"')).length)).toEqual([2]));
    const [save] = await getAllSaveRecords();
    cleanup();
    play = null;
    renderGameViewer(worldOf(INK), { inGameplay: <Probe />, initialSaveId: save.id });
    stubEndpoint();
    await waitFor(() => expect(regenerateStats()).toBeEnabled());
    expect(turn().outputWrites).toHaveLength(3);
    await rerollStats();
    await waitFor(() => expect(landed()).toEqual(second));
    expect(gate.started).toBe(1);
  });

  it('stores one entry per script run that wrote, and nothing for a run that wrote nothing', async () => {
    await playTurn(INK);
    expect(turn().outputWrites).toHaveLength(3);
    expect(turn().outputWrites?.[0].writes.traits?.world).toEqual([{ name: 'Brave', enabled: true }]);
  });

  it('stores no field for a turn whose output script wrote nothing', async () => {
    await playTurn(script('read', 'output', 'const heard = narration.sentence;'));
    expect(turn()).not.toHaveProperty('outputWrites');
  });
});

describe('a choices re-roll of a turn with During AI Output writes', () => {
  const PUSH = script('push', 'after', 'turn.choices.push(`Vigor ${stats.Vigor.value}, ${items.Gem.instances.length} Gem, ${traits.Brave.enabled}, Luck ${stats.Luck.value}`);');
  const rerollChoices = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(choiceCalls).toBe(2));
    await waitFor(() => expect(regenerateStats()).toBeEnabled());
  };

  it('lets the After the AI scripts read them, and writes none to the game', async () => {
    await playTurn(INK, PUSH);
    const line = 'Vigor 47, 1 Gem, true, Luck 55';
    await waitFor(() => expect(gameplay().choices).toEqual(['Wait 1', 'Go 1', line]));
    const before = landed();
    await rerollChoices();
    await waitFor(() => expect(gameplay().choices).toEqual(['Wait 2', 'Go 2', line]));
    expect(landed()).toEqual(before);
    expect(tells()).toBe(1);
  });

  it('lets them read an Effect at the time it was applied', async () => {
    await playTurn(
      script('b', 'before', 'clock.advance(120);'), script('o', 'output', 'if (narration.index === 0) effects.Bleed.apply(persona);'),
      script('a', 'after', 'turn.choices.push(`Left ${persona.effects.map((held) => held.hoursLeft)}`);'),
    );
    await waitFor(() => expect(gameplay().choices).toEqual(['Wait 1', 'Go 1', 'Left 6']));
    await rerollChoices();
    await waitFor(() => expect(gameplay().choices).toEqual(['Wait 2', 'Go 2', 'Left 6']));
  });

  it('runs the switch scripts on the clock the turn ran them on', async () => {
    const late = { ...brave, scripts: [script('sw', 'switch', 'stats.Luck.value = clock.elapsedHours * 10;')] };
    await playTurnIn({
      ...worldOf(script('b', 'before', 'clock.advance(30);'), INK, script('a', 'after', 'turn.choices.push(`Luck ${stats.Luck.value}`); clock.advance(60);')),
      traits: [late],
    });
    await waitFor(() => expect(gameplay().choices).toEqual(['Wait 1', 'Go 1', 'Luck 5']));
    await rerollChoices();
    await waitFor(() => expect(gameplay().choices).toEqual(['Wait 2', 'Go 2', 'Luck 5']));
  });

  it('reads none for a turn saved before the field', async () => {
    await playTurn(INK, PUSH);
    await waitFor(() => expect(gameplay().choices).toHaveLength(3));
    dropField();
    await rerollChoices();
    await waitFor(() => expect(gameplay().choices).toEqual(['Wait 2', 'Go 2', 'Vigor 50, 0 Gem, false, Luck 50']));
  });
});
