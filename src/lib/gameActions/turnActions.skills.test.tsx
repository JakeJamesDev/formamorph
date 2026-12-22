// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { rollSkillOutcomes } from '@/lib/skillOutcomes';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { harbor, setupTurnActions as setup, type Sent } from '@/test/turnActionsFixture';
import type { Effect, Entity, GameLocation, Item, ItemInstance, ModifierCopy, PlayerStat, Script, Skill, SkillModifierRow } from '@/types';

// The real table, watched: no request reads the one a written page one must not build.
vi.mock('@/lib/skillOutcomes', async (original) => {
  const real = await original<typeof import('@/lib/skillOutcomes')>();
  return { ...real, rollSkillOutcomes: vi.fn(real.rollSkillOutcomes) };
});

/** When a turn builds its outcome table, and what state the table reads. */

beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
afterEach(() => { vi.unstubAllGlobals(); });

const mill: GameLocation = { id: 'mill', name: 'Mill', parentId: 'harbor' };
const mana = (value: number): PlayerStat => ({ id: 'mana', name: 'Mana', type: 'number', description: '', min: 0, max: 10, value, regen: 0, descriptors: [] });
const skill = (id: string, name: string, over: Partial<Skill> = {}): Skill => ({ id, name, description: '', target: 'one', rows: [], ...over });
// Partial fixtures: a send reads only these fields.
const at = (id: string, name: string, place: string, over: Partial<Entity>) => ({ id, name, locations: [place], ...over }) as unknown as Entity;

/** The rows of each Skills block sent, in request order. With thinking off, the narration alone sends one. */
const blocksOf = (sent: Sent[]) => sent.flatMap(({ body }) => {
  const { messages } = JSON.parse(body) as { messages: { role: string; content: string }[] };
  const [, block] = messages.at(-1)!.content.split(/\n\n(?=.*Skills of everyone here)/);
  return block ? [block.split('\n').slice(1, -1)] : [];
});

it('builds the table over the place the router moved to and the stats a script changed', async () => {
  const before: Script = { id: 's', timing: 'before', code: 'entities.Ines.stats.Mana.value = 9;' };
  const t = setup({
    locations: [harbor, mill], scripts: [before],
    skills: [skill('mend', 'Mend', { cost: { statId: 'mana', amount: 5 } }), skill('row', 'Row')],
    entities: [at('ines', 'Ines', 'mill', { skills: ['mend'], stats: [mana(0)] }), at('bram', 'Bram', 'harbor', { skills: ['row'] })],
    reply: { router: () => sseResponse(sseReply('Mill')) },
  });
  t.playStore.set('entityStats', { ines: [mana(0)] });
  const { reads } = t.live.values;
  t.live.values = { ...t.live.values, reads: { ...reads, settings: { ...reads.settings, locationAutoApply: true } } };
  await t.actions.send('I walk to the mill.');

  // Ines took part in no turn, so she is present and not In Scene.
  expect(blocksOf(t.sent)).toEqual([['Ines', '- Mend: would hit.']]);
});

it('lists the Skills a trait, an item and an Effect grant', async () => {
  const grant = (skillId: string): SkillModifierRow => ({ id: `g-${skillId}`, kind: 'skill', skillId });
  const t = setup({
    skills: ['Hex', 'Lore', 'Smite'].map((name) => skill(name, name)),
    entities: [at('bram', 'Bram', 'harbor', { traits: [{ id: 'witch', name: 'Witch', modifiers: [grant('Hex')] }] })],
    items: [{ id: 'tome', name: 'Tome', stackable: false, equipRequires: [], modifiers: [{ ...grant('Lore'), when: 'owned' }] } as Item],
    effects: [{ id: 'blessed', name: 'Blessed', description: '', duration: { kind: 'permanent' }, modifiers: [grant('Smite')] } as Effect],
  });
  t.playStore.set('ownedTraits', { bram: { chosen: ['witch'] } });
  t.playStore.set('itemInstances', [{ id: 'tome-1', item: { kind: 'item', itemId: 'tome' }, where: { kind: 'entity', id: 'bram' }, quantity: 1 } as ItemInstance]);
  t.playStore.set('modifiers', { bram: [{ copyId: 'c', origin: { kind: 'effect', effectId: 'blessed' }, startedAt: 0, values: {} } as unknown as ModifierCopy] });
  await t.actions.send('I wait.');

  expect(blocksOf(t.sent)).toEqual([['Bram', '- Hex: would hit.', '- Lore: would hit.', '- Smite: would hit.']]);
});

it('gives a regenerate the same outcomes, and the next turn its own', async () => {
  const names = ['Ash', 'Birch', 'Cedar', 'Elm', 'Fir', 'Hazel', 'Larch', 'Maple', 'Oak', 'Pine', 'Rowan', 'Yew'];
  const skills = names.map((name) => skill(name, name, { successChance: 50 }));
  const t = setup({ skills, entities: [at('bram', 'Bram', 'harbor', { skills: names })] });
  t.playStore.set('playthroughSeed', 'seed');
  await t.actions.send('I wait.');
  t.actions.handleRegenerate();
  await waitFor(() => expect(t.playStore.get('isWaitingForAI')).toBe(false));
  await t.actions.send('I wait.');

  const [first, again, next] = blocksOf(t.sent);
  expect(first).toHaveLength(names.length + 1);
  expect(again).toEqual(first);
  expect(next).not.toEqual(first);
});

it('builds a table for an opening the AI writes, and none for a written page one', async () => {
  const world = { skills: [skill('row', 'Row')], entities: [at('bram', 'Bram', 'harbor', { skills: ['row'] })] };
  vi.mocked(rollSkillOutcomes).mockClear();
  await setup(world).actions.send('START', { writtenNarration: 'The tide is out.' });
  expect(rollSkillOutcomes).not.toHaveBeenCalled();

  const t = setup(world);
  await t.actions.send('START');
  expect(blocksOf(t.sent)).toEqual([['Bram', '- Row: would hit.']]);
});
