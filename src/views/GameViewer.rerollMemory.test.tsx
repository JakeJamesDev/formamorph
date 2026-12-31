import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { playerEdit } from '@/lib/namedMemories';
import { parseTurnContent } from '@/lib/turnDigest';
import type { Entity, PlayerStat, Script, Tool, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** The re-rolls of script memory that need the game view: an item script's writes, which land once the turn ends, a Stop
 *  with a question open, and the digest's own row. The rest is in `src/lib/gameActions/rerollMemory.test.ts`. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };
const entity = (id: string, name: string): Entity => ({ id, name, locations: ['harbor'] });
const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const LOW = [
  'if (stats.Vigor.value < 45) {',
  'memories.pin("Vigor is low."); memories.pin("Mood", "Tired."); memories.append("The cold bit."); entities.Bram.diary("They looked weak."); entities.Bram.meet();',
  '}',
].join('\n');

// The world's older optional arrays have no place here, so the literal is cast.
const GOT = 'memories.pin("Got it."); memories.append("A gem.");';
const worldOf = (scripts: readonly Script[], tools: readonly Tool[], got: string): World => ({
  ...harborWorld({ stats: [vigor], entities: [entity('mara', 'Mara'), { ...entity('bram', 'Bram'), strangerName: 'a smith' }, { ...entity('ash', 'Ash'), persona: true, personaOnly: true }] }),
  traits: [brave], scripts, tools,
  items: [{ id: 'gem', name: 'Gem', equipRequires: [], modifiers: [], scripts: [script('got', 'gained', got)] }],
} as unknown as World);

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const texts = () => gameplay().memoryNotes.map((note) => note.text);
const turn = () => parseTurnContent(gameplay().fullMessageHistory.at(-1)!.content)!;
const memoryState = () => structuredClone({
  notes: gameplay().memoryNotes, met: gameplay().metEntities, pins: gameplay().memoryPins, edits: gameplay().turnTextEdits,
  // Parsed, since a patched field moves to the end of the stored text.
  history: gameplay().fullMessageHistory.map(({ role, content }) => (role === 'assistant' ? parseTurnContent(content) : content)), pages: gameplay().gameStates,
});

let delta = -9;
let statCalls = 0;
/** The Inventory pass gives the player a Gem, whose item script runs after the batch. */
let gain = false;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      statCalls += 1;
      return sseResponse(sseReply(JSON.stringify({ 'Global Stats': { Vigor: delta } })));
    }
    if (system.includes('inventory keeper')) {
      return sseResponse(sseReply(JSON.stringify({ operations: gain ? [{ op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'you' }] : [] })));
    }
    if (system.includes('player choice writer')) return sseResponse(sseReply('1. Wait\n2. Go'));
    return sseResponse(sseReply('Mara rings the bell.'));
  }));
}

const rerollButton = () => screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)!;
const idle = async () => {
  await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
  await waitFor(() => expect(rerollButton()).toBeEnabled());
};
/** The button shows with the last choice row, which streams in after the turn ends. */
async function clickChoicesReroll() {
  const button = () => screen.getByRole('button', { name: 'Regenerate Choices' });
  await waitFor(() => expect(button()).toBeEnabled());
  fireEvent.click(button());
}
async function playTurn(scripts: readonly Script[], tools: readonly Tool[] = [], got = GOT) {
  renderGameViewer(worldOf(scripts, tools, got), { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  await sendTurn();
}
async function sendTurn() {
  const turns = gameplay().gameStates.length;
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(gameplay().gameStates.length).toBe(turns + 1));
  await idle();
}
async function rerollTo(value: number) {
  delta = value;
  const asked = statCalls;
  fireEvent.click(rerollButton());
  await waitFor(() => expect(statCalls).toBe(asked + 1));
  await idle();
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  delta = -9;
  statCalls = 0;
  gain = false;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => vi.unstubAllGlobals());

describe('script memory in a stat re-roll', () => {
  it('lands the replayed before box\'s memory, and an item script\'s once', async () => {
    gain = true;
    await playTurn([script('b', 'before', 'memories.pin("Dawn.");'), script('a', 'after', 'memories.pin("Dusk.");')]);
    await waitFor(() => expect(texts()).toEqual(['Dawn.', 'Dusk.', 'Got it.']));
    for (const value of [-1, -9]) {
      await rerollTo(value);
      await waitFor(() => expect(texts()).toEqual(['Dawn.', 'Dusk.', 'Got it.']));
      expect(turn().codeMemory).toEqual(['A gem.']);
    }
  });

  it('puts the turn\'s memory back when stopped after the re-roll stored its own', async () => {
    let answering = true;
    const leave = scriptPrompts.subscribe(() => {
      if (answering) for (const { id } of scriptPrompts.pending()) scriptPrompts.answer(id, true);
    });
    onTestFinished(leave);
    gain = true;
    const code = LOW.replace(/}$/, '} else { memories.pin("Vigor is fine."); memories.append("Warm."); }');
    await playTurn([script('low', 'after', code)], [], 'player.confirm("Keep it?");');
    const before = memoryState();
    answering = false;
    delta = -1;
    fireEvent.click(rerollButton());
    await waitFor(() => expect(scriptPrompts.pending()).toHaveLength(1));
    // The panels hold the turn's memory until the re-roll lands (Q10).
    expect(memoryState()).toEqual(before);
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await idle();
    expect(memoryState()).toEqual(before);
  });

  it('leaves an item script\'s pin and named memory as the player changed them', async () => {
    gain = true;
    await playTurn([], [], 'memories.pin("Got " + stats.Vigor.value); memories.pin("Other " + stats.Vigor.value); memories.pin("Gem", "Vigor " + stats.Vigor.value);');
    await waitFor(() => expect(texts()).toEqual(['Got 41', 'Other 41', 'Vigor 41']));
    act(() => gameplay().setMemoryNotes((notes) => playerEdit(notes, notes[2].id, 'My gem.').map((note, at) => (at ? note : { ...note, text: 'By hand.' }))));
    for (const value of [-1, -3]) {
      await rerollTo(value);
      await waitFor(() => expect(texts()).toContain(`Other ${50 + value}`));
      expect([...texts()].sort()).toEqual(['By hand.', 'My gem.', `Other ${50 + value}`]);
    }
  });
});

