/** The Inventory pass's pays and buys: what a reply's money says, and how it settles (Q56, Q68). */
import { i18n } from '@/i18n/instance';
import { slotOwnerKey, type SlotOwner } from '@/lib/bodies';
import { currencyOf, isRefusal, refuse, type Refusal, type RefusalWhy } from '@/lib/currency';
import { applyPaymentStats, moneyReading, planPayment } from '@/lib/currency/payment';
import { namesMoney, quoteBuy, readStatedPrice, type BuyQuote, type StatedPrice } from '@/lib/currency/price';
import { readStoryPrices } from '@/lib/currency/storyPrice';
import type { TriggerPurchase } from '@/lib/triggerArgs';
import type { Currency, InventoryPassOp, ItemInstance, ItemInstanceWhere } from '@/types';
import { authoredNamed, candidates, distribute, gainId, itemIdentity, itemNameKey, listedName, opLabel, ownerOf, partyOf, runOps, skip, type PassRun } from './passRun';

/** The Logs line for a pay or buy that money refused; its English equals the skip label and the script's `reason`. */
export function refusalLine(label: string, why: RefusalWhy): string {
  switch (why.kind) {
    case 'cantMake': return i18n.t(($) => $.game.inventoryLog.pass.refusal.cantMake, { label, amount: why.amount });
    case 'payerHas': return i18n.t(($) => $.game.inventoryLog.pass.refusal.payerHas, { label, amount: why.amount, has: why.has });
    case 'itemsCover': return i18n.t(($) => $.game.inventoryLog.pass.refusal.itemsCover, { label, amount: why.amount, cover: why.cover });
    case 'cantMakeChange': return i18n.t(($) => $.game.inventoryLog.pass.refusal.cantMakeChange, { label, amount: why.amount });
    case 'cantMakeForPayee': return i18n.t(($) => $.game.inventoryLog.pass.refusal.cantMakeForPayee, { label, amount: why.amount });
    case 'noBalance': return i18n.t(($) => $.game.inventoryLog.pass.refusal.noBalance, { label });
    case 'noDecrease': return i18n.t(($) => $.game.inventoryLog.pass.refusal.noDecrease, { label, stat: why.statId });
    case 'spendsLess': return i18n.t(($) => $.game.inventoryLog.pass.refusal.spendsLess, { label, amount: why.amount, has: why.has });
    case 'noIncrease': return i18n.t(($) => $.game.inventoryLog.pass.refusal.noIncrease, { label, stat: why.statId });
    case 'noParties': return i18n.t(($) => $.game.inventoryLog.pass.refusal.noParties, { label });
    case 'payerReceives': return i18n.t(($) => $.game.inventoryLog.pass.refusal.payerReceives, { label });
    case 'noAmount': return i18n.t(($) => $.game.inventoryLog.pass.refusal.noAmount, { label, amount: why.amount });
    case 'statesNoPrice': return i18n.t(($) => $.game.inventoryLog.pass.refusal.statesNoPrice, { label });
    case 'noCurrencyNamed': return i18n.t(($) => $.game.inventoryLog.pass.refusal.noCurrencyNamed, { label, name: why.name });
    case 'partNoAmount': return i18n.t(($) => $.game.inventoryLog.pass.refusal.partNoAmount, { label, part: why.part });
    case 'partNamesNoMoney': return i18n.t(($) => $.game.inventoryLog.pass.refusal.partNamesNoMoney, { label, part: why.part });
    case 'noMoneyNamed': return i18n.t(($) => $.game.inventoryLog.pass.refusal.noMoneyNamed, { label, word: why.word });
    case 'worldNoCurrency': return i18n.t(($) => $.game.inventoryLog.pass.refusal.worldNoCurrency, { label });
    case 'fitsMany': return i18n.t(($) => $.game.inventoryLog.pass.refusal.fitsMany, { label, price: why.price });
    case 'drawsMany': return i18n.t(($) => $.game.inventoryLog.pass.refusal.drawsMany, { label, price: why.price });
    case 'priceNoAmount': return i18n.t(($) => $.game.inventoryLog.pass.refusal.priceNoAmount, { label, price: why.price });
    case 'priceNotWhole': return i18n.t(($) => $.game.inventoryLog.pass.refusal.priceNotWhole, { label, price: why.price });
    case 'hasNoPrice': return i18n.t(($) => $.game.inventoryLog.pass.refusal.hasNoPrice, { label });
    case 'amountNotWhole': return i18n.t(($) => $.game.inventoryLog.pass.refusal.amountNotWhole, { label, amount: why.amount });
  }
}

