import { describe, expect, it } from 'vitest';
import { defaultRecapUserPrompt } from '@/components/game/GamePrompts';
import { planDirective } from './sent-prompts';
import {
  blindItems, capturedEntityBlocks, CONTROL_TOKENS, dropPlanDirective, joinLabels, missCause, notHereErrors, notHereNames, ownEntry, promptEntries, rankCosines, recoverState,
  SELECTED_TOKENS, shuffled, spliceControl, starCases, spliceSelected, splitBlocks, TEMPLATE_ORDER, withoutRuntimeFields, withRecall, withRuntimeFields,
} from './narrationAb';

const system = [
  'You are the narrator.\n\n',
  '## Guidelines\n- Write.\n\n',
  '## Game World\nA keep.\n\n',
  '## Current Location\n- **name:** Gate Yard\n- **description:** Mud and horses.\n\n',
  '## Sublocations\n- **Smithy:** Forge.\n\n',
  '## Entities in the Current Location\nAn entity is a character.\n\n- **Bram**\n  - **description:** The smith.\n  - **stats:**\n    - **Health:** Hale.\n- **Ivo**\n  - **description:** A guard.\n\n',
  '## Items Here\n- **Bram**\n  - **carried:** Hammer\n\n',
  '## Entities Known Here\nKnown.\n\n- **Wren**\n  - **summary:** A scout.\n  - **traits:** Keen Eye\n\n',
  '## Foreground Lore\nCold Iron: Iron that bites the dead.\n\n',
  '## Output\nOnly prose.',
].join('');

