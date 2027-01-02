/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import type { Effect, Entity, GameLocation, Item, Placeholder, Skill, Stat, Trait, WorldOption } from '@/types';
import { phValues } from '@/test/placeholderValues';
import { encodePlaceholderToken } from './placeholders';
import { planCodeRename, type CodeRenameInput } from './statCodeRename';

/** Which references a rename changes, and which it leaves for the author to pick. */

const rename = (input: Partial<CodeRenameInput> & Pick<CodeRenameInput, 'root' | 'oldName' | 'newName'>) =>
  planCodeRename({ stats: [], otherNames: [], ...input });
/** The code of each changed script, and each listed reference as written. */
const outcome = (plan: ReturnType<typeof planCodeRename>) => ({
  changed: (plan?.edits ?? []).flatMap((edit) => Object.values(edit.scripts)),
  listed: (plan?.pickBoxes ?? []).flatMap((box) => box.unsure.map((pick) => pick.text)),
});

const scripted = (code: string) => [{ id: 's', timing: 'after' as const, code }];
const trait = (id: string, name: string): Trait => ({ id, name, modifiers: [] });
const stat = (id: string, name: string): Stat => ({ id, name, type: 'number', value: 0, min: 0, max: 100 } as Stat);
const hair = (id: string): Placeholder => ({ id, name: 'Hair', values: phValues(['red']) });
const record = <T>(value: { id: string; name: string } & Record<string, unknown>): T => value as T;
const item = (id: string, name: string, code = ''): Item => record<Item>({ id, name, ...(code && { scripts: scripted(code) }) });

/** Mara and Ann, where Ann holds the second Brave only when `shared`. */
const people = (shared: boolean): Entity[] => [
  { id: 'mara', name: 'Mara', traits: [trait('brave', 'Brave')] },
  { id: 'ann', name: 'Ann', traits: [trait('other', shared ? 'Brave' : 'Calm')] },
];

const traitRename = (code: string, shared: boolean) => rename({
  root: 'traits', oldName: 'Brave', newName: 'Bold', traitId: 'brave', entities: people(shared), items: [item('torch', 'Torch', code)],
});

describe('an owner the code does not pin to one entity', () => {
  it.each([
    'return owner.traits.Brave.enabled;',
    'return location.present.some((e) => e.traits.Brave);',
  ])('lists %s while another entity has a trait of that name', (code) => {
    const reference = code.includes('owner') ? 'owner.traits.Brave' : 'e.traits.Brave';
    const { changed, listed } = outcome(traitRename(code, true));
    expect(changed).toEqual([]);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toContain(reference);
    expect(outcome(traitRename(code, false))).toEqual({ changed: [code.replace('Brave', 'Bold')], listed: [] });
  });

  it.each(['owner.stats.Grit.value', 'location.present[0].stats.Grit.value'])('holds the same rule for a stat: %s', (path) => {
    const plan = (other: string) => rename({
      root: 'stats', oldName: 'Grit', newName: 'Nerve', stat: { id: 'a', entityId: 'mara' },
      entities: [{ id: 'mara', name: 'Mara', stats: [stat('a', 'Grit')] }, { id: 'ann', name: 'Ann', stats: [stat('b', other)] }],
      items: [item('torch', 'Torch', `return ${path};`)],
    });
    expect(outcome(plan('Grit')).changed).toEqual([]);
    expect(outcome(plan('Grit')).listed).toHaveLength(1);
    expect(outcome(plan('Luck'))).toEqual({ changed: [`return ${path.replace('Grit', 'Nerve')};`], listed: [] });
  });

  it.each(['owner.placeholders.Hair.value', 'location.present[0].placeholders.Hair.value'])('holds the same rule for a placeholder: %s', (path) => {
    const plan = (shared: boolean) => rename({
      root: 'placeholders', oldName: 'Hair', newName: 'Mane', subject: { kind: 'placeholder', id: 'h1' },
      entities: [{ id: 'mara', name: 'Mara' }, { id: 'ann', name: 'Ann' }],
      placeholders: {
        list: shared ? [hair('h1'), hair('h2')] : [hair('h1')],
        owners: new Map([['h1', { kind: 'entity', id: 'mara', name: 'Mara' }], ['h2', { kind: 'entity', id: 'ann', name: 'Ann' }]]),
      },
      items: [item('torch', 'Torch', `return ${path};`)],
    });
    expect(outcome(plan(true)).changed).toEqual([]);
    expect(outcome(plan(true)).listed).toHaveLength(1);
    expect(outcome(plan(false))).toEqual({ changed: [`return ${path.replace('Hair', 'Mane')};`], listed: [] });
  });

  it('lists owner.traits in a Blueprint script that two entities with the name run', () => {
    const link = (id: string) => ({ id, originalId: 'wild', kind: 'trait' as const, originalName: 'Wild', groupId: null });
    const plan = rename({
      root: 'traits', oldName: 'Brave', newName: 'Bold', traitId: 'brave',
      traitGroups: [{ id: 'blueprints', name: 'Blueprints', system: 'blueprints', parentId: null }] as unknown as CodeRenameInput['traitGroups'],
      traits: [{ ...trait('wild', 'Wild'), groupId: 'blueprints', scripts: scripted('return owner.traits.Brave.enabled;') } as Trait],
      entities: people(true).map((entity) => ({ ...entity, traitLinks: [link(`l-${entity.id}`)] })),
    });
    expect(outcome(plan).changed).toEqual([]);
    expect(outcome(plan).listed).toHaveLength(1);
  });
});

