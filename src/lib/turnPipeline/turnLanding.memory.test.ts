import { describe, expect, it } from 'vitest';
import { landTurn, statRerollInput } from './turnLanding';
import type { StatCodeLanding } from './scriptLandingTurn';
import { fakeTurnLandingPort, landingCommit, landingInput, OPEN_GATES, rerollLandingInput, type FakePort, type FakePortOptions } from '@/test/turnLandingFakePort';
import { withCodeWrites } from './computeTurnCommit';
import { withoutTurnMemory } from '@/lib/scriptMemory';
import { fieldsWith, undoMemory, type MemoryFields } from '@/lib/memoryUndo';
import { addNamedWrites } from '@/lib/namedMemories';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { scoped } from '@/lib/scope';
import type { MemoryNote } from '@/lib/memoryOverrides';
import type { WorldWrites } from '@/lib/statCodeExecutor';
import type { AITurnResult } from '@/types';

/** The script memory of a turn, landed live and then through a stat re-roll over the notes the game holds (Q14, Q18, Q35). */

const ran = (world?: WorldWrites): StatCodeLanding => ({ gateStats: scoped({}), ...(world ? { world } : {}) });
const meet = (entity: string) => ({ kind: 'meet' as const, entity });

/** Where a turn's pins anchor: after the fake's stored turn. */
const ANCHOR = 2;
/** What the replay's verbs leave: `t2` removed, and `t1` pinned by the On Call run, then forgotten by the After batch. */
const VERBS_LANDED = { pins: { t1: 'drop' }, edits: { t2: { memory: { deleted: true, source: 'player' } } } };

/** The memory a game holds: the store's after each landing, live or re-rolled. */
function memoryGame(notes: MemoryNote[] = [], met: readonly string[] = []) {
  const game = { notes, met, deleted: [] as string[], turn: null as AITurnResult | null, rows: { pins: {}, textEdits: {} } as Omit<MemoryFields, 'notes'> };
  const storedAs = (turn: AITurnResult | null) => (turn
    ? { fullMessageHistory: [{ role: 'user' as const, content: 'Wave.' }, { role: 'assistant' as const, content: JSON.stringify(turn) }] }
    : {});
  const land = async (options: FakePortOptions, go: (fake: FakePort) => Promise<unknown>) => {
    const fake = fakeTurnLandingPort({ ...options, state: {
      memoryNotes: game.notes, memoryPins: game.rows.pins, turnTextEdits: game.rows.textEdits, metEntities: [...game.met], ...storedAs(game.turn), ...options.state,
    } });
    await go(fake);
    game.met = fake.state().metEntities;
    game.turn = fake.storedTurn();
    game.notes = fake.state().memoryNotes;
    game.rows = { pins: fake.state().memoryPins, textEdits: fake.state().turnTextEdits };
    return fake;
  };
  return {
    game,
    /** The turn lands live: `before` and `onCall` in the commit, then the output and After the AI runs. */
    live: ({ before, onCall, output, after }: { before?: WorldWrites; onCall?: WorldWrites; output?: WorldWrites; after?: WorldWrites }) =>
      land({ output: { written: null, world: output }, statRun: ran(after) }, (fake) => {
        const input = landingInput(landingCommit());
        const commit = withCodeWrites(withCodeWrites(input.commit, before, input.context), onCall, input.context);
        return landTurn({ ...input, commit, onCallWorld: onCall }, fake.landing, fake.scripts);
      }),
    reroll: ({ before, after }: { before?: WorldWrites; after?: WorldWrites }, options: FakePortOptions = {}) => {
      const turn = game.turn!;
      const record = turn.scriptMemory!;
      // The rows the scripts left go back; an entry whose row moved since reads as the player's.
      const undo = undoMemory({ ...game.rows, notes: game.notes }, record.edits);
      const { notes: undone, ...rows } = fieldsWith({ ...game.rows, notes: game.notes }, undo.rows);
      game.rows = rows;
      const { notes: left, changes: turnChanges } = withoutTurnMemory(undone, game.deleted, 'turn-1', record);
      game.notes = left;
      const changes = { ...turnChanges, rows: undo.changed };
      const scriptMet = record.meets ?? [];
      game.met = game.met.filter((id) => !scriptMet.includes(id));
      return land({ statRun: ran(after), ...options }, (fake) => landTurn(statRerollInput(turn, {
        signal: new AbortController().signal, location: null, sentAt: 10, calendar: undefined, startLocationId: undefined, thresholdStats: { global: [], played: [] }, replayedWorld: before,
        saved: { base: { label: 'replayed' }, owners: [], gates: OPEN_GATES, book: EMPTY_BOOK, bookDifference: undefined, playerChanges: changes },
      }), fake.landing, fake.scripts));
    },
    texts: () => game.notes.map((note) => note.text),
  };
}

