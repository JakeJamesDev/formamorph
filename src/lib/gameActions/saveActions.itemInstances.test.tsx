// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import { worldFixture } from '@/test/gamePanels';
import type { Body, BodySourceOn, Effect, ModifierLedger, Entity, GameLocation, Item, ItemInstance, Placement, SaveRecord, Slot, Trait } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

interface Live {
  gameplay: TestGameplay;
  gameData: ReturnType<typeof useGameData>;
}

const Expose = ({ expose }: { expose: (l: Live) => void }) => {
  expose({ gameplay: useTestGameplay(), gameData: useGameData() });
  return null;
};

const mount = () => {
  let live: Live | null = null;
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><SaveActionsHost>
          <Expose expose={(l) => { live = l; }} />
        </SaveActionsHost></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!live) throw new Error('contexts not available (did the render throw?)');
    return live as Live;
  };
};

const lamp: Item = { id: 'lamp', name: 'Lamp', modifiers: [], equipRequires: [], slotRule: { mode: 'either', slotIds: ['hand'] } };
// Bram's Body holds the Hand the lamp is equipped in; the load settle unequips what no Body slot carries.
const slots: Slot[] = [{ id: 'hand', name: 'Hand' }];
const bodies: Body[] = [{ id: 'biped', name: 'Biped', backdrop: { kind: 'plain' }, aspect: 1, entries: [{ slotId: 'hand', boxes: [{ x: 0, y: 0, w: 0.5, h: 0.5 }] }] }];
// Two traits that set a Body: the settle keeps a switch-on order only for traits in force.
const bodyRow = { id: 'r', kind: 'body' as const, pick: { kind: 'body' as const, id: 'biped' } };
const cat: Trait = { id: 'cat', name: 'Cat', modifiers: [bodyRow] };
const wolf: Trait = { id: 'wolf', name: 'Wolf', modifiers: [bodyRow] };
const bram: Entity = { id: 'bram', name: 'Bram', locations: ['cellar'], traits: [cat] };
const cellar = { id: 'cellar', name: 'Cellar', description: '' } as GameLocation;
const lampOnYou: Placement = { id: 'p1', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'lamp' } };

