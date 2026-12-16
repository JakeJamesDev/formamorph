import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { bodyFixture } from '@/test/bodyFixture';
import { renderInGame, renderRightPanel, type Gameplay, type TurnFixture } from '@/test/gamePanels';
import type { ListedActionFacts } from '@/lib/actionList';
import type { RuntimeItemTarget } from '@/lib/inventory/edit';
import { EntityEquipped } from './EntityEquipped';
import type { InventoryPanelSettle } from './useInventoryPanel';
import { itemEditHandler } from '@/lib/actionListHandlers';
import { withRuntimeItem } from '@/lib/inventory/edit';
import type { ActOutcome } from '@/lib/actionListRunner';
import type { Entity, GameLocation, Item, ItemInstance, RuntimeItem, Slot, World } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

/** The edit form in a runtime item's popup. */

const slots: Slot[] = [{ id: 'hand', name: 'Hand' }, { id: 'head', name: 'Head' }, { id: 'tail', name: 'Tail' }];
const coin: Item = { id: 'coin', name: 'Coin', modifiers: [], equipRequires: [], playerDescription: 'A worn coin.' };
const yard = { id: 'yard', name: 'Yard' } as GameLocation;
const bram = { id: 'bram', name: 'Bram', locations: ['yard'] } as Entity;
const wick = { id: 'wick', name: 'Wick', locations: ['yard'], strangerName: 'a hooded figure' } as Entity;
const bodies = [bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand' }, { slotId: 'head' }] })];
const world: Partial<World> = { items: [coin], slots, bodies, entities: [bram, wick], locations: [yard] };
const turns: TurnFixture[] = [{ narration: 'One.', turnId: 't1' }, { narration: 'Two.', turnId: 't2', entities: ['Bram'] }];

const glove = (over: Partial<RuntimeItem> = {}): RuntimeItem => ({ id: 'glove', name: 'Leather Glove', description: 'Cracked hide.', ...over });
const fitsHand = { slotRule: { mode: 'either' as const, slotIds: ['hand'] } };
const you = { kind: 'you' } as const;
const here = { kind: 'location', id: 'yard' } as const;
const on = (id: string) => ({ kind: 'entity', id }) as const;
const instance = (id: string, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'runtime', runtimeItemId: 'glove' }, where: you, quantity: 1, visibility: 'visible', ...over });
const worn = { equipped: { slotId: 'hand', order: 1 } };

/** A settle that records what the panel lists, landing each edit through the real handler. */
function recorder(game: () => Gameplay, outcome: ActOutcome = 'landed') {
  const added: ListedActionFacts[] = [];
  const handler = itemEditHandler({
    items: () => game().runtimeItems,
    replace: (next) => game().setRuntimeItems((now) => withRuntimeItem(now, next)),
    undone: () => {},
  });
  const settle: InventoryPanelSettle = {
    requirement: () => null, commit: vi.fn(),
    act: (facts) => {
      if (outcome !== 'landed' || facts.kind !== 'edit') return outcome;
      handler.land(facts);
      added.push(facts);
      return outcome;
    },
  };
  return { added, settle };
}

const staged = (instances: ItemInstance[], item: RuntimeItem, over: { page?: number; world?: Partial<World> } = {}) => ({
  world: { ...world, ...over.world }, turns, ...(over.page && { page: over.page }),
  seed: (g: Gameplay) => {
    g.setCurrentLocation(yard);
    g.setRuntimeItems([item]);
    g.setItemInstances(instances);
    g.setActiveTab('inventory');
    g.setMetEntities(['bram']);
  },
});
function panel(instances: ItemInstance[], item = glove(), over: Parameters<typeof staged>[2] = {}, outcome?: ActOutcome) {
  const listed = recorder((): Gameplay => h.gameplay(), outcome);
  const h: ReturnType<typeof renderRightPanel> = renderRightPanel({ inventorySettle: listed.settle }, staged(instances, item, over));
  return { ...listed, h };
}