describe('spliceSelected', () => {
  const selected = [
    { slot: 'Current Location', text: '## Current Location\n- **name:** Gate Yard\n' },
    { slot: 'Entities in the Current Location', text: '\n## Entities\n- **Bram**\n' },
    { slot: 'Foreground Lore', text: '## Foreground Lore\nCold Iron: Iron that bites the dead.' },
    { slot: 'Background Lore', text: '' },
  ];

  it('swaps every replaced block for the selected ones and keeps every other block byte for byte', () => {
    const out = splitBlocks(spliceSelected(system, selected));
    expect(out.map((b) => b.title)).toEqual(['', 'Guidelines', 'Game World', 'Current Location', 'Entities', 'Items Here', 'Foreground Lore', 'Output']);
    const before = splitBlocks(system);
    for (const title of ['', 'Guidelines', 'Game World', 'Items Here', 'Output']) {
      expect(out.find((b) => b.title === title)?.text).toBe(before.find((b) => b.title === title)?.text);
    }
  });

  it('places a selected block by template order when the capture has no block in its slot', () => {
    const bare = system.replace(/## Foreground Lore\n[^#]*/, '');
    expect(splitBlocks(spliceSelected(bare, selected)).map((b) => b.title).slice(-2)).toEqual(['Foreground Lore', 'Output']);
  });

  it('gives control the roster in place of the entity blocks alone', () => {
    const out = splitBlocks(spliceControl(system, [{ slot: 'Entities in the Current Location', text: '\n## Entities\n- **Bram**\n' }]));
    expect(out.map((b) => b.title)).toEqual(['', 'Guidelines', 'Game World', 'Current Location', 'Sublocations', 'Entities', 'Items Here', 'Foreground Lore', 'Output']);
    const before = splitBlocks(system);
    for (const b of out.filter((x) => x.title !== 'Entities')) expect(b.text).toBe(before.find((x) => x.title === b.title)?.text);
  });

  it('renders both arms from the shipped chip, apart from its scope', () => {
    const [control] = CONTROL_TOKENS;
    const selectedToken = SELECTED_TOKENS.find((t) => t.slot === control.slot)!.token;
    expect(control.token).toContain('<ENTITIES|roster.');
    expect(selectedToken).not.toBe(control.token);
    expect(selectedToken.replace('|selected.', '|roster.')).toBe(control.token);
  });

  it('knows every slot it fills from the shipped narration prompt', () => {
    for (const title of ['Background Lore', 'Current Location', 'Entities in the Current Location', 'Items Here', 'Foreground Lore', 'Output']) {
      expect(TEMPLATE_ORDER).toContain(title);
    }
  });
});

describe('recoverState', () => {
  const world = {
    locations: [{ id: 'l1', name: 'Gate Yard' }, { id: 'l2', name: 'Smithy' }],
    entities: [{ id: 'e1', name: 'Bram' }, { id: 'e2', name: 'Ivan', aliases: ['Ivo'] }, { id: 'e3', name: 'Wren' }],
    lore: [{ id: 'd1', name: 'Cold Iron', value: 'Iron that bites the dead.' }, { id: 'd2', name: 'Ember', value: 'The holy flame of the keep.' }],
  };

  it('reads the location, the people here by name or alias, and the lore the prompt shows', () => {
    expect(recoverState(system, world)).toEqual({ locationId: 'l1', hereIds: ['e1', 'e2'], unmatchedHere: [], loreIds: ['d1'] });
  });

  it('reports a here name the world does not hold', () => {
    expect(recoverState(system.replace('**Ivo**', '**Stranger**'), world).unmatchedHere).toEqual(['Stranger']);
  });
});

describe('withRuntimeFields', () => {
  const captured = capturedEntityBlocks(system);

  it('takes stats and traits from the captured block at the same detail', () => {
    const rendered = '- **Bram**\n  - Not here\n  - **description:** The smith.\n  - **stats:**\n    - **Health:** Wounded.\n    - **Mana:** Full.';
    const out = withRuntimeFields(rendered, captured);
    expect(out.text).toBe('- **Bram**\n  - Not here\n  - **description:** The smith.\n  - **stats:**\n    - **Health:** Hale.');
    expect(out.authored).toEqual([]);
  });

  it('keeps the authored fields, and names the entity, when no captured block has its detail', () => {
    const rendered = '- **Wren**\n  - **description:** A scout of the hills.\n  - **traits:** Keen Eye, Quick';
    const out = withRuntimeFields(rendered, captured);
    expect(out.text).toBe(rendered);
    expect(out.authored).toEqual(['Wren']);
  });

  it('drops a field the captured block does not carry', () => {
    const out = withRuntimeFields('- **Ivo**\n  - **description:** A guard.\n  - **stats:**\n    - **Health:** Hale.', captured);
    expect(out.text).toBe('- **Ivo**\n  - **description:** A guard.');
  });
});

describe('withRuntimeFields over a tiered roster', () => {
  const tiered = '- **Bram**\n  - **description:** The smith.\n  - **stats:**\n    - **Health:** Wounded.\n\n- **Ada**\n  - **summary:** A cook.\n- **Wren**\n  - **summary:** A scout.\n\nIvo (Here)\n- **Hob** (he/him): A carter.\n  - **presence:** Away';

  it('keeps every entry whole when a blank line sits between the tiers', () => {
    const out = withRuntimeFields(tiered, capturedEntityBlocks(system));
    expect(out.text).toBe(tiered.replace('Wounded.', 'Hale.').replace('A scout.\n', 'A scout.\n  - **traits:** Keen Eye\n'));
  });

  it('drops stats and traits alone for the roster comparison', () => {
    expect(withoutRuntimeFields(tiered)).toBe(tiered.replace('  - **stats:**\n    - **Health:** Wounded.\n', ''));
  });
});

describe('the stricter scorer', () => {
  const prompt = [
    '## Background Lore\nBram: The smith. He forges cold iron.\n\n',
    '## Current Location\n- **name:** Gate Yard\n- **description:** Mud and horses.\n\n- **Smithy:** A forge.\n  - Not here\n- **Chapel:** Cold stone.\n  - Not here\n- **Well**\n  - Not here\n\n',
    '## Entities\nAn entity is a character.\n\n- **Ivo**\n  - **description:** A guard.\n  - **relationship:** Wenna is his sister\n  - **presence:** Here\n\n- **Ada**\n\n  - **summary:** A cook.\n  - **presence:** Here\n\nBram (Here)\n- **Tess** (she/her): A captain.\n  - **presence:** Elsewhere (Quay)\n- **Moth** (they/them)\n  - **presence:** Away\n\n',
    '## Output\nOnly prose.\n- **Wren**\n  - **description:** Not an entry.',
  ].join('');
  const entries = promptEntries(prompt, new Set(['Gate Yard', 'Smithy', 'Well']));
  const tierOf = (key: string) => ownEntry(entries, key)?.tier ?? null;

  it('reads each entity entry at its tier', () => {
    expect([tierOf('e:Ivo'), tierOf('e:Ada'), tierOf('e:Tess'), tierOf('e:Moth')]).toEqual(['full', 'summary', 'oneLiner', 'nameOnly']);
  });

  it('counts no entity for lore about it, a bare name, another entry, or a list outside the roster', () => {
    expect(tierOf('d:Bram')).toBe('full');
    expect([tierOf('e:Bram'), tierOf('e:Wenna'), tierOf('e:Wren')]).toEqual([null, null, null]);
  });

  it('reads the current place in full, a picked place as a summary and any other as a one-liner', () => {
    expect([tierOf('l:Gate Yard'), tierOf('l:Smithy'), tierOf('l:Chapel'), tierOf('l:Well')]).toEqual(['full', 'summary', 'oneLiner', 'nameOnly']);
    expect(ownEntry(promptEntries(prompt), 'l:Chapel')?.tier).toBe('summary');
  });

  it("spans the record's own entry", () => {
    const { start, end } = ownEntry(entries, 'e:Tess')!;
    expect(prompt.slice(start, end)).toBe('- **Tess** (she/her): A captain.\n  - **presence:** Elsewhere (Quay)');
  });
});

describe('withRecall', () => {
  const digests = new Map([[1, 'You met Bram.'], [2, 'You paid Ivo.'], [3, 'You slept.']]);
  const narrations = new Map([[1, 'Bram nods.'], [2, 'Ivo takes the coin.'], [3, 'Night falls.']]);
  const now = 'Now you are at Gate Yard; the scene is already underway.';
  const head = { role: 'system', content: 'S' };
  const floor = [{ role: 'user', content: 'I sleep.' }, { role: 'assistant', content: 'Night falls.' }, { role: 'user', content: 'I rise.' }];
  const recap = (body: string) => [{ role: 'user', content: defaultRecapUserPrompt }, { role: 'assistant', content: `${body}\n\n${now}` }];
  const add = (messages: { role: string; content: string }[], picks: number[]) => withRecall(messages, picks, { digests, narrations, nowLine: now });

  it('joins picked digests to the recap in turn order, after the opening, and leaves the other messages alone', () => {
    const out = add([head, ...recap('The gate opened. You paid Ivo.'), ...floor], [1]);
    expect(out).toEqual({ messages: [head, ...recap('The gate opened. You met Bram. You paid Ivo.'), ...floor], added: [1] });
  });

  it('skips a pick the history holds as a digest or as its narration', () => {
    const messages = [head, ...recap('You paid Ivo.'), ...floor];
    expect(add(messages, [2, 3])).toEqual({ messages, added: [] });
  });

  it('refuses a captured recap it cannot rebuild byte for byte', () => {
    expect(() => add([head, ...recap('The gate opened.  You paid Ivo.'), ...floor], [1])).toThrow(/does not rebuild/);
  });

  it('adds a recap ahead of the turns when the capture has none', () => {
    expect(add([head, ...floor], [2, 1]).messages).toEqual([head, ...recap('You met Bram. You paid Ivo.'), ...floor]);
  });
});

describe('the miss report', () => {
  it('ranks cosines closest first', () => {
    const query = new Float32Array([1, 0]);
    expect(rankCosines(query, [{ key: 'e:Ada', vec: new Float32Array([0.6, 0.8]) }, { key: 'e:Bram', vec: query }])).toEqual([{ key: 'e:Bram', cosine: 1 }, { key: 'e:Ada', cosine: 0.6 }]);
  });

  it('names the threshold, the cap and the key of this arm that held the record back', () => {
    const at = (cosine: number, over: Partial<Parameters<typeof missCause>[0]> = {}) => missCause({
      key: 'e:Ada', nameOnly: false, carryable: true, carryover: true, pronounGate: false, gatedBy: ['e:Bram', 'l:Smithy'],
      ranked: [{ key: 'e:Bram', cosine: 0.9 }, { key: 'e:Ada', cosine }], threshold: 0.39, cap: 1, ...over,
    });
    expect(at(0.3)).toBe('no key found it; cosine 0.30, rank 2: below 0.39; named last turn, but Carryover held it back, since the action names e:Bram, l:Smithy');
    expect(at(0.5)).toContain('over the cap of 1');
    expect(at(0.3, { carryover: false })).toContain('this arm has no Carryover key');
    expect(at(0.3, { carryover: false, pronounGate: true })).toMatch(/the Pronoun gate held it back, since the action names e:Bram$/);
  });

  it('says why Recall passed an earlier turn over, and when lore is off', () => {
    const base = { nameOnly: false, carryable: true, carryover: true, pronounGate: false, gatedBy: [], ranked: [], threshold: 0.39, cap: 1 };
    const recall = (sharedWords: string[] | null) => missCause({ ...base, key: 't:8', sharedWords });
    expect([recall(null), recall([]), recall(['sentry'])]).toEqual([
      'Recall: it has no digest', 'Recall: its digest shares no word with the action', 'Recall: its digest shares sentry, but 5 turns match better',
    ]);
    expect(missCause({ ...base, key: 'd:Old Pact', off: true })).toBe('switched off this turn, so every key skips it; named last turn');
  });
});

describe('starCases', () => {
  const rec = (arm: string, run: number, held: string[], errors: string[]) => ({
    case: `w/names#1 r${run}`, arm, input: { run },
    metrics: { inPrompt: held.length, factErrors: errors.length },
    items: ['e:Bram', 'd:Cold Iron'].map((key) => ({ key, status: held.includes(key) ? 'in prompt' : 'missing' })),
    factErrors: errors.map((record) => ({ quote: 'q', record, kind: 'contradicts' as const })),
  });

  it('stars an error on a record the arm dropped and control held, and a lost record once per turn', () => {
    const stars = starCases([
      rec('control', 1, ['e:Bram', 'd:Cold Iron'], []), rec('selected', 1, ['d:Cold Iron'], ['character or thing: Bram']),
      rec('control', 2, ['e:Bram', 'd:Cold Iron'], []), rec('selected', 2, ['d:Cold Iron'], []),
    ]);
    expect(stars).toEqual([{ case: 'w/names#1 r1', arm: 'selected', note: "errs on character or thing: Bram, which control's prompt held; holds 1 needed vs control 2" }]);
  });

  it('stars a case two errors over control in either selected arm, and leaves one error over alone', () => {
    const both = ['e:Bram', 'd:Cold Iron'];
    const twice = ['lore: Cold Iron', 'lore: Cold Iron'];
    const stars = starCases([
      rec('control', 1, both, []), rec('selected', 1, both, twice), rec('selected-oneline', 1, both, twice),
      rec('control', 2, both, []), rec('selected', 2, both, ['lore: Cold Iron']), rec('selected-oneline', 2, both, ['lore: Cold Iron']),
    ]);
    expect(stars).toEqual([
      { case: 'w/names#1 r1', arm: 'selected', note: '2 fact errors vs control 0' },
      { case: 'w/names#1 r1', arm: 'selected-oneline', note: '2 fact errors vs control 0' },
    ]);
  });

  it('stars every arm and run of an evidence turn, beside any other note', () => {
    const both = ['e:Bram', 'd:Cold Iron'];
    const evidence = [{ turn: 'w/names#1', note: 'evidence: the smith' }];
    const stars = starCases([
      rec('control', 1, both, []), rec('selected', 1, both, ['lore: Cold Iron', 'lore: Cold Iron']),
      { ...rec('control', 1, both, []), case: 'w/names#2 r1' }, { ...rec('selected', 1, both, []), case: 'w/names#2 r1' },
    ], evidence);
    expect(stars).toEqual([
      { case: 'w/names#1 r1', arm: 'control', note: 'evidence: the smith' },
      { case: 'w/names#1 r1', arm: 'selected', note: 'evidence: the smith; 2 fact errors vs control 0' },
    ]);
  });

  it('stars the Tessin visit and the innkeeper turns by default', () => {
    const at = (c: string) => ({ ...rec('selected-oneline', 3, [], []), case: `${c} r3` });
    expect(starCases([at('vane-hollow/names#13'), at('emberwatch/roles#6'), at('emberwatch/roles#60')]).map((s) => s.note))
      .toEqual(['evidence: the Tessin visit', 'evidence: the innkeeper']);
  });
});

describe('notHereNames', () => {
  it('reads each entry above a Not here line and each name-only mark, and skips here entries', () => {
    const prompt = [
      '## Current Location', '- **Gate Yard:** Mud.', '- **Smithy:** A forge.', '  - Not here', '',
      '## Entities', '- **Bram**', '  - pronouns: he/him', '- **Wenna**', '  - Not here', '  - pronouns: she/her',
      '- **Tessin** (she/her): The smith.', '  - Not here', 'Hob, Ilsa (not here), Jory Pike (not here)',
    ].join('\n');
    expect(notHereNames(prompt)).toEqual(['Smithy', 'Wenna', 'Tessin', 'Ilsa', 'Jory Pike']);
  });
});

describe('notHereErrors', () => {
  const rec = (arm: string, run: number, errors: string[], notHere?: string[]) => ({
    case: `w/names#1 r${run}`, arm, input: { run }, metrics: {}, items: [], notHere,
    factErrors: errors.map((record) => ({ quote: 'q', record, kind: 'invents' as const })),
  });

  it("counts each selected arm's errors on its not-here records beside control's on the same records and case", () => {
    const rows = notHereErrors([
      rec('control', 1, ['character or thing: Wenna', 'place: Smithy', 'character or thing: Bram']),
      rec('selected', 1, ['character or thing: Wenna', 'character or thing: Wenna', 'character or thing: Bram'], ['Wenna']),
      rec('selected-oneline', 1, [], ['Wenna', 'Smithy']),
      rec('control', 2, []),
      rec('selected', 2, ['lore: Wenna'], ['Wenna']),
    ]);
    expect(rows).toEqual([
      { arm: 'selected', marked: 2, errors: 2, controlErrors: 1 },
      { arm: 'selected-oneline', marked: 2, errors: 0, controlErrors: 2 },
    ]);
  });
});

describe('dropPlanDirective', () => {
  it('cuts the plan off the final user message and leaves a request without one unchanged', () => {
    const plain = [{ role: 'system', content: 'S' }, { role: 'user', content: 'I look around.' }];
    expect(dropPlanDirective(plain)).toEqual(plain);
    const planned = [plain[0], { role: 'user', content: `I look around.${planDirective('- Bram greets you.')}` }];
    expect(dropPlanDirective(planned)).toEqual(plain);
  });
});

describe('blind labels', () => {
  it('shuffles the same way for the same seed, and differently for another', () => {
    const ids = Array.from({ length: 20 }, (_, i) => i);
    expect(shuffled(ids, 7)).toEqual(shuffled(ids, 7));
    expect(shuffled(ids, 7)).not.toEqual(shuffled(ids, 8));
    expect([...shuffled(ids, 7)].sort((a, b) => a - b)).toEqual(ids);
  });

  it('numbers the items after the shuffle, so an id says nothing about the arm', () => {
    // Records arrive case by case, three arms in a row, as the A/B writes them.
    const arms = ['control', 'selected', 'selected-oneline'];
    const entries = Array.from({ length: 60 }, (_, i) => ({ key: { arm: arms[i % 3] }, text: { n: i } }));
    const items = blindItems(entries, 20261211);
    expect(items.map((x) => x.item.id)).toEqual(entries.map((_, i) => `n${String(i + 1).padStart(4, '0')}`));
    const armAtSlot = (slot: number) => new Set(items.filter((_, i) => i % 3 === slot).map((x) => x.key.arm));
    expect([0, 1, 2].every((slot) => armAtSlot(slot).size === 3)).toBe(true);
  });

  it('refuses an id labeled twice or never', () => {
    expect(joinLabels(['a'], [{ id: 'a', errors: [] }]).get('a')).toEqual([]);
    expect(() => joinLabels(['a', 'b'], [{ id: 'a', errors: [] }])).toThrow(/1 blind ids have no label/);
    expect(() => joinLabels(['a'], [{ id: 'a', errors: [] }, { id: 'a', errors: [] }])).toThrow(/twice/);
  });
});
