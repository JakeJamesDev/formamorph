import { describe, expect, it } from 'vitest';
import { allRows, homeOptions, NO_NAME_ROWS, readRow, WORLD_PLACEHOLDERS } from '@/test/scriptNameTable';
import { codeCompletions, codeDiagnostics, type CodeDiagnostic, type SurfaceAnalysisOptions } from './statCodeAnalysis';
import { statBoxAnalysisOptions, statCodeWorldNames } from './statCodeBoxOptions';
import type { ScriptNameKind } from './statCodeResolver';
import { ITEM_SCRIPT_SURFACE, scriptSurface } from './statCodeSurface';
import { worldToolSurface } from './tools/worldToolSurface';

/** The shared table through warnings. */

/** What a misspelled name is marked with, by row. A row with no list, a layer or a media entry, gets no mark. */
const MARKS: Record<string, 'error' | 'warning'> = {
  'stat dot': 'error', 'stat in a stat box': 'error', 'stat on owner': 'error', 'stat on an entity': 'warning', 'stat through a variable': 'error',
  'trait dot': 'error', 'trait in a trait box': 'error', 'trait in a World Tool': 'error', 'trait in backticks': 'error', 'trait with an escaped quote': 'error',
  'trait on persona': 'warning', 'trait on an entity': 'warning', 'trait on owner': 'warning', 'trait on owner in an own trait': 'warning',
  'trait on owner in a link override': 'warning', 'trait through a variable': 'warning', 'trait through a variable named as the global': 'warning',
  'trait through a variable set later': 'warning', 'trait through the second variable of one declaration': 'warning', 'trait through a variable that starts null': 'warning', 'trait through a variable set in a branch': 'warning',
  'placeholder dot': 'error', 'placeholder on an entity': 'warning', 'placeholder on a book': 'warning', 'placeholder on owner': 'warning',
  'placeholder on an item': 'warning',
  'entity dot': 'warning', 'entity in brackets': 'warning', 'dictionary dot': 'warning', 'entry dot': 'warning',
  'option dot': 'error', 'option in brackets': 'error',
  'location dot': 'error', 'location in brackets': 'error', 'item dot': 'error', 'item in brackets': 'error', 'item in an item script': 'error',
  'currency in brackets': 'error', 'effect in brackets': 'error', 'effect in an Effect script': 'error', 'skill in brackets': 'error',
  'skill in a Skill script': 'error',
  // A call that takes an entity or a place warns: a library or discovered character can have the name.
  'give to an entity': 'warning', 'move an instance to an entity': 'warning', 'apply an effect': 'warning', 'source of an effect': 'warning',
  'remove an effect': 'warning', 'balance of a holder': 'warning', payer: 'warning', payee: 'warning', 'give to a place': 'warning',
  'move the player': 'error', 'move an entity': 'error', 'move in backticks': 'error', 'assign a body': 'error', 'equip in a slot': 'error',
};

const fixed = (code: string, mark: CodeDiagnostic) => {
  const fix = mark.fixes?.[0];
  return fix ? code.slice(0, fix.from) + fix.insert + code.slice(fix.to) : null;
};

const UNLISTED = new Set<ScriptNameKind>(['layer', 'mediaEntry']);
const compared = (id: string) => allRows().some(({ kind, form, row }) => row.id === id && form === 'compare' && !UNLISTED.has(kind));

