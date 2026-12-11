import { describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRightPanel, renderInGame, type Gameplay } from '@/test/gamePanels';
import { EntityEquipped } from './EntityEquipped';
import type { Currency, Entity, GameLocation, Item, ItemInstance, Slot, Stat, World } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const PLAIN = 'data:image/png;base64,UExBSU4=';
const CURSED = 'data:image/png;base64,Q1VSU0Vk=';
const item = (id: string, name: string, over: Partial<Item> = {}): Item =>
  ({ id, name, modifiers: [], equipRequires: [], ...over });
const slots: Slot[] = [{ id: 'hand', name: 'Hand' }];
const items = [
  item('coin', 'Coin'),
  item('dagger', 'Dagger', { playerDescription: 'A short blade.', slotRule: { mode: 'either', slotIds: ['hand'] }, stackable: false }),
  item('charm', 'Cursed Charm', {
    playerDescription: 'It drains the wearer.', unidentifiedName: 'Dull Charm', unidentifiedDescription: 'It looks like tin.',
    slotRule: { mode: 'either', slotIds: ['hand'] }, stackable: false,
  }),
  // Shows the cursed art while the owner also owns the Coin.
  item('band', 'Pale Band', {
    slotRule: { mode: 'either', slotIds: ['hand'] }, stackable: false,
    images: [{ data: CURSED, requires: [{ all: [{ kind: 'item', id: 'coin', status: 'owned' }] }] }, { data: PLAIN }],
  }),
  item('crown', 'Old Crown', { stackable: false, bound: true }),
  // Shows the cursed art while the owner also owns the Coin.
  item('ring', 'Silver Ring', {
    icon: 'none',
    images: [{ data: CURSED, requires: [{ all: [{ kind: 'item', id: 'coin', status: 'owned' }] }] }, { data: PLAIN }],
  }),
];
const yard = { id: 'yard', name: 'Yard' } as GameLocation;
const hall = { id: 'hall', name: 'Hall' } as GameLocation;
const bram = { id: 'bram', name: 'Bram', locations: ['yard'] } as Entity;
const you = { kind: 'you' } as const;
const at = (id: string) => ({ kind: 'location', id }) as const;
const instance = (id: string, itemId: string, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, where: you, quantity: 1, visibility: 'visible', ...over });

const stage = (instances: ItemInstance[]) => ({
  world: { items, slots, entities: [bram], locations: [yard, hall] },
  turns: [{ narration: 'One.', turnId: 't1' }],
  seed: (g: Gameplay) => {
    g.setCurrentLocation(yard);
    g.setItemInstances(instances);
    g.setActiveTab('inventory');
  },
});

const region = () => screen.getByRole('region', { name: 'Your inventory' });