/** Moves the money, or answers why it can't move. */
function movePayment(pass: PassRun, currency: Currency, payer: SlotOwner | null, payee: SlotOwner | null, amount: number): Refusal | null {
  const { scene: { money }, moneyStats: stats, moneyNames } = pass;
  if (!money || !stats) return refuse({ kind: 'worldNoCurrency' });
  const reading = moneyReading(money, stats);
  const plan = planPayment(currency, payer, payee, amount, reading.stateOver(pass.list), moneyNames);
  if (!plan.settled) return plan;
  if (plan.ops.length) runOps(pass, plan.ops);
  pass.moneyStats = applyPaymentStats(stats, plan.stats, reading.playerOwner);
  return null;
}

const payLabel = (op: InventoryPassOp) => opLabel('pay', op.price ?? '');

/** The words of a pay's sum. A reply can name the money as the item or the currency alone, with how many as a quantity above 1. */
const payPrice = (op: InventoryPassOp) => op.price || op.item || (op.currency && op.quantity > 1 ? String(op.quantity) : '');

/** The money word a bare price counts: the `currency` cell, else the money in `item` (Q80). */
const payNamed = (pass: PassRun, op: InventoryPassOp) => op.currency?.trim() || (op.price && op.item ? listedName(pass, op.item) : '');

const statedPay = (pass: PassRun, op: InventoryPassOp): StatedPrice =>
  readStatedPrice(payPrice(op), payNamed(pass, op), pass.moneyCurrencies, pass.moneyNames, op.quantity > 1 ? op.quantity : undefined);

const partyKey = (pass: PassRun, name: string) => { const party = partyOf(pass, name); return party && slotOwnerKey(party); };

/** Whether a pay and a buy can be one trade: they name a party in common, or the pay leaves one out. */
const sharesParty = (pass: PassRun, pay: InventoryPassOp, buy: InventoryPassOp): boolean =>
  [partyKey(pass, pay.owner), partyKey(pass, pay.to)].some((side) => !side || side === partyKey(pass, buy.owner) || side === partyKey(pass, buy.to));

/**
 * `ops` less the prices the turn's story never states, so a buy of an item with a worth charges that worth. A pay
 * beside such a buy goes too, since its sum would price the buy (Q71).
 */
