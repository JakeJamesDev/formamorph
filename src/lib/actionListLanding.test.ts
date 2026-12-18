/**
 * @vitest-environment node
 */
import { afterEach, describe, expect, it } from 'vitest';
import { actionItemKey, type ListedActionKind } from '@/lib/actionList';
import type { ActionInput } from '@/lib/actionListRunner';
import { getGameplayText, setGameplayText } from '@/lib/gameplayTextStore';
import type { PlaythroughState } from '@/lib/playthroughState';
import { perSaveOf, writeSlices } from '@/lib/saveCodec';
import { NO_STAT_DELTAS, type StatDeltaState } from '@/lib/statDeltaState';
import type { CharacterData, PlayerStat } from '@/types';
import { YOU } from '@/lib/inventory/panelOp';
import { optionValueRef } from '@/lib/worldOptions';
import { createOutsideActions } from '@/lib/gameActions/outsideActions';
import { INSTANCES, START_STATS, asRook, lit, harbor, listFixture, market, note, noteKey, type ListFixture } from '@/test/actionListLandingFixture';

const gem = { key: actionItemKey({ kind: 'item', itemId: 'gem' }), name: 'Gem' };
const sword = { key: actionItemKey({ kind: 'item', itemId: 'sword' }), name: 'Sword' };
const pebble = { key: actionItemKey({ kind: 'item', itemId: 'pebble' }), name: 'Pebble' };
const ROOK = { id: 'rook', name: 'Rook' };

/** Ends once the runs the Runner counts have finished. */
async function idle(fixture: ListFixture): Promise<void> {
  for (let i = 0; i < 50 && fixture.runner.busy(); i += 1) await new Promise((resolve) => { setTimeout(resolve, 0); });
  expect(fixture.runner.busy()).toBe(false);
}

const strengthOf = (s: PlaythroughState) => s.globalStats.find((stat) => stat.id === 'strength')?.value;
const STARTING_IDS = new Set(INSTANCES.map((c) => c.id));
/** The instances' places and counts; an instance split off another reads as `new`, whatever id it took. */
const items = (s: PlaythroughState) => s.itemInstances.map(({ id, where, quantity, equipped, state }) => ({
  id: STARTING_IDS.has(id) ? id : 'new', where, quantity, equipped, state,
}));

interface Kind {
  kind: ListedActionKind;
  act: ActionInput;
  /** What the kind changes. */
  read(s: PlaythroughState): unknown;
  /** The kind's slices as they stood before the act, which a stat re-roll under the list puts back. */
  before: Partial<PlaythroughState>;
}

const inventory = (kind: Kind['kind'], act: ActionInput): Kind => ({ kind, act, read: items, before: { itemInstances: INSTANCES } });

const KINDS: Kind[] = [
  { kind: 'clock', act: { kind: 'clock', from: 10, to: 14 }, read: (s) => s.gameTime, before: { gameTime: 10 } },
  {
    kind: 'trait', act: { kind: 'trait', trait: { id: 'bold', name: 'Bold' }, owner: null, enabled: true },
    read: (s) => s.globalTraits.map((t) => t.id), before: { globalTraits: [] },
  },
  {
    kind: 'option', act: { kind: 'option', option: { id: 'lit', name: 'Lanterns Lit' }, from: optionValueRef(lit, false), to: optionValueRef(lit, true) },
    read: (s) => s.worldOptionValues.lit, before: { worldOptionValues: {} },
  },
  {
    kind: 'persona', act: { kind: 'persona', from: { id: 'world:mira', name: 'Mira' }, to: { id: 'world:rook', name: 'Rook' }, ref: asRook },
    read: (s) => s.seededOwnerIds, before: { seededOwnerIds: ['mira'] },
  },
  {
    kind: 'travel', act: { kind: 'travel', from: { id: 'harbor', name: 'Harbor' }, to: { id: 'market', name: 'Market' } },
    read: (s) => s.currentLocation?.id, before: { currentLocation: harbor },
  },
  {
    kind: 'stat', act: { kind: 'stat', stat: { id: 'strength', name: 'Strength' }, from: 6, to: 9 },
    read: strengthOf, before: { globalStats: START_STATS },
  },
  {
    kind: 'edit', act: { kind: 'edit', item: { key: noteKey, name: 'Note' }, description: { from: 'Blank.', to: 'A map.' } },
    read: (s) => s.runtimeItems.map((item) => item.description), before: { runtimeItems: [note] },
  },
  inventory('use', { kind: 'use', item: gem, instanceId: 'c-gem', op: { kind: 'use', instanceId: 'c-gem' } }),
  inventory('equip', { kind: 'equip', item: sword, instanceId: 'c-sword', op: { kind: 'equip', instanceId: 'c-sword' } }),
  inventory('unequip', { kind: 'unequip', item: sword, instanceId: 'c-worn', op: { kind: 'unequip', instanceId: 'c-worn' } }),
  inventory('give', {
    kind: 'give', item: gem, quantity: 1, to: ROOK, op: { kind: 'transfer', instanceId: 'c-gem', to: { kind: 'entity', id: 'rook' }, quantity: 1 },
  }),
  inventory('drop', {
    kind: 'drop', item: gem, quantity: 1, place: 'harbor', op: { kind: 'transfer', instanceId: 'c-gem', to: { kind: 'location', id: 'harbor' }, quantity: 1 },
  }),
  inventory('pickup', { kind: 'pickup', item: pebble, quantity: 1, place: 'harbor', op: { kind: 'transfer', instanceId: 'c-pebble', to: YOU, quantity: 1 } }),
  inventory('delete', { kind: 'delete', item: pebble, quantity: 1, place: 'harbor', op: { kind: 'lose', instanceId: 'c-pebble', quantity: 1 } }),
];

