// Must load before the services: their constructors open IndexedDB.
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { GameDataProvider, useGameData } from './GameDataContext';
import WorldStorageService from '@/services/WorldStorageService';
import { stampContent } from '@/lib/contentFormat';
import { blankItem } from '@/lib/items';
import { migrateWorld } from '@/lib/version';
import type { Skill, World } from '@/types';

/** A world's Skills through load, save and export, and what a deletion leaves behind. */

const DRAIN: Skill = {
  id: 'drain', name: 'Drain Life', description: 'Takes Vigor.', aiDescription: 'A cold pull.',
  cost: { statId: 'vigor', amount: 4 }, cooldown: 2,
  requires: [{ all: [{ kind: 'stat', id: 'vigor', operator: '>=', value: 5, unit: 'raw' }] }],
  target: 'enemies', where: 'combat', successChance: 60,
  rows: [
    { id: 'hurt', kind: 'stat', statId: 'vigor', facet: 'value', amount: -8 },
    { id: 'curse', kind: 'effect', on: 'user', effectId: 'venom', power: 2, duration: { kind: 'time', hours: 1 } },
    { id: 'cure', kind: 'removeEffects', pick: { kind: 'effect', effectId: 'venom' } },
    { id: 'cleanse', kind: 'removeEffects', on: 'user', pick: { kind: 'tag', tag: 'poison' } },
  ],
  scripts: [{ id: 's', timing: 'used', code: 'return 1;' }], groupId: 'dark', order: 0,
};
const GROUP = { id: 'dark', name: 'Dark Arts', parentId: null, order: 0 };
const BASE = {
  id: 'w-skills', version: '3.0.0',
  worldOverview: { name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [{ id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] }],
  locations: [], traits: [], statUpdates: [], entities: [{ id: 'wick', name: 'Wick' }],
} as unknown as World;
const WORLD = {
  ...BASE,
  effects: [{ id: 'venom', name: 'Venom', description: '', duration: { kind: 'permanent' }, modifiers: [] }],
  skills: [DRAIN], skillGroups: [GROUP],
  entities: [{ id: 'wick', name: 'Wick', skills: ['drain', 'gone'] }],
} as unknown as World;

type Handle = ReturnType<typeof useGameData>;

const open = async (world: World) => {
  let ctx!: Handle;
  const Reader = () => {
    const data = useGameData();
    useEffect(() => { data.loadWorldData(world); /* once */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
    ctx = data;
    return null;
  };
  const view = render(<GameDataProvider><Reader /></GameDataProvider>);
  await waitFor(() => expect(ctx.worldLoaded).toBe(true));
  return { ctx: () => ctx, close: view.unmount };
};

const skillParts = (world: Pick<World, 'skills' | 'skillGroups' | 'entities'>) => ({ skills: world.skills, skillGroups: world.skillGroups, held: world.entities[0].skills });
const PARTS = { skills: [DRAIN], skillGroups: [GROUP], held: ['drain', 'gone'] };

describe('a world with Skills', () => {
  it('keeps every field through an export and an import', async () => {
    const first = await open(WORLD);
    const file = JSON.parse(JSON.stringify(stampContent('world', first.ctx().getWorldData()))) as Record<string, unknown>;
    first.close();
    expect(file.format).toBe(16);
    const second = await open(migrateWorld(file) as unknown as World);
    expect(skillParts(second.ctx().getWorldData())).toStrictEqual(PARTS);
  });

  it('keeps every field through a save to the library and a load', async () => {
    const { ctx } = await open(WORLD);
    await act(async () => { expect(await ctx().saveWorld()).toEqual({ ok: true }); });
    expect(skillParts(await WorldStorageService.getWorldData('w-skills') as World)).toStrictEqual(PARTS);
  });

  it('leaves a world without Skills as it was, below the Skills format', async () => {
    const { ctx } = await open(BASE);
    const data = ctx().getWorldData();
    expect(data).not.toHaveProperty('skills');
    expect(data).not.toHaveProperty('skillGroups');
    expect(stampContent('world', data).format).toBeLessThan(16);
  });
});

describe('a deletion', () => {
  it('of a stat leaves the Skill’s cost and rows naming it, as it leaves an Effect’s and an item’s', async () => {
    const row = { id: 'r', kind: 'stat' as const, statId: 'vigor', facet: 'value' as const, amount: 1 };
    const { ctx } = await open({
      ...WORLD,
      effects: [{ ...WORLD.effects![0], modifiers: [row] }], items: [{ ...blankItem('tonic', 'Tonic'), modifiers: [{ ...row, when: 'used' }] }],
    } as World);
    act(() => ctx().removeStat('vigor'));
    expect(ctx().stats).toEqual([]);
    expect(ctx().skills).toEqual([DRAIN]);
    expect([ctx().effects[0].modifiers, ctx().items[0].modifiers]).toEqual([[row], [{ ...row, when: 'used' }]]);
  });

  it('of an Effect drops the rows that apply or remove it', async () => {
    const { ctx } = await open(WORLD);
    act(() => ctx().removeEffect('venom'));
    expect(ctx().skills[0].rows.map((row) => row.id)).toEqual(['hurt', 'cleanse']);
  });

  it('of a Skill takes it from each entity, and keeps an id the world never had', async () => {
    const { ctx } = await open(WORLD);
    act(() => ctx().removeSkill('drain'));
    expect(ctx().skills).toEqual([]);
    expect(ctx().entities[0].skills).toEqual(['gone']);
  });

  it('of a Skill drops the rows that grant it from every trait, item and Effect, and keeps the rest', async () => {
    const grant = (skillId: string) => ({ id: `g-${skillId}`, kind: 'skill' as const, skillId });
    const rows = [grant('drain'), grant('gone'), { id: 't', kind: 'trait' as const, traitId: 'x' }];
    const itemRows = rows.map((row) => ({ ...row, when: 'owned' as const }));
    const { ctx } = await open({
      ...WORLD, traits: [{ id: 'mage', name: 'Mage', groupId: 'bp', modifiers: rows }], traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      effects: [{ ...WORLD.effects![0], modifiers: rows }],
      items: [{ ...blankItem('wand', 'Wand'), modifiers: itemRows }],
      entities: [{ id: 'wick', name: 'Wick', traits: [{ id: 'own', name: 'Own', modifiers: rows }], traitLinks: [
        { id: 'l', originalId: 'mage', kind: 'trait', originalName: 'Mage', groupId: null, overrides: { mage: { modifiers: { value: rows, blueprint: rows } } } },
      ] }],
    } as World);
    const linked = () => ctx().entities[0].traitLinks![0].overrides!.mage.modifiers;
    const granting = () => [ctx().traits[0], ctx().effects[0], ctx().entities[0].traits![0], ctx().items[0]].map((one) => one.modifiers);
    expect(granting()).toEqual([rows, rows, rows, itemRows]);
    expect(linked()).toEqual({ value: rows, blueprint: rows });
    act(() => ctx().removeSkill('drain'));
    expect(granting()).toEqual([rows.slice(1), rows.slice(1), rows.slice(1), itemRows.slice(1)]);
    expect(linked()).toEqual({ value: rows.slice(1), blueprint: rows.slice(1) });
  });

  it('of a group moves its Skills up', async () => {
    const { ctx } = await open(WORLD);
    act(() => ctx().removeSkillGroup('dark'));
    expect(ctx().skillGroups).toEqual([]);
    expect(ctx().skills[0].groupId ?? null).toBeNull();
  });
});