export function guardPrices(pass: PassRun, ops: readonly InventoryPassOp[]): InventoryPassOp[] {
  const { moneyCurrencies, moneyNames, scene: { story } } = pass;
  const states = story && readStoryPrices(story, moneyCurrencies, moneyNames);
  if (!states) return [...ops];
  /** A buy's quote from its item's worth alone, or null when that settles nothing. */
  const listedQuote = (buy: InventoryPassOp) => {
    const item = authoredNamed(pass, buy.item);
    const quote = item?.value === undefined ? null : quoteBuy({ quantity: buy.quantity }, item, moneyCurrencies, moneyNames);
    return quote && !isRefusal(quote) ? quote : null;
  };
  const listed = ops.flatMap((op) => {
    const quote = op.op === 'buy' ? listedQuote(op) : null;
    return quote ? [{ buy: op, quote }] : [];
  });
  const pricedAt = (buy: InventoryPassOp) => {
    const stated = buy.price ? quoteBuy(buy, authoredNamed(pass, buy.item), moneyCurrencies, moneyNames) : null;
    return stated && !isRefusal(stated) && stated.kind === 'priced' ? stated : undefined;
  };
  /** Whether the story states one sum for all the reply's buys in a Currency: "sixty for the pair". */
  const statesTotal = (currency: Currency) => {
    const prices = ops.flatMap((op) => (op.op === 'buy' ? pricedAt(op) ?? [] : [])).filter((price) => price.currency === currency);
    return prices.length > 1 && states({ words: '', amount: prices.reduce((sum, price) => sum + price.amount, 0) }, 1);
  };
  return ops.flatMap((op) => {
    if (op.op === 'pay') {
      const stated = statedPay(pass, op);
      if (isRefusal(stated)) return [op];
      const trades = listed.filter(({ buy, quote }) => quote.currency === stated.currency && sharesParty(pass, op, buy));
      const price = { words: payPrice(op), count: op.quantity, amount: stated.amount };
      if (!trades.length || trades.some(({ buy }) => states(price, buy.quantity))) return [op];
      skip(pass, i18n.t(($) => $.game.inventoryLog.pass.sumNotTold, { label: payLabel(op) }));
      return [];
    }
    const quote = op.price ? listed.find(({ buy }) => buy === op)?.quote : undefined;
    if (!quote || !op.price) return [op];
    const stated = pricedAt(op);
    const amount = stated?.amount;
    if (states({ words: op.price, amount }, op.quantity) || (stated && statesTotal(stated.currency))) return [op];
    const { price, currency: _currency, ...unpriced } = op;
    if (quote.kind !== 'priced' || quote.amount !== amount) {
      skip(pass, i18n.t(($) => $.game.inventoryLog.pass.priceNotTold, { label: opLabel('buy', op.item), price }));
    }
    return [unpriced];
  });
}

/** Settles one pay and answers the Currencies it governs (Q56, Q76). */
function settlePay(pass: PassRun, op: InventoryPassOp): readonly Currency[] {
  const { moneyCurrencies, moneyNames } = pass;
  if (!pass.scene.money) {
    skip(pass, refusalLine(payLabel(op), { kind: 'worldNoCurrency' }));
    return [];
  }
  // A refused pay from a stray line governs nothing; one that states a price or charges the player governs all the money.
  const governedWhenRefused = () => (!op.price && partyOf(pass, op.owner)?.kind !== 'you' ? [] : moneyCurrencies);
  // A pay names no item, so one that names anything but money is talk about a price (Q70).
  if (op.item && !namesMoney(listedName(pass, op.item), moneyCurrencies, moneyNames)) {
    skip(pass, i18n.t(($) => $.game.inventoryLog.pass.notMoney, { label: payLabel(op), item: op.item }));
    return governedWhenRefused();
  }
  const stated = statedPay(pass, op);
  if (isRefusal(stated)) {
    skip(pass, refusalLine(payLabel(op), stated.why));
    return governedWhenRefused();
  }
  const payer = partyOf(pass, op.owner);
  const payee = partyOf(pass, op.to);
  const refused = movePayment(pass, stated.currency, payer, payee, stated.amount);
  if (refused) skip(pass, refusalLine(payLabel(op), refused.why));
  return payer || payee ? [stated.currency] : [];
}

