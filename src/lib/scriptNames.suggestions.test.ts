import { describe, expect, it } from 'vitest';
import { allRows, homeOptions, NO_NAME_ROWS, readRow, WORLD_NAMES } from '@/test/scriptNameTable';
import { codeCard } from './codeCards';
import { codeCompletions } from './statCodeAnalysis';
import { codeNames, resolveCodeName, type ScriptNameKind } from './statCodeResolver';

/** The shared table through suggestions, and through the module's two answers. */

const labelsAt = (code: string, pos: number, options = homeOptions()) => (codeCompletions(code, pos, options)?.options ?? []).map((option) => option.label);

/** Kinds whose names can sit in the same list: a `placeholders` map also lists the owners a path walks through. */
const SHARES_LIST: Partial<Record<ScriptNameKind, readonly ScriptNameKind[]>> = { placeholder: ['entity', 'dictionary', 'item'] };

const otherNames = (kind: ScriptNameKind, also?: ScriptNameKind) => Object.entries(WORLD_NAMES)
  .filter(([other]) => other !== kind && other !== also && !SHARES_LIST[kind]?.includes(other as ScriptNameKind))
  .flatMap(([, names]) => names);

describe('suggestions', () => {
  it.each(allRows())('$row.id holds the name and no name of another kind', ({ kind, row }) => {
    const { code, from } = readRow(row);
    const labels = labelsAt(code, from, homeOptions(row.home));
    if (row.noList) {
      expect(labels).toEqual([]);
      return;
    }
    expect(labels).toContain(row.name);
    if (row.also) expect(labels).toEqual(expect.arrayContaining([...WORLD_NAMES[row.also]]));
    expect(labels.filter((label) => otherNames(kind, row.also).includes(label))).toEqual([]);
  });

  it.each(NO_NAME_ROWS.filter(({ id }) => id !== 'plain text'))('$id suggests no world name', (row) => {
    const { code, from } = readRow(row);
    const names = Object.values(WORLD_NAMES).flat();
    expect(labelsAt(code, from, homeOptions(row.home)).filter((label) => names.includes(label))).toEqual([]);
  });

  // Plain text is no Script Name, but any string offers the stat names: a typo in one fails silently at run time.
  it('offers only stat names inside plain text', () => {
    const { code, from } = readRow(NO_NAME_ROWS.find(({ id }) => id === 'plain text')!);
    const names = Object.values(WORLD_NAMES).flat();
    expect(labelsAt(code, from).filter((label) => names.includes(label))).toEqual(['Vigor']);
  });
});

describe('what a suggestion list holds', () => {
  const worldNames = (code: string, home?: Parameters<typeof homeOptions>[0]) => {
    const { code: clean, from } = readRow({ code });
    const names = Object.values(WORLD_NAMES).flat();
    return labelsAt(clean, from, homeOptions(home)).filter((label) => names.includes(label));
  };

  // Compared text can hold the name of any owner's placeholder, as a stat or trait name can.
  it.each([
    ['return "«»" in owner.placeholders;', 'entity' as const],
    ['return Object.values(owner.placeholders).some((p) => p.name === "«»");', 'entity' as const],
    ['return Object.values(placeholders)[0].name === "«»";', 'world' as const],
  ])('holds every owner’s placeholders and the world’s in %s', (code, home) => {
    expect(worldNames(code, home).sort()).toEqual(['Beast', 'Edge', 'Hair', 'Mood']);
  });

  // The second part of a pattern is no element of the list, so it names none of the list's entries.
  it('holds no Skill name for the second part of a Skill', () => {
    const skills = (code: string) => worldNames(code).filter((label) => WORLD_NAMES.skill.includes(label));
    expect(skills('for (const s of persona.skills) if (s.name === "«»") {}')).not.toEqual([]);
    expect(skills('for (const [, s] of persona.skills) if (s.name === "«»") {}')).toEqual([]);
  });

  it('holds only the owner’s traits after a variable set to them', () => {
    expect(worldNames('const traits = owner.traits;\ntraits.«»', 'entity')).toEqual(['Scarred']);
  });

  it.each([
    ['items.Torch.«»', 'instances'],
    ['currencies.Gold.«»', 'balance'],
    ['effects.Poisoned.«»', 'apply'],
    ['skills.Tracking.«»', 'description'],
  ])('holds the members of an entry after %s', (code, member) => {
    const { code: clean, from } = readRow({ code });
    const labels = labelsAt(clean, from);
    expect(labels).toContain(member);
    expect(labels).not.toContain('regen');
  });

  it('holds the entity’s fields in a callback that also reads self', () => {
    const { code, from } = readRow({ code: 'return location.present.some((e) => self.value > 1 && e.«»);' });
    const labels = labelsAt(code, from, homeOptions('stat'));
    expect(labels).toContain('traits');
    expect(labels).not.toContain('regen');
  });
});

