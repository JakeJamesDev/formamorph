import { describe, it, expect } from 'vitest';
import { blankEffect } from './effects';
import {
  applyEffectDrop, duplicateEffectNode, effectRootCount, effectsInTabOrder, flattenEffectTree, removeEffectGroupNode,
  visibleEffectRows,
} from './effectGroupTree';
import type { Effect, EffectGroup } from '@/types';

const effect = (id: string, groupId: string | null, order: number, extra: Partial<Effect> = {}): Effect =>
  ({ ...blankEffect(id), id, groupId, order, ...extra });

// Debuffs holds Poisons, then Curse. Calm sits above Debuffs at the root.
const GROUPS: EffectGroup[] = [
  { id: 'debuffs', name: 'Debuffs', parentId: null, order: 1 },
  { id: 'poisons', name: 'Poisons', parentId: 'debuffs', order: 0 },
];
// The list's order differs from the tree's on purpose.
const EFFECTS: Effect[] = [effect('curse', 'debuffs', 1), effect('venom', 'poisons', 0), effect('calm', null, 0)];

const rows = (groups: readonly EffectGroup[], effects: readonly Effect[]) =>
  flattenEffectTree(groups, effects).map((n) => `${'-'.repeat(n.depth)}${n.leaf?.name ?? n.group?.name}`);

describe('flattenEffectTree', () => {
  it('lists the tree depth-first by order, each group above its own rows', () => {
    expect(rows(GROUPS, EFFECTS)).toEqual(['calm', 'Debuffs', '-Poisons', '--venom', '-curse']);
    expect(effectsInTabOrder(GROUPS, EFFECTS).map((e) => e.id)).toEqual(['calm', 'venom', 'curse']);
  });

  it('puts every Effect of a world without groups at the top level, in its list order', () => {
    const plain = ['b', 'a', 'c'].map((id) => ({ ...blankEffect(id), id }));
    expect(rows([], plain)).toEqual(['b', 'a', 'c']);
    expect(effectsInTabOrder(undefined, plain).map((e) => e.id)).toEqual(['b', 'a', 'c']);
  });

  it('leaves out the rows below a collapsed group', () => {
    expect(visibleEffectRows(GROUPS, EFFECTS, ['debuffs']).map((n) => n.id)).toEqual(['calm', 'debuffs']);
  });
});

describe('effectRootCount', () => {
  it('counts the Effects and groups at the root only', () => {
    expect(effectRootCount(GROUPS, EFFECTS)).toBe(2);
  });
});

describe('applyEffectDrop', () => {
  const drop = (activeId: string, overId: string, offsetLeft: number) => {
    const next = applyEffectDrop(GROUPS, EFFECTS, [], activeId, overId, offsetLeft, 20);
    return rows(next.groups, next.effects);
  };

  it('moves an Effect into a nested group', () => {
    expect(drop('calm', 'venom', 40)).toEqual(['Debuffs', '-Poisons', '--venom', '--calm', '-curse']);
  });

  it('moves an Effect out to the root', () => {
    expect(drop('venom', 'calm', 0)).toEqual(['venom', 'calm', 'Debuffs', '-Poisons', '-curse']);
  });

  it('reorders inside one group', () => {
    const effects = [effect('a', 'poisons', 0), effect('b', 'poisons', 1)];
    const next = applyEffectDrop(GROUPS, effects, [], 'b', 'a', 0, 20);
    expect(rows(next.groups, next.effects)).toEqual(['Debuffs', '-Poisons', '--b', '--a']);
  });
});

describe('duplicateEffectNode', () => {
  const rowed = (id: string, groupId: string | null, order: number) => effect(id, groupId, order, {
    modifiers: [{ id: `${id}-stat`, kind: 'stat', statId: 's', facet: 'value', amount: 1 }, { id: `${id}-trait`, kind: 'trait', traitId: 't' }],
  });

  it('copies an Effect next to its source in the tree and in the list, with fresh row ids', () => {
    const res = duplicateEffectNode(GROUPS, [rowed('venom', 'poisons', 0), rowed('calm', null, 0)], 'venom');
    expect(res.effects.map((e) => e.name)).toEqual(['venom', 'venom (Copy)', 'calm']);
    expect(rows(res.groups, res.effects)).toEqual(['calm', 'Debuffs', '-Poisons', '--venom', '--venom (Copy)']);
    expect(res.effects[1].modifiers.map((row) => row.kind)).toEqual(['stat', 'trait']);
    expect(res.effects[1].modifiers[0].id).not.toBe('venom-stat');
    expect(res.effects[1].modifiers[1].id).not.toBe('venom-trait');
  });

  it('copies a group with its nested groups and Effects, and names only the copied group', () => {
    const res = duplicateEffectNode(GROUPS, [rowed('venom', 'poisons', 0)], 'debuffs');
    expect(rows(res.groups, res.effects))
      .toEqual(['Debuffs', '-Poisons', '--venom', 'Debuffs (Copy)', '-Poisons', '--venom']);
    const copy = res.effects.find((e) => e.id !== 'venom')!;
    expect(copy.groupId).not.toBe('poisons');
    expect(copy.modifiers[0].id).not.toBe('venom-stat');
  });
});

describe('removeEffectGroupNode', () => {
  it('moves the group’s subgroups and Effects into its slot in the parent', () => {
    const next = removeEffectGroupNode(GROUPS, EFFECTS, 'debuffs');
    expect(rows(next.groups, next.effects)).toEqual(['calm', 'Poisons', '-venom', 'curse']);
    expect(next.effects).toHaveLength(EFFECTS.length);
  });
});