/** Settles one buy: the money and the item apply together, or nothing changes and it logs why (Q69). */
function settleBuy(pass: PassRun, op: InventoryPassOp, quote: BuyQuote): void {
  const label = opLabel('buy', op.item);
  if (isRefusal(quote)) {
    skip(pass, refusalLine(label, quote.why));
    return;
  }
  const seller = partyOf(pass, op.owner);
  const buyer = partyOf(pass, op.to);
  const sold = seller?.kind === 'you';
  if (!buyer && !sold) {
    skip(pass, i18n.t(($) => $.game.inventoryLog.pass.nothingNamedToBuy, { label, name: op.to }));
    return;
  }
  if (buyer && seller && slotOwnerKey(buyer) === slotOwnerKey(seller)) {
    skip(pass, i18n.t(($) => $.game.inventoryLog.pass.sellsToItself, { label, owner: op.owner }));
    return;
  }
  const before = { list: pass.list, runtimeItems: pass.runtimeItems, moneyStats: pass.moneyStats, lines: pass.diagnostics.length, uses: pass.itemUses.length, fired: pass.events.length };
  /** Puts the pass back as the buy found it and logs `line`, a whole skip line. */
  const undo = (line: string) => {
    pass.list = before.list;
    pass.runtimeItems = before.runtimeItems;
    pass.moneyStats = before.moneyStats;
    pass.diagnostics.length = before.lines;
    pass.itemUses.length = before.uses;
    pass.events.length = before.fired;
    skip(pass, line);
  };
  const key = itemNameKey(listedName(pass, op.item));
  const visibleAt = (where: ItemInstanceWhere) => candidates(pass, key, where, 'transfer').filter((instance) => instance.visibility === 'visible');
  const sellerPlace = seller ?? ownerOf(pass, op.owner);
  const held = sellerPlace ? visibleAt(sellerPlace) : [];
  // The new-instance rule stocks shops, so a player sells only what they hold (Q63).
  if (sold && held.reduce((sum, instance) => sum + instance.quantity, 0) < op.quantity) {
    undo(i18n.t(($) => $.game.inventoryLog.pass.tooFewAt, { label, owner: op.owner }));
    return;
  }
  if (quote.kind === 'priced') {
    const unpaid = movePayment(pass, quote.currency, buyer, seller, quote.amount);
    if (unpaid) {
      undo(refusalLine(label, unpaid.why));
      return;
    }
  }
  const purchase: TriggerPurchase = quote.kind === 'priced' ? { price: quote.amount, currency: quote.currency.name } : { price: null, currency: null };
  let left = op.quantity;
  const takeFrom = (instances: readonly ItemInstance[]) => distribute(instances, left, (instance, quantity) => {
    left -= quantity;
    runOps(pass, [buyer ? { kind: 'transfer', instanceId: instance.id, to: buyer, quantity, purchase } : { kind: 'lose', instanceId: instance.id, quantity, purchase }]);
  });
  takeFrom(held);
  if (left > 0 && pass.scene.location) takeFrom(visibleAt({ kind: 'location', id: pass.scene.location.id }));
  if (left > 0 && buyer) {
    const itemId = gainId(pass, op, key);
    if (!itemId) {
      undo(i18n.t(($) => $.game.inventoryLog.pass.noSuchItem, { label }));
      return;
    }
    runOps(pass, [{ kind: 'gain', itemId, quantity: left, to: buyer, purchase }]);
  }
  if (pass.diagnostics.length > before.lines) undo(i18n.t(($) => $.game.inventoryLog.pass.undone, { label, line: pass.diagnostics[pass.diagnostics.length - 1] }));
}

/** The reply's buys, each with its quote. A reply that repeats a buy word for word states one buy (Q68). */
function quoteBuys(pass: PassRun, passOps: readonly InventoryPassOp[]): Map<InventoryPassOp, BuyQuote> {
  const said = new Set<string>();
  return new Map(passOps.flatMap((op) => {
    if (op.op !== 'buy') return [];
    const words = JSON.stringify([itemIdentity(pass, op.item), op.quantity, itemNameKey(op.owner), itemNameKey(op.to), op.price ?? '', itemNameKey(op.currency ?? '')]);
    if (said.has(words)) return [];
    said.add(words);
    return [[op, quoteBuy(op, authoredNamed(pass, op.item), pass.moneyCurrencies, pass.moneyNames)] as const];
  }));
}

/**
 * Folds a pay into a buy it restates: a buy said again at the same sum (Q68), or one with no price, which takes the
 * pay's sum as its quote (Q71). Records that quote in `buys` and `pricedByPay`, and answers whether it folded.
 */