describe('the module’s two answers', () => {
  it.each(allRows())('$row.id: one position and the whole code agree', ({ kind, form, row }) => {
    const { code, from } = readRow(row);
    const options = homeOptions(row.home);
    const at = resolveCodeName(code, from, options);
    if (form === 'key') expect(at).toMatchObject({ kind, form, key: row.name, ...row.route });
    else {
      expect(at).toMatchObject({ kind: 'text', form, key: row.name });
      expect(at?.kind === 'text' && [...at.kinds].sort()).toEqual([kind, ...(row.also ? [row.also] : [])].sort());
    }
    expect(codeNames(code, options).find((name) => name.from === at?.from)).toEqual(at);
  });

  it.each(NO_NAME_ROWS)('$id: neither answer names a Script Name', (row) => {
    const { code, from } = readRow(row);
    const options = homeOptions(row.home);
    expect(resolveCodeName(code, from, options)?.form).toBeUndefined();
    expect(codeNames(code, options).filter((name) => name.from <= from && from < name.to)).toEqual([]);
  });

  // The one place the two answers differ: a rename reads a key under any `.layers`, a position names it only
  // where the code shows the owner.
  it('lists a Layer key with an unproven owner that one position does not name', () => {
    const code = 'return rig.layers.Hat.opacity;';
    const options = homeOptions();
    expect(resolveCodeName(code, code.indexOf('Hat'), options)?.form).toBeUndefined();
    expect(codeNames(code, options)).toEqual([
      { kind: 'layer', unproven: true, form: 'key', key: 'Hat', from: code.indexOf('Hat'), to: code.indexOf('Hat') + 3 },
    ]);
  });

  it('gives every name of the code, in code order', () => {
    const code = 'if (traits.Brave.enabled) {\n  return entities.Mara.stats.Trust.value + items["Iron Sword"].name;\n}';
    expect(codeNames(code, homeOptions()).map((name) => `${name.kind} ${name.key}`))
      .toEqual(['trait Brave', 'entity Mara', 'stat Trust', 'item Iron Sword']);
  });
});

describe('text in a call, an assignment or a comparison', () => {
  const at = (marked: string, home?: Parameters<typeof homeOptions>[0]) => {
    const { code, from } = readRow({ code: marked });
    return { answer: resolveCodeName(code, from, homeOptions(home)), labels: labelsAt(code, from, homeOptions(home)) };
  };

  // Text the tree proves nothing about offers the stat names, as any string does.
  it.each<[string, string, Parameters<typeof homeOptions>[0]?]>([
    ['a skill of an unknown value', 'return pick().some((skill) => skill.name === "«»");'],
    ['args in a World Tool', 'return args.x === "«»";', 'tool'],
    ['a stat by a guess', 'return pick(stats).some((each) => each.value > 0 && each.name === "«»");'],
    ['a variable set twice', 'let place = location.name;\nplace = pick();\nreturn place === "«»";'],
    ['a method on an unknown value', 'return pick().move("«»");'],
    ['a key on the author’s own object', 'const mine = {};\nmine.body = "«»";'],
    ['the author’s own location', 'const location = pick();\nlocation.move("«»");'],
    ['a second argument that is no name', 'items.Torch.give("Cellar", "«»");'],
  ])('reads %s as text of no known kind', (_label, code, home) => {
    const { answer, labels } = at(code, home);
    expect(answer).toBeNull();
    expect(labels).toContain('Vigor');
  });

  it('reads no name in backticks with a value in them', () => {
    const code = 'location.move(`Cel${1}lar`);';
    expect(codeNames(code, homeOptions()).filter((name) => name.kind === 'text')).toEqual([]);
  });

  it.each<[string, string, Parameters<typeof homeOptions>[0]?]>([
    ['a move of the player', 'location.move("«Cellar»");'],
    ['a move of an entity', 'entities.Mara.move("«Cellar»");'],
    ['an equip', 'instance.equip("«Left Hand»");', 'item'],
    ['the entity before a diary call', 'entities.«Mara».diary("Note.");'],
  ])('says %s takes an id', (_label, code, home) => {
    expect(at(code, home).answer).toMatchObject({ id: true });
  });

  it.each([
    'return entities.«Mara».name;',
    'effects.Poisoned.apply("«Mara»");',
  ])('says no id for %s', (code) => {
    expect(at(code).answer).not.toHaveProperty('id');
  });
});