const dialog = () => within(screen.getByRole('dialog'));
const openPopup = async (name = 'Leather Glove') => {
  await userEvent.click((await screen.findAllByRole('button', { name }))[0]);
  return dialog();
};
const openForm = async () => {
  await openPopup();
  await userEvent.click(dialog().getByRole('button', { name: 'Edit' }));
  return dialog();
};
const slotField = () => dialog().queryByRole('combobox', { name: 'Slot' });
const pickSlot = async (name: string) => {
  await userEvent.click(slotField()!);
  await userEvent.click(await screen.findByRole('option', { name }));
};
const write = (text: string) => fireEvent.change(dialog().getByRole('textbox', { name: 'Description' }), { target: { value: text } });
const save = () => userEvent.click(dialog().getByRole('button', { name: 'Save' }));

describe('the edit pencil on an item popup', () => {
  it('shows on a runtime item, carried or on the ground, and opens no name field', async () => {
    panel([instance('a', { where: here })]);
    const form = await openForm();
    expect(form.getAllByRole('textbox').map((box) => box.textContent)).toEqual(['Cracked hide.']);
    expect(slotField()).toHaveTextContent('None');
  });

  it('is absent on an authored item', async () => {
    panel([instance('c', { item: { kind: 'item', itemId: 'coin' } })]);
    expect((await openPopup('Coin')).queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('is disabled while a turn runs', async () => {
    const { h } = panel([instance('a')]);
    await openPopup();
    expect(dialog().getByRole('button', { name: 'Edit' })).toBeEnabled();
    act(() => h.gameplay().setIsWaitingForAI(true));
    expect(dialog().getByRole('button', { name: 'Edit' })).toBeDisabled();
  });

  it('is disabled while an item script still runs', async () => {
    const { settle, h } = panel([instance('a')]);
    h.setProps({ inventorySettle: { ...settle, busy: true } });
    expect((await openPopup()).getByRole('button', { name: 'Edit' })).toBeDisabled();
  });

  it('is disabled on a past page', async () => {
    const past = { ...staged([instance('a')], glove(), { page: 1 }), turns: [{ ...turns[0], itemInstances: [instance('a')] }, turns[1]] };
    const h: ReturnType<typeof renderRightPanel> = renderRightPanel({ inventorySettle: recorder(() => h.gameplay()).settle }, past);
    expect((await openPopup()).getByRole('button', { name: 'Edit' })).toBeDisabled();
  });

  it('holds an open form’s Save while a turn runs', async () => {
    const { h } = panel([instance('a')]);
    await openForm();
    write('Mine.');
    act(() => h.gameplay().setIsWaitingForAI(true));
    expect(dialog().getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});

describe('saving an item edit', () => {
  it('changes the description and the slot of every instance, as one edit', async () => {
    const { h, added } = panel([instance('a'), instance('b', { where: here })]);
    await openForm();
    write(' Soft hide. ');
    await pickSlot('Head');
    await save();
    expect(h.gameplay().runtimeItems).toEqual([{ id: 'glove', name: 'Leather Glove', description: 'Soft hide.', slotRule: { mode: 'either', slotIds: ['head'] } }]);
    expect(added).toEqual([{
      kind: 'edit', item: { key: 'runtime:glove', name: 'Leather Glove' }, description: { from: 'Cracked hide.', to: 'Soft hide.' }, slotIds: { from: [], to: ['head'] },
    }]);
    expect(dialog().getByText('Soft hide.')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.getAllByText('Soft hide.')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Equip Leather Glove' })).toHaveLength(1);
  });

  it('offers None and every slot of the world, and None clears the slot', async () => {
    const { h } = panel([instance('a')], glove(fitsHand));
    await openForm();
    expect(slotField()).toHaveTextContent('Hand');
    await userEvent.click(slotField()!);
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['None', 'Hand', 'Head', 'Tail']);
    await userEvent.click(screen.getByRole('option', { name: 'None' }));
    await save();
    expect(h.gameplay().runtimeItems).toEqual([glove()]);
  });

  it('lists nothing when a save changes nothing, or on Cancel', async () => {
    const { h, added } = panel([instance('a')]);
    const before = h.gameplay().runtimeItems;
    await openForm();
    await save();
    await userEvent.click(dialog().getByRole('button', { name: 'Edit' }));
    write('Mine.');
    await userEvent.click(dialog().getByRole('button', { name: 'Cancel' }));
    expect(dialog().getByText('Cracked hide.')).toBeInTheDocument();
    expect(added).toEqual([]);
    expect(h.gameplay().runtimeItems).toBe(before);
  });

  it('keeps a description the describer filled while the form was open on a slot edit', async () => {
    const { h, added } = panel([instance('a')], glove({ description: undefined }));
    await openForm();
    act(() => h.gameplay().setRuntimeItems([glove({ description: 'A brown glove.' })]));
    await pickSlot('Hand');
    await save();
    expect(h.gameplay().runtimeItems).toEqual([glove({ description: 'A brown glove.', ...fitsHand })]);
    expect(added[0]).not.toHaveProperty('description');
  });

  it('has no slot field in a world with no Bodies', async () => {
    panel([instance('a')], glove(), { world: { bodies: [] } });
    const form = await openForm();
    expect(form.getByRole('textbox', { name: 'Description' })).toBeInTheDocument();
    expect(slotField()).toBeNull();
  });
});

describe('the slot lock', () => {
  /** The lock's reason, as the field's description carries it. */
  const lock = () => slotField()!.closest('[aria-description]')?.getAttribute('aria-description');

  it('holds while any instance is equipped and names each wearer, and leaves the description open', async () => {
    const { h } = panel([instance('a'), instance('b', worn), instance('c', { where: on('bram'), ...worn })], glove(fitsHand));
    await openForm();
    expect(slotField()).toBeDisabled();
    expect(lock()).toBe('Locked while equipped by you and Bram');
    write('Mine.');
    await save();
    expect(h.gameplay().runtimeItems).toEqual([glove({ description: 'Mine.', ...fitsHand })]);
  });

  it('shows its reason as the tooltip', async () => {
    panel([instance('b', worn)], glove(fitsHand));
    await openForm();
    act(() => (slotField()!.closest('[tabindex="0"]') as HTMLElement).focus());
    await waitFor(() => expect(screen.getByText('Locked while equipped by you')).toBeInTheDocument());
  });

  it('names a stranger by its Stranger Name', async () => {
    panel([instance('a'), instance('c', { where: on('wick'), ...worn })], glove(fitsHand));
    await openForm();
    expect(lock()).toBe('Locked while equipped by a hooded figure');
  });

  it('holds with no name for a hidden instance', async () => {
    panel([instance('a'), instance('c', { where: on('bram'), visibility: 'hidden', ...worn })], glove(fitsHand));
    await openForm();
    expect(slotField()).toBeDisabled();
    expect(lock()).toBe('Locked while equipped');
  });

  it('is off while every instance is carried', async () => {
    panel([instance('a'), instance('b', { where: on('bram') })], glove(fitsHand));
    await openForm();
    expect(slotField()).toBeEnabled();
    expect(lock()).toBeUndefined();
  });
});

describe('Redo of an undone edit', () => {
  const redo = () => dialog().queryByRole('button', { name: 'Redo' });
  const undone = (h: ReturnType<typeof panel>['h'], ...edits: RuntimeItemTarget[]) =>
    act(() => h.gameplay().setItemRedos({ 'runtime:glove': edits, 'runtime:other': [{ description: 'Other.' }] }));

  it('lists the edit, and leaves the older undone edit to redo', async () => {
    const { h, added } = panel([instance('a')]);
    undone(h, { description: 'Older.' }, { description: 'Soft hide.', slotIds: ['hand'] });
    await openPopup();
    await userEvent.click(redo()!);
    expect(h.gameplay().runtimeItems).toEqual([glove({ description: 'Soft hide.', ...fitsHand })]);
    expect(added).toEqual([{
      kind: 'edit', item: { key: 'runtime:glove', name: 'Leather Glove' }, description: { from: 'Cracked hide.', to: 'Soft hide.' }, slotIds: { from: [], to: ['hand'] },
    }]);
    await userEvent.click(redo()!);
    expect(h.gameplay().runtimeItems[0].description).toBe('Older.');
    expect(redo()).toBeNull();
  });

  it('goes on a new edit of that item alone, and stays on a save that changes nothing', async () => {
    const { h } = panel([instance('a')]);
    undone(h, { description: 'Soft hide.' });
    await openForm();
    expect(redo()).toBeNull();
    await save();
    expect(redo()).toBeEnabled();
    await userEvent.click(dialog().getByRole('button', { name: 'Edit' }));
    write('Mine.');
    await save();
    expect(redo()).toBeNull();
    expect(h.gameplay().itemRedos).toEqual({ 'runtime:other': [{ description: 'Other.' }] });
  });

  it('clears a slot the world no longer has, which the form shows as None', async () => {
    const { h, added } = panel([instance('a')], glove({ slotRule: { mode: 'either', slotIds: ['gone'] } }));
    undone(h, { slotIds: [] });
    await openPopup();
    await userEvent.click(redo()!);
    expect(h.gameplay().runtimeItems).toEqual([glove()]);
    expect(added).toEqual([{ kind: 'edit', item: { key: 'runtime:glove', name: 'Leather Glove' }, slotIds: { from: ['gone'], to: [] } }]);
  });

  it('is refused for a slot change while any instance is equipped, with the slot lock’s tip', async () => {
    const { h } = panel([instance('a'), instance('c', { where: on('bram'), ...worn })], glove(fitsHand));
    undone(h, { description: 'Soft hide.', slotIds: [] });
    await openPopup();
    expect(redo()).toBeDisabled();
    expect(redo()!.closest('[aria-description]')).toHaveAttribute('aria-description', 'Locked while equipped by Bram');
    undone(h, { description: 'Soft hide.' });
    expect(redo()).toBeEnabled();
  });

  it('keeps the item and its undone edits when the Action List refuses', async () => {
    const { h } = panel([instance('a')], glove(), {}, 'refused');
    undone(h, { description: 'Soft hide.' });
    await openPopup();
    await userEvent.click(redo()!);
    await userEvent.click(dialog().getByRole('button', { name: 'Edit' }));
    write('Mine.');
    await save();
    expect(h.gameplay().runtimeItems).toEqual([glove()]);
    expect(h.gameplay().itemRedos['runtime:glove']).toEqual([{ description: 'Soft hide.' }]);
  });

  it('drops an undone edit the item already matches, and lists nothing', async () => {
    const { h, added } = panel([instance('a')]);
    undone(h, { description: 'Cracked hide.' });
    await openPopup();
    await userEvent.click(redo()!);
    expect(redo()).toBeNull();
    expect(added).toEqual([]);
  });

  it('is disabled while a turn runs', async () => {
    const { h } = panel([instance('a')]);
    undone(h, { description: 'Soft hide.' });
    await openPopup();
    act(() => h.gameplay().setIsWaitingForAI(true));
    expect(redo()).toBeDisabled();
  });
});

describe('a runtime item’s popup on another owner', () => {
  const onBram = [instance('c', { where: on('bram'), ...worn })];

  it('shows the name, the description and the pencil, and its edit reaches the panel’s Action List', async () => {
    const { added, h } = panel(onBram, glove(fitsHand));
    const card = await screen.findByRole('region', { name: 'Bram inventory' });
    await userEvent.click(within(card).getByRole('button', { name: 'Leather Glove' }));
    expect(dialog().getByRole('heading', { name: 'Leather Glove' })).toBeInTheDocument();
    expect(dialog().getByText('Cracked hide.')).toBeInTheDocument();
    await userEvent.click(dialog().getByRole('button', { name: 'Edit' }));
    write('Mine.');
    await save();
    expect(h.gameplay().runtimeItems[0].description).toBe('Mine.');
    expect(added.map((a) => a.kind)).toEqual(['edit']);
  });

  it('edits the item alone with no Action List to reach', async () => {
    const h = renderInGame(<EntityEquipped entity={bram} />, staged(onBram, glove(fitsHand)));
    await openForm();
    write('Mine.');
    await save();
    expect(h.gameplay().runtimeItems[0].description).toBe('Mine.');
  });
});
