import { describe, expect, it } from 'vitest';
import { planDirective } from '@/components/game/GamePrompts';
import { entityOneLiners } from '@/lib/locationContext';
import type { Entity } from '@/types';
import {
  blindItems, capturedEntityBlocks, dropPlanDirective, joinLabels, notHereErrors, notHereNames, recoverState, shuffled, starCases, spliceSelected, splitBlocks, TEMPLATE_ORDER, withRuntimeFields,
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

  it('reads the marks the one-liner renderer writes', () => {
    const entities = [
      { id: 'm', name: 'Moth', pronouns: 'she/her', aiSummary: 'Innkeeper.' },
      { id: 's', name: 'Sable', aiDescription: 'The astronomer. She reads stars.' },
    ] as unknown as Entity[];
    expect(notHereNames(`## Entities\n${entityOneLiners(['m', 's'], entities, 'markdown')}`)).toEqual(['Moth', 'Sable']);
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