function foldPayIntoBuy(pass: PassRun, pay: InventoryPassOp, buys: Map<InventoryPassOp, BuyQuote>, pricedByPay: Set<InventoryPassOp>): boolean {
  const stated = statedPay(pass, pay);
  if (isRefusal(stated)) return false;
  const shares = (buy: InventoryPassOp) => sharesParty(pass, pay, buy);
  const sameSum = [...buys].some(([buy, quote]) => !isRefusal(quote) && quote.kind === 'priced' && quote.currency === stated.currency && quote.amount === stated.amount && shares(buy));
  if (!sameSum) {
    const unpriced = [...buys.keys()].find((buy) => {
      const item = authoredNamed(pass, buy.item);
      const own = item && currencyOf(item, pass.moneyCurrencies);
      return !buy.price && !pricedByPay.has(buy) && (!own || own === stated.currency) && shares(buy);
    });
    if (!unpriced) return false;
    pricedByPay.add(unpriced);
    buys.set(unpriced, { kind: 'priced', ...stated });
  }
  skip(pass, i18n.t(($) => $.game.inventoryLog.pass.sameSum, { label: payLabel(pay) }));
  return true;
}

/** A reply's money once its pays settled: the buys still due in reply order, and the Currencies pays and buys govern. */
export interface ReplyMoney {
  buys: Map<InventoryPassOp, BuyQuote>;
  boughtItems: ReadonlySet<string>;
  paidIn: readonly Currency[];
}

/** Pays settle first. A pay or buy is the reply's only statement about its Currency's money, settled or refused (Q56, Q68). */
export function settlePays(pass: PassRun, passOps: readonly InventoryPassOp[]): ReplyMoney {
  const buys = quoteBuys(pass, passOps);
  const pricedByPay = new Set<InventoryPassOp>();
  const pays = passOps.filter((op) => op.op === 'pay' && !foldPayIntoBuy(pass, op, buys, pricedByPay));
  const paidIn = [
    ...pays.flatMap((op) => settlePay(pass, op)),
    ...[...buys.values()].flatMap((quote) => (isRefusal(quote) ? pass.moneyCurrencies : quote.currency ? [quote.currency] : [])),
  ];
  return { buys, paidIn, boughtItems: new Set([...buys.keys()].map((buy) => itemIdentity(pass, buy.item))) };
}

/** Settles the buy `op` once; a repeat of it logs and moves nothing. */
export function settleListedBuy(pass: PassRun, op: InventoryPassOp, buys: ReplyMoney['buys']): void {
  const quote = buys.get(op);
  if (quote) settleBuy(pass, op, quote);
  else skip(pass, i18n.t(($) => $.game.inventoryLog.pass.repeats, { label: opLabel('buy', op.item) }));
  buys.delete(op);
}

/** Whether a pay or buy in the reply already states this item move, or the reply repeats a gain of money. Logs why. */
export function coveredByMoney(pass: PassRun, named: InventoryPassOp, { boughtItems, paidIn }: ReplyMoney, handMoves: Set<string>): boolean {
  const movesHands = named.op === 'gain' || named.op === 'lose' || named.op === 'transfer';
  const movesMoney = (currencies: readonly Currency[]) => movesHands && namesMoney(listedName(pass, named.item), currencies, pass.moneyNames);
  if (movesHands && boughtItems.has(itemIdentity(pass, named.item))) {
    skip(pass, i18n.t(($) => $.game.inventoryLog.pass.buyCovers, { label: opLabel(named.op, named.item) }));
    return true;
  }
  if (movesMoney(paidIn)) {
    skip(pass, i18n.t(($) => $.game.inventoryLog.pass.payCovers, { label: opLabel(named.op, named.item) }));
    return true;
  }
  // A reply that repeats a gain of money, by item, quantity and receiver, states one gain (Q56).
  if (named.op === 'gain' && movesMoney(pass.moneyCurrencies)) {
    const said = JSON.stringify([itemNameKey(named.item), named.quantity, itemNameKey(named.to || named.owner)]);
    if (handMoves.has(said)) {
      skip(pass, i18n.t(($) => $.game.inventoryLog.pass.repeats, { label: opLabel(named.op, named.item) }));
      return true;
    }
    handMoves.add(said);
  }
  return false;
}