describe('two placeholders of one name under one owner', () => {
  const edge = (id: string): Placeholder => ({ id, name: 'Edge', values: phValues(['sharp']) });
  it.each(['e1', 'e2'])('lists the reference when %s is renamed', (id) => {
    const result = rename({
      root: 'placeholders', oldName: 'Edge', newName: 'Blade', subject: { kind: 'placeholder', id },
      placeholders: {
        list: [edge('e1'), edge('e2')],
        owners: new Map([['e1', { kind: 'item', id: 'sword', name: 'Sword' }], ['e2', { kind: 'item', id: 'sword', name: 'Sword' }]]),
      },
      items: [item('sword', 'Sword')], worldScripts: scripted('return items.Sword.placeholders.Edge.value;'),
    });
    expect(outcome(result).changed).toEqual([]);
    expect(outcome(result).listed).toHaveLength(1);
  });
});

describe('a Blueprint stat nothing links', () => {
  it('follows a rename of a stat of its own group that its script reads under owner', () => {
    const inGroup = (id: string, name: string, code = ''): Stat => ({ ...stat(id, name), groupId: 'vitals', ...(code && { scripts: scripted(code) }) });
    const result = rename({
      root: 'stats', oldName: 'Grit', newName: 'Nerve', stat: { id: 'grit' },
      statGroups: [{ id: 'blueprints', name: 'Blueprints', system: 'blueprints', parentId: null }, { id: 'vitals', name: 'Vitals', parentId: 'blueprints' }],
      stats: [inGroup('grit', 'Nerve'), inGroup('luck', 'Luck', 'return owner.stats.Grit.value;')],
    });
    expect(outcome(result)).toEqual({ changed: ['return owner.stats.Nerve.value;'], listed: [] });
  });
});

describe('a Blueprint trait nothing links', () => {
  it('follows a rename of another Blueprint trait its script reads under owner', () => {
    const inBlueprints = (id: string, name: string, code = ''): Trait => (
      { ...trait(id, name), groupId: 'blueprints', ...(code && { scripts: scripted(code) }) } as Trait);
    const result = rename({
      root: 'traits', oldName: 'Brave', newName: 'Bold', traitId: 'brave',
      traitGroups: [{ id: 'blueprints', name: 'Blueprints', system: 'blueprints', parentId: null }] as unknown as CodeRenameInput['traitGroups'],
      traits: [inBlueprints('wild', 'Wild', 'return owner.traits.Brave.enabled;'), inBlueprints('brave', 'Bold')],
    });
    expect(outcome(result)).toEqual({ changed: ['return owner.traits.Bold.enabled;'], listed: [] });
  });
});

