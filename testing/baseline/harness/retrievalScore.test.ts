import { describe, expect, it } from 'vitest';
import { addToTally, evidenceOf, loreVectorKey, scoreTurn, type Message, type RetrievalWorld, type Tally, type TurnInput } from './retrievalScore';

const world: RetrievalWorld = {
  entities: [
    { name: 'Mara Venn', aliases: ['Mara'], aiDescription: 'A widow who bakes bread and mourns her lost husband by the river.' },
    { name: 'Bram Oakes', aiDescription: 'The smith who forges cold iron blades for the watch.' },
  ],
  locations: [
    { name: 'Ashford Square', aiDescription: 'The town square with a well and a notice board under the clock.' },
    { name: 'The Smithy', aiDescription: 'A hot forge yard full of sparks and hammered iron.' },
  ],
  dictionaries: [{ entries: [{ name: '', key: ['Cold Iron'], value: 'Iron worked without fire that wards off the restless dead.' }] }],
};

const SYSTEM = [
  'You are the narrator stage.',
  '',
  '## Places',
  '- **The Smithy**',
  '  - **summary:** A hot forge yard full of sparks and hammered iron.',
  '- **Ashford Square**',
  '  - **summary:** placeholder',
].join('\n');

const turn = (action: string, over: Partial<TurnInput> = {}): TurnInput => {
  const messages: readonly Message[] = over.messages ?? [{ role: 'system', content: SYSTEM }, { role: 'user', content: `${action}\n\nThe player's action is the turn's first beat.` }];
  return { turn: 5, action, actions: new Map(), narrations: new Map(), digests: new Map(), meaning: null, ...over, messages };
};
const status = (score: ReturnType<typeof scoreTurn>, key: string) => score.items.find((i) => i.key === key)?.status;
const spanText = (input: TurnInput, e: { message: number; start: number; end: number }) => String(input.messages[e.message].content).slice(e.start, e.end);