afterEach(() => setGameplayText(''));

describe.each(KINDS)('a $kind action over the store', ({ act, read, before }) => {
  it('lands at once and lists with the state from before it', async () => {
    const fixture = listFixture();
    const start = fixture.state();
    expect(fixture.runner.act(act)).toBe('landed');
    await idle(fixture);
    const after = fixture.state();
    expect(read(after)).not.toEqual(read(start));
    expect(after.actionList).toHaveLength(1);
    expect(after.actionList[0].snapshots[0].state.gameTime).toBe(start.gameTime);
  });

  it('undoes back to the state from before it', async () => {
    const fixture = listFixture();
    const start = fixture.state();
    fixture.runner.act(act);
    await idle(fixture);
    // A cascade the undone action left open closes with it.
    fixture.store.set('traitCascade', { off: ['bold'], because: { kind: 'name', name: 'Bold' } });
    expect(fixture.runner.undo()).not.toBeNull();
    expect(read(fixture.state())).toEqual(read(start));
    expect(fixture.state().actionList).toEqual([]);
    expect(fixture.state().traitCascade).toBeNull();
    expect(fixture.calls).toContain('itemRunsEnded');
  });

  it('lands again over a stat re-roll that put its slices back', async () => {
    const fixture = listFixture();
    fixture.runner.act(act);
    await idle(fixture);
    const landed = read(fixture.state());
    const [entry] = fixture.state().actionList;
    fixture.store.land((step) => writeSlices(step, before));
    await fixture.runner.reland(new AbortController().signal);
    expect(read(fixture.state())).toEqual(landed);
    expect(fixture.state().actionList.map((e) => [e.id, e.facts.kind])).toEqual([[entry.id, entry.facts.kind]]);
    expect(fixture.calls.filter((call) => call.startsWith('systemLog'))).toEqual([]);
  });

  it('keeps the named kept slices and every per-save value through an undo (Q14)', async () => {
    const fixture = listFixture();
    fixture.runner.act(act);
    await idle(fixture);
    const { store } = fixture;
    const history = [...store.get('fullMessageHistory'), { role: 'user' as const, content: 'Wait.' }];
    const look: CharacterData = { bodyMorphs: { height: 0.4 }, currentHairStyle: 'short', hairLength: 0.5 };
    const discovered = [{ entity: { id: 'gull', name: 'Gull' }, locationId: 'harbor', sourceTurnId: 't1' }];
    const deltas: StatDeltaState = { ...NO_STAT_DELTAS, recent: { global: { strength: 2 }, owners: {} } };
    store.land((step) => {
      step.set('fullMessageHistory', history);
      step.set('discoveredEntities', discovered);
      step.set('suppressedCharacterNames', ['Gull']);
      step.set('characterData', look);
      step.set('playerNotes', 'my notes');
      step.set('statDeltas', deltas);
      step.set('memoryPins', { t1: 'keep' });
      step.set('memoryNotes', [{ id: 'n1', text: 'kept', anchorTurn: 1 }]);
    });
    setGameplayText('typed text');
    const perSave = perSaveOf(store.snapshot(), {});
    const where = fixture.state().currentLocation?.id;
    store.set('entityHides', { rook: where! });
    fixture.runner.undo();
    const s = fixture.state();
    expect(s.fullMessageHistory).toBe(history);
    expect(s.discoveredEntities).toBe(discovered);
    expect(s.suppressedCharacterNames).toEqual(['Gull']);
    expect(s.characterData).toBe(look);
    expect(s.playerNotes).toBe('my notes');
    expect(s.statDeltas).toBe(deltas);
    expect(getGameplayText()).toBe('typed text');
    for (const [key, value] of Object.entries(perSave)) {
      if (key === 'actionList' || key === 'personaRef' || key === 'placeholderRolls') continue;
      expect(s[key as keyof PlaythroughState], key).toBe(value);
    }
    // A Hide set where the player still stands after the undo stays; one set somewhere the undo left does not.
    expect(s.entityHides).toEqual(s.currentLocation?.id === where ? { rook: where } : {});
  });
});

