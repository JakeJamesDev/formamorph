import { describe, expect, it, vi } from 'vitest';
import { act, waitFor } from '@testing-library/react';
import { bodyFixture } from '@/test/bodyFixture';
import { renderInGame, type Gameplay, type TurnFixture } from '@/test/gamePanels';
import type { ActionInput } from '@/lib/actionListRunner';
import type { InventoryOp } from '@/lib/inventory';
import { useInventoryPanel, type InventoryPanelSettle } from './useInventoryPanel';
import type { InventoryTabProps } from './InventoryTab';
import type { Entity, GameLocation, Item, ItemInstance } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

/** Each Inventory tab action reaches the Action List Runner as facts with its op, or as an unlisted run. */

const item = (id: string, name: string, over: Partial<Item> = {}): Item => ({ id, name, modifiers: [], equipRequires: [], ...over });
const items = [
  item('tonic', 'Tonic', { uses: 1 }),
  item('coin', 'Coin'),
  item('dagger', 'Dagger', { slotRule: { mode: 'either', slotIds: ['hand'] } }),
  item('ring', 'Ring of Curses', { unidentifiedName: 'Plain Ring', uses: 2 }),
];
const yard = { id: 'yard', name: 'Yard' } as GameLocation;
const entities = [{ id: 'bram', name: 'Bram', locations: ['yard'] }] as Entity[];
const you = { kind: 'you' } as const;
const instance = (id: string, itemId: string, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, where: you, quantity: 1, visibility: 'visible', ...over });
const turns: TurnFixture[] = [{ narration: 'One.', turnId: 't1' }, { narration: 'Two.', turnId: 't2', entities: ['Bram'] }];

/** The panel over `instances`, its settle recording what each op reaches the Runner as. */
function panelOver(instances: ItemInstance[]) {
  const acted: ActionInput[] = [];
  const unlisted: InventoryOp[][] = [];
  const settle: InventoryPanelSettle = {
    act: (facts) => { acted.push(facts); return 'landed'; },
    runUnlisted: (ops) => { unlisted.push(ops); },
  };
  let panel!: InventoryTabProps;
  const Probe = () => {
    panel = useInventoryPanel(settle);
    return null;
  };
  const h = renderInGame(<Probe />, {
    world: { items, slots: [{ id: 'hand', name: 'Hand' }], bodies: [bodyFixture({ id: 'h', name: 'Humanoid', entries: [{ slotId: 'hand' }] })], entities, locations: [yard] },
    turns,
    seed: (g: Gameplay) => {
      g.setCurrentLocation(yard);
      g.setMetEntities(['bram']);
      g.setItemInstances(instances);
    },
  });
  const run = (op: InventoryOp) => act(() => panel.onOps([op]));
  return { h, run, acted, unlisted };
}

describe('the Inventory tab plans its actions', () => {
  it('plans a use with the item, its display name and the op', async () => {
    const { h, run, acted } = panelOver([instance('t', 'tonic', { quantity: 3 })]);
    await waitFor(() => expect(h.gameplay().itemInstances).toHaveLength(1));
    run({ kind: 'use', instanceId: 't' });
    expect(acted).toEqual([{ kind: 'use', item: { key: 'item:tonic', name: 'Tonic' }, instanceId: 't', op: { kind: 'use', instanceId: 't' } }]);
  });

  it('names an unidentified instance by its unidentified face', async () => {
    const { h, run, acted } = panelOver([instance('r', 'ring', { state: { unidentified: true } })]);
    await waitFor(() => expect(h.gameplay().itemInstances).toHaveLength(1));
    run({ kind: 'use', instanceId: 'r' });
    expect(acted[0]).toMatchObject({ item: { name: 'Plain Ring' } });
  });

  it('plans an equip and an unequip of the instance', async () => {
    const { h, run, acted } = panelOver([instance('d', 'dagger')]);
    await waitFor(() => expect(h.gameplay().itemInstances).toHaveLength(1));
    run({ kind: 'equip', instanceId: 'd', slotId: 'hand' });
    run({ kind: 'unequip', instanceId: 'd' });
    const dagger = { key: 'item:dagger', name: 'Dagger' };
    expect(acted).toEqual([
      { kind: 'equip', item: dagger, instanceId: 'd', op: { kind: 'equip', instanceId: 'd', slotId: 'hand' } },
      { kind: 'unequip', item: dagger, instanceId: 'd', op: { kind: 'unequip', instanceId: 'd' } },
    ]);
  });

  it('plans a give with the receiving entity, and a drop and a pick up with the place and quantity', async () => {
    const { h, run, acted } = panelOver([instance('c', 'coin', { quantity: 5 }), instance('l', 'coin', { where: { kind: 'location', id: 'yard' }, quantity: 4 })]);
    await waitFor(() => expect(h.gameplay().itemInstances).toHaveLength(2));
    run({ kind: 'transfer', instanceId: 'c', to: { kind: 'entity', id: 'bram' }, quantity: 1 });
    run({ kind: 'transfer', instanceId: 'c', to: { kind: 'location', id: 'yard' }, quantity: 2 });
    run({ kind: 'transfer', instanceId: 'l', to: you, quantity: 3 });
    const coin = { key: 'item:coin', name: 'Coin' };
    expect(acted).toMatchObject([
      { kind: 'give', item: coin, quantity: 1, to: { id: 'bram', name: 'Bram' } },
      { kind: 'drop', item: coin, quantity: 2, place: 'yard' },
      { kind: 'pickup', item: coin, quantity: 3, place: 'yard' },
    ]);
  });

  it('plans a delete from the ground, and runs a lose of a carried item unlisted', async () => {
    const { h, run, acted, unlisted } = panelOver([instance('c', 'coin', { quantity: 2 }), instance('l', 'coin', { where: { kind: 'location', id: 'yard' }, quantity: 4 })]);
    await waitFor(() => expect(h.gameplay().itemInstances).toHaveLength(2));
    run({ kind: 'lose', instanceId: 'l', quantity: 3 });
    run({ kind: 'lose', instanceId: 'c', quantity: 1 });
    expect(acted).toMatchObject([{ kind: 'delete', item: { key: 'item:coin', name: 'Coin' }, quantity: 3, place: 'yard' }]);
    expect(unlisted).toEqual([[{ kind: 'lose', instanceId: 'c', quantity: 1 }]]);
  });
});
