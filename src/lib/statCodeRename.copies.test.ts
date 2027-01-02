/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engines loading through their filesystem paths.)
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { testScript } from '@/lib/formaquestion/helpCodeTestRun';
import { emptyCodeWorld } from '@/test/helpFixtures';
import type { Entity, Item, Placeholder, Script, Stat } from '@/types';
import { planCodeRename, type CodeRenameInput } from './statCodeRename';
import { encodePlaceholderToken } from './placeholders';

/** A Blueprint placeholder rename, which gives its Copies the new name too. */

const world = (code: string): Script[] => [{ id: 'w', timing: 'after', code }];
const placeholder = (id: string, name: string, extra: Partial<Placeholder> = {}): Placeholder =>
  ({ id, name, values: [{ id: `${id}-value`, text: 'plain' }], ...extra });

/** `Coat` on the world and its Copy on Mara, stored under `copyName`. */
const coatWorld = (name: string, copyName: string) => {
  const blueprint = placeholder('bp', name);
  const copy = placeholder('copy', copyName, { blueprintId: 'bp' });
  const mara: Entity = { id: 'mara', name: 'Mara', placeholders: [copy] };
  return { blueprint, copy, mara };
};

/** The script a rename of `Coat` to `Cape` writes, where the Copy was stored as `stored`. */
function renamedCoat(code: string, stored = 'Coat') {
  // The offer reads the world after the edit, so both already have the new name.
  const { blueprint, copy, mara } = coatWorld('Cape', 'Cape');
  return planCodeRename({
    root: 'placeholders', oldName: 'Coat', newName: 'Cape', stats: [], otherNames: [], worldScripts: world(code),
    subject: { kind: 'placeholder', id: 'bp' }, copyNames: { copy: stored }, entities: [mara],
    placeholders: { list: [blueprint, copy], owners: new Map([['copy', { kind: 'entity', id: 'mara', name: 'Mara' }]]) },
  })?.edits[0]?.scripts.w;
}

/** What Test Code returns for `code` in a world whose Blueprint and Copy have `name`. */
async function testCode(code: string, name: string) {
  const { blueprint, mara } = coatWorld(name, name);
  const vigor = { id: 'vigor', name: 'Vigor', type: 'number', min: 0, max: 100, value: 50 } as Stat;
  const result = await testScript(code, 'before', { kind: 'stat', name: 'Vigor' }, {
    ...emptyCodeWorld(), stats: [vigor], entities: [mara], placeholders: [blueprint],
  });
  return result.world ? result.run?.value : undefined;
}

describe('a Blueprint placeholder rename', () => {
  // The first run loads the script engine.
  beforeAll(async () => { await testCode('return 1;', 'Coat'); });

  const code = 'const held = entities.Mara.placeholders;\n'
    + 'return (held.Coat ? 1 : 0) + (Object.values(held).some((p) => p.name === "Coat") ? 2 : 0);';

  it('changes the Copy’s key and compared name, and Test Code gives the same result', async () => {
    const after = renamedCoat(code);
    expect(after).toBe(code.replace('held.Coat', 'held.Cape').replace('"Coat"', '"Cape"'));
    expect(await testCode(code, 'Coat')).toBe(3);
    expect(await testCode(after!, 'Cape')).toBe(3);
    // The old script's compared name misses the renamed world. Test Code stands in a value for the old key.
    expect(await testCode(code, 'Cape')).toBe(1);
  });

  it('changes a script that uses the stored name of a Copy that differed', () => {
    const own = 'const held = entities.Mara.placeholders;\nheld.Cloak;\nreturn Object.values(held)[0].name === "Cloak";';
    expect(renamedCoat(own, 'Cloak')).toBe(own.replaceAll('Cloak', 'Cape'));
  });
});

describe('a name that holds the renamed chip and that another entry shares', () => {
  const chip = encodePlaceholderToken({ id: 'metal', mode: 'world', placementId: 'p1' });
  const picks = (code: string, items: Item[], extra: Partial<CodeRenameInput> = {}) => planCodeRename({
    root: 'placeholders', oldName: 'Metal', newName: 'Alloy', stats: [], otherNames: [], worldScripts: world(code),
    subject: { kind: 'placeholder', id: 'metal' }, items, placeholders: { list: [placeholder('metal', 'Alloy')] }, ...extra,
  })?.pickBoxes?.flatMap((box) => box.unsure.map((pick) => pick.renamed));

  it('gives the row the whole name and its new form', () => {
    const items = [{ id: 'a', name: `${chip} Sword` }, { id: 'b', name: 'Metal Sword' }] as Item[];
    expect(picks('return items["Metal Sword"];', items)).toEqual([{ oldName: 'Metal Sword', newName: 'Alloy Sword' }]);
  });
});
