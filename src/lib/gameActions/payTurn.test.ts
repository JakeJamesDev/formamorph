// @vitest-environment jsdom
import { toast } from 'react-toastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewGamePicks } from '@/lib/newGamePicks';
import { harborWorld } from '@/test/harborWorld';
import { playedGame, playedGameSuite, reopened, type PlayedGame, type PlayedGameOptions } from '@/test/playedGame';
import type { Currency, Entity, Item, Placement, PlayerStat, World } from '@/types';

/** Paying in a played game: the Inventory pass's reply through the turn commit, against the stat pass beside it. */

vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
}));
playedGameSuite();
beforeEach(() => {
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.info).mockClear();
});

const stat = (id: string, name: string, value: number): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [] });
const funds = stat('funds', 'Funds', 50);
const vigor = stat('vigor', 'Vigor', 50);
const CREDITS: Currency = { id: 'credits', name: 'Credits', backing: { kind: 'stat', statId: 'funds' } };
const backingItem = (id: string, name: string, scripts: Item['scripts'] = []): Item =>
  ({ id, name, stackable: true, modifiers: [], equipRequires: [], scripts });
// Losing a Gold lowers Vigor through the coin's own When Lost script.
const gold = backingItem('gold', 'Gold', [{ id: 'gold-lost', timing: 'lost', code: 'stats.Vigor.value -= 1;' }]);
const copper = backingItem('copper', 'Copper');
const MONEY: Currency = { id: 'coin', name: 'Coin', backing: { kind: 'items', items: [{ itemId: 'copper', worth: 1 }, { itemId: 'gold', worth: 100 }] } };
const purse = (quantity: number): Placement => ({ id: 'purse', source: { kind: 'item', itemId: 'gold' }, where: { kind: 'you' }, quantity });

const guard = { id: 'guard', name: 'Guard', description: 'A bored guard.', locations: ['harbor'] } as Entity;

const statWorld = (entities: Entity[] = []): World => ({ ...harborWorld({ stats: [funds, vigor], entities }), currencies: [CREDITS] });
const itemWorld = (entities: Entity[] = []): World => ({
  ...harborWorld({ stats: [vigor], entities }), items: [gold, copper], currencies: [MONEY], placements: [purse(1)],
});

const pay = (owner: string, to: string, price: string) => JSON.stringify({ operations: [{ op: 'pay', item: '', quantity: 1, owner, to, price }] });

let game: PlayedGame;
const gameplay = () => game.state();
const statNow = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;
const moneyOf = (where: string) => Object.fromEntries(gameplay().itemInstances
  .filter((c) => (c.where.kind === 'entity' ? c.where.id : c.where.kind) === where)
  .map((c) => [c.item.kind === 'item' ? c.item.itemId : '', c.quantity]));
const expectNoToast = () => {
  expect(toast.error).not.toHaveBeenCalled();
  expect(toast.info).not.toHaveBeenCalled();
  expect(game.effects.filter((effect) => effect.startsWith('notice:'))).toEqual([]);
};

async function playOneTurn(world: World, inventory: string, picks: NewGamePicks = {}, replies: PlayedGameOptions['replies'] = {}) {
  game = playedGame(world, {
    settings: { concurrentTurnRequests: true },
    replies: { inventory, stats: '{"Global Stats": {"Vigor": 0, "Vigor max": 0}}', narration: 'You press the money into the waiting hand.', ...replies },
  });
  game.start(picks);
  await game.send('I pay.');
}

const wren = { id: 'l-wren', name: 'Wren', persona: true } as Entity;