describe('warnings', () => {
  it.each(allRows())('$row.id leaves a correct name unmarked', ({ row }) => {
    expect(codeDiagnostics(readRow(row).code, homeOptions(row.home))).toEqual([]);
  });

  it.each(allRows())('$row.id marks a misspelled name and fixes it', ({ row }) => {
    const { code, from, to } = readRow(row);
    // Before the last letter, so the escaped quote row stays one literal.
    const typo = `${code.slice(0, to)}zz${code.slice(to)}`;
    const marks = codeDiagnostics(typo, homeOptions(row.home));
    const severity = MARKS[row.id] ?? (compared(row.id) ? 'warning' : undefined);
    expect(marks.map((mark) => mark.severity)).toEqual(severity ? [severity] : []);
    for (const mark of marks) {
      expect(mark.from).toBeLessThanOrEqual(from + 1);
      expect(mark.to).toBeGreaterThanOrEqual(to);
      // The fix gives back the code as it was written, so the name is the nearest one and the quotes stay.
      expect(fixed(typo, mark)).toBe(code);
    }
  });

  it('a Layer key with an unproven owner is not marked', () => {
    expect(codeDiagnostics('return rig.layers.Hatzz.opacity;', homeOptions()).filter((mark) => mark.message.includes('Hatzz'))).toEqual([]);
  });

  // An unnamed entry takes no key mark, and a compared name takes one.
  it.each(['location.present[0]', 'args.from', 'args.to', 'opening.owner'])('marks a typo through %s like an unnamed entry', (place) => {
    const marks = (read: string) => marksOf(`return ${place}.${read};`, homeOptions('item')).map((mark) => mark.severity);
    expect(marks('stats.Vigr.value')).toEqual([]);
    expect(marks('name === "Mrra"')).toEqual(['warning']);
  });

  it.each(NO_NAME_ROWS)('$id is not marked', (row) => {
    expect(codeDiagnostics(readRow(row).code, homeOptions(row.home))).toEqual([]);
  });
});

const marksOf = (code: string, options: SurfaceAnalysisOptions) => codeDiagnostics(code, options).map(({ severity, message }) => ({ severity, message }));

describe('placeholders through self', () => {
  const item = { ...homeOptions('item'), selfEntry: { id: 'torch', name: 'Torch' } };

  it('suggests the placeholders of the item that has the script', () => {
    const code = 'return self.placeholders.';
    expect(codeCompletions(code, code.length, item)?.options.map((option) => option.label)).toEqual(['Edge']);
  });

  it('warns on a name the item lacks, through a variable too', () => {
    const warning = { severity: 'warning', message: '“Torch” has no placeholder named “Edg”. Did you mean “Edge”?' };
    expect(marksOf('return self.placeholders.Edg.value;', item)).toEqual([warning]);
    expect(marksOf('const me = self;\nreturn me.placeholders.Edg.value;', item)).toEqual([warning]);
    expect(marksOf('return self.placeholders.Edge.value;', item)).toEqual([]);
  });

  it('warns on any name in an Effect script, which has no placeholders', () => {
    const effect = { ...homeOptions('effect'), selfEntry: { id: 'poisoned', name: 'Poisoned' } };
    expect(marksOf('return self.placeholders.Edge.value;', effect)).toEqual([
      { severity: 'warning', message: '“Poisoned” has no placeholder named “Edge”.' },
    ]);
  });

  it('leaves an unnamed entity unmarked', () => {
    expect(marksOf('return location.present.some((e) => e.traits.Brvae.enabled);', homeOptions())).toEqual([]);
  });
});

describe('text that names nothing', () => {
  it.each([
    ['an id in a move', 'location.move("cellar");'],
    ['an id in an entity move', 'entities.Mara.move("cellar");'],
    ['an id in an equip', 'instance.equip("left");'],
    ['an id before diary', 'entities.mara.diary("Met them.");'],
    ['empty compared text', 'return location.name === "";'],
    ['a discovered name', 'discover("Someone New");'],
    ['text with a value in it', 'location.move(`Celar${turn.number}`);'],
  ])('leaves %s unmarked', (_name, code) => {
    expect(codeDiagnostics(code, homeOptions('item'))).toEqual([]);
  });

  it('takes an id in no other place', () => {
    expect(marksOf('return location.name === "cellar";', homeOptions()).map((mark) => mark.severity)).toEqual(['warning']);
    expect(marksOf('return locations.cellar.name;', homeOptions()).map((mark) => mark.severity)).toEqual(['error']);
  });
});