describe('what a suggested name carries', () => {
  it.each([
    ['return items.«»', 'Torch', 'The “Torch” item in this world'],
    ['return locations.«»', 'Cellar', 'The “Cellar” location in this world'],
    ['return options.«»', 'Gore', 'The “Gore” World Option in this world'],
  ])('says what the name is after %s', (marked, label, info) => {
    const { code, from } = readRow({ code: marked });
    expect(codeCompletions(code, from, homeOptions())?.options.find((option) => option.label === label)?.info).toBe(info);
  });

  it.each([
    ['return options.«Gore»;', 'options.Gore'],
    ['return currencies.«Gold».name;', 'currencies.Gold'],
    ['return effects.«Poisoned».name;', 'effects.Poisoned'],
    ['return items.«Torch».name;', 'items.Torch'],
    ['return skills.«Tracking».name;', 'skills.Tracking'],
    ['return items.Torch.«name»;', 'Item.name'],
    ['return items.Torch.placeholders.«Edge»;', 'items.Torch.placeholders.Edge'],
  ])('heads a member card with its route: %s', (marked, path) => {
    const { code, from } = readRow({ code: marked });
    expect(codeCard(code, from + 1, homeOptions())).toMatchObject({ signature: { path } });
  });
});

describe('the kind a place proves', () => {
  it.each<[string, readonly ScriptNameKind[]]>([
    ['return stats.Vigor.name === "«»";', ['stat']],
    ['return stats.Vigor.previous.name === "«»";', ['stat']],
    ['return dictionaries.Fauna.name === "«»";', ['dictionary']],
    ['return "«»" in dictionaries.Fauna.entries;', ['dictionaryEntry']],
    ['return "«»" in locations;', ['location']],
    ['return location.present[0].name === "«»";', ['entity']],
    ['return location.exits[0].name === "«»";', ['location']],
  ])('reads %s as its own kind', (marked, kinds) => {
    const { code, from } = readRow({ code: marked });
    expect(resolveCodeName(code, from, homeOptions())).toMatchObject({ kind: 'text', kinds });
  });

  it('reads no name from a string the module cannot place', () => {
    const { code, from } = readRow({ code: 'return "«Mara»";' });
    expect(resolveCodeName(code, from, homeOptions())).toBeNull();
  });

  it('offers stat names for the name of an entry that has none', () => {
    const { code, from } = readRow({ code: 'return instance.name === "«»";' });
    expect(labelsAt(code, from, homeOptions('item'))).toContain('Vigor');
  });
});

describe('what a quoted list holds', () => {
  const base = homeOptions();
  const options = {
    ...base,
    entities: (base.entities ?? []).map((entity) => ({
      ...entity, name: 'Old Mara', traits: [{ ...(base.entities ?? []).flatMap((each) => each.traits)[0], id: 'shy', name: 'Very Shy' }],
    })),
    locations: ['Old Mill'],
    bodies: [{ id: 'wolf', name: 'Wolf form' }],
    equipSlots: [{ id: 'hand', name: 'Left Hand' }],
  };
  const offered = (marked: string) => {
    const { code, from } = readRow({ code: marked });
    return codeCompletions(code, from, options)?.options ?? [];
  };

  it.each([
    ['return Object.values(traits)[0].name === "«»";', 'Very Shy'],
    ['return persona.name === "«»";', 'Old Mara'],
    ['location.move("«»");', 'Old Mill'],
  ])('keeps a name with a space for %s', (code, name) => {
    expect(offered(code).map((option) => option.label)).toContain(name);
  });

  it('says which slot of this world a name is', () => {
    expect(offered('return persona.body.slots[0].name === "«»";')).toContainEqual(
      expect.objectContaining({ label: 'Left Hand', info: 'The “Left Hand” slot in this world' }));
  });
});

