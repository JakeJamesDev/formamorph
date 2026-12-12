import { describe, expect, it } from 'vitest';
import type { Entity } from '@/types';
import { REVEAL_FALLBACK } from '../stagedPlanning';
import { hideUnheardNames, type HiddenNamesInput } from './hiddenNames';
import { planRecords } from './planRecords';
import { lore, testScene } from './testScene';

const person = (id: string, name: string, aliases: string[] = []): Entity => ({ id, name, aliases, aiDescription: '' });
const more = [person('marr', 'Captain Orla Marr', ['Captain Marr']), person('hope', 'Hope'), person('vale', 'Corin Vale'), person('vale2', 'Edda Vale'), person('lights', 'Cold Lights')];
const records = planRecords(testScene({ entities: [...testScene().entities, ...more] }), lore, '');
const hidden = (plan: string, over: Partial<HiddenNamesInput> = {}) => hideUnheardNames({ plan, records, strangerNames: {}, narration: '', playerWords: '', ...over });

describe('hideUnheardNames', () => {
  it('hides an unheard name in the cast and the beats under the planner\'s own gloss', () => {
    expect(hidden('Cast:\n- Wren Hollis (the tired barkeep) - at the bar\nBeats: Wren pours, and Wren Hollis (the tired barkeep) sighs.').plan)
      .toBe('Cast:\n- the tired barkeep - at the bar\nBeats: the tired barkeep pours, and the tired barkeep sighs.');
    expect(hidden('- **Dunn** (the groom) - by the well').plan).toBe('- **the groom** - by the well');
  });

  it('hides a character the plan names outside the cast', () => {
    expect(hidden('Beats: Wren says the groom Dunn has the key.', { narration: 'Wren nods.' }).plan).toBe(`Beats: Wren says the groom ${REVEAL_FALLBACK} has the key.`);
  });

  it('leaves a name past narration or the player\'s own words hold', () => {
    const plan = 'Wren Hollis pours.';
    expect(hidden(plan, { narration: 'Wren looks up.' }).plan).toBe(plan);
    expect(hidden(plan, { playerWords: 'I ask Wren for an ale' }).plan).toBe(plan);
    // Players type in lower case. Wren is also a bird, so only a name that is no common word counts that way.
    expect(hidden('Dunn waits.', { playerWords: 'i look for dunn' }).plan).toBe('Dunn waits.');
    expect(hidden(plan, { narration: 'The barkeep looks up.' }).plan).not.toBe(plan);
  });

  it('uses the Stranger Name when the planner gives no gloss', () => {
    expect(hidden('Dunn limps in.', { strangerNames: { dunn: 'a limping groom' } }).plan).toBe('a limping groom limps in.');
    expect(hidden('Dunn (the groom) limps in.', { strangerNames: { dunn: 'a limping groom' } }).plan).toBe('the groom limps in.');
  });

  it('never uses a label that holds an unheard name', () => {
    expect(hidden("Dunn (Wren's brother) limps in.", { strangerNames: { dunn: 'a limping groom' } }).plan).toBe('a limping groom limps in.');
    expect(hidden('Dunn (Dunn the groom) limps in.', { strangerNames: { dunn: "Wren's shadow" } }).plan).toBe(`${REVEAL_FALLBACK} limps in.`);
    expect(hidden("Dunn (Wren's brother) limps in.", { narration: 'Wren waves.' }).plan).toBe("Wren's brother limps in.");
  });

  it('gives two unheard characters two labels', () => {
    expect(hidden('Dunn and Ilse wait.').plan).toBe(`${REVEAL_FALLBACK} and ${REVEAL_FALLBACK} (2) wait.`);
    expect(hidden('Dunn (a figure) waits. Ilse (A figure) waits.').plan).toBe('a figure waits. A figure (2) waits.');
  });

  it('replaces a name that is also a common word only where it is written as a name', () => {
    expect(hidden('By the door Hope holds the lamp, and you lose hope.').plan).toBe(`By the door ${REVEAL_FALLBACK} holds the lamp, and you lose hope.`);
    expect(hidden('Outside, Hope waits.', { playerWords: 'I hope it rains.' }).plan).toBe(`Outside, ${REVEAL_FALLBACK} waits.`);
  });

  it('reads a common word that opens a sentence as no name, unless the cast holds that character', () => {
    expect(hidden('Beats:\n1. Hope fades. Hope is all that is left, and by the door Hope waits.').plan)
      .toBe(`Beats:\n1. Hope fades. Hope is all that is left, and by the door ${REVEAL_FALLBACK} waits.`);
    expect(hidden('"Hope is gone," you hear. By the door Hope waits.').plan).toBe(`"Hope is gone," you hear. By the door ${REVEAL_FALLBACK} waits.`);
    expect(hidden('Cast:\n- Hope - at the door\nBeats: She waits. Hope nods.').plan).toBe(`Cast:\n- ${REVEAL_FALLBACK} - at the door\nBeats: She waits. ${REVEAL_FALLBACK} nods.`);
    expect(hidden('It ends. The Hope you seek is here.').plan).toBe(`It ends. ${REVEAL_FALLBACK} you seek is here.`);
  });

  it('leaves an everyday word of a longer name alone', () => {
    expect(hidden('Cold air drifts out of the Cold Hall, and the Cold Lights follow.').plan).toBe(`Cold air drifts out of the Cold Hall, and ${REVEAL_FALLBACK} follow.`);
  });

  it('keeps a place or lore name that holds a person\'s name as written', () => {
    expect(hidden("Osric Pell points to Osric's Crypt.").plan).toBe(`${REVEAL_FALLBACK} points to Osric's Crypt.`);
  });

  it('leaves part of a name alone when a place or lore entry goes by it', () => {
    const town = planRecords(testScene({ entities: [person('tam', 'Tamsin Dunmere')] }), [{ id: 'dunmere', name: 'Dunmere', key: [], value: 'A port.' }], '');
    expect(hidden('Tamsin sails from Dunmere, and Tamsin Dunmere waves.', { records: town }).plan).toBe(`${REVEAL_FALLBACK} sails from Dunmere, and ${REVEAL_FALLBACK} waves.`);
  });

  it('replaces part of a longer name with its title, and leaves a word two people share', () => {
    expect(hidden('Captain Orla salutes. Orla leaves, and Captain Marr follows.').plan).toBe(`${REVEAL_FALLBACK} salutes. ${REVEAL_FALLBACK} leaves, and ${REVEAL_FALLBACK} follows.`);
    expect(hidden('The Vale house is dark.').plan).toBe('The Vale house is dark.');
  });

  it('hides a name the plan made up, and leaves a description or the player\'s name alone', () => {
    const plan = 'Cast:\n- Player Character - here\n- Tamsin Roe - at the door\n- a hooded rider - outside\n- Sorrel - seated';
    expect(hidden(plan, { playerNames: ['Sorrel'] }).plan).toBe(`Cast:\n- Player Character - here\n- ${REVEAL_FALLBACK} - at the door\n- a hooded rider - outside\n- Sorrel - seated`);
  });

  it('hides no lore name, group or role the plan puts in its cast', () => {
    const plan = 'Cast:\n- Flood - rising\n- Miners - drinking\n- Two Carters - asleep\nBeats: Miners fall silent.';
    expect(hidden(plan, { narration: 'The miners drink with the carters.' }).plan).toBe(plan);
    expect(hidden(plan).plan).not.toContain('Miners');
    const mine = planRecords(testScene(), [{ id: 'tally', name: 'The Tallyman', key: [], value: 'He weighs the ore.' }], '');
    expect(hidden('Cast:\n- Tallyman - at the scales\nBeats: Tallyman nods.', { records: mine }).plan).toBe('Cast:\n- Tallyman - at the scales\nBeats: Tallyman nods.');
  });

  it('keeps parentheses that say what someone does out of the label', () => {
    const plan = 'Cast:\n- Dunn - by the well\nBeats: Dunn (frowning) sets down his cup. Ilse (the girl) waits.';
    expect(hidden(plan).plan).toBe(`Cast:\n- ${REVEAL_FALLBACK} - by the well\nBeats: ${REVEAL_FALLBACK} (frowning) sets down his cup. the girl waits.`);
    expect(hidden('Cast:\n- Dunn (limping groom) - by the well\nBeats: Dunn waits.').plan).toBe('Cast:\n- limping groom - by the well\nBeats: limping groom waits.');
  });

  it('gives a planned record the label the plan uses, in its head and its text', () => {
    const { labelsFor, hide } = hidden('Dunn (the groom) waits.');
    expect(labelsFor(['dunn', 'wren'])).toEqual({ dunn: 'the groom' });
    expect(hide('Dunn still sets a lamp out for her.')).toBe('the groom still sets a lamp out for her.');
  });

  it('leaves a name the plan shows under no label as written in a record', () => {
    const { hide } = hidden('Cast:\n- Dunn (the groom) - by the well\nBeats: He looks for Osric.');
    expect(hide('Osric Pell hired Dunn. The Cold Lights drift by, and Wren sighs.')).toBe(`${REVEAL_FALLBACK} hired the groom. The Cold Lights drift by, and Wren sighs.`);
  });

  it('counts a name the plan says aloud as heard, unless that character is in the cast', () => {
    const cast = 'Cast:\n- Wren Hollis (the barkeep) - at the bar\nBeats: ';
    const plan = `${cast}Wren says, "Ask Osric Pell. Tell him Wren sent you." Osric waits at the mill.`;
    const { plan: shown, labelsFor, hide } = hidden(plan);
    expect(shown).toBe(`Cast:\n- the barkeep - at the bar\nBeats: the barkeep says, "Ask Osric Pell. Tell him the barkeep sent you." Osric waits at the mill.`);
    expect(labelsFor(['wren', 'osric'])).toEqual({ wren: 'the barkeep' });
    expect(hide('Osric owes Wren.')).toBe('Osric owes the barkeep.');
  });

  it('does not count a place name said aloud as hearing the person it is named after', () => {
    expect(hidden(`Wren says, "Go to Osric's Crypt." Osric Pell waits.`, { narration: 'Wren nods.' }).plan).toBe(`Wren says, "Go to Osric's Crypt." ${REVEAL_FALLBACK} waits.`);
  });

  it('gives a heard character no label', () => {
    expect(hidden('Dunn waits.', { narration: 'Dunn waves.' }).labelsFor(['dunn'])).toEqual({});
  });
});