describe('a box with no world', () => {
  // The library's editor: the item's own placeholders, and no other list.
  const names = statCodeWorldNames({
    playStats: [], playEntities: [], traits: [], traitGroups: [], dictionaries: [], placeholders: WORLD_PLACEHOLDERS, offWorld: true,
  });
  const library = statBoxAnalysisOptions(names, { selfEntry: { id: 'torch', name: 'Torch' }, surface: scriptSurface(ITEM_SCRIPT_SURFACE, 'gained') });
  const tool: SurfaceAnalysisOptions = { surface: worldToolSurface([], 'after') };
  const unlisted = [
    'return locations.Celar.name;', 'location.move("Celar");', 'return location.name === "Celar";', 'return items.Torh.name;',
    'return currencies.Gld.name;', 'return effects.Poisned.name;', 'return skills.Trackng.name;', 'persona.body = "Wolf";',
    'return persona.items[0].slot === "Hand";', 'items.Torh.give("Celar");',
  ];

  it.each(unlisted)('leaves %s unmarked in the library and in a user Tool', (code) => {
    expect(codeDiagnostics(code, library)).toEqual([]);
    expect(codeDiagnostics(code, tool).filter((mark) => mark.message.includes('named'))).toEqual([]);
  });

  it('reads the whole placeholder list as the item’s own', () => {
    expect(codeDiagnostics('return self.placeholders.Mood.value;', library)).toEqual([]);
    expect(codeDiagnostics('return self.placeholders.Mod.value;', library).map((mark) => mark.severity)).toEqual(['warning']);
  });
});

describe('the sentence of each kind', () => {
  const options: SurfaceAnalysisOptions = {
    ...homeOptions('item'),
    openingNames: ['Dawn'],
    bodies: [{ id: 'human', name: 'Human' }],
    equipSlots: [{ id: 'left', name: 'Left Hand' }],
  };

  it.each([
    ['return location.name === "Zzzz";', 'No location is named “Zzzz”.'],
    ['return items.Zzzz.name;', 'No item is named “Zzzz”.'],
    ['return currencies.Zzzz.name;', 'No Currency is named “Zzzz”.'],
    ['return effects.Zzzz.name;', 'No Effect is named “Zzzz”.'],
    ['return skills.Zzzz.name;', 'No Skill is named “Zzzz”.'],
    ['persona.body = "Zzzz";', 'No Body is named “Zzzz”.'],
    ['return persona.items[0].slot === "Zzzz";', 'No Equipment Slot is named “Zzzz”.'],
    ['return opening.name === "Zzzz";', 'No Opening is named “Zzzz”.'],
    ['return stats.Vigor.name === "Zzzz";', 'No stat is named “Zzzz”.'],
    ['return self.name === "Zzzz";', 'No item is named “Zzzz”.'],
    ['return "Zzzz" in options;', 'No World Option is named “Zzzz”.'],
    ['return dictionaries.Zzzz.name;', 'Unknown dictionary name “Zzzz”. A library dictionary can have it.'],
  ])('%s', (code, message) => {
    expect(codeDiagnostics(code, options).map((mark) => mark.message)).toEqual([message]);
  });
});

