import { describe, expect, it } from 'vitest';
import { selectContext, type SelectedRecord, type SelectionInput } from './contextSelection';
import { entryVectorKey } from './semanticDictionary';
import type { DictionaryEntry } from '@/types';

const mara = { id: 'mara', name: 'Mara Venn', aliases: ['Mara'], aiDescription: 'A widow who bakes bread.' };
const bram = { id: 'bram', name: 'Bram Oakes', aiDescription: 'The smith who forges cold iron.' };
const tess = { id: 'tess', name: 'Tess', aiDescription: 'A watch captain.' };
const square = { id: 'square', name: 'Ashford Square', aiDescription: 'The town square.' };
const smithy = { id: 'smithy', name: 'The Smithy', aiDescription: 'A hot forge yard.' };
const lore = (id: string, key: string, value: string): DictionaryEntry => ({ id, name: '', key: [key], value }) as DictionaryEntry;
const coldIron = lore('iron', 'Cold Iron', 'Iron worked without fire.');
const ember = lore('ember', 'The Ember', 'A sacred fire.');
const oath = lore('oath', 'The Oath', 'A vow of the watch.');
const exile = lore('exile', 'Exile', 'Cast out beyond the wall.');

const near = new Float32Array([1, 0]);
const close = new Float32Array([0.9, Math.sqrt(1 - 0.81)]);
const mid = new Float32Array([0.6, 0.8]);
const far = new Float32Array([0, 1]);

const input = (action: string, over: Partial<SelectionInput> = {}): SelectionInput => ({
  action,
  previous: null,
  entities: [mara, bram, tess],
  locations: [square, smithy],
  lore: [coldIron, ember, oath, exile],
  hereEntityIds: [],
  currentLocationId: null,
  digests: [],
  vectors: null,
  ...over,
});
const find = (records: SelectedRecord[], kind: SelectedRecord['kind'], id: string | number) => records.find((r) => r.kind === kind && r.id === id);
const keysOf = (r: SelectedRecord | undefined) => r?.keys.map((k) => k.key);
const vectors = (records: Record<string, Float32Array>, loreVecs: [DictionaryEntry, Float32Array][] = []) => ({
  query: near,
  records: new Map(Object.entries(records)),
  lore: new Map(loreVecs.map(([e, v]) => [entryVectorKey(e), v])),
});