describe('the forms a review found', () => {
  const read = (marked: string, home?: Parameters<typeof homeOptions>[0]) => {
    const { code, from } = readRow({ code: marked });
    return { answer: resolveCodeName(code, from, homeOptions(home)), labels: labelsAt(code, from, homeOptions(home)), card: codeCard(code, from, homeOptions(home)) };
  };

  it.each<[string, readonly ScriptNameKind[]]>([
    ['world.music = "«»";', ['mediaEntry']],
    ['return world.music === "«»";', ['mediaEntry']],
    ['const here = location;\nhere.move("«»");', ['location']],
    ['return "«»" in persona.layers;', ['layer']],
  ])('reads %s', (code, kinds) => {
    expect(read(code).answer).toMatchObject({ kind: 'text', kinds });
  });

  it('reads args in a Tool as the author’s own', () => {
    expect(read('return args.from.name === "«»";', 'tool').answer).toBeNull();
  });

  it.each([
    'entities.Mara.move("«Cellar»");',
    'location.move(`«Cellar»`);',
    'const here = location;\nhere.move("«Cellar»");',
  ])('shows the location card for %s', (code) => {
    expect(read(code).card?.item).toEqual({ kind: 'location', locationId: 'cellar' });
  });

  it('offers the stats only an entity holds for a compared stat name', () => {
    const base = homeOptions();
    const { code, from } = readRow({ code: 'return Object.values(stats)[0].name === "«»";' });
    const entities = (base.entities ?? []).map((entity) => ({ ...entity, stats: ['Trust'] }));
    expect(labelsAt(code, from, { ...base, entities, ownerStatNames: ['Poise'] })).toEqual(expect.arrayContaining(['Vigor', 'Trust', 'Poise']));
  });

  it('offers no owner for a compared placeholder name', () => {
    expect(read('return Object.values(placeholders)[0].name === "«»";').labels).not.toContain(WORLD_NAMES.entity[0]);
  });
});

describe('places that prove nothing', () => {
  const answer = (marked: string) => {
    const { code, from } = readRow({ code: marked });
    return resolveCodeName(code, from, homeOptions());
  };

  it.each([
    'const player = pick();\nplayer.show("«»");',
    'effects.Poisoned.apply("Mara", { to: "«»" });',
    'effects.Poisoned.remove("Mara", { from: "«»" });',
    'effects.Poisoned.apply({ from: "«»" });',
    'entities.Mara.image += "«»";',
    'return "«»" in persona;',
    'return location.name < "«»";',
    'return mine.values(locations)[0].name === "«»";',
    'return Object.keys(locations)[0].name === "«»";',
    'return Object.values(pick())[0].name === "«»";',
  ])('reads %s as no name', (code) => {
    expect(answer(code)).toBeNull();
  });

  it.each([
    'return location.children.filter(Boolean)[0] === "«»";',
    'return location.children.find(Boolean) === "«»";',
    'return (location.children)[0] === "«»";',
  ])('follows a list through %s', (code) => {
    expect(answer(code)).toMatchObject({ kinds: ['location'] });
  });
});

describe('a name with a space in a list', () => {
  const base = homeOptions();
  const options = { ...base, optionNames: ['Hard Mode'], placeholders: { ...base.placeholders!, dictionaries: [{ id: 'fauna', name: 'Old Fauna', entries: [] }] } };
  it.each([
    ['return Object.values(dictionaries)[0].name === "«»";', 'Old Fauna'],
    ['return "«»" in options;', 'Hard Mode'],
  ])('is offered for %s', (marked, name) => {
    const { code, from } = readRow({ code: marked });
    expect(labelsAt(code, from, options)).toContain(name);
  });
});