describe('names a box cannot check', () => {
  it('leaves self.placeholders unmarked where no entry has the script', () => {
    expect(codeDiagnostics('return self.placeholders.Zzzz.value;', homeOptions())).toEqual([]);
  });

  it('leaves self.placeholders unmarked in an item box that was given no item', () => {
    expect(codeDiagnostics('return self.placeholders.Zzzz.value;', homeOptions('item'))).toEqual([]);
  });

  it('still marks an empty key that no list carries, but not the unnamed stat', () => {
    expect(marksOf('return traits[""].enabled;', homeOptions()).map((mark) => mark.severity)).toEqual(['error']);
    expect(codeDiagnostics('return stats[""].value;', homeOptions())).toEqual([]);
  });

  it('keeps the quote and the escape in a fix', () => {
    const code = "location.move('Den ${x}z');";
    const [mark] = codeDiagnostics(code, { ...homeOptions(), locations: ['Den ${x}'] });
    expect(fixed(code, mark)).toBe("location.move('Den ${x}');");
  });

  it('marks nothing only the world can name when the code runs outside it', () => {
    const tool = { ...homeOptions('item'), offWorld: true as const };
    for (const code of ['return items.Torh.name;', 'location.move("Celar");', 'return "Zzzz" in options;']) {
      expect(codeDiagnostics(code, tool)).toEqual([]);
    }
    expect(marksOf('return entities.Zzzz.name;', tool).map((mark) => mark.severity)).toEqual(['warning']);
  });
});

describe('the owner of an owned name', () => {
  const entity = (id: string, name: string, persona: boolean, stats: string[]) => ({
    id, name, persona, stats, traits: [{ id: 'brave', name: 'Brave', path: [] }],
  });
  const entities = [entity('mara', 'Mara', true, ['Grit']), entity('bo', 'Bo', false, ['Rage'])];
  const owned = (ids: readonly string[], statNames?: readonly string[]): SurfaceAnalysisOptions => ({
    ...homeOptions(), entities,
    owner: 'blueprint', ownerStatNames: statNames,
    lookup: { ...homeOptions().lookup!, ownerEntityIds: () => ids },
  });
  const messages = (code: string, options: SurfaceAnalysisOptions) => codeDiagnostics(code, options).map((mark) => mark.message);

  it('names one owner, and no owner of several', () => {
    expect(messages('return owner.traits.Zzzz.enabled;', owned(['mara'], ['Grit']))).toEqual(['“Mara” has no trait named “Zzzz”.']);
    expect(messages('return owner.traits.Zzzz.enabled;', owned(['mara', 'bo'], ['Grit']))).toEqual(['No owner has a trait named “Zzzz”.']);
    expect(messages('return owner.placeholders.Zzzz.value;', owned(['mara'], ['Grit']))).toEqual(['“Mara” has no placeholder named “Zzzz”.']);
    expect(messages('return owner.placeholders.Zzzz.value;', owned(['mara', 'bo'], ['Grit']))).toEqual(['No owner has a placeholder named “Zzzz”.']);
  });

  it('checks no owner trait where the box does not check owner stats', () => {
    expect(codeDiagnostics('return owner.traits.Zzzz.enabled;', owned(['mara']))).toEqual([]);
  });

  it('reads persona stats from the entities that can be the persona', () => {
    expect(marksOf('return persona.stats.Rage.value;', owned(['mara'])).map((mark) => mark.severity)).toEqual(['warning']);
  });

  it('gives a run the route to add a placeholder by, on the routes it can add on', () => {
    const missing = (code: string, options = homeOptions()) => codeDiagnostics(code, options).map((mark) => mark.missing);
    expect(missing('return placeholders.Zzzz.value;')).toEqual([{ kind: 'placeholder', root: 'placeholders', segments: ['Zzzz'] }]);
    expect(missing('return persona.placeholders.Zzzz.value;')).toEqual([{ kind: 'placeholder', root: 'persona', segments: ['Zzzz'] }]);
    const books = homeOptions().placeholders!.dictionaries!;
    expect(missing(`return dictionaries.${books[0].name}.placeholders.Zzzz.value;`))
      .toEqual([{ kind: 'placeholder', root: 'dictionaries', segments: [books[0].name, 'Zzzz'] }]);
    expect(missing('return self.placeholders.Zzzz.value;', { ...homeOptions('item'), selfEntry: { id: 'torch', name: 'Torch' } }))
      .toEqual([undefined]);
  });
});
