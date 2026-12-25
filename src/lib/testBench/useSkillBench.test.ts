// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildLens } from './lens';
import type { SkillBenchWorld } from './skillBench';
import { useSkillBench } from './useSkillBench';

const world = (name: string) => ({
  entities: [{
    id: 'wren', name, persona: true, skills: ['nod'],
    stats: [{ id: 'mana', name: 'Mana', type: 'number', description: '', value: 6, min: 0, max: 10, descriptors: [] }],
  }],
  locations: [{ id: 'quay', name: 'Quay' }],
  stats: [], traits: [], traitGroups: [], placeholders: [],
  skills: [{ id: 'nod', name: 'Nod', description: '', target: 'self', rows: [], cost: { statId: 'mana', amount: 1 } }],
}) as unknown as SkillBenchWorld; // A world slice: the fold reads the rest as empty.
const lensOf = (from: SkillBenchWorld) => buildLens(from, { personaId: 'wren', locationId: 'quay' });

function setup() {
  const from = world('Wren');
  const view = renderHook((props: Parameters<typeof useSkillBench>) => useSkillBench(...props), { initialProps: [from, lensOf(from), true] });
  const lens = lensOf(from);
  view.rerender([from, lens, true]);
  const use = () => act(() => view.result.current.onUse());
  return { ...view, from, lens, use, mana: () => view.result.current.data.userStats, uses: () => view.result.current.data.uses.length };
}

describe('the Skills instrument across changes', () => {
  it('keeps its uses while another tab shows, and starts over on Start Over', async () => {
    const at = setup();
    await at.use();
    await at.use();
    expect([at.uses(), at.mana()]).toEqual([2, 'Mana 4/10']);
    at.rerender([at.from, at.lens, false]);
    expect(at.uses()).toBe(0);
    at.rerender([at.from, at.lens, true]);
    expect([at.uses(), at.mana()]).toEqual([2, 'Mana 4/10']);
    act(() => at.result.current.onStartOver());
    expect([at.uses(), at.mana()]).toEqual([0, 'Mana 6/10']);
  });

  it('starts over when the world or the lens changes', async () => {
    const at = setup();
    await at.use();
    at.rerender([at.from, lensOf(at.from), true]);
    expect([at.uses(), at.mana()]).toEqual([0, 'Mana 6/10']);
    await at.use();
    const edited = world('Bram');
    at.rerender([edited, lensOf(edited), true]);
    expect([at.uses(), at.result.current.data.userName]).toEqual([0, 'Bram']);
  });
});
