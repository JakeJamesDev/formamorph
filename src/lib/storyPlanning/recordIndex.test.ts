import { describe, expect, it } from 'vitest';
import { estimateTokens } from '../memoryUtils';
import { planRecords, type PlanRecord } from './planRecords';
import { fitRecordIndex, recordIndex } from './recordIndex';
import { lore, testScene } from './testScene';

const index = (narration = '') => recordIndex(planRecords(testScene(), lore, narration));

describe('recordIndex', () => {
  it('lists every record on one line under its group, with its summary and where it stands', () => {
    expect(index()).toBe([
      '### Places',
      '- **The Town** [Nearby]: Slate roofs on a hill.',
      '- **The Tavern** [Here]: Low beams and a long bar.',
      '- **The Yard** [Nearby]: A walled yard with a well.',
      '- **The Mill**: A wheel that no longer turns.',
      "- **Osric's Crypt**: A stair under the hill.",
      '',
      '### Characters, creatures and objects',
      '- **Wren Hollis** [Here]: She keeps the bar.',
      '- **Dunn** [Nearby (The Yard)]: A groom with a limp.',
      '- **Osric Pell** [Elsewhere (The Mill)]: He ran The Mill until it stopped.',
      '- **Ilse** [Away, cannot appear]: A drowned girl.',
      '',
      '### Lore',
      '- **Black Ale**: A bitter brew.',
      '- **The Flood**: The river took the lower town.',
    ].join('\n'));
  });

  it('keeps a summary with line breaks on its record\'s own line', () => {
    const [town] = planRecords(testScene(), [], '');
    expect(recordIndex([{ ...town, summary: 'Slate\n\nroofs' }])).toBe('### Places\n- **The Town** [Nearby]: Slate roofs');
  });

  it('leaves out lore that is turned off, and the played persona', () => {
    const [wren] = testScene().entities;
    const text = recordIndex(planRecords(testScene({ persona: { entity: wren, source: 'world' } }), lore, ''));
    expect(text).not.toContain('The Plot');
    expect(text).not.toContain('Wren Hollis');
  });

  it('marks a record used when past narration names it, by name, alias or lore key', () => {
    const used = planRecords(testScene(), lore, 'Wren pours the ale and talks of The Mill.').filter((r) => r.used);
    expect(used.map((r) => r.id)).toEqual(['mill', 'wren', 'ale']);
  });
});

describe('fitRecordIndex', () => {
  const records = planRecords(testScene(), lore, 'The flood stopped The Mill.');
  const tokens = (kept: readonly PlanRecord[]) => estimateTokens(recordIndex(kept).length);
  /** The drop order, read by lowering the budget until only what never drops is left. */
  const order = (list: readonly PlanRecord[]) => fitRecordIndex(list, 0).dropped.map((r) => r.id);

  it('drops nothing while the index fits', () => {
    expect(fitRecordIndex(records, tokens(records))).toEqual({ text: recordIndex(records), dropped: [], fits: true });
  });

  it('drops no more than the budget asks for', () => {
    const { dropped, fits, text } = fitRecordIndex(records, tokens(records) - 1);
    expect(dropped.map((r) => r.id)).toEqual(['flood']);
    expect(fits).toBe(true);
    expect(text).not.toContain('The Flood');
  });

  it('drops far used records first, then far unused ones from the group with the most left', () => {
    // Used and far: the Mill and the Flood. Unused and far: the Crypt, Osric and Ilse, the Ale.
    expect(order(records)).toEqual(['flood', 'mill', 'ghost', 'crypt', 'osric', 'ale']);
  });

  it('keeps records here and nearby, used or not, and reports when they alone are too long', () => {
    const { text, fits } = fitRecordIndex(records, 0);
    expect(fits).toBe(false);
    for (const name of ['The Town', 'The Tavern', 'The Yard', 'Wren Hollis', 'Dunn']) expect(text).toContain(name);
  });
});