describe('panel writes back to back', () => {
  it('reads the first write in the second: two trait switches leave the trait off and list nothing (Q32)', async () => {
    const fixture = listFixture();
    expect(fixture.runner.act({ kind: 'trait', trait: { id: 'bold', name: 'Bold' }, owner: null, enabled: true })).toBe('landed');
    // The Runner refuses while the first switch's runs go on, so the second waits for them, as the panel does.
    await idle(fixture);
    expect(fixture.runner.act({ kind: 'trait', trait: { id: 'bold', name: 'Bold' }, owner: null, enabled: false })).toBe('reversed');
    expect(fixture.state().globalTraits).toEqual([]);
    expect(fixture.state().actionList).toEqual([]);
  });

  it('commits two stat edits in one tick, the second from the first’s value', () => {
    const fixture = listFixture();
    fixture.runner.act({ kind: 'stat', stat: { id: 'strength', name: 'Strength' }, from: 6, to: 8 });
    fixture.runner.act({ kind: 'stat', stat: { id: 'strength', name: 'Strength' }, from: 8, to: 9 });
    expect(strengthOf(fixture.state())).toBe(9);
    expect(fixture.state().actionList.map((e) => e.facts)).toEqual([
      { kind: 'stat', stat: { id: 'strength', name: 'Strength' }, from: 6, to: 9 },
    ]);
    // The page's snapshot takes the edit too, so a regenerate of the next turn keeps it.
    expect(fixture.state().gameStates[0].globalStats.find((s) => s.id === 'strength')?.value).toBe(9);
  });
});

describe('travel', () => {
  // The move's placement and scene rows have their own tests in playerMove.test.ts.
  it('moves the player, reports the weather and stops the ambient sound', () => {
    const fixture = listFixture({ weather: 'rain' });
    fixture.runner.act(KINDS.find((k) => k.kind === 'travel')!.act);
    expect(fixture.state().currentLocation).toMatchObject({ id: market.id });
    expect(fixture.calls).toEqual(['weatherChange', 'ambientSound:null']);
  });
});

describe('a clock re-land', () => {
  it('lands under the re-roll’s signal, chained from where the re-roll left the clock', async () => {
    const fixture = listFixture();
    fixture.runner.act({ kind: 'clock', from: 10, to: 14 });
    await idle(fixture);
    fixture.store.set('gameTime', 12);
    const signal = new AbortController().signal;
    await fixture.runner.reland(signal);
    expect(fixture.clockSignals).toEqual([undefined, signal]);
    expect(fixture.state().gameTime).toBe(16);
    expect(fixture.state().actionList[0].facts).toEqual({ kind: 'clock', from: 12, to: 16 });
  });
});

describe('an undo whose snapshot cannot be read', () => {
  it('tells the player and writes nothing', async () => {
    const fixture = listFixture();
    fixture.runner.act({ kind: 'stat', stat: { id: 'strength', name: 'Strength' }, from: 6, to: 9 });
    // A damaged snapshot: its stats are missing, which the type does not allow.
    const unreadable = undefined as unknown as PlayerStat[];
    fixture.store.set('actionList', (list) => list.map((entry) => ({ ...entry, snapshots: [{ ...entry.snapshots[0], state: { ...entry.snapshots[0].state, globalStats: unreadable } }] })));
    fixture.runner.undo();
    expect(fixture.calls).toContain('restoreFailed');
    expect(strengthOf(fixture.state())).toBe(9);
  });
});

