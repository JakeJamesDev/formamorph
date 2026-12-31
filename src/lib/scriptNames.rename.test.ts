import { describe, expect, it } from 'vitest';
import { allRows, NO_NAME_ROWS, readRow, ROW_IDS, type ScriptHomeKind, type ScriptNameRow, WORLD_PLACEHOLDERS, worldWithCode } from '@/test/scriptNameTable';
import type { ScriptNameKind } from './statCodeResolver';
import { pickedEdits, planCodeRename, type CodeRenameInput, type RenameRoot } from './statCodeRename';
import { traitOwnerMaps } from './statCodeTraits';

/** The shared table through rename. */

/** The rename root a kind's name field offers. Null = the editor offers no rewrite for this kind. */
const ROOTS: Record<ScriptNameKind, RenameRoot | null> = {
  stat: 'stats', trait: 'traits', placeholder: 'placeholders', entity: 'placeholders', dictionary: 'placeholders',
  location: 'locations', worldOption: 'options', effect: 'effects', skill: 'skills',
  dictionaryEntry: null, item: null, currency: null,
};

/** Rows that rename does not rewrite yet. Ticket 06 fills these. */
const NOT_YET = new Set([
  'stat through a variable', 'trait on owner', 'trait through a variable', 'trait through a variable named as the global',
  'trait in backticks', 'trait with an escaped quote', 'placeholder on owner', 'placeholder on an item',
  'location dot', 'location in brackets', 'entry dot', 'item dot', 'item in brackets', 'item in an item script', 'currency in brackets',
]);

/** The name each no-name row would lose to a wrong rename. */
const AT_RISK: Record<string, [ScriptNameKind, string]> = {
  'the author’s own variable': ['trait', 'Brave'], 'plain text': ['trait', 'Brave'],
  'text in backticks with a value in it': ['trait', 'Brave'], 'a global the code declares again': ['trait', 'Brave'],
  'args in a World Tool': ['trait', 'Brave'], 'a variable set twice': ['trait', 'Scarred'],
  'a variable of another function': ['trait', 'Brave'], 'a callback that also reads self': ['stat', 'Vigor'],
};

const NEW_NAME = 'Renamed';

/** The scripts after the rename, with every pick taken; null where the editor offers nothing. */
function renamed(kind: ScriptNameKind, name: string, code: string, home: ScriptHomeKind | undefined) {
  const root = ROOTS[kind];
  if (!root) return null;
  const world = worldWithCode(code, home);
  const id = ROW_IDS[name];
  const input: CodeRenameInput = {
    root, oldName: name, newName: NEW_NAME, otherNames: [],
    stats: world.stats!, traits: world.traits, entities: world.entities, dictionaries: world.dictionaries,
    placeholders: { list: world.placeholders, owners: world.placeholderOwners },
    worldScripts: world.worldScripts, worldTools: world.worldTools, items: world.items, effects: world.effects, skills: world.skills,
    ...(kind === 'stat' && { stat: { id, ...(id === 'trust' && { entityId: 'mara' }) } }),
    ...(kind === 'trait' && { traitOwnerMaps: traitOwnerMaps({ traits: world.traits, traitGroups: [], entities: world.entities }, WORLD_PLACEHOLDERS, id) }),
    ...((kind === 'placeholder' || kind === 'entity' || kind === 'dictionary') && { subject: { kind, id } }),
  };
  const plan = planCodeRename(input);
  if (!plan) return null;
  const edits = plan.pickBoxes
    ? pickedEdits(plan.pickBoxes, new Set(plan.pickBoxes.flatMap((box) => box.unsure.map((pick) => pick.id)))).edits
    : plan.edits;
  return edits.flatMap((edit) => Object.values(edit.scripts).map((script) => ({ home: edit.home.kind, code: script })));
}

/** The home kind a plan's edit names for a script home. */
const EDIT_HOME: Record<ScriptHomeKind, string> = {
  world: 'world', stat: 'stat', entity: 'entity', trait: 'trait', tool: 'tool', item: 'item', effect: 'effect', skill: 'skill',
};

/** The row's code with the marked name renamed, quotes kept. */
function expected(row: Pick<ScriptNameRow, 'code'>) {
  const { code, from, to } = readRow(row);
  return code.slice(0, from) + NEW_NAME + code.slice(to);
}

describe('rename', () => {
  it.each(allRows())('$row.id', ({ kind, row }) => {
    const result = renamed(kind, row.name, readRow(row).code, row.home);
    // A row that starts to rename leaves the list above.
    if (NOT_YET.has(row.id)) {
      expect(result).toBeNull();
      return;
    }
    expect(result).toEqual([{ home: EDIT_HOME[row.home ?? 'world'], code: expected(row) }]);
  });

  it.each(NO_NAME_ROWS)('$id stays as written', (row) => {
    const { code } = readRow(row);
    const [kind, name] = AT_RISK[row.id];
    for (const result of renamed(kind, name, code, row.home) ?? []) expect(result.code).toBe(code);
  });

  it.each(Object.keys(EDIT_HOME) as ScriptHomeKind[])('reaches a %s script', (home) => {
    expect(renamed('stat', 'Vigor', 'return stats.Vigor.value;', home))
      .toContainEqual({ home: EDIT_HOME[home], code: 'return stats.Renamed.value;' });
  });
});