const instance = (id: string, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'item', itemId: 'lamp' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible', ...over });
const held = [
  instance('a', { quantity: 3 }),
  instance('b', { where: { kind: 'entity', id: 'bram' }, equipped: { slotId: 'hand', order: 1 }, state: { uses: 2 } }),
  instance('c', { where: { kind: 'location', id: 'cellar' }, visibility: 'hidden' }),
];

const loadWorld = async (live: () => Live, placements: Placement[] = []) => {
  await act(async () => {
    live().gameData.loadWorldData(worldFixture({ items: [lamp], entities: [bram], locations: [cellar], placements, slots, bodies, traits: [wolf] }));
  });
};

const load = async (live: () => Live, saveId: string) => {
  await act(async () => { await live().gameplay.loadGame(saveId, { locations: [cellar], entities: [bram], items: [lamp] }); });
};

describe('Item Instances in a save', () => {
  it('come back from a save written to a file and read back in', async () => {
    const live = mount();
    await loadWorld(live);
    await act(async () => { live().gameplay.setItemInstances(held); });
    await act(async () => { await live().gameplay.saveGame('slot', { overwriteId: 'items-out' }); });
    // A save file is the record as JSON.
    const file = JSON.stringify(await getSaveRecord('items-out'));
    await putSaveRecord({ ...JSON.parse(file), id: 'items-in' } as SaveRecord);

    await act(async () => { live().gameplay.setItemInstances([]); });
    await load(live, 'items-in');
    expect(live().gameplay.itemInstances).toEqual(held);
  });

  it('write under the itemInstances key, never the old itemCopies', async () => {
    const live = mount();
    await loadWorld(live);
    await act(async () => { live().gameplay.setItemInstances(held); });
    await act(async () => { await live().gameplay.saveGame('slot', { overwriteId: 'items-keys' }); });
    const state = ((await getSaveRecord('items-keys')) as SaveRecord).currentState as unknown as Record<string, unknown>;
    expect(state.itemInstances).toEqual(held);
    expect('itemCopies' in state).toBe(false);
  });

  it("go back to the turn's own when a snapshot is restored, as a re-roll does", async () => {
    const live = mount();
    await loadWorld(live);
    await act(async () => { live().gameplay.setItemInstances(held); });
    const turnStart = live().gameplay.saveCurrentGameState();
    await act(async () => { live().gameplay.setItemInstances([instance('later')]); });
    await act(async () => { live().gameplay.loadGameState(turnStart, [cellar], { keepLiveHistory: true }); });
    expect(live().gameplay.itemInstances).toEqual(held);
  });

  it("bring back the turn's Effect Copies and runtime items when a re-roll restores its snapshot", async () => {
    const live = mount();
    await loadWorld(live);
    const copies: ModifierLedger = { bram: [{ copyId: 'c', origin: { kind: 'effect' as const, effectId: 'lamp-effect-2h' }, startedAt: 10, endsAt: 12, values: { vigor: 2 }, itemId: 'lamp' }] };
    const key = { id: 'r1', name: 'Rusty Key' };
    await act(async () => {
      live().gameplay.setItemInstances(held);
      live().gameplay.setModifiers(copies);
      live().gameplay.setRuntimeItems([key]);
    });
    const turnStart = live().gameplay.saveCurrentGameState();
    // The turn consumed the lamp's use, made another runtime item and ended the copy.
    await act(async () => {
      live().gameplay.setItemInstances([instance('later')]);
      live().gameplay.setModifiers({});
      live().gameplay.setRuntimeItems([key, { id: 'r2', name: 'Moonleaf' }]);
    });
    await act(async () => { live().gameplay.loadGameState(turnStart, [cellar], { keepLiveHistory: true }); });
    expect(live().gameplay.modifiers).toEqual(copies);
    expect(live().gameplay.runtimeItems).toEqual([key]);
    expect(live().gameplay.itemInstances).toEqual(held);
  });

  it('keep runtime items through a save, and drop a runtime Item Instance whose runtime item is gone', async () => {
    const live = mount();
    await loadWorld(live);
    const runtime = (id: string, runtimeItemId: string): ItemInstance =>
      instance(id, { item: { kind: 'runtime', runtimeItemId } });
    await act(async () => {
      live().gameplay.setRuntimeItems([{ id: 'r1', name: 'Rusty Key' }]);
      live().gameplay.setItemInstances([runtime('k', 'r1'), runtime('ghost', 'gone')]);
    });
    await act(async () => { await live().gameplay.saveGame('slot', { overwriteId: 'runtime-out' }); });
    await act(async () => { live().gameplay.setRuntimeItems([]); live().gameplay.setItemInstances([]); });
    await load(live, 'runtime-out');
    expect(live().gameplay.runtimeItems).toEqual([{ id: 'r1', name: 'Rusty Key' }]);
    expect(live().gameplay.itemInstances).toEqual([runtime('k', 'r1')]);
  });

  it('never come from placements the world gained after an older save was written', async () => {
    const live = mount();
    await loadWorld(live);
    await act(async () => { await live().gameplay.saveGame('slot', { overwriteId: 'before-items' }); });
    expect('itemInstances' in ((await getSaveRecord('before-items')) as SaveRecord).currentState).toBe(false);

    await loadWorld(live, [lampOnYou]);
    await load(live, 'before-items');
    expect(live().gameplay.itemInstances).toEqual([]);
  });

  it('drop the ones whose item, owner or location is gone, in the state and its history, with one log line', async () => {
    const live = mount();
    await loadWorld(live);
    const base = live().gameplay.saveCurrentGameState();
    const goneItem = instance('x', { item: { kind: 'item', itemId: 'gone' } });
    const goneOwner = instance('y', { where: { kind: 'entity', id: 'gone' } });
    const goneLocation = instance('z', { where: { kind: 'location', id: 'gone' } });
    await putSaveRecord({
      id: 'orphans', name: 'orphans', version: '3.0.1',
      currentState: { ...base, fullMessageHistory: undefined, itemInstances: [...held, goneItem, goneOwner] },
      stateHistory: [{ ...base, fullMessageHistory: undefined, itemInstances: [held[0], goneItem, goneLocation] }],
    } as unknown as SaveRecord);

    await load(live, 'orphans');
    expect(live().gameplay.itemInstances).toEqual(held);
    expect(live().gameplay.gameStates[0].itemInstances).toEqual([held[0]]);
    const lines = live().gameplay.logEntries.map((e) => e.text).filter((t) => t.startsWith('Removed'));
    expect(lines).toEqual(['Removed 3 items whose item, owner or location no longer exists']);
  });

  it('keep one owned by a discovered entity the world never authored', async () => {
    const live = mount();
    await loadWorld(live);
    const base = live().gameplay.saveCurrentGameState();
    const found = instance('f', { where: { kind: 'entity', id: 'runtime-wren' } });
    await putSaveRecord({
      id: 'discovered', name: 'discovered', version: '3.0.1', stateHistory: [],
      currentState: {
        ...base, fullMessageHistory: undefined, itemInstances: [found],
        discoveredEntities: [{ entity: { id: 'runtime-wren', name: 'Wren' }, locationId: 'cellar', sourceTurnId: 't1' }],
      },
    } as unknown as SaveRecord);

    await load(live, 'discovered');
    expect(live().gameplay.itemInstances).toEqual([found]);
  });

  it('load from a save written under the old itemCopies key, in the state and its history', async () => {
    const live = mount();
    await loadWorld(live);
    const { itemInstances: _now, ...base } = live().gameplay.saveCurrentGameState();
    await putSaveRecord({
      id: 'old-keys', name: 'old-keys', version: '3.0.1',
      currentState: { ...base, fullMessageHistory: undefined, itemCopies: held },
      stateHistory: [{ ...base, fullMessageHistory: undefined, itemCopies: [held[0]] }],
    } as unknown as SaveRecord);

    await load(live, 'old-keys');
    expect(live().gameplay.itemInstances).toEqual(held);
    expect(live().gameplay.gameStates[0].itemInstances).toEqual([held[0]]);
  });
  it('turn a running timed trait on a played library persona into an Effect Copy, and drop one whose owner is gone (Q132)', async () => {
    const live = mount();
    await loadWorld(live);
    const base = live().gameplay.saveCurrentGameState();
    // The world after the load migration: the timed row lives in the tonic's Effect.
    const tonic: Item = {
      id: 'tonic', name: 'Haste Tonic', uses: 1, modifiers: [{ id: 'tonic-effect-2h-apply', kind: 'effect', effectId: 'tonic-effect-2h', when: 'used' }], equipRequires: [],
    };
    const haste: Effect = {
      id: 'tonic-effect-2h', name: 'Haste Tonic', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [{ id: 'grant', kind: 'trait', traitId: 'hasted' }],
    };
    const running = (ownerId: string) => ({ row: 'trait', ownerId, itemId: 'tonic', rowId: 'grant', endsAt: 14 });
    const state = {
      ...base, fullMessageHistory: undefined,
      itemEffects: { timed: { 'l-wren:tonic:grant': running('l-wren'), 'gone:tonic:grant': running('gone') } },
    };
    await putSaveRecord({
      id: 'persona-timed', name: 'persona-timed', version: '3.0.1', currentState: state, stateHistory: [state],
      persona: { source: 'library', entityId: 'l-wren' },
    } as unknown as SaveRecord);

    await act(async () => {
      await live().gameplay.loadGame('persona-timed', { locations: [cellar], entities: [bram], items: [lamp, tonic], effects: [haste] });
    });
    const kept = { 'l-wren': [{ copyId: 'l-wren:tonic-effect-2h:12', origin: { kind: 'effect' as const, effectId: 'tonic-effect-2h' }, startedAt: 12, endsAt: 14, values: {}, itemId: 'tonic' }] };
    expect(live().gameplay.modifiers).toEqual(kept);
    expect(live().gameplay.gameStates[0].modifiers).toEqual(kept);
    expect(live().gameplay.itemEffects).not.toHaveProperty('timed');
    const lines = live().gameplay.logEntries.map((e) => e.text).filter((t) => t.startsWith('Removed'));
    expect(lines).toEqual(['Removed 1 item whose item, owner or location no longer exists']);
  });

  it("reverse a dropped Item Instance's effects, in the state and its history (Q60)", async () => {
    const live = mount();
    await loadWorld(live);
    const base = live().gameplay.saveCurrentGameState();
    const vigor = { id: 'vigor', name: 'Vigor', type: 'number', description: '', descriptors: [], value: 7, min: 0, max: 10, regen: 0, baseMin: 0, baseMax: 10, baseRegen: 0 };
    const sword = instance('s', { item: { kind: 'item', itemId: 'gone' }, where: { kind: 'entity', id: 'bram' }, equipped: { slotId: 'hand', order: 1 } });
    const state = {
      ...base, fullMessageHistory: undefined, itemInstances: [sword],
      entityStats: { bram: [vigor] },
      itemEffects: { applied: { 'equipped:bram:s': { ownerId: 'bram', itemId: 'gone', timing: 'equipped', values: { vigor: 2 } } } },
    };
    await putSaveRecord({ id: 'effects', name: 'effects', version: '3.0.1', currentState: state, stateHistory: [state] } as unknown as SaveRecord);

    await act(async () => {
      await live().gameplay.loadGame('effects', { locations: [cellar], entities: [{ ...bram, stats: [vigor] }] as Entity[], items: [lamp] });
    });
    expect(live().gameplay.itemInstances).toEqual([]);
    expect(live().gameplay.entityStats.bram.find((s) => s.id === 'vigor')?.value).toBe(5);
    expect(live().gameplay.itemEffects).toEqual({});
    expect(live().gameplay.gameStates[0].entityStats?.bram.find((s) => s.id === 'vigor')?.value).toBe(5);
  });
});

describe('Body state in a save', () => {
  const sourcesOn: BodySourceOn[] = [{ kind: 'trait', ownerId: 'bram', traitId: 'cat' }, { kind: 'trait', ownerId: null, traitId: 'wolf' }];

  it('comes back from a save file, in switch-on order', async () => {
    const live = mount();
    await loadWorld(live);
    await act(async () => {
      live().gameplay.setGlobalTraits([wolf]);
      live().gameplay.setOwnedTraits({ bram: { chosen: ['cat'] } });
      live().gameplay.setBodies({ sourcesOn });
    });
    await act(async () => { await live().gameplay.saveGame('slot', { overwriteId: 'bodies-out' }); });
    const file = JSON.stringify(await getSaveRecord('bodies-out'));
    await putSaveRecord({ ...JSON.parse(file), id: 'bodies-in' } as SaveRecord);

    await act(async () => { live().gameplay.setBodies({}); });
    await load(live, 'bodies-in');
    expect(live().gameplay.bodies).toEqual({ sourcesOn });
  });

  it("goes back to the turn's own when a re-roll restores its snapshot", async () => {
    const live = mount();
    await loadWorld(live);
    await act(async () => { live().gameplay.setBodies({ sourcesOn }); });
    const turnStart = live().gameplay.saveCurrentGameState();
    await act(async () => { live().gameplay.setBodies({}); });
    await act(async () => { live().gameplay.loadGameState(turnStart, [cellar], { keepLiveHistory: true }); });
    expect(live().gameplay.bodies).toEqual({ sourcesOn });
  });
});
