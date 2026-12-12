import { describe, expect, it } from 'vitest';
import { planCastIds, readPlanReply } from './planReply';
import { planRecords } from './planRecords';
import { lore, testScene } from './testScene';

const records = planRecords(testScene(), [...lore, { id: 'dunn-lore', name: 'Dunn', key: [], value: 'A name from the coast.' }], '');
const read = (raw: string, cut = false) => readPlanReply(raw, records, cut);
const CAST = 'Cast:\n- Wren Hollis - behind the bar';
const PLAN = `${CAST}\nBeats: Wren names the price.`;

describe('readPlanReply, by the rows of the reply table', () => {
  it('records named, at least one matched: gives the records and takes the line out of the plan', () => {
    expect(read(`Records: The Mill, Nobody Known\n${PLAN}`)).toEqual({
      plan: PLAN, named: [{ name: 'The Mill', ids: ['mill'] }, { name: 'Nobody Known', ids: [] }],
    });
  });

  it('an explicit "none": chooses no record', () => {
    for (const none of ['none', 'None.', '**none**', '(none)', 'none - the moment is tense', 'N/A', 'No new records', 'no entries needed']) {
      expect(read(`Records: ${none}\n${PLAN}`), none).toEqual({ plan: PLAN, named: [] });
    }
  });

  it('no record line: keeps the whole plan and names nothing', () => {
    expect(read(PLAN)).toEqual({ plan: PLAN, named: null });
  });

  it('a prose reply with no labels: is still a plan', () => {
    const prose = 'Wren sets down the mug and tells you about the mill.';
    expect(read(prose)).toEqual({ plan: prose, named: null });
  });

  it('a record line where no name matches: keeps the plan and the unmatched name', () => {
    expect(read(`Records: The Lighthouse\n${PLAN}`)).toEqual({ plan: PLAN, named: [{ name: 'The Lighthouse', ids: [] }] });
    expect(read(`Records:\n${PLAN}`)).toEqual({ plan: PLAN, named: [] });
  });

  it('a reply cut off at the cap: keeps the plan up to its last complete line', () => {
    expect(read(`Records: The Mill\n${CAST}\nBeats: Wren names the pr`, true)).toEqual({ plan: CAST, named: [{ name: 'The Mill', ids: ['mill'] }] });
    // A record line that was still being written may hold half a name.
    expect(read(`${CAST}\nRecords: The Mill, Os`, true)).toEqual({ plan: CAST, named: null });
  });

  it('an empty reply, or one with neither cast nor beats: gives no plan', () => {
    for (const raw of ['', '  \n', 'Records: The Mill', 'Records: none\nCast:\nBeats:', 'Records: The Mill\n**Cast:**\n---\n**Beats:**', 'Moment: tense\nRecords: none']) expect(read(raw).plan, raw).toBeNull();
    expect(read('Cast: Wren nam', true).plan).toBeNull();
  });
});

describe('readPlanReply, the names on the line', () => {
  const ids = (line: string) => read(`Records: ${line}\n${PLAN}`).named?.flatMap((n) => n.ids);

  it('matches aliases, case, markup and a missing article', () => {
    expect(ids('wren; **Mill**; "The Old Miller".')).toEqual(['wren', 'mill', 'osric']);
  });

  it('reads a name through the gloss or the group label beside it', () => {
    expect(ids('The Mill (far away), Wren Hollis [Here], Osric Pell - the miller, Lore: The Flood')).toEqual(['mill', 'wren', 'osric', 'flood']);
  });

  it('brings in both records that share a name', () => {
    expect(read(`Records: Dunn\n${PLAN}`).named).toEqual([{ name: 'Dunn', ids: ['dunn', 'dunn-lore'] }]);
  });

  it('keeps a name whole when it holds a separator, and splits two names joined by "and"', () => {
    const named = readPlanReply(`Records: Salt, Iron and Bone, Dunn and Wren\n${PLAN}`, planRecords(testScene(), [{ id: 'salt', name: 'Salt, Iron and Bone', key: [], value: 'A rhyme.' }], '')).named;
    expect(named?.map((n) => n.ids)).toEqual([['salt'], ['dunn'], ['wren']]);
  });
});

describe('readPlanReply, the line itself', () => {
  it('takes the line out wherever it sits and however it is marked', () => {
    for (const line of ['Records: The Mill', '**Records:** The Mill', '- Records: The Mill', '## Records used: The Mill', 'World Records: The Mill']) {
      expect(read(`${PLAN}\n\n${line}`), line).toMatchObject({ plan: PLAN });
    }
  });

  it('takes out names listed as bullets or on the next line, so none of them reads as cast', () => {
    expect(read(`Records:\n- The Mill\n- Osric Pell\n${PLAN}`)).toMatchObject({ plan: PLAN, named: [{ ids: ['mill'] }, { ids: ['osric'] }] });
    expect(read(`Records:\nThe Mill, Osric Pell\n\n${PLAN}`)).toMatchObject({ plan: PLAN, named: [{ ids: ['mill'] }, { ids: ['osric'] }] });
  });

  it('takes out names listed after a blank line, as a numbered list, or under names on the label\'s own line', () => {
    for (const lines of ['Records:\n\n- The Mill\n- Osric Pell', 'Records:\n1. The Mill\n2. Osric Pell', 'Records: The Mill\n- Osric Pell', '### Records\n- The Mill\n- Osric Pell']) {
      expect(read(`${lines}\n\n${PLAN}`), lines).toMatchObject({ plan: PLAN, named: [{ ids: ['mill'] }, { ids: ['osric'] }] });
    }
  });

  it('leaves a cast with no label of its own in the plan', () => {
    expect(read('Records: The Mill\n- Wren Hollis - behind the bar\nBeats: She pours.').plan).toBe('- Wren Hollis - behind the bar\nBeats: She pours.');
  });

  it('takes the moment line out with the record line, and leaves it in a reply that has none', () => {
    expect(read(`Moment: tense\nRecords: none\n${PLAN}`).plan).toBe(PLAN);
    expect(read(`Moment: tense\n${PLAN}`).plan).toBe(`Moment: tense\n${PLAN}`);
  });

  it('leaves the line after a bare label in the plan when it names no record', () => {
    expect(read('Records:\nThe door opens on an empty road.').plan).toBe('The door opens on an empty road.');
  });
});

describe('planCastIds', () => {
  it('gives the cast the world holds, by name or alias, and leaves the player and lore out', () => {
    expect(planCastIds('Cast:\n- Player Character - at the bar\n- Wren (the barkeep) - pouring\n- Dunn - by the door\n- A drover - asleep\nBeats: Osric knocks.', records)).toEqual(['wren', 'dunn']);
  });

  it('reads a numbered cast, and one on the label\'s own line', () => {
    expect(planCastIds('Cast:\n1. Wren Hollis - pouring\n2) Dunn - by the door\nBeats:\n1. Osric Pell knocks.', records)).toEqual(['wren', 'dunn']);
    expect(planCastIds('Cast: Wren Hollis (pouring), Dunn\nBeats: Osric knocks.', records)).toEqual(['wren', 'dunn']);
  });

  it('reads no cast from bullets under another label', () => {
    expect(planCastIds('Cast:\n- Dunn - by the door\nBeats:\n- Osric Pell knocks.\n- Wren - pours.', records)).toEqual(['dunn']);
  });
});
