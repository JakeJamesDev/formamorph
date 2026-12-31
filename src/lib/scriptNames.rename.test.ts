import { describe, expect, it } from 'vitest';
import { allRows, NO_NAME_ROWS, readRow, ROW_IDS, type ScriptHomeKind, type ScriptNameRow, worldWithCode } from '@/test/scriptNameTable';
import type { ScriptNameKind } from './statCodeResolver';
import type { TraitLink } from '@/types';
import { pickedEdits, planCodeRename, type CodeRenameInput, type RenameRoot } from './statCodeRename';

/** The shared table through rename. */

/** The rename root a kind's name field offers. Null = the editor offers no rewrite for this kind. */
const ROOTS: Record<ScriptNameKind, RenameRoot | null> = {
  stat: 'stats', trait: 'traits', placeholder: 'placeholders', entity: 'placeholders', dictionary: 'placeholders',
  location: 'locations', worldOption: 'options', effect: 'effects', skill: 'skills',
  mediaEntry: 'media', layer: 'layers', opening: 'openings',
  dictionaryEntry: null, item: 'items', currency: 'currencies', body: 'bodies', equipSlot: 'slots',
};

/** The name each no-name row would lose to a wrong rename. */
const AT_RISK: Record<string, [ScriptNameKind, string]> = {
  'the author’s own variable': ['trait', 'Brave'], 'plain text': ['trait', 'Brave'],
  'text in backticks with a value in it': ['trait', 'Brave'], 'a global the code declares again': ['trait', 'Brave'],
  'args in a World Tool': ['trait', 'Brave'], 'an entity map on the args of a World Tool': ['trait', 'Brave'], 'a variable set twice': ['trait', 'Scarred'],
  'an empty variable given two values': ['trait', 'Scarred'],
  'an empty variable given a compound write': ['trait', 'Scarred'], 'the second name of a declared pattern': ['trait', 'Scarred'],
  'the second part of an entity': ['trait', 'Scarred'], 'the rest of a pair': ['trait', 'Scarred'],
  'a variable of another function': ['trait', 'Brave'], 'a callback that also reads self': ['stat', 'Vigor'],
};

const NEW_NAME = 'Renamed';

/** The scripts after the rename, with every pick taken; null where the editor offers nothing. */
function renamed(kind: ScriptNameKind, name: string, code: string, home: ScriptHomeKind | undefined, links?: TraitLink[]) {
  const root = ROOTS[kind];
  if (!root) return null;
  const table = worldWithCode(code, home);
  const world = { ...table, entities: table.entities.map((entity) => (entity.id === 'mara' && links ? { ...entity, traitLinks: links } : entity)) };
  const id = ROW_IDS[name];
  const input: CodeRenameInput = {
    root, oldName: name, newName: NEW_NAME, otherNames: [],
    stats: world.stats!, traits: world.traits, entities: world.entities, dictionaries: world.dictionaries,
    placeholders: { list: world.placeholders, owners: world.placeholderOwners },
    worldScripts: world.worldScripts, worldTools: world.worldTools, items: world.items, effects: world.effects, skills: world.skills,
    currencies: world.currencies, bodies: world.bodies, slots: world.slots,
    ...(kind === 'stat' && { stat: { id, ...(id === 'trust' && { entityId: 'mara' }) } }),
    ...(kind === 'trait' && { traitId: id }), locations: world.locations,
    ...(kind === 'opening' && { opening: { ownerNames: null, shared: false } }),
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
  world: 'world', stat: 'stat', entity: 'entity', trait: 'trait', ownTrait: 'entityTrait', linkTrait: 'traitLink', tool: 'tool', item: 'item', effect: 'effect', skill: 'skill',
};

/** The row's code with the marked name renamed, quotes kept. */
function expected(row: Pick<ScriptNameRow, 'code'>) {
  const { code, from, to } = readRow(row);
  return code.slice(0, from) + NEW_NAME + code.slice(to);
}

describe('rename', () => {
  it.each(allRows())('$row.id', ({ kind, row }) => {
    const result = renamed(kind, row.name, readRow(row).code, row.home);
    // These kinds have no name field that offers a rewrite.
    if (!ROOTS[kind]) {
      expect(result).toBeNull();
      return;
    }
    expect(result).toEqual([{ home: EDIT_HOME[row.home ?? 'world'], code: expected(row) }]);
  });

  it.each(['Brave', 'Scarred'])('rewrites %s on a target as on a present entity', (name) => {
    const link: TraitLink = { id: 'link', originalId: 'brave', kind: 'trait', originalName: 'Brave', groupId: null };
    const scripts = (read: string) => renamed('trait', name, `const t = ${read};\nreturn t.traits.${name}.enabled;`, 'skill', [link])
      ?.map((script) => script.code.split('\n')[1]);
    expect(scripts('args.targets[0]')).toEqual(['return t.traits.Renamed.enabled;']);
    expect(scripts('location.present[0]')).toEqual(['return t.traits.Renamed.enabled;']);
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