describe('selectContext tiers', () => {
  it('gives an entity found by Names the Full tier, here or elsewhere', () => {
    const out = selectContext(input('I wave at Mara.', { hereEntityIds: ['mara'] }));
    expect(find(out, 'entity', 'mara')).toEqual({ kind: 'entity', id: 'mara', tier: 'full', keys: [{ key: 'names', at: { start: 10, end: 14 } }] });
    const away = selectContext(input('I ask about Bram Oakes.'));
    expect(find(away, 'entity', 'bram')).toMatchObject({ tier: 'full' });
  });

  it('gives an entity found by Pronoun the Full tier', () => {
    const out = selectContext(input('I ask her about bread.', { previous: { action: 'I look around.', narration: 'Mara waves from her stall.' } }));
    expect(find(out, 'entity', 'mara')).toMatchObject({ tier: 'full', keys: [{ key: 'pronoun', at: { start: 6, end: 9 } }] });
  });

  it('skips Pronoun when the action names an entity', () => {
    const out = selectContext(input('I ask Bram Oakes about her.', { previous: { action: '', narration: 'Mara waves.' } }));
    expect(find(out, 'entity', 'mara')).toBeUndefined();
  });

  it('runs an ungated Pronoun beside a named entity, and still needs a pronoun', () => {
    const over = { previous: { action: '', narration: 'Mara waves.' }, settings: { pronounGated: false } };
    const out = selectContext(input('I ask Bram Oakes about her.', over));
    expect(find(out, 'entity', 'mara')).toMatchObject({ tier: 'full', keys: [{ key: 'pronoun' }] });
    expect(find(out, 'entity', 'bram')).toMatchObject({ tier: 'full', keys: [{ key: 'names' }] });
    expect(find(selectContext(input('I ask Bram Oakes about bread.', over)), 'entity', 'mara')).toBeUndefined();
  });

  it('gives an entity found by Meaning only the Summary tier', () => {
    const out = selectContext(input('I look for the baker.', { vectors: vectors({ mara: near }), hereEntityIds: ['mara'] }));
    expect(find(out, 'entity', 'mara')).toMatchObject({ tier: 'summary', keys: [{ key: 'meaning', similarity: 1 }] });
    const away = selectContext(input('I look for the baker.', { vectors: vectors({ mara: near }) }));
    expect(find(away, 'entity', 'mara')).toMatchObject({ tier: 'summary' });
  });

  it('keeps Full when Names and Meaning both find an entity', () => {
    const out = selectContext(input('I look for Mara.', { vectors: vectors({ mara: near }) }));
    expect(find(out, 'entity', 'mara')).toMatchObject({ tier: 'full' });
    expect(keysOf(find(out, 'entity', 'mara'))).toEqual(['names', 'meaning']);
  });

  it('gives an idle entity here the Name Only tier and leaves an idle one elsewhere out', () => {
    const out = selectContext(input('I sit down.', { hereEntityIds: ['tess'] }));
    expect(find(out, 'entity', 'tess')).toEqual({ kind: 'entity', id: 'tess', tier: 'nameOnly', keys: [] });
    expect(find(out, 'entity', 'mara')).toBeUndefined();
    expect(find(out, 'entity', 'bram')).toBeUndefined();
  });

  it('always gives the current location Full', () => {
    const out = selectContext(input('I sit down.', { currentLocationId: 'square' }));
    expect(find(out, 'location', 'square')).toEqual({ kind: 'location', id: 'square', tier: 'full', keys: [] });
    const named = selectContext(input('I look over Ashford Square.', { currentLocationId: 'square' }));
    expect(find(named, 'location', 'square')).toMatchObject({ tier: 'full' });
  });

  it('gives another location any key finds the Summary tier', () => {
    const out = selectContext(input('I head to The Smithy.', { currentLocationId: 'square' }));
    expect(find(out, 'location', 'smithy')).toMatchObject({ tier: 'summary', keys: [{ key: 'names' }] });
    const meant = selectContext(input('I go where the forge burns.', { currentLocationId: 'square', vectors: vectors({ smithy: near }) }));
    expect(find(meant, 'location', 'smithy')).toMatchObject({ tier: 'summary', keys: [{ key: 'meaning' }] });
  });

  it('takes lore in by keyword activation, Names and Semantic Lore, with no tier', () => {
    const out = selectContext(input('I ask about cold iron.', { keywordLore: ['oath'], vectors: vectors({}, [[ember, near]]) }));
    expect(find(out, 'lore', 'iron')).toEqual({ kind: 'lore', id: 'iron', keys: [{ key: 'names', at: { start: 12, end: 21 } }] });
    expect(find(out, 'lore', 'oath')).toEqual({ kind: 'lore', id: 'oath', keys: [{ key: 'keyword' }] });
    expect(find(out, 'lore', 'ember')).toEqual({ kind: 'lore', id: 'ember', keys: [{ key: 'semanticLore', similarity: 1 }] });
    expect(find(out, 'lore', 'exile')).toBeUndefined();
  });

  it('takes an earlier turn in by Recall, by its turn number', () => {
    const digests = [{ turn: 2, digest: 'You heard the sentry went missing on the wall.' }, { turn: 3, digest: 'You ate bread.' }];
    const out = selectContext(input('I ask about the missing sentry.', { digests }));
    expect(out.filter((r) => r.kind === 'turn')).toEqual([{ kind: 'turn', id: 2, keys: [{ key: 'recall' }] }]);
  });
});

describe('selectContext carryover', () => {
  const previous = { action: 'I ask Tess about the oath.', narration: 'Mara swears by Cold Iron at The Smithy. The exile waits.' };
  const carry = (action: string, over: Partial<SelectionInput> = {}) =>
    selectContext(input(action, { previous, settings: { keys: ['names', 'pronoun', 'carryover'] }, ...over }));

  it('keeps the entities and lore the previous action and narration named, entities at Summary, and no place', () => {
    const out = carry('I nod and wait.');
    expect(out).toEqual([
      { kind: 'entity', id: 'mara', tier: 'summary', keys: [{ key: 'carryover' }] },
      { kind: 'entity', id: 'tess', tier: 'summary', keys: [{ key: 'carryover' }] },
      { kind: 'lore', id: 'iron', keys: [{ key: 'carryover' }] },
      { kind: 'lore', id: 'oath', keys: [{ key: 'carryover' }] },
      { kind: 'lore', id: 'exile', keys: [{ key: 'carryover' }] },
    ]);
  });

  it('stays out when the action names an entity, a place or a lore entry', () => {
    for (const action of ['I nod to Bram Oakes.', 'I walk to Ashford Square.', 'I think of The Ember.']) {
      expect(carry(action).flatMap((r) => keysOf(r) ?? []), action).not.toContain('carryover');
    }
  });

  it('raises a carried entity to Full when the Pronoun key finds it too', () => {
    const out = carry('I ask her to go on.');
    expect(find(out, 'entity', 'mara')).toMatchObject({ tier: 'full', keys: [{ key: 'pronoun' }, { key: 'carryover' }] });
  });

  it('never carries lore that is off, and off lore does not count as named', () => {
    const off = { ...coldIron, enabled: false };
    const out = carry('I turn the cold iron over.', { lore: [off, exile] });
    expect(out.filter((r) => r.kind === 'lore').map((r) => r.id)).toEqual(['exile']);
  });

  it('is off by default', () => {
    expect(selectContext(input('I nod and wait.', { previous }))).toEqual([]);
  });
});

