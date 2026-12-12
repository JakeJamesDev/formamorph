import type { Currency } from '@/types';
import { usableItems, type ItemName } from './index';
import { moneyKey, NUMBER_WORDS } from './price';

/** One turn's words, as its Inventory pass was sent them. */
export interface TurnStory {
  action: string;
  narration: string;
}

/** A price to look for: its words, the count beside words that hold none, and its sum in base units once read. */
export interface PriceClaim {
  words: string;
  count?: number;
  amount?: number;
}

/** A number in the story, and what the money word after it makes it worth in base units. */
interface StorySum {
  /** NaN for a sum told in coins alone, such as "the silver" or "one gold and five copper". */
  count: number;
  amounts: number[];
  /** Its words name it as a price: a money word follows within `MONEY_REACH` words, or a word such as "apiece". */
  money: boolean;
}

/** How many words after a number its money word can stand, as in "fifteen dull, river-worn copper". */
const MONEY_REACH = 4;
/** The same for "a" and "an", which count money only right before it. */
const ARTICLE_REACH = 2;
/** How far after a number "each", "apiece" or "for the lot" makes it a price. */
const PRICED_REACH = 3;
/** How many words and commas before a coin's name "the", "your" or "a" makes it one coin, as in "a small, tarnished silver". */
const ONE_COIN_REACH = 4;
/** How far a relative word stands from the price it changes, as in "half of what it is worth". */
const RELATIVE_REACH = 5;

/* eslint-disable no-restricted-syntax -- English words matched in the story, never shown */
const ARTICLES = new Set(['a', 'an', 'single']);
const GROUPS: Record<string, number> = { couple: 2, pair: 2, dozen: 12, hundred: 100, thousand: 1000 };
const RELATIVE = new Set(['half', 'halve', 'halves', 'double', 'doubles', 'twice', 'triple', 'thrice', 'quarter', 'third', 'percent', '%']);
/** Words that join a share to what it is a share of: "half of her gold", "double the silver", "half a gold". */
const SHARE_LINKS = new Set(['of', 'a', 'an', 'the', 'that', 'as']);
const DISCOUNT = new Set(['discount', 'discounts']);
const OFF = 'off';
const AND = 'and';
const HALF = 'half';
const PRICE_WORDS = new Set(['price', 'prices', 'cost', 'costs', 'worth', 'value', 'rate', 'asking']);
const PRICED_AS = new Set(['each', 'apiece', 'piece', 'lot']);
const ONE_COIN = new Set(['a', 'an', 'the', 'your', 'my', 'her', 'his', 'their', 'this', 'that', 'single', 'last']);
const CENT = 'cent';
/** Money in any Currency: it names a sum but not what one is worth. */
const ANY_COIN = 'coin';
const THE = 'the';
/** Words that mark a narration as English, the only language whose number words this file reads. */
const ENGLISH_MARKS = [THE, 'for', 'you', 'your', 'yours', 'she', 'he', 'they', 'from', 'with', 'into'];
/** How many of them it needs, so an English name in another language's story is not enough. */
const ENGLISH_NEEDS = 2;
const ENDS_SENTENCE = /^[.!?…\n]$/;
/* eslint-enable no-restricted-syntax */

const tokensOf = (text: string): string[] =>
  text.toLowerCase().replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/\p{L}+|\d+(?:\.\d+)?|[%.!?…\n,]/gu) ?? [];
const isWord = (token: string) => /^[\p{L}\d%]/u.test(token);

/** Each word that can name the world's money, with the base units one of it is worth. */
function moneyWords(currencies: readonly Currency[], items: readonly ItemName[]): Map<string, number[]> {
  const words = new Map<string, number[]>([[ANY_COIN, []], [CENT, [0.01]]]);
  const add = (name: string, worth: number) => tokensOf(moneyKey(name)).filter((word) => word.length > 2 && word !== THE)
    .forEach((word) => words.set(moneyKey(word), [...(words.get(moneyKey(word)) ?? []), worth]));
  for (const currency of currencies) {
    add(currency.name, 1);
    for (const row of usableItems(currency, items)) add(row.name, row.worth);
  }
  return words;
}

/** The words after `at` in its sentence, up to `reach`. */
function wordsAfter(tokens: readonly string[], at: number, reach: number): string[] {
  const words: string[] = [];
  for (let i = at; i < tokens.length && words.length < reach && !ENDS_SENTENCE.test(tokens[i]); i += 1) {
    if (isWord(tokens[i])) words.push(tokens[i]);
  }
  return words;
}

/** The number that starts at `at`, as digits or a run of words such as "two hundred and fifty", and where it ends. */
function numberAt(tokens: readonly string[], at: number): { count: number; end: number } | null {
  let total = 0;
  let part: number | null = null;
  let i = at;
  for (; i < tokens.length; i += 1) {
    const token = tokens[i];
    const group = GROUPS[token];
    const value = /^\d/.test(token) ? Number(token) : ARTICLES.has(token) ? undefined : NUMBER_WORDS[token];
    if (group !== undefined) {
      part = (part ?? 1) * group;
      if (group === 1000) { total += part; part = 0; }
    } else if (value !== undefined) {
      // "twenty five" and "two hundred fifty" are one number; "five six" is two.
      const joins = part === null || (part % 100 === 0 ? value < 100 : part % 10 === 0 && value < 10);
      if (!joins) break;
      part = (part ?? 0) + value;
    } else if (token === ',' && part === 0 && total && GROUPS[tokens[i + 2]] === GROUPS.hundred) {
      // "one thousand, two hundred" is one number.
    } else if (!(token === AND && part !== null && (part || total) % 100 === 0 && NUMBER_WORDS[tokens[i + 1]] !== undefined && !ARTICLES.has(tokens[i + 1]))) break;
  }
  return part === null ? null : { count: total + part, end: i };
}

