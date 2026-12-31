// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { parseTurnContent } from '@/lib/turnDigest';
import { withMemoryDeleted, withMemoryText } from '@/lib/turnTextEdits';
import { harborWorld } from '@/test/harborWorld';
import { callingTool } from '@/test/moveTurns';
import { playedGame, playedGameSuite, type PlayedGame } from '@/test/playedGame';
import { hanging } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { Entity, PlayerStat, Script, Tool, Trait, World } from '@/types';

/** A stat re-roll makes the turn's script memory again (Q14, Q18, Q35). A Stop with a question open, an item script's writes
 *  and the digest's own row are in `GameViewer.rerollMemory.test.tsx`. */

playedGameSuite();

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

let game: PlayedGame;
const gameplay = () => game.state();
const texts = () => gameplay().memoryNotes.map((note) => note.text);
const turn = () => parseTurnContent(gameplay().fullMessageHistory.at(-1)!.content)!;
const memoryState = () => structuredClone({
  notes: gameplay().memoryNotes, met: gameplay().metEntities, pins: gameplay().memoryPins, edits: gameplay().turnTextEdits,
  // Parsed, since a patched field moves to the end of the stored text.
  history: gameplay().fullMessageHistory.map(({ role, content }) => (role === 'assistant' ? parseTurnContent(content) : content)), pages: gameplay().gameStates,
});

let delta = -9;
let holdStats = false;
/** The Inventory pass gives the player a Gem, whose item script runs after the batch. */
let gain = false;
beforeEach(() => {
  delta = -9;
  holdStats = false;
  gain = false;
});

async function playTurn(scripts: readonly Script[], tools: readonly Tool[] = [], got = GOT, thinkingMode: 'off' | 'inline' = 'off') {
  game = playedGame(worldOf(scripts, tools, got), {
    offersTools: tools.length > 0, thinkingMode,
    replies: {
      stats: (_nth, signal) => (holdStats ? hanging([], signal) : JSON.stringify({ 'Global Stats': { Vigor: delta } })),
      inventory: () => JSON.stringify({ operations: gain ? [{ op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'you' }] : [] }),
      choices: '1. Wait\n2. Go', narration: 'Mara rings the bell.',
    },
  });
  game.start({ persona: { ref: { source: 'world', entityId: 'ash' } } });
  if (tools.length) callingTool('note');
  await game.send('I wait.');
}
async function rerollTo(value: number) {
  delta = value;
  await game.rerollStats();
}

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

  it('keeps what an On Call Tool wrote, whose script does not run again', async () => {
    const note: Tool = { ...scriptWorldTool('note', 'note', 'memories.pin("Called."); memories.append("A call."); entities.Bram.meet();', 'call'), offeredTo: ['narration'] };
    await playTurn([script('a', 'after', 'memories.pin("Vigor " + stats.Vigor.value);')], [note], GOT, 'inline');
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
    await game.send('I wait.');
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
    game.playStore.set('turnTextEdits', (layer) => withMemoryDeleted(withMemoryText(layer, id, 'Mine.', 'player'), `script:${id}:1`, true));
    game.playStore.set('memoryNotes', (notes) => [...notes.map((note, at) => (at ? note : { ...note, text: 'By hand.' })), { id: 'n1', text: 'Note.', anchorTurn: 2 }]);
    const { notes, edits } = memoryState();
    await rerollTo(-1);
    expect(gameplay().memoryNotes).toEqual(notes);
    expect(gameplay().turnTextEdits).toEqual(edits);
  });

  it('puts the turn\'s memory back when stopped, and keeps a note the player wrote meanwhile', async () => {
    await playTurn([script('low', 'after', LOW)]);
    const before = memoryState();
    const met = gameplay().metEntities;
    holdStats = true;
    const asked = game.calls('stats');
    game.actions.handleRegenerateStats();
    await waitSoon(() => expect(game.calls('stats')).toBe(asked + 1));
    // The panels hold the turn's memory until the re-roll lands (Q10).
    expect(memoryState()).toEqual(before);
    expect(gameplay().metEntities).toEqual(met);
    game.playStore.set('memoryNotes', (notes) => [...notes, { id: 'n1', text: 'Mine.', anchorTurn: 2 }]);
    game.actions.abortGeneration();
    await game.settled();
    expect(memoryState()).toEqual({ ...before, notes: [...before.notes, { id: 'n1', text: 'Mine.', anchorTurn: 2 }] });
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
  game.playStore.set('memoryNotes', (notes) => [...notes, { id: 'n1', text: 'Note.', anchorTurn: 2 }]);
  const start = verbsState();
  delta = -9;
  await game.send('I wait.');
  return { start, id: firstId() };
}

describe('script edits, removals and verdicts on memory rows in a stat re-roll', () => {
  it.each([
    ['an edit', 'row.edit("Changed.");'], ['a Custom line\'s removal', 'line.remove();'], ['a keep verdict', 'row.pin();'],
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

  it.each<[string, string, (id: string) => void]>([
    ['edited', 'row.edit("Changed.");', (id) => game.playStore.set('turnTextEdits', (layer) => withMemoryText(layer, id, 'Mine.', 'player'))],
    ['re-judged', 'row.pin();', (id) => game.playStore.set('memoryPins', () => ({ [id]: 'drop' }))],
  ])('leaves a row the player %s, whatever the re-rolls\' scripts do', async (_how, verb, change) => {
    const { id } = await playLow([script('a', 'after', onLow(verb))]);
    change(id);
    const mine = verbsState();
    for (const value of [-1, -9, -1]) {
      await rerollTo(value);
      expect(verbsState()).toEqual(mine);
    }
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

  it('lands and undoes the verbs of a turn stopped after its narration', async () => {
    delta = 0;
    await playTurn([script('a', 'after', onLow('row.edit("Changed."); memories.pin("Low.");'))]);
    const { id, start } = { id: firstId(), start: verbsState() };
    holdStats = true;
    const asked = game.calls('stats');
    game.viewStore.set('playerInput', 'I wait.');
    game.actions.handleSendAction();
    await waitSoon(() => expect(game.calls('stats')).toBe(asked + 1));
    game.actions.abortGeneration();
    await game.settled();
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

  it('puts the rows back when stopped at the stat request, with the row the player changed meanwhile', async () => {
    const { id } = await playLow([script('a', 'after', onLow('row.remove(); line.edit("Changed.");'))]);
    const before = memoryState();
    holdStats = true;
    const asked = game.calls('stats');
    game.actions.handleRegenerateStats();
    await waitSoon(() => expect(game.calls('stats')).toBe(asked + 1));
    // The panels hold the turn's memory until the re-roll lands (Q10).
    expect(memoryState()).toEqual(before);
    game.playStore.set('memoryPins', () => ({ [id]: 'keep' }));
    game.actions.abortGeneration();
    await game.settled();
    expect(memoryState()).toEqual({ ...before, pins: { [id]: 'keep' } });
  });

  it('re-rolls the same from a loaded save', async () => {
    const { start } = await playLow([script('a', 'after', onLow('row.edit("Changed.");'))]);
    const record = turn().scriptMemory?.edits;
    const { id } = await game.save();
    await game.load(id);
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
      await game.rerollChoices();
      expect(gameplay().choices).toContain('true,true,false');
    }
    const after = memoryState();
    expect({ ...after, history: null, pages: null }).toEqual({ ...kept, history: null, pages: null });
    expect(turn().scriptMemory).toEqual(expect.objectContaining({ meets: ['bram'] }));
  });

});