describe('script memory in a stat re-roll', () => {
  it('replaces the turn\'s pin with the replay\'s, and drops a pin the replay does not make', async () => {
    const { live, reroll, texts } = memoryGame([{ id: 'n1', text: 'By hand.', anchorTurn: 2 }, { id: 'script:turn-0:0', text: 'Older.', anchorTurn: 2 }]);
    await live({ after: { pins: ['Nerve is low.'] } });
    const fake = await reroll({ after: { pins: ['Nerve is steady.'] } });
    expect(fake.state().memoryNotes.at(-1)).toMatchObject({ id: 'script:turn-1:0', anchorTurn: ANCHOR });
    expect(texts()).toEqual(['By hand.', 'Older.', 'Nerve is steady.']);
    await reroll({});
    expect(texts()).toEqual(['By hand.', 'Older.']);
  });

  it('replaces the turn\'s named write, and brings the earlier turn\'s text back when the replay writes none', async () => {
    const { live, reroll, texts } = memoryGame(addNamedWrites([], [], 'turn-0', [{ name: 'Ledger', text: 'Sealed.' }], 2));
    await live({ after: { namedWrites: [{ name: 'Ledger', text: 'Open.' }, { name: 'Door', text: 'Ajar.' }] } });
    expect(texts()).toEqual(['Open.', 'Ajar.']);
    await reroll({ after: { namedWrites: [{ name: 'ledger', text: 'Burned.' }] } });
    expect(texts()).toEqual(['Burned.']);
    await reroll({});
    expect(texts()).toEqual(['Sealed.']);
  });

  it('makes a named memory\'s edit and removal again only when the replay writes them', async () => {
    const { game, live, reroll, texts } = memoryGame(addNamedWrites([], [], 'turn-0', [{ name: 'Ledger', text: 'Sealed.' }], 2));
    await live({ after: { namedWrites: [{ name: 'Ledger', remove: true }] } });
    expect(game.notes[0].revisions?.at(-1)?.removed).toBe(true);
    await reroll({ after: { namedWrites: [{ name: 'Ledger', text: 'Edited.' }] } });
    expect(texts()).toEqual(['Edited.']);
    expect(game.notes[0].revisions?.some((revision) => revision.removed)).toBe(false);
    await reroll({ after: { namedWrites: [{ name: 'Ledger', remove: true }] } });
    expect(game.notes[0].revisions?.at(-1)?.removed).toBe(true);
  });

  it('replaces the appended lines and the diary lines on the stored turn', async () => {
    const { game, live, reroll } = memoryGame();
    await live({ after: { memory: ['Cold night.'], diary: [{ entity: 'Mara', line: 'I froze.' }] } });
    await reroll({ after: { memory: ['Warm night.'], diary: [{ entity: 'Bram', line: 'I slept.' }] } });
    expect(game.turn).toMatchObject({ codeMemory: ['Warm night.'], codeDiaries: { Bram: ['I slept.'] } });
    await reroll({});
    expect(game.turn).not.toHaveProperty('codeMemory');
    expect(game.turn).not.toHaveProperty('codeDiaries');
    expect(game.turn?.narration).toBe('The gulls scatter.');
  });

  it('lands the replayed before box, then the saved On Call and output memory, then the After batch', async () => {
    const { game, live, reroll, texts } = memoryGame();
    await live({
      before: { pins: ['before'], memory: ['before'] }, onCall: { pins: ['call'], memory: ['call'], minutes: 30, location: 'loc-hall' },
      output: { pins: ['output'], memory: ['output'], weather: 'rain' }, after: { pins: ['after'], memory: ['after'] },
    });
    expect(texts()).toEqual(['before', 'call', 'output', 'after']);
    expect(game.turn?.scriptMemory?.kept).toEqual({ pins: ['call', 'output'], memory: ['call', 'output'] });
    for (let n = 0; n < 2; n += 1) {
      await reroll({ before: { pins: ['before 2'], memory: ['before 2'] }, after: { pins: ['after 2'], memory: ['after 2'] } });
      expect(texts()).toEqual(['before 2', 'call', 'output', 'after 2']);
      expect(game.turn?.codeMemory).toEqual(['before 2', 'call', 'output', 'after 2']);
    }
  });

  it('takes back only the meets the scripts made and the replay does not make', async () => {
    const { game, live, reroll } = memoryGame([], ['tilly']);
    // The narration met Mara as it landed.
    game.met = ['tilly', 'mara'];
    await live({ after: { entities: [meet('bram'), meet('mara')] } });
    expect(game.turn?.scriptMemory?.meets).toEqual(['bram']);
    expect(game.met).toEqual(['tilly', 'mara', 'bram']);
    await reroll({});
    expect(game.met).toEqual(['tilly', 'mara']);
    await reroll({ after: { entities: [meet('bram')] } });
    expect(game.met).toEqual(['tilly', 'mara', 'bram']);
  });

  it('keeps a pin the player edited, and one they deleted, through two re-rolls', async () => {
    const { game, live, reroll, texts } = memoryGame();
    await live({ after: { pins: ['A', 'B', 'C'] } });
    game.notes = game.notes.map((note) => (note.text === 'A' ? { ...note, text: 'A by hand' } : note));
    game.deleted = [game.notes[1].id];
    const held = game.notes.slice(0, 2);
    for (let n = 0; n < 2; n += 1) {
      // B's line changed with the stats, so it stands in the deleted pin's place.
      await reroll({ after: { pins: ['A', 'B 2', 'C 2'] } });
      expect(game.notes.slice(0, 2)).toEqual(held);
      expect(texts()).toEqual(['A by hand', 'B', 'C 2']);
    }
  });

  it('keeps making a pin that moved into the place of a deleted one', async () => {
    const { game, live, reroll, texts } = memoryGame();
    await live({ after: { pins: ['A', 'B'] } });
    game.deleted = [game.notes[0].id];
    await reroll({ after: { pins: ['B'] } });
    expect(texts()).toEqual(['A', 'B']);
  });

  it('leaves a named memory the player edited after the script, and one they deleted', async () => {
    const { game, live, reroll } = memoryGame();
    await live({ after: { namedWrites: [{ name: 'Ledger', text: 'Open.' }, { name: 'Door', text: 'Ajar.' }] } });
    game.notes = game.notes.map((note) => (note.name === 'Ledger'
      ? { ...note, text: 'Mine.', revisions: [...note.revisions!, { text: 'Mine.', anchorTurn: 4 }] } : note));
    game.deleted = [game.notes[1].id];
    const held = game.notes;
    await reroll({ after: { namedWrites: [{ name: 'Ledger', text: 'Burned.' }, { name: 'Door', text: 'Shut.' }] } });
    expect(game.notes).toEqual(held);
  });

  it('keeps the memory of a turn saved before the record, whatever the replay writes', async () => {
    const { live, game } = memoryGame();
    await live({ after: { pins: ['Old.'], memory: ['Old line.'], entities: [meet('bram')] } });
    const { scriptMemory: _gone, ...old } = game.turn!;
    const fake = fakeTurnLandingPort({ statRun: ran({ pins: ['New.'], memory: ['New line.'], entities: [meet('mara')] }), met: ['bram'] });
    await landTurn(statRerollInput(old, {
      signal: new AbortController().signal, location: null, sentAt: 10, calendar: undefined, startLocationId: undefined, thresholdStats: { global: [], played: [] }, replayedWorld: { pins: ['x'] },
      saved: { base: { label: 'replayed' }, owners: [], gates: OPEN_GATES, book: EMPTY_BOOK, bookDifference: undefined },
    }), fake.landing, fake.scripts);
    expect(fake.state()).toMatchObject({ memoryNotes: [], memoryPins: {}, turnTextEdits: {} });
    expect(fake.state().metEntities).toEqual(['bram']);
    // The stored turn the fake holds has no memory, and the re-roll's patch writes none.
    for (const field of ['codeMemory', 'codeDiaries', 'scriptMemory']) expect(fake.storedTurn()).not.toHaveProperty(field);
  });

  it('keeps the id that a diary pass saved while the re-roll ran', async () => {
    const { live, reroll, game } = memoryGame();
    await live({});
    game.turn = { ...game.turn!, characterIds: { Wick: 'wick' } };
    const passed = { ...game.turn, diaries: { Bram: 'I slept.' }, characterIds: { Wick: 'wick', Bram: 'bram' } };
    const fake = await reroll({ after: { diary: [{ entity: 'Mara', line: 'I waved.' }] } }, {
      whileStatCodeRuns: (store) => store.set('fullMessageHistory', [{ role: 'user', content: 'Wave.' }, { role: 'assistant', content: JSON.stringify(passed) }]),
    });
    expect(fake.storedTurn()).toMatchObject({ diaries: { Bram: 'I slept.' }, codeDiaries: { Mara: ['I waved.'] }, characterIds: { Wick: 'wick', Bram: 'bram', Mara: 'Mara' } });
  });

  it('stores a record on every turn, with no row changes yet', async () => {
    for (const [after, record] of [
      [{ namedWrites: [{ name: 'Door', text: 'Ajar.' }] }, {}], [{ memory: ['Line.'] }, {}], [{ entities: [meet('bram')] }, { meets: ['bram'] }],
      [{ pins: ['A'] }, { pins: [{ place: 0, call: 0, text: 'A' }] }], [{ minutes: 30, entities: [{ kind: 'follow' as const, entity: 'bram' }] }, {}],
    ] as [WorldWrites, object][]) {
      const { live, game } = memoryGame();
      await live({ after });
      expect(game.turn?.scriptMemory).toEqual({ ...record, edits: [] });
    }
    // The stat code run failed.
    const failed = fakeTurnLandingPort({ statRun: null });
    await landTurn(landingInput(landingCommit()), failed.landing, failed.scripts);
    expect(failed.storedTurn()).toMatchObject({ scriptMemory: { edits: [] } });
  });

  it('lands the replay\'s edits, removals and verdicts with the On Call and output runs\' own, bar rows the player changed (Q35, Q41)', async () => {
    const { live, reroll, game } = memoryGame();
    await live({ onCall: { memoryWrites: [{ id: 't1', kind: 'pin' }] }, output: { memoryWrites: [{ id: 'mine', kind: 'pin' }] }, after: { pins: ['A'] } });
    expect(game.turn?.scriptMemory?.kept).toEqual({ memoryWrites: [{ id: 't1', kind: 'pin' }, { id: 'mine', kind: 'pin' }] });
    // The player moved this row after the script, so the record holds it as their own.
    const entry = { id: 'mine', before: {}, after: { verdict: 'keep' as const }, own: true as const };
    game.turn = { ...game.turn!, scriptMemory: { ...game.turn!.scriptMemory, edits: [entry] } };
    for (let n = 0; n < 2; n += 1) {
      const fake = await reroll({
        before: { memoryWrites: [{ id: 't2', kind: 'remove' }] }, after: { memoryWrites: [{ id: 'mine', kind: 'remove' }, { id: 't1', kind: 'forget' }] },
      });
      expect({ pins: fake.state().memoryPins, edits: fake.state().turnTextEdits }).toEqual(VERBS_LANDED);
      // The record keeps the player's row and takes the rows the replay's verbs moved, for the next re-roll to undo.
      expect(game.turn?.scriptMemory).toMatchObject({
        kept: { memoryWrites: [{ id: 't1', kind: 'pin' }, { id: 'mine', kind: 'pin' }] },
        edits: [
          entry,
          { id: 't2', before: {}, after: { edit: { deleted: true, source: 'player' } } },
          { id: 't1', before: {}, after: { verdict: 'drop' } },
        ],
      });
    }
  });
});

