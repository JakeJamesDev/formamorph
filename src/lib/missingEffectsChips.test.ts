import { describe, expect, it } from 'vitest';
import type { Effect, Item, Skill, Stat, WorldOverview } from '@/types';
import { ITEM_EFFECTS_NOTE, SKILL_EFFECTS_NOTE } from './lockedChips';
import { missingEffectsChips } from './missingEffectsChips';
import { ITEM_EFFECTS_CHIP, SKILL_EFFECTS_CHIP } from './promptVariables';

// Each cast stands for the fields that the function does not read.
const overview = (statUpdatesPrompt?: string, statUpdatesPromptEnabled?: boolean) =>
  ({ name: 'Sedge Landing', promptOverrides: { statUpdatesPrompt, statUpdatesPromptEnabled } }) as unknown as WorldOverview;
const item = (modifiers: unknown[]) => ({ id: 'tonic', name: 'Kelp Tonic', modifiers }) as unknown as Item;
const skill = (over: Partial<Skill>): Skill => ({ id: 'mend', name: 'Mend', description: '', target: 'self', rows: [], ...over });

const warmthRow = { id: 'r1', kind: 'stat', statId: 'warmth', facet: 'value', amount: 5 } as const;
const chill: Effect = { id: 'chill', name: 'Chill', description: '', duration: { kind: 'permanent' }, modifiers: [warmthRow] };
const appliesChill = { id: 'r2', kind: 'effect', effectId: 'chill' } as const;

const TONIC = item([{ ...warmthRow, when: 'used' }]);
const MEND = skill({ rows: [warmthRow] });
const stats = ['warmth', 'mana'].map((id) => ({ id, name: id })) as unknown as Stat[];
const both = { items: [TONIC], skills: [MEND], effects: [chill], stats };

describe('missingEffectsChips', () => {
  it('names each chip that the world needs and the prompt lacks', () => {
    expect(missingEffectsChips(overview('Mine.'), both)).toEqual([ITEM_EFFECTS_CHIP, SKILL_EFFECTS_CHIP]);
    expect(missingEffectsChips(overview(`Mine.${ITEM_EFFECTS_NOTE}`), both)).toEqual([SKILL_EFFECTS_CHIP]);
    expect(missingEffectsChips(overview(`Mine.${SKILL_EFFECTS_NOTE}`), both)).toEqual([ITEM_EFFECTS_CHIP]);
  });

  it('takes a chip in any wording', () => {
    expect(missingEffectsChips(overview(`Mine. ${ITEM_EFFECTS_CHIP} <SKILL EFFECTS|pre="Mind: ">`), both)).toEqual([]);
  });

  it('names no chip for a world without stat changes', () => {
    expect(missingEffectsChips(overview('Mine.'), {})).toEqual([]);
    expect(missingEffectsChips(overview('Mine.'), { items: [item([])], skills: [skill({})], effects: [chill] })).toEqual([]);
  });

  it('follows the Item Effects chip, which does not name an item that only applies an Effect', () => {
    expect(missingEffectsChips(overview('Mine.'), { items: [item([{ ...appliesChill, when: 'used' }])], effects: [chill] })).toEqual([]);
  });

  it.each([
    ['its cost', skill({ cost: { statId: 'mana', amount: 2 } })],
    ['its target', skill({ target: 'one', rows: [warmthRow] })],
    ['an Effect it applies', skill({ rows: [appliesChill] })],
  ])('counts a Skill that moves a stat through %s', (_, one) => {
    expect(missingEffectsChips(overview('Mine.'), { skills: [one], effects: [chill], stats })).toEqual([SKILL_EFFECTS_CHIP]);
  });

  it('counts a Skill that moves a stat an entity owns', () => {
    expect(missingEffectsChips(overview('Mine.'), { skills: [MEND], entities: [{ stats }] })).toEqual([SKILL_EFFECTS_CHIP]);
  });

  it.each([
    ['no stat picked', ''],
    ['a deleted stat', 'gone'],
  ])('does not count a Skill row with %s', (_, statId) => {
    expect(missingEffectsChips(overview('Mine.'), { skills: [skill({ rows: [{ ...warmthRow, statId }] })], stats })).toEqual([]);
  });

  it.each([
    ['none of its own', overview()],
    ['one that is unchecked', overview('Mine.', false)],
    ['a blank one', overview(' \n', true)],
  ])('names no chip for a world whose stat prompt is %s', (_, held) => {
    expect(missingEffectsChips(held, both)).toEqual([]);
  });
});
