import { describe, expect, it } from 'vitest';
import type { GameLocation } from '@/types';
import { discardRunningTurn, endRunningTurn, holdBeforeBoxUndo, isDiscarded, startRunningTurn, type TurnStartItems } from './runningTurn';
import type { TurnCodeState } from './scriptLanding';

const place = { id: 'dock', name: 'Dock' } as GameLocation;
const preBox: TurnCodeState = {
  globalStats: [], codePins: { mood: 'calm' }, loreToggles: {}, mediaOverrides: {}, globalTraits: [], disabledTraitIds: [],
  appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
};
const startItems: TurnStartItems = { instances: [], effects: {}, modifierCopies: {}, bodies: {} };

/** A live record holding a before-box undo and start items, as a turn that ran its before box does. */
const liveWithUndo = () => {
  const turn = startRunningTurn('live');
  turn.undo.beforeBoxUndo = preBox;
  turn.undo.startItems = startItems;
  return turn;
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

  it('discard hands back the start items and the before-box undo the record holds', () => {
    expect(discardRunningTurn(liveWithUndo())).toEqual({ items: startItems, code: preBox });
  });

  it('a held undo keeps the state from before the before box, once', () => {
    const turn = startRunningTurn('live');
    turn.undo.preBox = preBox;
    holdBeforeBoxUndo(turn);
    turn.undo.preBox = { ...preBox, codePins: {} };
    holdBeforeBoxUndo(turn);
    expect(discardRunningTurn(turn).code).toBe(preBox);
  });

  it('a second discard hands back nothing', () => {
    const turn = liveWithUndo();
    discardRunningTurn(turn);
    expect(discardRunningTurn(turn)).toEqual({ items: null, code: null });
  });

  it.each(['kept', 'dropped', 'landed'] as const)('a %s record hands back nothing and is not discarded', (how) => {
    const turn = liveWithUndo();
    endRunningTurn(turn, how);
    expect(discardRunningTurn(turn)).toEqual({ items: null, code: null });
    expect(isDiscarded(turn)).toBe(false);
  });

  it('reports only a discarded record as discarded', () => {
    const discarded = liveWithUndo();
    discardRunningTurn(discarded);
    expect(isDiscarded(discarded)).toBe(true);
    expect(isDiscarded(startRunningTurn('live'))).toBe(false);
    expect(isDiscarded(null)).toBe(false);
  });

  it('an end after a discard leaves it discarded', () => {
    const turn = liveWithUndo();
    discardRunningTurn(turn);
    endRunningTurn(turn, 'dropped');
    expect(isDiscarded(turn)).toBe(true);
  });
});
