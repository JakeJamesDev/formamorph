import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseFrame, sseReply, sseResponse } from '@/test/aiTextFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { playerEdit } from '@/lib/namedMemories';
import { parseTurnContent } from '@/lib/turnDigest';
import { withMemoryDeleted, withMemoryText } from '@/lib/turnTextEdits';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import type { Entity, PlayerStat, Script, Tool, Trait, World } from '@/types';

/** A stat re-roll makes the turn's script memory again (Q14, Q18, Q35). */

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

let live: ReturnType<typeof useGameplay> | null = null;
const Probe = () => { live = useGameplay(); return null; };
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
let holdStats = false;
let statCalls = 0;
/** The Inventory pass gives the player a Gem, whose item script runs after the batch. */
let gain = false;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages, tools } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[]; tools?: unknown[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (tools?.length && !messages.some((m) => m.role === 'tool')) {
      return sseResponse([
        sseFrame({ tool_calls: [{ index: 0, id: 'call-0', type: 'function', function: { name: 'note', arguments: '{}' } }] }),
        sseFrame({}, 'tool_calls'), 'data: [DONE]\n\n',
      ]);
    }
    if (system.includes('stat tracker')) {
      statCalls += 1;
      if (holdStats) {
        return new Response(new ReadableStream<Uint8Array>({
          start(controller) { init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError'))); },
        }), { headers: { 'Content-Type': 'text/event-stream' } });
      }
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
  holdStats = false;
  statCalls = 0;
  gain = false;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => vi.unstubAllGlobals());

describe('script memory in a stat re-roll', () => {
  it('follows the re-rolled stats, and comes back with them', async () => {
    await playTurn([script('low', 'after', LOW)]);
    expect(texts()).toEqual(['Vigor is low.', 'Tired.']);
    expect(gameplay().metEntities).toEqual(['mara', 'bram']);
    await rerollTo(-1);
    expect(texts()).toEqual([]);
    // Mara the narration names; only the script met Bram.
    expect(gameplay().metEntities).toEqual(['mara']);
    expect(turn()).not.toHaveProperty('codeMemory');
    expect(turn()).not.toHaveProperty('codeDiaries');
    await rerollTo(-9);
    expect(texts()).toEqual(['Vigor is low.', 'Tired.']);
    expect(gameplay().metEntities).toEqual(['mara', 'bram']);
    expect(turn()).toMatchObject({ codeMemory: ['The cold bit.'], codeDiaries: { Bram: ['They looked weak.'] } });
  });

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

  it('keeps what an On Call Tool wrote, whose script does not run again', async () => {
    localStorage.setItem('FORMAMORPH_thinkingMode', 'inline');
    localStorage.setItem('FORMAMORPH_toolsEnabled', 'true');
    localStorage.setItem('FORMAMORPH_reasoningSupport', JSON.stringify({
      'http://127.0.0.1:5190/v1/chat/completions|m': { ...UNKNOWN_REASONING_CAPABILITY, reasons: false, levels: [], tools: true, sources: { reasons: 'native', levels: 'native', tools: 'native' } },
    }));
    localStorage.setItem('FORMAMORPH_modelName', 'm');
    const note: Tool = { ...scriptWorldTool('note', 'note', 'memories.pin("Called."); memories.append("A call."); entities.Bram.meet();', 'call'), offeredTo: ['narration'] };
    await playTurn([script('a', 'after', 'memories.pin("Vigor " + stats.Vigor.value);')], [note]);
    expect(texts()).toEqual(['Called.', 'Vigor 41']);
    await rerollTo(-1);
    expect(texts()).toEqual(['Called.', 'Vigor 49']);
    expect(turn().codeMemory).toEqual(['A call.']);
    expect(gameplay().metEntities).toContain('bram');
  });

  it('gives the replayed scripts the memories and the met characters of the turn\'s start', async () => {
    // The second turn, since a fresh game's first replays its start scripts ahead of the before box.
    const code = [
      'if (turn.number !== 2) return;',
      'if (!memories.some((m) => m.text.includes("Once."))) memories.append("Once.");',
      'if (!memories.some((m) => m.text === "Pinned.")) memories.pin("Pinned.");',
      'if (!entities.Bram.met) { memories.append("Bram is new."); entities.Bram.meet(); }',
    ].join('\n');
    await playTurn([script('b', 'before', code)]);
    await sendTurn();
    const lines = turn().codeMemory;
    expect(lines).toEqual(['Once.', 'Bram is new.']);
    expect(texts()).toEqual(['Pinned.']);
    await rerollTo(-1);
    expect(texts()).toEqual(['Pinned.']);
    expect(turn().codeMemory).toEqual(lines);
  });

  it('leaves memory texts the player edited or deleted, and an edited pin, as they are', async () => {
    await playTurn([script('a', 'after', 'memories.pin("Vigor " + stats.Vigor.value); memories.pin("Plain.");')]);
    const id = turn().turnId!;
    act(() => {
      gameplay().setTurnTextEdits((layer) => withMemoryDeleted(withMemoryText(layer, id, 'Mine.', 'player'), `script:${id}:1`, true));
      gameplay().setMemoryNotes((notes) => [...notes.map((note, at) => (at ? note : { ...note, text: 'By hand.' })), { id: 'n1', text: 'Note.', anchorTurn: 2 }]);
    });
    const { notes, edits } = memoryState();
    await rerollTo(-1);
    expect(gameplay().memoryNotes).toEqual(notes);
    expect(gameplay().turnTextEdits).toEqual(edits);
  });

  it('puts the turn\'s memory back when stopped, and keeps a note the player wrote meanwhile', async () => {
    await playTurn([script('low', 'after', LOW)]);
    const before = memoryState();
    holdStats = true;
    fireEvent.click(rerollButton());
    await waitFor(() => expect(statCalls).toBe(2));
    expect(texts()).toEqual([]);
    expect(gameplay().metEntities).toEqual(['mara']);
    act(() => gameplay().setMemoryNotes((notes) => [...notes, { id: 'n1', text: 'Mine.', anchorTurn: 2 }]));
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await idle();
    expect(memoryState()).toEqual({ ...before, notes: [...before.notes, { id: 'n1', text: 'Mine.', anchorTurn: 2 }] });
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
    expect(texts()).toEqual(['Vigor is fine.']);
    expect(turn().codeMemory).toEqual(['Warm.']);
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

  it('keeps the memory of a turn saved before the record', async () => {
    await playTurn([script('a', 'after', 'memories.pin("Vigor " + stats.Vigor.value); memories.append("Line " + stats.Vigor.value);')]);
    act(() => gameplay().setFullMessageHistory((history) => history.map((message) => {
      if (message.role !== 'assistant') return message;
      const { scriptMemory: _gone, ...old } = parseTurnContent(message.content)!;
      return { ...message, content: JSON.stringify(old) };
    })));
    await rerollTo(-1);
    expect(texts()).toEqual(['Vigor 41']);
    expect(turn().codeMemory).toEqual(['Line 41']);
  });

  it('keeps the turn\'s time and place when a replayed script writes others', async () => {
    await playTurn([script('a', 'after', 'clock.advance(stats.Vigor.value < 45 ? 120 : 600); memories.pin("Slept.");')]);
    const { gameTime, currentLocation } = gameplay();
    const { timeDelta } = turn();
    expect(timeDelta).toBe(2);
    await rerollTo(-1);
    expect(gameplay().gameTime).toBe(gameTime);
    expect(gameplay().currentLocation?.id).toBe(currentLocation?.id);
    expect(turn().timeDelta).toBe(timeDelta);
    expect(texts()).toEqual(['Slept.']);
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
  it.each([
    ['an edit', 'row.edit("Changed.");'], ['a Custom line\'s edit', 'line.edit("Changed.");'], ['a removal', 'row.remove();'],
    ['a Custom line\'s removal', 'line.remove();'], ['a keep verdict', 'row.pin();'], ['a drop verdict', 'row.forget();'],
  ])('undoes %s the re-rolled script does not make, and makes it again', async (_what, verb) => {
    const { start } = await playLow([script('a', 'after', onLow(verb))]);
    const changed = verbsState();
    expect(changed).not.toEqual(start);
    const record = turn().scriptMemory?.edits;
    expect(record).toHaveLength(1);
    await rerollTo(-8);
    expect(verbsState()).toEqual(changed);
    expect(turn().scriptMemory?.edits).toEqual(record);
    await rerollTo(-1);
    expect(verbsState()).toEqual(start);
    expect(turn().scriptMemory?.edits).toEqual([]);
    await rerollTo(-9);
    expect(verbsState()).toEqual(changed);
  });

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

  it.each<[string, string, (id: string) => void]>([
    ['edited', 'row.edit("Changed.");', (id) => gameplay().setTurnTextEdits((layer) => withMemoryText(layer, id, 'Mine.', 'player'))],
    ['edited as a Custom line', 'line.edit("Changed.");', () => gameplay().setMemoryNotes((notes) => notes.map((note) => ({ ...note, text: 'Mine.' })))],
    ['restored', 'row.remove();', (id) => gameplay().setTurnTextEdits((layer) => withMemoryDeleted(layer, id, false))],
    ['re-judged', 'row.pin();', (id) => gameplay().setMemoryPins(() => ({ [id]: 'drop' }))],
  ])('leaves a row the player %s, whatever the re-rolls\' scripts do', async (_how, verb, change) => {
    const { id } = await playLow([script('a', 'after', onLow(verb))]);
    act(() => change(id));
    const mine = verbsState();
    for (const value of [-1, -9, -1]) {
      await rerollTo(value);
      expect(verbsState()).toEqual(mine);
    }
  });

  it('leaves a row the player changed, whatever a re-rolled item script does', async () => {
    gain = true;
    await playLow([], [], `${ROW}if (turn.number === 2) line.edit("Got " + stats.Vigor.value);`);
    await waitFor(() => expect(texts()).toEqual(['Got 41']));
    act(() => gameplay().setMemoryNotes((notes) => notes.map((note) => ({ ...note, text: 'Mine.' }))));
    await rerollTo(-1);
    expect(texts()).toEqual(['Mine.']);
  });

  it('follows a pin the turn made and another script of it rewrote', async () => {
    const { start } = await playLow([
      script('a', 'after', 'if (turn.number === 2) memories.pin("Pinned.");'),
      script('b', 'after', 'if (stats.Vigor.value < 45) memories.find((m) => m.text === "Pinned.")?.edit("Rewritten.");'),
    ]);
    const low = texts();
    expect(low).toEqual([...start.texts, 'Rewritten.']);
    await rerollTo(-1);
    expect(texts()).toEqual([...start.texts, 'Pinned.']);
    await rerollTo(-9);
    expect(texts()).toEqual(low);
  });

  it.each([['A', 'Mine.', 'B 2', 'B 2'], ['B', 'A 2', 'Mine.', 'A 2']])('leaves pin %s as the player changed it, and rewrites no other pin in its place', async (pin, a, b, other) => {
    await playLow([
      script('a', 'after', 'if (turn.number === 2) { memories.pin("A"); memories.pin("B"); }'),
      script('b', 'after', 'for (const m of memories) if (m.text === "A" || m.text === "B") m.edit(m.text + " 2");'),
    ]);
    expect(texts()).toEqual(['Note.', 'A 2', 'B 2']);
    act(() => gameplay().setMemoryNotes((notes) => notes.map((note) => (note.text === `${pin} 2` ? { ...note, text: 'Mine.' } : note))));
    expect(texts()).toEqual(['Note.', a, b]);
    for (const value of [-1, -9]) {
      await rerollTo(value);
      expect([...texts()].sort()).toEqual(['Note.', 'Mine.', other].sort());
    }
  });

  it('lands and undoes the verbs of a turn stopped after its narration', async () => {
    delta = 0;
    await playTurn([script('a', 'after', onLow('row.edit("Changed."); memories.pin("Low.");'))]);
    const { id, start } = { id: firstId(), start: verbsState() };
    holdStats = true;
    fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const asked = statCalls;
    await waitFor(() => expect(statCalls).toBe(asked + 1));
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await idle();
    expect(verbsState()).toEqual(start);
    holdStats = false;
    await rerollTo(-9);
    const changed = verbsState();
    expect(changed.texts).toEqual(['Low.']);
    expect(changed.edits[id]?.memory?.text).toBe('Changed.');
    await rerollTo(-1);
    expect(verbsState()).toEqual(start);
    await rerollTo(-9);
    expect(verbsState()).toEqual(changed);
  });

  it('gives no memory to a turn saved before the record that held none', async () => {
    await playTurn([script('a', 'after', 'if (stats.Vigor.value > 45) memories.pin("High.");')]);
    expect(texts()).toEqual([]);
    act(() => gameplay().setFullMessageHistory((history) => history.map((message) => {
      if (message.role !== 'assistant') return message;
      const { scriptMemory: _gone, ...old } = parseTurnContent(message.content)!;
      return { ...message, content: JSON.stringify(old) };
    })));
    await rerollTo(-1);
    expect(texts()).toEqual([]);
    expect(turn()).not.toHaveProperty('scriptMemory');
  });

  it('changes no row of a turn saved before the record', async () => {
    await playLow([script('a', 'after', onLow('row.edit("Changed.");', 'line.edit("Other."); row.forget();'))]);
    const kept = verbsState();
    act(() => gameplay().setFullMessageHistory((history) => history.map((message) => {
      if (message.role !== 'assistant') return message;
      const { scriptMemory: _gone, ...old } = parseTurnContent(message.content)!;
      return { ...message, content: JSON.stringify(old) };
    })));
    await rerollTo(-1);
    expect(verbsState()).toEqual(kept);
  });

  it('puts the rows back when stopped at the stat request, with the row the player changed meanwhile', async () => {
    const { id } = await playLow([script('a', 'after', onLow('row.remove(); line.edit("Changed.");'))]);
    const before = memoryState();
    holdStats = true;
    const asked = statCalls;
    fireEvent.click(rerollButton());
    await waitFor(() => expect(statCalls).toBe(asked + 1));
    expect(texts()).toEqual(['Note.']);
    expect(gameplay().turnTextEdits).toEqual({});
    act(() => gameplay().setMemoryPins(() => ({ [id]: 'keep' })));
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await idle();
    expect(memoryState()).toEqual({ ...before, pins: { [id]: 'keep' } });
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
    expect(texts()).toEqual(['Other.']);
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await idle();
    expect(memoryState()).toEqual(before);
  });

  it('re-rolls the same from a loaded save', async () => {
    const { start } = await playLow([script('a', 'after', onLow('row.edit("Changed.");'))]);
    const record = turn().scriptMemory?.edits;
    await act(async () => { await gameplay().saveGame('slot', 'Harbor', 'w1', 'row-record'); });
    await act(async () => { expect(await gameplay().loadGame('row-record', [], [vigor])).toBe(true); });
    await idle();
    expect(turn().scriptMemory?.edits).toEqual(record);
    await rerollTo(-1);
    expect(verbsState()).toEqual(start);
  });
});

describe('script memory in a choices re-roll', () => {
  it('reads the memories and the met characters of the turn\'s start', async () => {
    const code = [
      'if (turn.number !== 2) return;',
      'const row = memories.find((m) => m.text === "Note.");',
      'turn.choices.push([!memories.some((m) => m.text === "Pinned."), !!row, entities.Bram.met].join());',
      'memories.pin("Pinned."); row?.edit("Changed."); entities.Bram.meet();',
    ].join('\n');
    await playLow([script('a', 'after', code)]);
    expect(gameplay().choices).toContain('true,true,false');
    const kept = memoryState();
    for (let n = 0; n < 2; n += 1) {
      await clickChoicesReroll();
      await waitFor(() => expect(gameplay().isWaitingForAI).toBe(true));
      await idle();
      expect(gameplay().choices).toContain('true,true,false');
    }
    const after = memoryState();
    expect({ ...after, history: null, pages: null }).toEqual({ ...kept, history: null, pages: null });
    expect(turn().scriptMemory).toEqual(expect.objectContaining({ meets: ['bram'] }));
  });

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