function sumsIn(text: string, money: ReadonlyMap<string, number[]>): StorySum[] {
  const tokens = tokensOf(text);
  const worthsAt = (at: number) => money.get(moneyKey(tokens[at] ?? ''));
  const sums: StorySum[] = [];
  /** The last sum and where its money word ends, for "one gold and fifty copper". */
  let open: { amounts: number[]; end: number } | null = null;
  const read = (count: number, start: number, end: number, reach: number): StorySum => {
    const named = wordsAfter(tokens, end, reach).map((word) => money.get(moneyKey(word))).find((worths) => worths !== undefined);
    const amounts = (named ?? []).map((worth) => count * worth);
    const joined = open && tokens.slice(open.end, start).every((token) => token === AND || token === ',') ? open.amounts : [];
    // The last part of a spoken price can drop its money: "two gold fifty", "five dollars fifty".
    const rest = named ? amounts : [count, count / 100];
    const whole = joined.flatMap((first) => rest.map((more) => first + more));
    if (whole.length) sums.push({ count: NaN, amounts: whole, money: true });
    let at = end;
    while (named && worthsAt(at) !== named) at += 1;
    open = named ? { amounts: whole.length ? whole : amounts, end: at + 1 } : null;
    return { count, amounts, money: named !== undefined || wordsAfter(tokens, end, PRICED_REACH).some((word) => PRICED_AS.has(word)) };
  };
  for (let i = 0; i < tokens.length;) {
    const number = numberAt(tokens, i);
    if (number) {
      const sum = read(number.count, i, number.end, MONEY_REACH);
      // "one of the daggers" picks from things and names no price.
      if (sum.money || tokens[number.end] !== 'of') sums.push(sum);
      // Spoken prices drop the "hundred" or the point: "one fifty" is 150 or 1.50.
      const next = number.count < 100 ? numberAt(tokens, number.end) : null;
      if (next && next.count >= 10 && next.count < 100) {
        [number.count * 100 + next.count, number.count + next.count / 100].forEach((count) => sums.push(read(count, i, next.end, MONEY_REACH)));
        open = null;
      }
      i = number.end;
    } else {
      if (ARTICLES.has(tokens[i]) && GROUPS[tokens[i + 1]] === undefined) {
        const one = read(1, i, i + 1, ARTICLE_REACH);
        if (one.money) sums.push(one);
      }
      // One coin above the smallest, told with no number. The smallest is also the word for money at large.
      const coin = (worthsAt(i) ?? []).filter((worth) => worth > 1);
      if (coin.length && moneyKey(tokens[i]) === tokens[i] && tokens.slice(Math.max(0, i - ONE_COIN_REACH), i).some((word) => ONE_COIN.has(word))) {
        sums.push({ count: NaN, amounts: coin, money: true });
      }
      i += 1;
    }
  }
  return sums;
}

/** Whether the text prices something by a share of another price, as in "half the price". */
function pricesByShare(text: string, money: ReadonlyMap<string, number[]>): boolean {
  const tokens = tokensOf(text);
  const isPrice = (word: string) => PRICE_WORDS.has(word);
  return tokens.some((token, at) => {
    if (DISCOUNT.has(token)) return true;
    const near = wordsAfter(tokens, at + 1, RELATIVE_REACH);
    if (token === OFF) return near.some(isPrice);
    if (isPrice(token)) return near.some((word) => RELATIVE.has(word));
    if (!RELATIVE.has(token)) return false;
    return near.some((word) => isPrice(word) || word === OFF)
      || (SHARE_LINKS.has(near[0]) && near.some((word) => money.has(moneyKey(word))))
      || (token === HALF && tokens[at - 2] === AND);
  });
}

/**
 * Reads the story's sums once and answers whether it states a price for `quantity` of an item, as the whole sum or
 * as the price of each. Null when the story can't be checked: it isn't in English, or prices by a share.
 */
export function readStoryPrices(
  story: TurnStory, currencies: readonly Currency[], items: readonly ItemName[],
): ((price: PriceClaim, quantity: number) => boolean) | null {
  const money = moneyWords(currencies, items);
  const texts = [story.action, story.narration];
  const words = new Set(tokensOf(story.narration));
  if (ENGLISH_MARKS.filter((mark) => words.has(mark)).length < ENGLISH_NEEDS || texts.some((text) => pricesByShare(text, money))) return null;
  const sums = texts.flatMap((text) => sumsIn(text, money));
  return ({ words: told, count, amount }, quantity) => {
    const read = sumsIn(told, money).map((sum) => sum.count).filter((one) => !Number.isNaN(one));
    const counts = read.length ? read : [count].filter((one) => one !== undefined);
    if (!counts.some(Boolean) && !amount) return true;
    // A bare number that equals the count bought is most likely that count.
    const stated = sums.filter((sum) => sum.money || sum.count !== quantity).flatMap((sum) => [sum.count, ...sum.amounts]);
    const states = (wanted: number) => stated.some((sum) => [sum, sum * quantity].some((one) => Math.abs(one - wanted) < 1e-6));
    return (counts.length > 0 && counts.every(states)) || (amount !== undefined && states(amount));
  };
}