/** A turn 2 script works on turn 1's memory row and on a Custom line, when Vigor is low. */
const ROW = 'const row = memories.find((m) => !m.custom);\nconst line = memories.find((m) => m.custom);\n';
const onLow = (verbs: string, otherwise = '') => `${ROW}if (turn.number === 1) { memories.append("Once."); return; }\nif (stats.Vigor.value < 45) { ${verbs} } else { ${otherwise} }`;
const verbsState = () => structuredClone({ pins: gameplay().memoryPins, edits: gameplay().turnTextEdits, texts: texts() });
const firstId = () => parseTurnContent(gameplay().fullMessageHistory.find(({ role }) => role === 'assistant')!.content)!.turnId!;
/** Turn 1 makes the row, the player writes a Custom line, and turn 2 runs `scripts` with Vigor low. */
async function playLow(scripts: readonly Script[], tools: readonly Tool[] = [], got = GOT) {
  delta = 0;
  await playTurn(scripts, tools, got);
  act(() => gameplay().setMemoryNotes((notes) => [...notes, { id: 'n1', text: 'Note.', anchorTurn: 2 }]));
  const start = verbsState();
  delta = -9;
  await sendTurn();
  return { start, id: firstId() };
}

describe('script edits, removals and verdicts on memory rows in a stat re-roll', () => {
  it('lands a verb only the re-rolled script makes, and an item script\'s once', async () => {
    gain = true;
    const { start, id } = await playLow([script('a', 'after', onLow('', 'row.forget();'))], [], `${ROW}if (turn.number === 2) line.edit("Got " + stats.Vigor.value);`);
    await waitFor(() => expect(texts()).toEqual(['Got 41']));
    expect(gameplay().memoryPins).toEqual(start.pins);
    await rerollTo(-1);
    await waitFor(() => expect(texts()).toEqual(['Got 49']));
    expect(gameplay().memoryPins).toEqual({ [id]: 'drop' });
    expect(turn().scriptMemory?.edits).toEqual([
      { id, before: {}, after: { verdict: 'drop' } }, { id: 'n1', before: { note: 'Note.' }, after: { note: 'Got 49' } },
    ]);
  });

  it('leaves a row the player changed, whatever a re-rolled item script does', async () => {
    gain = true;
    await playLow([], [], `${ROW}if (turn.number === 2) line.edit("Got " + stats.Vigor.value);`);
    await waitFor(() => expect(texts()).toEqual(['Got 41']));
    act(() => gameplay().setMemoryNotes((notes) => notes.map((note) => ({ ...note, text: 'Mine.' }))));
    await rerollTo(-1);
    expect(texts()).toEqual(['Mine.']);
  });

  it('puts the rows back when stopped after the re-roll landed its own', async () => {
    let answering = true;
    const leave = scriptPrompts.subscribe(() => {
      if (answering) for (const { id } of scriptPrompts.pending()) scriptPrompts.answer(id, true);
    });
    onTestFinished(leave);
    gain = true;
    await playLow([script('a', 'after', onLow('row.remove(); line.edit("Changed.");', 'row.forget(); line.edit("Other.");'))], [], 'player.confirm("Keep it?");');
    const before = memoryState();
    answering = false;
    delta = -1;
    fireEvent.click(rerollButton());
    await waitFor(() => expect(scriptPrompts.pending()).toHaveLength(1));
    // The panels hold the turn's memory until the re-roll lands (Q10).
    expect(memoryState()).toEqual(before);
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await idle();
    expect(memoryState()).toEqual(before);
  });
});

describe('script memory in a choices re-roll', () => {
  it('reads the live memory on a turn saved before the record', async () => {
    const code = 'if (turn.number !== 2) return;\nconst mine = memories.filter((m) => m.custom);\nturn.choices.push(mine.map((m) => m.text).concat(String(memories.length)).join());\nmine.at(-1)?.edit("Changed.");';
    await playLow([script('a', 'after', code)]);
    expect(gameplay().choices).toContain('Note.,2');
    // The turn's own digest is the third row.
    await waitFor(() => expect(turn().summary).toBeTruthy());
    act(() => {
      gameplay().setFullMessageHistory((history) => history.map((message) => {
        if (message.role !== 'assistant') return message;
        const { scriptMemory: _gone, ...old } = parseTurnContent(message.content)!;
        return { ...message, content: JSON.stringify(old) };
      }));
    });
    await clickChoicesReroll();
    await waitFor(() => expect(gameplay().isWaitingForAI).toBe(true));
    await idle();
    expect(gameplay().choices).toContain('Changed.,3');
  });
});
