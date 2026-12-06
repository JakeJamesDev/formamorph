import { describe, expect, it } from 'vitest';
import { refusalReason, type RefusalWhy } from '@/lib/currency';
import { FACET_LABEL, facetLabel } from './effects';
import { refusalLine } from './passMoney';
import { opLabel } from './passRun';

/** One refusal of each kind, with values under 1,000 so the number format leaves them as written. */
const REFUSALS: RefusalWhy[] = [
  { kind: 'cantMake', amount: 7 },
  { kind: 'payerHas', amount: 7, has: 3 },
  { kind: 'itemsCover', amount: 7, cover: 5 },
  { kind: 'cantMakeChange', amount: 2 },
  { kind: 'cantMakeForPayee', amount: 2 },
  { kind: 'noBalance' },
  { kind: 'noDecrease', statId: 'gold' },
  { kind: 'spendsLess', amount: 7, has: 4 },
  { kind: 'noIncrease', statId: 'gold' },
  { kind: 'noParties' },
  { kind: 'payerReceives' },
  { kind: 'noAmount', amount: 0 },
  { kind: 'statesNoPrice' },
  { kind: 'noCurrencyNamed', name: 'shells' },
  { kind: 'partNoAmount', part: 'some gold' },
  { kind: 'partNamesNoMoney', part: '3' },
  { kind: 'noMoneyNamed', word: 'beads' },
  { kind: 'worldNoCurrency' },
  { kind: 'fitsMany', price: '5' },
  { kind: 'drawsMany', price: '1 gold, 2 shells' },
  { kind: 'priceNoAmount', price: '0 gold' },
  { kind: 'priceNotWhole', price: '1.5 gold' },
  { kind: 'hasNoPrice' },
  { kind: 'amountNotWhole', amount: 2.5 },
];

describe('the fixed English a script or the AI reads', () => {
  // A script reads `reason`; the Logs panel reads the catalog copy. In English they say the same.
  it.each(REFUSALS.map((why) => [why.kind, why] as const))('a %s refusal logs the reason a script reads', (_kind, why) => {
    const label = opLabel('pay', '5 gold');
    expect(refusalLine(label, why)).toBe(`Inventory (pass) skipped pay "5 gold": ${refusalReason(why)}`);
  });

  it.each(['value', 'min', 'max', 'regen'] as const)('the %s facet reads the same on screen and in the prompt', (facet) => {
    expect(facetLabel(facet, 'Health')).toBe(FACET_LABEL[facet]('Health'));
  });
});