describe('scoreTurn', () => {
  it('finds a needed record the prompt holds and marks its block', () => {
    const input = turn('I wait by the forge.');
    const score = scoreTurn(world, { l: ['The Smithy'] }, input);
    expect(status(score, 'l:The Smithy')).toBe('in prompt');
    const [e] = evidenceOf(score, input);
    expect(e.label).toBe('in prompt');
    expect(spanText(input, e)).toMatch(/^- \*\*The Smithy\*\*[\s\S]*hammered iron$/);
  });

  it('marks a lore line from its own start, never from the heading above it', () => {
    const system = `${SYSTEM}\n\n## Foreground Lore\nThe Ember: a sacred fire.\nCold Iron: Iron worked without fire that wards off the restless dead.`;
    const input = turn('I wait.', { messages: [{ role: 'system', content: system }, { role: 'user', content: 'I wait.' }] });
    const [e] = evidenceOf(scoreTurn(world, { d: ['Cold Iron'] }, input), input);
    expect(spanText(input, e)).toBe('Cold Iron: Iron worked without fire that wards off the restless dead');
  });

  it('counts a record named in the action as pre-fetched, with the name as its evidence', () => {
    const input = turn('I go down to Ashford Square and read the board.');
    const score = scoreTurn(world, { l: ['Ashford Square'] }, input);
    expect(score.items).toEqual([expect.objectContaining({ key: 'l:Ashford Square', status: 'pre-fetched', via: ['names'] })]);
    expect(spanText(input, evidenceOf(score, input)[0])).toBe('Ashford Square');
    expect(score.metrics).toMatchObject({ needed: 1, inPrompt: 0, prefetched: 1, missing: 0, covered: 1 });
  });

  it('counts a need no key fetches as missing, with no evidence span', () => {
    const input = turn('I go down to the town square.');
    const score = scoreTurn(world, { l: ['Ashford Square'], e: ['Bram Oakes'] }, input);
    expect(score.metrics).toMatchObject({ needed: 2, missing: 2, covered: 0 });
    expect(evidenceOf(score, input)).toEqual([]);
  });

  it('marks a record fetched by meaning on the whole action', () => {
    const near = new Float32Array([1, 0]);
    const input = turn('I head to the middle of town.', { meaning: { query: near, records: [{ key: 'l:Ashford Square', vec: near }], lore: new Map() } });
    const [e] = evidenceOf(scoreTurn(world, { l: ['Ashford Square'] }, input), input);
    expect(e).toMatchObject({ label: 'pre-fetched', key: 'l:Ashford Square', note: 'location Ashford Square · via meaning 1.00' });
    expect(spanText(input, e)).toBe('I head to the middle of town.');
  });

  it('gives a pronoun action the entities the previous turn named', () => {
    const input = turn('I ask her about the river.', { actions: new Map([[4, 'I look around.']]), narrations: new Map([[4, 'Mara waves from her stall.']]) });
    const score = scoreTurn(world, { e: ['Mara Venn'] }, input);
    expect(score.items[0]).toMatchObject({ status: 'pre-fetched', via: ['pronoun'] });
    expect(spanText(input, evidenceOf(score, input)[0])).toBe('her');
  });

  it('skips the pronoun key when the action names an entity', () => {
    const input = turn('I ask Bram Oakes about her.', { narrations: new Map([[4, 'Mara waves.']]) });
    expect(status(scoreTurn(world, { e: ['Mara Venn'] }, input), 'e:Mara Venn')).toBe('missing');
  });

  it('counts an unneeded fetch as noise unless the prompt already holds it', () => {
    const input = turn('I leave The Smithy for Ashford Square.');
    const score = scoreTurn(world, {}, input);
    expect(score.items.map((i) => [i.key, i.status])).toEqual([['l:Ashford Square', 'noise']]);
    expect(score.metrics.covered).toBeNull();
  });

  it('matches lore by its key when it has no name', () => {
    const score = scoreTurn(world, { d: ['Cold Iron'] }, turn('I ask about cold iron.'));
    expect(score.items[0]).toMatchObject({ key: 'd:Cold Iron', status: 'pre-fetched', via: ['names'] });
  });

  it('fetches by meaning: one entity and one location over the threshold, and semantic lore', () => {
    const near = new Float32Array([1, 0]);
    const far = new Float32Array([0, 1]);
    const lore = new Map([[loreVectorKey({ name: 'Cold Iron', key: ['Cold Iron'], value: world.dictionaries[0].entries[0].value }), near]]);
    const meaning = { query: near, records: [{ key: 'l:Ashford Square', vec: near }, { key: 'e:Mara Venn', vec: near }, { key: 'e:Bram Oakes', vec: far }], lore };
    const score = scoreTurn(world, { l: ['Ashford Square'], d: ['Cold Iron'] }, turn('I head to the middle of town.', { meaning }));
    expect(score.items.map((i) => [i.key, i.status, i.via])).toEqual([
      ['l:Ashford Square', 'pre-fetched', ['meaning 1.00']],
      ['d:Cold Iron', 'pre-fetched', ['lore 1.00']],
      ['e:Mara Venn', 'noise', ['meaning 1.00']],
    ]);
  });

  it('finds an earlier turn by its narration, and never counts an unknown narration as present', () => {
    const history: Message[] = [
      { role: 'system', content: SYSTEM },
      { role: 'assistant', content: 'The bell tolls twice as the gates of the keep swing open for you at last.' },
      { role: 'user', content: 'I enter the keep.' },
    ];
    const known = turn('I enter the keep.', { messages: history, narrations: new Map([[3, 'The bell tolls twice as the gates of the keep swing open for you at last.']]) });
    expect(status(scoreTurn(world, { t: [3] }, known), 't:3')).toBe('in prompt');
    const unknown = turn('I enter the keep.', { messages: history });
    expect(status(scoreTurn(world, { t: [3] }, unknown), 't:3')).toBe('missing');
  });

  it('recalls an earlier turn by its digest words', () => {
    const input = turn('I ask about the missing sentry.', { digests: new Map([[2, 'You heard the sentry went missing on the wall.'], [7, 'You ate bread.']]) });
    const score = scoreTurn(world, { t: [2] }, input);
    expect(score.items).toEqual([expect.objectContaining({ key: 't:2', status: 'pre-fetched', via: ['recall'] })]);
  });
});

describe('addToTally', () => {
  it('adds needed, in prompt, missing and each key that recovered a missing record, per kind', () => {
    const tally: Tally = {};
    addToTally(tally, scoreTurn(world, { l: ['The Smithy', 'Ashford Square'], e: ['Bram Oakes'] }, turn('I go to Ashford Square.')).items);
    expect(tally).toEqual({
      location: { needed: 2, inPrompt: 1, missing: 1, noise: 0, names: 1, any: 1 },
      entity: { needed: 1, inPrompt: 0, missing: 1, noise: 0 },
    });
  });
});
