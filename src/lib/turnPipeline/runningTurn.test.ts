import { describe, expect, it } from 'vitest';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import { NO_STAT_DELTAS } from '@/lib/statDeltaState';
import type { MemoryNote } from '@/lib/memoryOverrides';
import type { ChatMessage, GameLocation, ItemInstance, PlayerStat, Trait } from '@/types';
import { sentOptionsOr } from '@/lib/playReads';
import { storeLandTarget } from './landTarget';
import {
  captureRun, discardRunningTurn, endRunningTurn, isDiscarded, landDiscard, recordTurnWrites, runDropped, startRunningTurn, turnLandTarget,
  turnWrites, type RunningTurn,
} from './runningTurn';

const place = { id: 'dock', name: 'Dock' } as GameLocation;
const strength = (value: number) => ({ id: 'strength', name: 'Strength', value }) as PlayerStat;
const gem = { instanceId: 'gem-1' } as unknown as ItemInstance;
const trait = (id: string) => ({ id, name: id }) as Trait;
const user = (content: string): ChatMessage => ({ role: 'user', content });
const assistant = (content: string): ChatMessage => ({ role: 'assistant', content });

/** A store at the turn's send: one landed turn, then the new turn's user message. */
const sentStore = (state: Partial<PlaythroughState> = {}) => createPlaythroughStore({
  ...emptyPlaythrough(),
  globalStats: [strength(5)],
  fullMessageHistory: [user('look around'), assistant('A dock.'), user('walk on')],
  ...state,
});

/** A live turn over `store` and the target its runs land through. */
const liveTurn = (store: ReturnType<typeof sentStore>) => {
  const turn = startRunningTurn('live');
  return { turn, runs: turnLandTarget(storeLandTarget(store), turn) };
};

/** Discards `turn` on `store` as the view does, showing `choices` again. */
const discard = (store: ReturnType<typeof sentStore>, turn: RunningTurn, choices = ['Wait']) => {
  const back = discardRunningTurn(turn);
  store.land((step) => landDiscard(step, back, choices));
  return back;
};

describe('Running Turn', () => {
  it('reads the fields it was started with, and live for the rest', () => {
    const turn = startRunningTurn('live', { location: place, clock: 12 });
    expect(turn.kind).toBe('live');
    expect(turn.reads.location).toBe(place);
    expect(turn.reads.clock).toBe(12);
    expect(turn.reads.book).toBeNull();
    expect(turn.reads.turn).toBeNull();
  });

  it('a reroll record carries the script reads it was started with', () => {
    const options = { over: {}, sent: { fog: true } };
    const turn = startRunningTurn('reroll', { scene: ['ana'], options });
    expect(turn.kind).toBe('reroll');
    expect(turn.reads.scene).toEqual(['ana']);
    expect(turn.reads.options).toBe(options);
  });

  it('reports only a discarded record as discarded', () => {
    const discarded = startRunningTurn('live');
    discardRunningTurn(discarded);
    expect(isDiscarded(discarded)).toBe(true);
    expect(isDiscarded(startRunningTurn('live'))).toBe(false);
    expect(isDiscarded(null)).toBe(false);
  });

  it('an end after a discard leaves it discarded', () => {
    const turn = startRunningTurn('live');
    discardRunningTurn(turn);
    endRunningTurn(turn, 'dropped');
    expect(isDiscarded(turn)).toBe(true);
  });
});

describe('the record of what the turn’s runs wrote', () => {
  it('keeps each slice’s value from before the first run that wrote it', () => {
    const store = sentStore();
    const { turn, runs } = liveTurn(store);
    runs.land((step) => step.set('globalStats', [strength(7)]));
    runs.land((step) => {
      step.set('globalStats', [strength(9)]);
      step.set('codePins', { mood: 'grim' });
    });
    expect(store.get('globalStats')).toEqual([strength(9)]);
    expect(turnWrites(turn)).toEqual({ globalStats: [strength(5)], codePins: {} });
  });

  it('records a step queued behind an open draft once it lands', () => {
    const store = sentStore();
    const { turn, runs } = liveTurn(store);
    const open = store.draft();
    runs.land((step) => step.set('codePins', { mood: 'grim' }));
    expect(turnWrites(turn)).toEqual({});
    open.commit();
    expect(turnWrites(turn)).toEqual({ codePins: {} });
  });

  it('records nothing from a step that throws', () => {
    const store = sentStore();
    const { turn, runs } = liveTurn(store);
    expect(() => runs.land((step) => {
      step.set('codePins', { mood: 'grim' });
      throw new Error('the run failed');
    })).toThrow('the run failed');
    expect(turnWrites(turn)).toEqual({});
    expect(store.get('codePins')).toEqual({});
  });

  it('records nothing from a write outside the turn’s target', () => {
    const store = sentStore();
    const { turn } = liveTurn(store);
    storeLandTarget(store).land((step) => step.set('codePins', { mood: 'grim' }));
    expect(turnWrites(turn)).toEqual({});
  });
});

