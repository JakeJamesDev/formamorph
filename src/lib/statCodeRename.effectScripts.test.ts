import { describe, expect, it } from 'vitest';
import type { Entity, PlayerStat, Script } from '@/types';
import { planCodeRename, pickedEdits, type CodeRenameInput } from './statCodeRename';

const gale = (id: string, name = 'Gale'): PlayerStat => ({
  id, name, type: 'number', description: '', min: 0, max: 10, value: 1, regen: 0, descriptors: [],
});
const script = (id: string, code: string): Script => ({ id, timing: 'eachTurn', code });
const venom = (...scripts: Script[]) => ({ id: 'venom', name: 'Venom', scripts });
const holder = (id: string, stats: PlayerStat[]): Entity => ({ id, name: id, stats });

const plan = (input: Omit<CodeRenameInput, 'otherNames' | 'stats'> & { stats?: CodeRenameInput['stats'] }) =>
  planCodeRename({ stats: [], otherNames: [], ...input });

describe('a rename reaches Effect scripts', () => {
  it('rewrites a global stat an Effect script names', () => {
    const found = plan({
      root: 'stats', oldName: 'Gale', newName: 'Gust', stats: [gale('g', 'Gust')], stat: { id: 'g' },
      effects: [venom(script('t', 'stats.Gale.value -= args.minutes;'))],
    });
    expect(found?.edits).toEqual([{ home: { kind: 'effect', effectId: 'venom' }, name: 'Venom', scripts: { t: 'stats.Gust.value -= args.minutes;' } }]);
    expect(found?.references).toBe(1);
  });

  it('rewrites a trait an Effect script names', () => {
    const found = plan({ root: 'traits', oldName: 'Brave', newName: 'Bold', effects: [venom(script('t', 'if (traits.Brave.enabled) {}'))] });
    expect(found?.edits).toEqual([{ home: { kind: 'effect', effectId: 'venom' }, name: 'Venom', scripts: { t: 'if (traits.Bold.enabled) {}' } }]);
  });

  it('rewrites an Effect an Effect script names', () => {
    const found = plan({ root: 'effects', oldName: 'Blessed', newName: 'Holy', effects: [venom(script('t', 'effects.Blessed.remove(owner);'))] });
    expect(found?.edits[0].scripts).toEqual({ t: 'effects.Holy.remove(owner);' });
  });

  it('rewrites a location an Effect script moves to', () => {
    const found = plan({ root: 'locations', oldName: 'Cave', newName: 'Grotto', effects: [venom(script('t', 'location.move("Cave");'))] });
    expect(found?.edits[0]).toEqual({ home: { kind: 'effect', effectId: 'venom' }, name: 'Venom', scripts: { t: 'location.move("Grotto");' } });
  });
});

describe('a stat rename meets owner in an Effect script', () => {
  const code = 'owner.stats.Gale.value -= 1;';

  it('rewrites the key outright where no other holder has a stat of the old name', () => {
    const found = plan({
      root: 'stats', oldName: 'Gale', newName: 'Gust', stat: { id: 'g', entityId: 'ann' },
      entities: [holder('ann', [gale('g', 'Gust')]), holder('bo', [])], effects: [venom(script('t', code))],
    });
    expect(found?.edits[0].scripts).toEqual({ t: 'owner.stats.Gust.value -= 1;' });
    expect(found?.pickBoxes?.flatMap((box) => box.unsure)).toEqual([]);
  });

  it('makes the key a pick where another holder has a stat of the old name', () => {
    const found = plan({
      root: 'stats', oldName: 'Gale', newName: 'Gust', stat: { id: 'g', entityId: 'ann' },
      entities: [holder('ann', [gale('g', 'Gust')]), holder('bo', [gale('h')])], effects: [venom(script('a', 'let x = 1;'), script('t', code))],
    });
    expect(found?.edits).toEqual([]);
    const [box] = found?.pickBoxes ?? [];
    expect(box).toMatchObject({ home: { kind: 'effect', effectId: 'venom' }, name: 'Venom', scriptNumber: 2 });
    expect(box.unsure).toEqual([expect.objectContaining({ text: code, line: 1 })]);
    expect(pickedEdits(found!.pickBoxes!, new Set([box.unsure[0].id])).edits[0].scripts).toEqual({ t: 'owner.stats.Gust.value -= 1;' });
  });
});