describe('selectContext caps', () => {
  it('lets Meaning add at most one entity and one location, the closest of each', () => {
    const out = selectContext(input('I wander.', { vectors: vectors({ mara: mid, bram: near, tess: close, square: close, smithy: near }) }));
    const meant = out.filter((r) => r.keys.some((k) => k.key === 'meaning')).map((r) => `${r.kind}:${r.id}`);
    expect(meant.sort()).toEqual(['entity:bram', 'location:smithy']);
  });

  it('drops Meaning hits under the threshold', () => {
    const out = selectContext(input('I wander.', { vectors: vectors({ mara: far, square: far }) }));
    expect(out).toEqual([]);
  });

  it('lets Semantic Lore add at most three entries, keyword lore outside the cap', () => {
    const loreVecs: [DictionaryEntry, Float32Array][] = [[coldIron, near], [ember, close], [oath, mid], [exile, close]];
    const out = selectContext(input('I think of old vows.', { vectors: vectors({}, loreVecs), keywordLore: ['oath'] }));
    const semantic = out.filter((r) => r.keys.some((k) => k.key === 'semanticLore')).map((r) => r.id);
    expect(semantic.sort()).toEqual(['ember', 'exile', 'iron']);
    expect(find(out, 'lore', 'oath')).toMatchObject({ keys: [{ key: 'keyword' }] });
  });

  it('honors caps and thresholds from the settings', () => {
    const out = selectContext(input('I wander.', {
      vectors: vectors({ mara: near, bram: close }, [[coldIron, near], [ember, close]]),
      settings: { meaningCap: 2, loreCap: 1, loreThreshold: 0.95 },
    }));
    expect(out.filter((r) => r.kind === 'entity').map((r) => r.id)).toEqual(['mara', 'bram']);
    expect(out.filter((r) => r.kind === 'lore').map((r) => r.id)).toEqual(['iron']);
  });
});

describe('selectContext keys', () => {
  it('skips Meaning and Semantic Lore with no vectors, and still runs Names, Pronoun and Recall', () => {
    const out = selectContext(input('I ask her about Ashford Square and the missing sentry.', {
      previous: { action: '', narration: 'Mara waves.' },
      digests: [{ turn: 1, digest: 'The sentry went missing.' }],
    }));
    expect(out.map((r) => `${r.kind}:${r.id}:${keysOf(r)?.join('+')}`)).toEqual(['location:square:names', 'entity:mara:pronoun', 'turn:1:recall']);
  });

  it('runs only the active keys', () => {
    const out = selectContext(input('I ask Mara about the missing sentry.', {
      vectors: vectors({ smithy: near }, [[ember, near]]),
      digests: [{ turn: 1, digest: 'The sentry went missing.' }],
      keywordLore: ['oath'],
      settings: { keys: ['recall'] },
    }));
    expect(out).toEqual([{ kind: 'turn', id: 1, keys: [{ key: 'recall' }] }]);
  });

  it('keeps the Pronoun gate when Names is off', () => {
    const out = selectContext(input('I ask Bram Oakes about her.', { previous: { action: '', narration: 'Mara waves.' }, settings: { keys: ['pronoun'] } }));
    expect(out).toEqual([]);
  });

  it('never selects disabled lore, by any key', () => {
    const off = { ...lore('off', 'Old Pact', 'A pact long broken.'), enabled: false };
    const out = selectContext(input('I ask about the old pact.', { lore: [off], keywordLore: ['off'], vectors: vectors({}, [[off, near]]) }));
    expect(find(out, 'lore', 'off')).toBeUndefined();
  });

  it('matches names on word boundaries, by alias, and case-blind', () => {
    expect(find(selectContext(input('I call out to mara.')), 'entity', 'mara')).toBeDefined();
    expect(find(selectContext(input('I sit by Tessa.')), 'entity', 'tess')).toBeUndefined();
  });
});