describe('panel actions while a Script Landing holds them (Q6)', () => {
  const statEdit: ActionInput = { kind: 'stat', stat: { id: 'strength', name: 'Strength' }, from: 6, to: 9 };
  const drop: ActionInput = {
    kind: 'drop', item: gem, quantity: 1, place: 'harbor', op: { kind: 'transfer', instanceId: 'c-gem', to: { kind: 'location', id: 'harbor' }, quantity: 1 },
  };
  const equip: ActionInput = { kind: 'equip', item: sword, instanceId: 'c-sword', op: { kind: 'equip', instanceId: 'c-sword' } };

  it('queue a stat edit, an inventory write and an equip, then land them in click order once the landing ends', async () => {
    const outside = createOutsideActions();
    const fixture = listFixture({}, { outsideActions: outside });
    const before = items(fixture.state());
    const release = outside.hold();
    expect([statEdit, drop, equip].map((act) => fixture.runner.act(act))).toEqual(['queued', 'queued', 'queued']);
    expect(strengthOf(fixture.state())).toBe(6);
    expect(items(fixture.state())).toEqual(before);
    expect(fixture.state().actionList).toEqual([]);

    release();
    await idle(fixture);
    expect(fixture.state().actionList.map((entry) => entry.facts.kind)).toEqual(['stat', 'drop', 'equip']);
    expect(strengthOf(fixture.state())).toBe(9);
    const after = items(fixture.state());
    expect(after.find((c) => c.id === 'c-sword')?.equipped).toBeDefined();
    expect(after.find((c) => c.id === 'c-gem')?.quantity).toBe(1);
  });

  it('queue an undo and an unlisted write the same way', async () => {
    const outside = createOutsideActions();
    const fixture = listFixture({}, { outsideActions: outside });
    fixture.runner.act(statEdit);
    const release = outside.hold();
    let started = false;
    expect(fixture.runner.undo()).toBeNull();
    expect(fixture.runner.runUnlisted(() => { started = true; return undefined; })).toBe(true);
    expect([strengthOf(fixture.state()), started]).toEqual([9, false]);
    release();
    expect([strengthOf(fixture.state()), started]).toEqual([6, true]);
  });

  it('keep click order when a new landing holds them while an earlier one’s runs go on', async () => {
    const outside = createOutsideActions();
    const fixture = listFixture({}, { outsideActions: outside });
    let release = outside.hold();
    expect([drop, statEdit, equip].map((act) => fixture.runner.act(act))).toEqual(['queued', 'queued', 'queued']);
    release();
    release = outside.hold();
    await idle(fixture);
    expect(fixture.state().actionList.map((entry) => entry.facts.kind)).toEqual(['drop']);
    release();
    await idle(fixture);
    expect(fixture.state().actionList.map((entry) => entry.facts.kind)).toEqual(['drop', 'stat', 'equip']);
  });

  it('drop what waits when a loaded save replaces the play, though the old landing lets go after', async () => {
    const outside = createOutsideActions();
    const fixture = listFixture({}, { outsideActions: outside });
    const releaseOld = outside.hold();
    expect(fixture.runner.act(statEdit)).toBe('queued');
    outside.clear();
    releaseOld();
    await idle(fixture);
    expect(fixture.state().actionList).toEqual([]);
    // The new play's first click, which nothing holds, runs alone.
    expect(fixture.runner.act(drop)).toBe('landed');
    await idle(fixture);
    expect(fixture.state().actionList.map((entry) => entry.facts.kind)).toEqual(['drop']);
    expect(strengthOf(fixture.state())).toBe(6);
  });

  it('drop what waits when a loaded save replaces the play, and queue the new play’s clicks alone', async () => {
    const outside = createOutsideActions();
    const fixture = listFixture({}, { outsideActions: outside });
    const releaseOld = outside.hold();
    expect(fixture.runner.act(statEdit)).toBe('queued');
    outside.clear();
    const release = outside.hold();
    expect(fixture.runner.act(equip)).toBe('queued');
    // The old play's landing stops at its next yield and lets go.
    releaseOld();
    release();
    await idle(fixture);
    expect(fixture.state().actionList.map((entry) => entry.facts.kind)).toEqual(['equip']);
    expect(strengthOf(fixture.state())).toBe(6);
  });

  it('still refuse while the AI runs, as the live turn holds the panels anyway', () => {
    const outside = createOutsideActions();
    const fixture = listFixture({ isWaitingForAI: true }, { outsideActions: outside });
    const release = outside.hold();
    expect(fixture.runner.act(statEdit)).toBe('refused');
    release();
    expect(strengthOf(fixture.state())).toBe(6);
  });
});
