import { describe, expect, it } from 'vitest';
import { allRows, homeOptions, NO_NAME_ROWS, readRow, WORLD_NAMES } from '@/test/scriptNameTable';
import { codeCard } from './codeCards';
import { codeCompletions } from './statCodeAnalysis';
import { codeNames, resolveCodeName, type ScriptNameKind } from './statCodeResolver';

/** The shared table through suggestions, and through the module's two answers. */

const labelsAt = (code: string, pos: number, options = homeOptions()) => (codeCompletions(code, pos, options)?.options ?? []).map((option) => option.label);

/** Kinds whose names can sit in the same list: a `placeholders` map also lists the owners a path walks through. */
const SHARES_LIST: Partial<Record<ScriptNameKind, readonly ScriptNameKind[]>> = { placeholder: ['entity', 'dictionary', 'item'] };

const otherNames = (kind: ScriptNameKind) => Object.entries(WORLD_NAMES)
  .filter(([other]) => other !== kind && !SHARES_LIST[kind]?.includes(other as ScriptNameKind))
  .flatMap(([, names]) => names);

describe('suggestions', () => {
  it.each(allRows())('$row.id holds the name and no name of another kind', ({ kind, row }) => {
    const { code, from } = readRow(row);
    const labels = labelsAt(code, from, homeOptions(row.home));
    expect(labels).toContain(row.name);
    expect(labels.filter((label) => otherNames(kind).includes(label))).toEqual([]);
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
    expect(at).toMatchObject({ kind, form, key: row.name, ...row.route });
    expect(codeNames(code, options).find((name) => name.from === at?.from)).toEqual(at);
  });

  it.each(NO_NAME_ROWS)('$id: neither answer names a Script Name', (row) => {
    const { code, from } = readRow(row);
    const options = homeOptions(row.home);
    expect(resolveCodeName(code, from, options)?.form).toBeUndefined();
    expect(codeNames(code, options).filter((name) => name.from <= from && from < name.to)).toEqual([]);
  });

  it('gives every name of the code, in code order', () => {
    const code = 'if (traits.Brave.enabled) {\n  return entities.Mara.stats.Trust.value + items["Iron Sword"].name;\n}';
    expect(codeNames(code, homeOptions()).map((name) => `${name.kind} ${name.key}`))
      .toEqual(['trait Brave', 'entity Mara', 'stat Trust', 'item Iron Sword']);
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

  // Items, effects and skills have no card yet, so none shows a broken one.
  it.each(['return items.«Torch».name;', 'return effects.«Poisoned».name;'])('gets no card: %s', (marked) => {
    const { code, from } = readRow({ code: marked });
    expect(codeCard(code, from + 1, homeOptions())).toBeNull();
  });

  it.each([
    ['return options.«Gore»;', 'options.Gore'],
    ['return currencies.«Gold».name;', 'currencies.Gold'],
    ['return items.Torch.«name»;', 'Item.name'],
    ['return items.Torch.placeholders.«Edge»;', 'items.Torch.placeholders.Edge'],
  ])('heads a member card with its route: %s', (marked, path) => {
    const { code, from } = readRow({ code: marked });
    expect(codeCard(code, from + 1, homeOptions())).toMatchObject({ signature: { path } });
  });
});