describe('a replayed script\'s scene writes', () => {
  const SCENE: WorldWrites = { minutes: 600, weather: 'storm', location: 'loc-hall', discover: [{ name: 'Oriel', description: 'A clerk.' }], pins: ['A'] };

  it('change no hours, Effect end, weather, place, offer or discovery', async () => {
    const { game, live, reroll, texts } = memoryGame();
    const landed = await live({ after: { minutes: 120 } });
    const hours = { timeDelta: game.turn?.timeDelta, before: game.turn?.timeDeltaBeforeCode };
    const fake = await reroll({ before: SCENE, after: SCENE });
    expect(texts()).toEqual(['A', 'A']);
    expect({ timeDelta: game.turn?.timeDelta, before: game.turn?.timeDeltaBeforeCode }).toEqual(hours);
    // The Effect step lands at the times the live turn did: sent at 10, one hour before code, two after.
    expect(fake.effectTimes).toEqual(landed.effectTimes);
    expect(fake.effectTimes).toEqual([11, 12]);
    expect(fake.argsOf('runEffectTicks')?.slice(1, 3)).toEqual(landed.argsOf('runEffectTicks')?.slice(1, 3));
    for (const step of ['set:currentLocation', 'set:earlyGo', 'offerEntityMoves', 'set:uniqueStates', 'clearMoveOffer', 'weatherChange'] as const) {
      expect(fake.steps(), step).not.toContain(step);
    }
    // The clock lands at the turn's end, sent at 10 plus its two stored hours; the replay's 600 minutes add none.
    expect(fake.state()).toMatchObject({ gameTime: 12, weather: 'clear', discoveredEntities: [] });
    expect(game.turn).not.toHaveProperty('locationId');
    expect(game.turn?.entities ?? []).toEqual([]);
  });

  it('withdraw no move offer, where the live turn\'s do', async () => {
    const commit = landingCommit({ suggestedLocation: 'Guild Hall' });
    const live = fakeTurnLandingPort({ statRun: ran(SCENE) });
    await landTurn(landingInput(commit), live.landing, live.scripts);
    expect(live.steps()).toContain('clearMoveOffer');
    const reroll = fakeTurnLandingPort({ statRun: ran(SCENE) });
    await landTurn(rerollLandingInput(landingInput(commit)), reroll.landing, reroll.scripts);
    expect(reroll.state().memoryNotes.map((note) => note.text)).toEqual(['A']);
    expect(reroll.steps()).not.toContain('clearMoveOffer');
  });
});