describe('Inventory tab — Money', () => {
  const MONEY: Currency = { id: 'crowns', name: 'Crowns', backing: { kind: 'items', items: [{ itemId: 'copper', worth: 1 }, { itemId: 'gold', worth: 100 }] } };
  const CREDITS: Currency = { id: 'credits', name: 'Credits', backing: { kind: 'stat', statId: 'funds' } };
  const GOATS: Currency = { id: 'goats', name: 'Goats', backing: { kind: 'name' } };
  const funds = (over: Partial<Stat> = {}): Stat => ({
    id: 'funds', name: 'Funds', type: 'number', description: '', min: 0, max: 1000, value: 40, regen: 0, descriptors: [], ...over,
  });
  const coins = [item('copper', 'Copper'), item('gold', 'Gold')];
  const money = () => screen.queryByRole('list', { name: 'Money' });
  const rows = () => within(money()!).getAllByRole('listitem').map((row) => row.textContent);
  const withMoney = (instances: ItemInstance[], world: Partial<World>, withItems = true) => {
    const base = stage(instances);
    return {
      ...base,
      world: { ...base.world, ...(withItems ? { items: [...items, ...coins] } : { items: [] }), ...world },
      seed: (g: Gameplay) => {
        base.seed(g);
        if (world.stats) g.setGlobalStats(world.stats.map((stat) => ({ ...stat, value: stat.value as number })));
      },
    };
  };

  it('shows an item and a stat balance, name-only left out', async () => {
    renderRightPanel({}, withMoney([instance('a', 'copper', { quantity: 105 })], { currencies: [CREDITS, GOATS, MONEY], stats: [funds()] }));
    await within(region()).findByRole('list', { name: 'Money' });
    expect(rows()).toEqual(['Credits40', 'Crowns1 Gold, 5 Copper']);
  });

  it('updates when items move', async () => {
    const harness = renderRightPanel({}, withMoney([instance('a', 'copper', { quantity: 7 }), instance('b', 'gold')], { currencies: [MONEY] }));
    await within(region()).findByRole('list', { name: 'Money' });
    expect(rows()).toEqual(['Crowns1 Gold, 7 Copper']);
    await act(async () => { harness.gameplay().setItemInstances([instance('a', 'copper', { quantity: 7 })]); });
    expect(rows()).toEqual(['Crowns7 Copper']);
  });

  it.each<[string, Partial<Stat>]>([
    ['hidden', { hidden: true }],
    ['gated-off', { enabledWhen: [{ all: [{ kind: 'opening', openings: [] }] }] }],
  ])('shows no row for a %s backing stat', async (_case, over) => {
    renderRightPanel({}, withMoney([instance('a', 'copper')], { currencies: [CREDITS, MONEY], stats: [funds(over)] }));
    await within(region()).findByRole('list', { name: 'Money' });
    expect(rows()).toEqual(['Crowns1 Copper']);
  });

  it('opens the tab in a world with money and no items', async () => {
    renderRightPanel({}, withMoney([], { currencies: [CREDITS], stats: [funds()] }, false));
    await within(region()).findByRole('list', { name: 'Money' });
    expect(rows()).toEqual(['Credits40']);
  });

  it('keeps three tabs in a world with no items and only a name-only Currency', async () => {
    renderRightPanel({}, withMoney([], { currencies: [GOATS] }, false));
    await screen.findByRole('tab', { name: 'Traits' });
    expect(screen.queryByRole('tab', { name: 'Inventory' })).toBeNull();
  });
});

