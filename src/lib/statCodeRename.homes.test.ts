import { describe, expect, it } from 'vitest';
import type { Entity, Script, Stat, Trait } from '@/types';
import { planCodeRename, type CodeRenameEdit, type CodeRenameInput } from './statCodeRename';
import { scriptWorldTool } from '@/test/worldToolFixtures';

/** The world holds one script of `code` in every home a script has. */
function everyHome(code: string): Pick<CodeRenameInput, 'worldScripts' | 'worldTools' | 'items' | 'effects' | 'skills' | 'stats' | 'statGroups' | 'traits' | 'traitGroups' | 'entities'> {
  const scripts = (id: string): Script[] => [{ id, timing: 'after', code }];
  const stat = (id: string, extra?: Partial<Stat>) => ({ id, name: id, type: 'number', scripts: scripts('s'), ...extra }) as Stat;
  const trait = (id: string, extra?: Partial<Trait>): Trait => ({ id, name: id, modifiers: [], scripts: scripts('t'), ...extra });
  const statBlueprint = stat('howl', { groupId: 'sbp' });
  const traitBlueprint = trait('snarl', { groupId: 'tbp' });
  const override = { value: scripts('o'), blueprint: scripts('o') };
  const bram: Entity = {
    id: 'bram', name: 'Bram', stats: [stat('rage')], traits: [trait('grim')],
    statLinks: [{ id: 'ls', originalId: 'howl', kind: 'stat', originalName: 'howl', groupId: null, overrides: { howl: { scripts: override } } }],
    traitLinks: [{ id: 'lt', originalId: 'snarl', kind: 'trait', originalName: 'snarl', groupId: null, overrides: { snarl: { scripts: override } } }],
  };
  return {
    worldScripts: scripts('w'),
    worldTools: [scriptWorldTool('tool', 'tool', code)],
    items: [{ id: 'torch', name: 'torch', scripts: scripts('i') }],
    effects: [{ id: 'venom', name: 'venom', scripts: scripts('e') } as NonNullable<CodeRenameInput['effects']>[number]],
    skills: [{ id: 'mend', name: 'mend', scripts: scripts('k') } as NonNullable<CodeRenameInput['skills']>[number]],
    stats: [stat('health'), statBlueprint],
    statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    traits: [trait('brave'), traitBlueprint],
    traitGroups: [{ id: 'tbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    entities: [bram],
  };
}

const HOMES = [
  'world', 'tool', 'item:torch', 'effect:venom', 'skill:mend',
  'stat:health', 'stat:howl', 'entity:bram:rage', 'link:bram:howl',
  'trait:brave', 'trait:snarl', 'entityTrait:bram:grim', 'traitLink:bram:snarl',
].sort();

const homeKey = (home: CodeRenameEdit['home']) => (home.kind === 'tool' ? 'tool'
  : Object.entries(home).filter(([key]) => key !== 'linkId').map(([, value]) => value).join(':'));

const placeholders = { list: [], owners: new Map([['h', { kind: 'entity' as const, id: 'bram', name: 'Old' }]]) };

const cases: [string, string, Partial<CodeRenameInput>][] = [
  ['a trait', 'traits.Old', { root: 'traits' }],
  ['a placeholder', 'placeholders.Old', { root: 'placeholders' }],
  ['an Effect', 'effects.Old', { root: 'effects' }],
  ['a Skill', 'skills.Old', { root: 'skills' }],
  ['a World Option', 'options.Old', { root: 'options' }],
  ['an entity', 'entities.Old', { root: 'placeholders', subject: { kind: 'entity', id: 'bram' }, placeholders }],
  ['a dictionary', 'dictionaries.Old', {
    root: 'placeholders', subject: { kind: 'dictionary', id: 'book' },
    placeholders: { list: [], owners: new Map([['h', { kind: 'dictionary' as const, id: 'book', name: 'Old' }]]) },
  }],
];

describe('a rename by name', () => {
  it.each(cases)('of %s reaches the script in every home once', (_, reference, request) => {
    const code = `${reference}.value = 1;`;
    const plan = planCodeRename({ ...everyHome(code), oldName: 'Old', newName: 'New', otherNames: [], ...request } as CodeRenameInput);
    expect(plan?.edits.map(({ home }) => homeKey(home)).sort()).toEqual(HOMES);
    expect(plan?.references).toBe(HOMES.length);
    for (const { scripts } of plan!.edits) expect(Object.values(scripts)).toEqual([code.replace('Old', 'New')]);
  });
});