describe('a discard', () => {
  it('puts back every slice the turn’s runs wrote', () => {
    const store = sentStore({ codePins: { mood: 'calm' } });
    const { turn, runs } = liveTurn(store);
    runs.land((step) => {
      step.set('globalStats', [strength(8)]);
      step.set('codePins', { mood: 'grim' });
      step.set('itemInstances', [gem]);
      step.set('globalTraits', [trait('brave')]);
    });
    discard(store, turn);
    expect(store.get('globalStats')).toEqual([strength(5)]);
    expect(store.get('codePins')).toEqual({ mood: 'calm' });
    expect(store.get('itemInstances')).toEqual([]);
    expect(store.get('globalTraits')).toEqual([]);
  });

  it('keeps a note, a pin and a text edit the player wrote during narration', () => {
    const store = sentStore();
    const { turn, runs } = liveTurn(store);
    runs.land((step) => step.set('codePins', { mood: 'grim' }));
    const note: MemoryNote = { id: 'n1', text: 'The dock smells of tar.', anchorTurn: 1 };
    store.set('memoryNotes', [note]);
    store.set('memoryPins', { 't1': 'keep' });
    store.set('turnTextEdits', { 't1': { diaries: {} } });
    discard(store, turn);
    expect(store.get('codePins')).toEqual({});
    expect(store.get('memoryNotes')).toEqual([note]);
    expect(store.get('memoryPins')).toEqual({ 't1': 'keep' });
    expect(Object.keys(store.get('turnTextEdits'))).toEqual(['t1']);
  });

  it('erases the player’s write to a slice the turn’s runs also wrote', () => {
    const store = sentStore();
    const { turn, runs } = liveTurn(store);
    runs.land((step) => step.set('globalTraits', [trait('brave')]));
    store.set('globalTraits', (prev) => [...prev, trait('quick')]);
    discard(store, turn);
    expect(store.get('globalTraits')).toEqual([]);
  });

  it('drops a lone user message and shows the last landed choices', () => {
    const store = sentStore({ choices: [] });
    const { turn } = liveTurn(store);
    discard(store, turn, ['Wait', 'Leave']);
    expect(store.get('fullMessageHistory')).toEqual([user('look around'), assistant('A dock.')]);
    expect(store.get('choices')).toEqual(['Wait', 'Leave']);
  });

  it('keeps a partly streamed reply', () => {
    const store = sentStore();
    const { turn } = liveTurn(store);
    store.set('fullMessageHistory', (prev) => [...prev, assistant('You walk')]);
    discard(store, turn);
    expect(store.get('fullMessageHistory').at(-1)).toEqual(assistant('You walk'));
  });

  it('leaves the bar deltas for the view to clear, and says the runs wrote', () => {
    const store = sentStore();
    const { turn, runs } = liveTurn(store);
    runs.land((step) => step.set('statDeltas', { ...NO_STAT_DELTAS }));
    const back = discardRunningTurn(turn);
    expect(back.wrote).toBe(true);
    expect(back.slices).toEqual({});
  });

  it('says nothing was written when the runs wrote nothing', () => {
    expect(discardRunningTurn(startRunningTurn('live'))).toEqual({ slices: {}, wrote: false });
  });

  it('hands back nothing a second time', () => {
    const turn = startRunningTurn('live');
    recordTurnWrites(turn, { codePins: {} });
    discardRunningTurn(turn);
    expect(discardRunningTurn(turn)).toEqual({ slices: {}, wrote: false });
  });

  it.each(['kept', 'dropped', 'landed'] as const)('of a %s record hands back nothing and does not discard it', (how) => {
    const turn = startRunningTurn('live');
    recordTurnWrites(turn, { codePins: {} });
    endRunningTurn(turn, how);
    expect(discardRunningTurn(turn)).toEqual({ slices: {}, wrote: false });
    expect(isDiscarded(turn)).toBe(false);
  });
});

describe('a run captured with no record, or under a landed one', () => {
  /** A live record whose runs wrote `slices`. */
  const wrote = (slices: Partial<PlaythroughState>) => {
    const turn = startRunningTurn('live');
    recordTurnWrites(turn, slices);
    return turn;
  };
  const records: [string, () => RunningTurn | null][] = [
    ['no record', () => null],
    ['a landed record', () => {
      const turn = wrote({ itemInstances: [] });
      endRunningTurn(turn, 'landed');
      return turn;
    }],
  ];

  it.each(records)('with %s, is dropped by a later discard that puts an item slice back', (_, recordOf) => {
    const run = captureRun(recordOf());
    discardRunningTurn(wrote({ bodies: {} }));
    expect(runDropped(run)).toBe(true);
  });

  it('still writes when a later turn lands, or a later discard puts no item slice back', () => {
    const run = captureRun(null);
    endRunningTurn(wrote({ itemInstances: [] }), 'landed');
    discardRunningTurn(wrote({ codePins: {} }));
    discardRunningTurn(startRunningTurn('reroll'));
    expect(runDropped(run)).toBe(false);
  });

  it('under its own record, is dropped by that record’s discard with no items', () => {
    const turn = startRunningTurn('reroll');
    const run = captureRun(turn);
    discardRunningTurn(turn);
    expect(runDropped(run)).toBe(true);
  });
});

describe("the turn's sent Options (Q44)", () => {
  const sentOver = (store: ReturnType<typeof createPlaythroughStore>) => {
    const sent = store.get('worldOptionValues');
    return startRunningTurn('live', { options: { over: sent, sent } });
  };

  it("keeps the sent Options read through the turn's own Option write", () => {
    const store = createPlaythroughStore({ ...emptyPlaythrough(), worldOptionValues: { lit: true } });
    const turn = sentOver(store);
    turnLandTarget(storeLandTarget(store), turn).land((step) => step.set('worldOptionValues', { lit: false }));
    expect(sentOptionsOr(store.get('worldOptionValues'), turn.reads.options)).toEqual({ lit: true });
  });

  it('reads the game\'s Options once a write from outside the turn moved them', () => {
    const store = createPlaythroughStore({ ...emptyPlaythrough(), worldOptionValues: { lit: true } });
    const turn = sentOver(store);
    store.set('worldOptionValues', { lit: false });
    // A later own write no longer follows: the player's change stands.
    turnLandTarget(storeLandTarget(store), turn).land((step) => step.set('worldOptionValues', { lit: true, dim: true }));
    expect(sentOptionsOr(store.get('worldOptionValues'), turn.reads.options)).toEqual({ lit: true, dim: true });
  });
});
