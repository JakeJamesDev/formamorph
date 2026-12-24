import { describe, expect, it } from 'vitest';
import type { Entity, TraitRequirement, TraitRequirementRow } from '@/types';
import { keepLostTargets } from './keptTargets';

const item = (over: Partial<Extract<TraitRequirement, { kind: 'item' }>> = {}): TraitRequirement => ({ kind: 'item', id: 'lamp', name: 'Lamp', status: 'owned', ...over });
const lostItem = item({ id: '', name: undefined });
const wren = (over: Partial<Entity>): Entity => ({ id: 'wren', name: 'Wren', ...over });
/** The first row of the Enabled gate once `content` rows are kept from `stored` rows. */
const kept = (content: TraitRequirementRow[], stored: TraitRequirementRow[]) =>
  keepLostTargets(wren({ enabledWhen: content }), wren({ enabledWhen: stored })).enabledWhen!.map((row) => row.all);

describe('a lost target a world copy writes to its library item', () => {
  it('comes back in every gate, the ones its links override included', () => {
    const entity = (req: TraitRequirement, ids: { stat: string; trait: string }): Entity => {
      const rows = [{ all: [req] }];
      const override = { value: rows, blueprint: [] };
      return wren({
        images: [{ data: 'data:image/png;base64,AAAA', requires: rows }],
        enabledWhen: rows,
        traits: [{ id: 't-oath', name: 'Oath', modifiers: [], requires: rows }],
        routines: [{ id: 'r-night', name: 'Night', requires: rows, starts: [] }],
        stats: [{ id: 's-calm', name: 'Calm', type: 'number', value: 1, min: 0, max: 5, enabledWhen: rows } as unknown as NonNullable<Entity['stats']>[number]],
        // The two worlds hold the linked stat and trait under ids of their own.
        statLinks: [{ id: 'sl', originalId: ids.stat, kind: 'stat', originalName: 'Mana', groupId: null, overrides: { [ids.stat]: { enabledWhen: override } } }],
        traitLinks: [{
          id: 'tl', originalId: 'bp-group', kind: 'group', originalName: 'Vows', groupId: null,
          overrides: { [ids.trait]: { requires: override } }, keyNames: { [ids.trait]: 'Vow' },
        }],
      });
    };
    const away = { stat: 'away-mana', trait: 'away-vow' };

    expect(keepLostTargets(entity(lostItem, away), entity(item(), { stat: 'home-mana', trait: 'home-vow' }))).toEqual(entity(item(), away));
  });

  it('comes back for a trait, a group, a persona and an Option value', () => {
    const stored: TraitRequirement[] = [
      { kind: 'trait', id: 't', name: 'Oath' }, { kind: 'group', id: 'g', name: 'Vows' }, { kind: 'playingAs', id: 'p', name: 'Mira' },
      { kind: 'option', id: 'style', name: 'Style', valueId: 'grim', valueName: 'Grim' },
    ];
    const lost = stored.map((r) => ({ ...r, id: '', ...(r.kind === 'option' ? { valueId: '' } : {}) }) as TraitRequirement);

    expect(kept([{ all: lost }], [{ all: stored }])).toEqual([stored]);
  });

  it('keeps the name when the world deleted the item but the copy still holds its id', () => {
    expect(kept([{ all: [item({ name: undefined })] }], [{ all: [item()] }])).toEqual([[item()]]);
  });

  it('keeps the name of an Option value the world deleted', () => {
    const grim: TraitRequirement = { kind: 'option', id: 'style', name: 'Style', valueId: 'grim', valueName: 'Grim' };
    const { valueName: _gone, ...unnamed } = grim;
    expect(kept([{ all: [unnamed as TraitRequirement] }], [{ all: [grim] }])).toEqual([[grim]]);
  });

  it('keeps the rest of what the copy changed on the Condition', () => {
    expect(kept([{ all: [{ ...lostItem, status: 'equipped' } as TraitRequirement] }], [{ all: [item()] }])).toEqual([[item({ status: 'equipped' })]]);
  });

  it('leaves a target the copy holds, and a Condition the copy no longer has', () => {
    expect(kept([{ all: [item({ id: 'rope', name: 'Rope' })] }], [{ all: [item()] }])).toEqual([[item({ id: 'rope', name: 'Rope' })]]);
    expect(kept([{ all: [{ kind: 'time', dayparts: ['night'] }] }], [{ all: [item()] }])).toEqual([[{ kind: 'time', dayparts: ['night'] }]]);
  });

  it('never takes the target of a Condition that names something else', () => {
    const rope = item({ id: '', name: 'Rope' });
    expect(kept([{ all: [rope] }], [{ all: [item()] }])).toEqual([[rope]]);
    // The item picked after Lamp is gone too, so the copy's own pick stands.
    const coin = item({ id: 'coin', name: undefined });
    expect(kept([{ all: [coin] }], [{ all: [item()] }])).toEqual([[coin]]);
  });

  it('stays lost when two stored Conditions fit and neither sits in its place', () => {
    const two = [{ all: [item()] }, { all: [item({ id: 'rope', name: 'Rope' })] }];
    expect(kept([{ all: [item({ id: 'coin', name: 'Coin' }), lostItem] }], two)[0][1]).toEqual(lostItem);
    expect(kept([{ all: [lostItem] }, { all: [lostItem] }], two)).toEqual(two.map((row) => row.all));
  });

  it('follows a picture the copy moved', () => {
    const picture = (data: string, req: TraitRequirement) => ({ data: `data:image/png;base64,${data}`, requires: [{ all: [req] }] });
    const rope = item({ id: 'rope', name: 'Rope' });
    const stored = wren({ images: [picture('AAAA', item()), picture('BBBB', rope)] });

    expect(keepLostTargets(wren({ images: [picture('BBBB', lostItem), picture('AAAA', lostItem)] }), stored).images)
      .toEqual([picture('BBBB', rope), picture('AAAA', item())]);
  });
});