describe('Inventory tab — Here', () => {
  it('shows a carried item’s worth from the world’s Currencies in its popup', async () => {
    const base = stage([instance('a', 'dagger')]);
    renderRightPanel({}, {
      ...base,
      world: {
        ...base.world,
        items: items.map((i) => (i.id === 'dagger' ? { ...i, value: 12, currencyId: 'goats' } : i)),
        currencies: [{ id: 'goats', name: 'Goats', backing: { kind: 'name' } }],
      },
    });
    await userEvent.click(await within(region()).findByRole('button', { name: 'Dagger' }));
    expect(within(await screen.findByRole('dialog')).getByText('Worth 12 Goats')).toBeInTheDocument();
  });

  it('lists the visible Item Instances lying at the location and omits hidden ones and other places', async () => {
    renderRightPanel({}, stage([
      instance('a', 'coin', { where: at('yard'), quantity: 4 }),
      instance('b', 'dagger', { where: at('yard'), visibility: 'hidden' }),
      instance('c', 'dagger', { where: at('hall') }),
      instance('d', 'coin'),
    ]));
    const here = await screen.findByRole('list', { name: 'Lying here' });
    expect(within(here).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Coin×4']);
    expect(within(region()).queryByText('Dagger')).not.toBeInTheDocument();
  });

  it("draws what lies here in its own card, named for the location, outside the player's card", async () => {
    renderRightPanel({}, stage([instance('a', 'coin', { where: at('yard') })]));
    const card = await screen.findByRole('region', { name: 'Here' });
    expect(within(card).getByRole('button', { name: 'Yard' })).toBeInTheDocument();
    expect(region()).not.toContainElement(card);
    expect(within(region()).queryByText('Coin')).not.toBeInTheDocument();
  });

  it('picks up a single Item Instance at once, and one of a stack through its count', async () => {
    const h = renderRightPanel({}, stage([instance('a', 'dagger', { where: at('yard') }), instance('b', 'coin', { where: at('yard'), quantity: 3 })]));
    await userEvent.click(await screen.findByRole('button', { name: 'Pick Up Dagger' }));
    expect(h.gameplay().itemInstances.find((c) => c.id === 'a')?.where).toEqual(you);
    await userEvent.click(screen.getByRole('button', { name: 'Pick Up Coin' }));
    await userEvent.click(screen.getByRole('button', { name: 'Pick Up' }));
    expect(h.gameplay().itemInstances.filter((c) => c.item.kind === 'item' && c.item.itemId === 'coin').map((c) => [c.where.kind, c.quantity]))
      .toEqual([['location', 2], ['you', 1]]);
  });

  it('deletes a single Item Instance at once, and part of a stack through its count', async () => {
    const h = renderRightPanel({}, stage([instance('a', 'dagger', { where: at('yard') }), instance('b', 'coin', { where: at('yard'), quantity: 3 }), instance('c', 'coin')]));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Dagger' }));
    expect(h.gameplay().itemInstances.some((c) => c.id === 'a')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Delete Coin' }));
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Quantity' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '2');
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(h.gameplay().itemInstances.map((c) => [c.id, c.where.kind, c.quantity])).toEqual([['b', 'location', 1], ['c', 'you', 1]]);
  });

  it('offers no Delete on a carried item', async () => {
    renderRightPanel({}, stage([instance('c', 'coin')]));
    await within(region()).findByText('Coin');
    expect(screen.queryByRole('button', { name: 'Delete Coin' })).not.toBeInTheDocument();
  });

  it('picks up a Bound Item Instance, which then cannot be dropped', async () => {
    const h = renderRightPanel({}, stage([instance('k', 'crown', { where: at('yard') })]));
    await userEvent.click(await screen.findByRole('button', { name: 'Pick Up Old Crown' }));
    expect(h.gameplay().itemInstances).toEqual([instance('k', 'crown')]);
    expect(await screen.findByRole('button', { name: 'Drop Old Crown: Bound' })).toBeDisabled();
  });

  it('says nothing lies here when only hidden Item Instances do', async () => {
    renderRightPanel({}, stage([instance('b', 'dagger', { where: at('yard'), visibility: 'hidden' })]));
    expect(await screen.findByText('Nothing lies here.')).toBeInTheDocument();
  });

  it('never shows a hidden owned Item Instance', async () => {
    renderRightPanel({}, stage([instance('x', 'dagger', { visibility: 'hidden' }), instance('c', 'coin')]));
    await screen.findByText('Coin');
    expect(screen.queryByText('Dagger')).not.toBeInTheDocument();
  });
});

describe('Earlier pages', () => {
  const MONEY: Currency = { id: 'crowns', name: 'Crowns', backing: { kind: 'items', items: [{ itemId: 'copper', worth: 1 }] } };
  const turns = [
    { narration: 'One.', turnId: 't1', itemInstances: [instance('d', 'dagger'), instance('c', 'copper', { quantity: 3 }), instance('r', 'coin', { where: at('yard') })] },
    { narration: 'Two.', turnId: 't2', itemInstances: [instance('c', 'copper', { quantity: 9 })] },
  ];
  const world = { items: [...items, item('copper', 'Copper')], slots, entities: [bram], locations: [yard], currencies: [MONEY] };
  const seed = (g: Gameplay) => {
    g.setCurrentLocation(yard);
    g.setItemInstances(turns[1].itemInstances);
    g.setActiveTab('inventory');
  };

  it("shows that page's carried items, money and what lies here, not the current ones", async () => {
    renderRightPanel({}, { world, turns, page: 1, seed });
    await within(region()).findByRole('button', { name: 'Dagger' });
    expect(within(screen.getByRole('list', { name: 'Money' })).getAllByRole('listitem').map((row) => row.textContent)).toEqual(['Crowns3 Copper']);
    expect(within(screen.getByRole('list', { name: 'Lying here' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Coin']);
  });

  it('shows the current items and money on the current page', async () => {
    renderRightPanel({}, { world, turns, page: 2, seed });
    await within(region()).findByText('Copper');
    expect(within(screen.getByRole('list', { name: 'Money' })).getAllByRole('listitem').map((row) => row.textContent)).toEqual(['Crowns9 Copper']);
    expect(within(region()).queryByText('Dagger')).not.toBeInTheDocument();
  });

  it("shows that page's equipped items under Equipped", async () => {
    const worn = (itemId: string, id: string) => instance(id, itemId, { where: { kind: 'entity', id: 'bram' }, equipped: { slotId: 'hand', order: 1 } });
    renderInGame(<EntityEquipped entity={bram} />, {
      world, page: 1,
      turns: [{ narration: 'One.', turnId: 't1', itemInstances: [worn('dagger', 'a')] }, { narration: 'Two.', turnId: 't2', itemInstances: [worn('charm', 'b')] }],
      seed: (g) => g.setItemInstances([worn('charm', 'b')]),
    });
    const list = await screen.findByRole('region', { name: 'Equipped' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['DaggerHand']);
  });
});

describe('Inventory tab — thumbnails', () => {
  it('picks the item image through its rules for each Item Instance (Q113)', async () => {
    const withBackingItem = renderRightPanel({}, stage([instance('r', 'ring'), instance('c', 'coin')]));
    const row = (await screen.findByText('Silver Ring')).closest('li')!;
    expect(row.querySelector('img')).toHaveAttribute('src', CURSED);
    withBackingItem.unmount();
    renderRightPanel({}, stage([instance('r', 'ring')]));
    const bare = (await screen.findByText('Silver Ring')).closest('li')!;
    expect(bare.querySelector('img')).toHaveAttribute('src', PLAIN);
  });

  it('shows no thumbnail on a row whose item has no image', async () => {
    renderRightPanel({}, stage([instance('c', 'coin')]));
    expect((await screen.findByText('Coin')).closest('li')!.querySelector('img')).toBeNull();
  });
});

describe('Entity Equipped', () => {
  const show = (instances: ItemInstance[]) => renderInGame(<EntityEquipped entity={bram} />, {
    world: { items, slots, entities: [bram], locations: [yard] },
    seed: (g) => g.setItemInstances(instances),
  });
  const bramHas = (id: string, itemId: string, over: Partial<ItemInstance> = {}) =>
    instance(id, itemId, { where: { kind: 'entity', id: 'bram' }, ...over });

  it("lists an entity's equipped items with their slot and none of its carried items", async () => {
    show([bramHas('a', 'dagger', { equipped: { slotId: 'hand', order: 1 } }), bramHas('b', 'coin', { quantity: 9 })]);
    const list = await screen.findByRole('region', { name: 'Equipped' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['DaggerHand']);
    expect(screen.queryByText('Coin')).not.toBeInTheDocument();
  });

  it('shows the derived icon on the row and in the popup header', async () => {
    show([bramHas('a', 'dagger', { equipped: { slotId: 'hand', order: 1 } })]);
    const name = await screen.findByRole('button', { name: 'Dagger' });
    expect(name.closest('li')!.querySelector('[data-item-icon]')).toHaveAttribute('data-item-icon', 'dagger');
    await userEvent.click(name);
    const header = within(await screen.findByRole('dialog')).getByRole('heading', { name: 'Dagger' }).parentElement!;
    expect(header.querySelector('[data-item-icon]')).toHaveAttribute('data-item-icon', 'dagger');
  });

  it("shows a worn runtime item with its name, its Slot Rule's slot, and that slot's icon", async () => {
    renderInGame(<EntityEquipped entity={bram} />, {
      world: { items, slots, entities: [bram], locations: [yard] },
      seed: (g) => {
        g.setRuntimeItems([{ id: 'rt', name: 'Whisper', slotRule: { mode: 'either', slotIds: ['hand'] } }]);
        g.setItemInstances([instance('a', 'x', { item: { kind: 'runtime', runtimeItemId: 'rt' }, where: { kind: 'entity', id: 'bram' }, equipped: { slotId: 'hand', order: 1 } })]);
      },
    });
    const list = await screen.findByRole('region', { name: 'Equipped' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['WhisperHand']);
    expect(within(list).getByRole('button', { name: 'Whisper' }).closest('li')!.querySelector('[data-item-icon]')).toHaveAttribute('data-item-icon', 'sword');
  });

  it('derives an unidentified item’s row icon from its unidentified face', async () => {
    show([bramHas('a', 'charm', { state: { unidentified: true }, equipped: { slotId: 'hand', order: 1 } })]);
    const row = (await screen.findByRole('button', { name: 'Dull Charm' })).closest('li')!;
    expect(row.querySelector('[data-item-icon]')).toBeInTheDocument();
    expect(row.querySelector('img')).toBeNull();
  });

  it('opens a worn item’s popup, with its description and no carried item', async () => {
    show([bramHas('a', 'dagger', { equipped: { slotId: 'hand', order: 1 } }), bramHas('b', 'coin')]);
    await userEvent.click(await screen.findByRole('button', { name: 'Dagger' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('heading', { name: 'Dagger' })).toBeInTheDocument();
    expect(dialog.getByText('A short blade.')).toBeInTheDocument();
    expect(dialog.queryByText('Coin')).not.toBeInTheDocument();
  });

  it('shows a worn item’s worth in its popup', async () => {
    renderInGame(<EntityEquipped entity={bram} />, {
      world: {
        items: items.map((i) => (i.id === 'dagger' ? { ...i, value: 12, currencyId: 'goats' } : i)), slots, entities: [bram], locations: [yard],
        currencies: [{ id: 'goats', name: 'Goats', backing: { kind: 'name' } }],
      },
      seed: (g) => g.setItemInstances([bramHas('a', 'dagger', { equipped: { slotId: 'hand', order: 1 } })]),
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Dagger' }));
    expect(within(await screen.findByRole('dialog')).getByText('Worth 12 Goats')).toBeInTheDocument();
  });

  it('keeps a worn unidentified item on its unidentified face in the popup', async () => {
    show([bramHas('a', 'charm', { state: { unidentified: true }, equipped: { slotId: 'hand', order: 1 } })]);
    await userEvent.click(await screen.findByRole('button', { name: 'Dull Charm' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('It looks like tin.')).toBeInTheDocument();
    expect(dialog.textContent).not.toContain('Cursed Charm');
  });

  it('shows the image the rules pick for the entity wearing the item', async () => {
    const band = bramHas('a', 'band', { equipped: { slotId: 'hand', order: 1 } });
    show([band, bramHas('b', 'coin')]);
    await userEvent.click(await screen.findByRole('button', { name: 'Pale Band' }));
    expect(within(await screen.findByRole('dialog')).getByAltText('Pale Band')).toHaveAttribute('src', CURSED);
  });

  it('shows the image the rules fall back to when the entity lacks what they need', async () => {
    show([bramHas('a', 'band', { equipped: { slotId: 'hand', order: 1 } }), instance('b', 'coin')]);
    await userEvent.click(await screen.findByRole('button', { name: 'Pale Band' }));
    expect(within(await screen.findByRole('dialog')).getByAltText('Pale Band')).toHaveAttribute('src', PLAIN);
  });

  it('leaves out a hidden equipped item, and draws nothing when nothing visible is equipped', async () => {
    const h = show([bramHas('a', 'dagger', { visibility: 'hidden', equipped: { slotId: 'hand', order: 1 } }), bramHas('b', 'coin')]);
    await Promise.resolve();
    expect(h.container.querySelector('section')).toBeNull();
  });
});