describe('a stat Currency', () => {
  it('moves the stat once, and the stat request omits it while the Inventory pass is due', async () => {
    await playOneTurn(statWorld(), pay('you', 'the harbor guard', '30'));
    expect(statNow('funds')).toBe(20);
    expect(game.calls('inventory')).toBe(1);
    expect(game.bodies('stats')[0]).toContain('Vigor');
    expect(game.bodies('stats')[0]).not.toContain('Funds');
    // The move shows on the bar like any stat move of the turn.
    expect(JSON.stringify(gameplay().statDeltas.held)).toMatch(/funds":-30/i);
  });

  it('charges once when the stat pass names the stat anyway', async () => {
    await playOneTurn(statWorld(), pay('you', '', '30'), {}, { stats: '{"Global Stats": {"Vigor": 0, "Vigor max": 0, "Funds": -30, "Funds max": 0}}' });
    expect(statNow('funds')).toBe(20);
  });

  it('charges once across a stats re-roll', async () => {
    await playOneTurn(statWorld(), pay('you', '', '30'));
    expect(statNow('funds')).toBe(20);
    await game.rerollStats();
    expect(statNow('funds')).toBe(20);
    expect(game.calls('inventory')).toBe(1);
    expect(game.bodies('stats')[1]).not.toContain('Funds');
  });

  it('settles income with no payer', async () => {
    await playOneTurn(statWorld(), pay('', 'you', '30'));
    expect(statNow('funds')).toBe(80);
  });

  it('never reads the player as income: a name of the player pays', async () => {
    const withPlayer = statWorld();
    const reply = pay('You', '', '30');
    await playOneTurn(withPlayer, reply);
    expect(statNow('funds')).toBe(20);
  });

  // A held library persona gives the Custom Persona entity its name, and the entity keeps its own aliases.
  it.each([
    ['its own name while the library does not hold the picked persona', 'Ash', undefined],
    ["the held library persona's name", 'Wren', wren],
    ['its own alias beside the held library persona', 'the courier', wren],
  ])('charges the Custom Persona entity by %s (Q81)', async (_case, payer, libraryEntity) => {
    const ash = { id: 'ash', name: 'Ash', aliases: ['the courier'], customPersona: true, stats: [stat('funds', 'Funds', 50)] } as Entity;
    const world: World = { ...harborWorld({ stats: [vigor], entities: [ash] }), currencies: [CREDITS] };
    await playOneTurn(world, pay(payer, 'the harbor guard', '30'), { persona: { ref: { source: 'library', entityId: 'l-wren' }, libraryEntity } });
    expect(gameplay().entityStats.ash?.find((s) => s.id === 'funds')?.value).toBe(20);
  });

  it('refuses what the player cannot afford: state unchanged, a diagnostic, and no toast', async () => {
    await playOneTurn(statWorld(), pay('you', '', '51'));
    expect(JSON.stringify(gameplay().logEntries)).toContain('skipped pay');
    expect(statNow('funds')).toBe(50);
    expectNoToast();
  });

  it('runs the pass in a world with a Currency and no items', async () => {
    await playOneTurn(statWorld(), JSON.stringify({ operations: [] }));
    expect(statWorld().items ?? []).toEqual([]);
    expect(game.calls('inventory')).toBe(1);
  });

  it('runs no pass for a name-only Currency alone', async () => {
    const goats: Currency = { id: 'goats', name: 'Goats', backing: { kind: 'name' } };
    await playOneTurn({ ...harborWorld({ stats: [vigor] }), currencies: [goats] }, JSON.stringify({ operations: [] }));
    expect(game.calls('inventory')).toBe(0);
  });

  it('keeps the stat in the request of a world with no Currency that names it', async () => {
    await playOneTurn({ ...harborWorld({ stats: [funds, vigor] }) }, JSON.stringify({ operations: [] }));
    expect(game.bodies('stats')[0]).toContain('Funds');
  });
});

describe('an Items Currency', () => {
  it('pays with change through ordinary ops, and the item fires its When Lost script', async () => {
    await playOneTurn(itemWorld([guard]), pay('you', 'Guard', '5 Copper'));
    expect(moneyOf('you')).toEqual({ copper: 95 });
    // The Guard holds no Placement of an item, so it is untracked and keeps nothing.
    expect(moneyOf('guard')).toEqual({});
    expect(statNow('vigor')).toBe(49);
  });

  it('adds a bounty as coins', async () => {
    await playOneTurn(itemWorld(), pay('', 'you', '2 Gold, 3 Copper'));
    expect(moneyOf('you')).toEqual({ gold: 3, copper: 3 });
  });

  it('refuses a payment the items cannot cover, and moves none', async () => {
    await playOneTurn(itemWorld(), pay('you', '', '2 Gold'));
    expect(JSON.stringify(gameplay().logEntries)).toContain('skipped pay');
    expect(moneyOf('you')).toEqual({ gold: 1 });
  });

  it('pays from a save made before paying existed', async () => {
    await playOneTurn(itemWorld(), JSON.stringify({ operations: [] }));
    const save = await game.save();
    const keys = Object.keys(save).sort();
    game.unmount();

    game = await reopened(save, itemWorld(), { replies: { inventory: pay('you', '', '5 Copper') } });
    await game.send('I pay.');
    expect(moneyOf('you')).toEqual({ copper: 95 });
    expect(Object.keys(await game.save('After')).sort()).toEqual(keys);
  });
});

describe('a script pay then a pass pay in one turn', () => {
  const scriptPays = (code: string): Pick<World, 'scripts'> => ({ scripts: [{ id: 'toll', timing: 'before', code }] });

  it('settles both from a stat Currency', async () => {
    await playOneTurn({ ...statWorld(), ...scriptPays('currencies.Credits.pay(persona, null, 10);') }, pay('you', '', '30'));
    expect(statNow('funds')).toBe(10);
  });

  it("refuses the pass pay the script's pay left too little for", async () => {
    await playOneTurn({ ...statWorld(), ...scriptPays('currencies.Credits.pay(persona, null, 10);') }, pay('you', '', '45'));
    expect(statNow('funds')).toBe(40);
  });

  it('settles both from an Items Currency, spending the change the script made', async () => {
    await playOneTurn({ ...itemWorld(), ...scriptPays('currencies.Coin.pay(persona, null, 10);') }, pay('you', '', '30 Copper'));
    expect(moneyOf('you')).toEqual({ copper: 60 });
  });
});

describe('a buy at the turn commit', () => {
  const sword: Item = { ...backingItem('sword', 'Iron Sword'), stackable: false, value: 150, currencyId: 'coin' };
  const tonic: Item = { ...backingItem('tonic', 'Tonic'), value: 30, currencyId: 'credits' };
  const merchant = { id: 'merchant', name: 'Merchant', description: 'A shrewd merchant.', locations: ['harbor'] } as Entity;
  const stock = (itemId: string): Placement => ({ id: `stock-${itemId}`, source: { kind: 'item', itemId }, where: { kind: 'entity', id: 'merchant' }, quantity: 1 });
  const shop = (quantity: number): World => ({
    ...harborWorld({ stats: [vigor], entities: [merchant] }), items: [gold, copper, sword], currencies: [MONEY], placements: [purse(quantity), stock('sword')],
  });
  const buy = (over: Record<string, unknown> = {}) => JSON.stringify({ operations: [{ op: 'buy', item: 'Iron Sword', quantity: 1, owner: 'Merchant', to: 'you', ...over }] });

  it('moves items and item together, and the items fire their When Lost script', async () => {
    await playOneTurn(shop(2), buy());
    expect(moneyOf('you')).toEqual({ sword: 1, copper: 50 });
    expect(moneyOf('merchant')).toEqual({});
    expect(statNow('vigor')).toBe(49);
  });

  it('counts a price the story states over Value', async () => {
    await playOneTurn(shop(1), buy({ price: '40 Copper' }), {}, { narration: 'You press forty copper into the waiting hand.' });
    expect(moneyOf('you')).toEqual({ sword: 1, copper: 60 });
  });

  it('charges Value for a price the turn never states, so one past the purse still buys', async () => {
    await playOneTurn(shop(2), buy({ price: '4 Gold' }));
    expect(moneyOf('you')).toEqual({ sword: 1, copper: 50 });
  });

  it('refuses what the player cannot afford: neither moves, a diagnostic, and no toast', async () => {
    await playOneTurn(shop(1), buy());
    expect(JSON.stringify(gameplay().logEntries)).toContain('skipped buy');
    expect(moneyOf('you')).toEqual({ gold: 1 });
    expect(moneyOf('merchant')).toEqual({ sword: 1 });
    expectNoToast();
  });

  it('moves a stat and the item once, across a stats re-roll', async () => {
    const world: World = { ...harborWorld({ stats: [funds, vigor], entities: [merchant] }), items: [tonic], currencies: [CREDITS], placements: [stock('tonic')] };
    await playOneTurn(world, JSON.stringify({ operations: [{ op: 'buy', item: 'Tonic', quantity: 1, owner: 'Merchant', to: 'you' }] }));
    expect(statNow('funds')).toBe(20);
    expect(moneyOf('you')).toEqual({ tonic: 1 });
    await game.rerollStats();
    expect(statNow('funds')).toBe(20);
    expect(moneyOf('you')).toEqual({ tonic: 1 });
  });

  it('pays the player for a sale', async () => {
    const world: World = { ...shop(0), placements: [{ id: 'mine', source: { kind: 'item', itemId: 'sword' }, where: { kind: 'you' }, quantity: 1 }] };
    await playOneTurn(world, buy({ owner: 'you', to: 'Merchant' }));
    expect(moneyOf('you')).toEqual({ gold: 1, copper: 50 });
    expect(moneyOf('merchant')).toEqual({ sword: 1 });
  });
});