describe('a placeholder rename and an item’s own scripts', () => {
  it('changes self.placeholders in that item’s script, and leaves another item’s script alone', () => {
    const code = 'return self.placeholders.Edge.value + self.other.Edge;';
    const edge = (id: string): Placeholder => ({ id, name: 'Edge', values: phValues(['sharp']) });
    const plan = rename({
      root: 'placeholders', oldName: 'Edge', newName: 'Blade', subject: { kind: 'placeholder', id: 'e1' },
      items: [item('torch', 'Torch', code), item('sword', 'Sword', code)],
      placeholders: {
        list: [edge('e1'), edge('e2')],
        owners: new Map([['e1', { kind: 'item', id: 'torch', name: 'Torch' }], ['e2', { kind: 'item', id: 'sword', name: 'Sword' }]]),
      },
    });
    expect(plan?.edits).toEqual([{ home: { kind: 'item', itemId: 'torch' }, name: 'Torch', scripts: { s: 'return self.placeholders.Blade.value + self.other.Edge;' } }]);
    expect(plan?.subject).toEqual({ kind: 'placeholder', id: 'e1' });
    expect(outcome(plan).listed).toEqual([]);
  });

  it('follows its chip into an item name, and into that item’s placeholders', () => {
    const chip = encodePlaceholderToken({ id: 'iron', mode: 'world', placementId: 'p1' });
    const plan = rename({
      root: 'placeholders', oldName: 'Iron', newName: 'Steel', subject: { kind: 'placeholder', id: 'iron' },
      items: [item('sword', `${chip} Sword`)],
      placeholders: {
        list: [{ id: 'iron', name: 'Iron', values: phValues(['iron']) }, { id: 'e1', name: 'Edge', values: phValues(['sharp']) }],
        owners: new Map([['e1', { kind: 'item', id: 'sword', name: `${chip} Sword` }]]),
      },
      worldScripts: scripted('return items["Iron Sword"].name + items["Iron Sword"].placeholders.Edge.value;'),
    });
    expect(outcome(plan).changed).toEqual(['return items["Steel Sword"].name + items["Steel Sword"].placeholders.Edge.value;']);
  });
});

describe('a name reached through a variable', () => {
  it('follows self of an item script into its placeholders', () => {
    const code = 'const me = self;\nreturn me.placeholders.Edge.value;';
    const result = rename({
      root: 'placeholders', oldName: 'Edge', newName: 'Blade', subject: { kind: 'placeholder', id: 'e1' },
      items: [item('torch', 'Torch', code)],
      placeholders: { list: [{ id: 'e1', name: 'Edge', values: phValues(['sharp']) }], owners: new Map([['e1', { kind: 'item', id: 'torch', name: 'Torch' }]]) },
    });
    expect(outcome(result)).toEqual({ changed: [code.replace('Edge', 'Blade')], listed: [] });
  });

  it('changes where the variable is set once, and not the same name in another function', () => {
    const code = 'function a() { const mine = traits; return mine.Brave; }\nfunction b(mine) { return mine.Brave; }';
    const plan = rename({ root: 'traits', oldName: 'Brave', newName: 'Bold', traitId: 'brave', traits: [trait('brave', 'Brave')], worldScripts: scripted(code) });
    expect(outcome(plan)).toEqual({ changed: [code.replace('mine.Brave', 'mine.Bold')], listed: [] });
  });
});

describe('a name two entries of one kind share', () => {
  const named = <T>(name: string): T[] => [record<T>({ id: 'one', name }), record<T>({ id: 'two', name })];
  it.each([
    ['locations', 'Cellar', { locations: named<GameLocation>('Cellar') }],
    ['effects', 'Poisoned', { effects: named<Effect>('Poisoned') }],
    ['skills', 'Tracking', { skills: named<Skill>('Tracking') }],
    ['options', 'Gore', { worldOptions: named<WorldOption>('Gore') }],
  ] as const)('lists every %s reference and changes none', (root, name, lists) => {
    const plan = rename({ root, oldName: name, newName: 'Renamed', otherNames: [name], ...lists, worldScripts: scripted(`return ${root}.${name} && ${root}["${name}"];`) });
    expect(outcome(plan).changed).toEqual([]);
    expect(outcome(plan).listed).toHaveLength(2);
  });

  it('raises nothing for a rename to a name another entry has', () => {
    const plan = rename({ root: 'traits', oldName: 'Brave', newName: 'Calm', otherNames: ['Calm'], traitId: 'brave', traits: [trait('brave', 'Calm'), trait('calm', 'Calm')], worldScripts: scripted('return traits.Brave;') });
    expect(plan).toBeNull();
  });
});

describe('a rewritten reference', () => {
  it('keeps its optional chaining where the new name needs brackets', () => {
    const plan = rename({ root: 'traits', oldName: 'Brave', newName: 'Very Bold', traitId: 'brave', traits: [trait('brave', 'Brave')], worldScripts: scripted('return traits?.Brave;') });
    expect(outcome(plan)).toEqual({ changed: ["return traits?.['Very Bold'];"], listed: [] });
  });

  it('is listed in code order, a move call included', () => {
    const plan = rename({
      root: 'locations', oldName: 'Cellar', newName: 'Vault', otherNames: [' Cellar '],
      worldScripts: scripted('location.move("Cellar");\nreturn locations.Cellar;'),
    });
    expect(plan?.pickBoxes?.flatMap((box) => box.unsure.map((pick) => pick.line))).toEqual([1, 2]);
  });
});

describe('a placeholder path under an entity the code does not pin', () => {
  const nested = (id: string, child: string): Placeholder => (
    { id, name: 'Hair', values: phValues([encodePlaceholderToken({ id: child, mode: 'world', placementId: `p-${id}` })]) });
  const color: Placeholder = { id: 'c1', name: 'Color', ownerId: 'h1', values: phValues(['red']) };
  const plan = (code: string) => rename({
    root: 'placeholders', oldName: 'Hair', newName: 'Mane', subject: { kind: 'placeholder', id: 'h1' },
    entities: [{ id: 'mara', name: 'Mara', persona: true }, { id: 'ann', name: 'Ann', persona: true }],
    placeholders: {
      list: [nested('h1', 'c1'), color, hair('h2')],
      owners: new Map([['h1', { kind: 'entity', id: 'mara', name: 'Mara' }], ['h2', { kind: 'entity', id: 'ann', name: 'Ann' }]]),
    },
    worldScripts: scripted(code),
  });

  it('changes a persona path that only one entity can read in full', () => {
    const code = 'return persona.placeholders.Hair.Color.value;';
    expect(outcome(plan(code))).toEqual({ changed: [code.replace('Hair', 'Mane')], listed: [] });
  });

  it('lists only the shared step of a path under one element of a list', () => {
    expect(outcome(plan('return location.present[0].placeholders.Hair.Color.value;')).listed).toHaveLength(1);
  });
});

describe('persona over entities that hold different entries', () => {
  it('lists persona.traits where one playable entity holds two traits of the name', () => {
    const result = rename({
      root: 'traits', oldName: 'Brave', newName: 'Bold', traitId: 'brave',
      entities: [{ id: 'mara', name: 'Mara', persona: true, traits: [trait('brave', 'Brave'), trait('twin', 'Brave')] }],
      worldScripts: scripted('return persona.traits.Brave.enabled;'),
    });
    expect(outcome(result).changed).toEqual([]);
    expect(outcome(result).listed).toHaveLength(1);
  });

  it('leaves persona.traits as written while another playable entity has a trait of that name', () => {
    const plan = rename({
      root: 'traits', oldName: 'Brave', newName: 'Bold', traitId: 'brave',
      entities: people(true).map((entity) => ({ ...entity, persona: true })), worldScripts: scripted('return persona.traits.Brave.enabled;'),
    });
    expect(plan).toBeNull();
  });
});
