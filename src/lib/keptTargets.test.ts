import { describe, expect, it } from 'vitest';
import type { Entity, Condition, Requirement } from '@/types';
import { conditionsByGate, ENTITY_GATES, oneOfEach } from '@/test/everyGateWorld';
import { keepLostTargets } from './keptTargets';

const item = (over: Partial<Extract<Condition, { kind: 'item' }>> = {}): Condition => ({ kind: 'item', id: 'lamp', name: 'Lamp', status: 'owned', ...over });
const lostItem = item({ id: '', name: undefined });
const wren = (over: Partial<Entity>): Entity => ({ id: 'wren', name: 'Wren', ...over });
/** The first Requirement of the Enabled gate once `content` Requirements are kept from `stored` Requirements. */
const kept = (content: Requirement[], stored: Requirement[]) =>
  keepLostTargets(wren({ enabledWhen: content }), wren({ enabledWhen: stored })).enabledWhen!.map((requirement) => requirement.all);

describe('a lost target a world copy writes to its library item', () => {
  it('comes back in every gate, the ones its links override included', () => {
    const entity = (condition: Condition, ids: { stat: string; trait: string }): Entity => {
      const requirements = [{ all: [condition] }];
      const override = { value: requirements, blueprint: [] };
      return wren({
        images: [{ data: 'data:image/png;base64,AAAA', requires: requirements }],
        enabledWhen: requirements,
        traits: [{ id: 't-oath', name: 'Oath', modifiers: [], requires: requirements }],
        routines: [{ id: 'r-night', name: 'Night', requires: requirements, starts: [] }],
        stats: [{ id: 's-calm', name: 'Calm', type: 'number', value: 1, min: 0, max: 5, enabledWhen: requirements } as unknown as NonNullable<Entity['stats']>[number]],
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
    const stored: Condition[] = [
      { kind: 'trait', id: 't', name: 'Oath' }, { kind: 'group', id: 'g', name: 'Vows' }, { kind: 'playingAs', id: 'p', name: 'Mira' },
      { kind: 'option', id: 'style', name: 'Style', valueId: 'grim', valueName: 'Grim' },
    ];
    const lost = stored.map((r) => ({ ...r, id: '', ...(r.kind === 'option' ? { valueId: '' } : {}) }) as Condition);

    expect(kept([{ all: lost }], [{ all: stored }])).toEqual([stored]);
  });

  it('keeps the name when the world deleted the item but the copy still holds its id', () => {
    expect(kept([{ all: [item({ name: undefined })] }], [{ all: [item()] }])).toEqual([[item()]]);
  });

  it('keeps the name of an Option value the world deleted', () => {
    const grim: Condition = { kind: 'option', id: 'style', name: 'Style', valueId: 'grim', valueName: 'Grim' };
    const { valueName: _gone, ...unnamed } = grim;
    expect(kept([{ all: [unnamed as Condition] }], [{ all: [grim] }])).toEqual([[grim]]);
  });

  it('keeps the rest of what the copy changed on the Condition', () => {
    expect(kept([{ all: [{ ...lostItem, status: 'equipped' } as Condition] }], [{ all: [item()] }])).toEqual([[item({ status: 'equipped' })]]);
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
    expect(kept([{ all: [lostItem] }, { all: [lostItem] }], two)).toEqual(two.map((requirement) => requirement.all));
  });

  it('follows a picture the copy moved', () => {
    const picture = (data: string, condition: Condition) => ({ data: `data:image/png;base64,${data}`, requires: [{ all: [condition] }] });
    const rope = item({ id: 'rope', name: 'Rope' });
    const stored = wren({ images: [picture('AAAA', item()), picture('BBBB', rope)] });

    expect(keepLostTargets(wren({ images: [picture('BBBB', lostItem), picture('AAAA', lostItem)] }), stored).images)
      .toEqual([picture('BBBB', rope), picture('AAAA', item())]);
  });
});

describe('a lost target in each Gate', () => {
  const requires = (condition: Condition) => [{ all: [condition] }];
  const stored = oneOfEach(requires(item()), requires(item()));
  const content = oneOfEach(requires(lostItem), requires(lostItem));
  const out = keepLostTargets(content, stored);

  it.each(ENTITY_GATES)('comes back in %s', (path) => {
    expect(conditionsByGate(out)[path]).toEqual([item()]);
  });

  it('comes back in a stored Blueprint value', () => {
    expect(out.traitLinks![0].overrides!['blueprint-trait'].requires!.blueprint).toEqual(requires(item()));
    expect(out.statLinks![0].overrides!['blueprint-stat'].enabledWhen!.blueprint).toEqual(requires(item()));
  });

  it('gives back the same entity when nothing is lost', () => {
    expect(keepLostTargets(stored, stored)).toBe(stored);
  });

  it('comes back for a picture that follows a blank entry', () => {
    const picture = (condition: Condition) => ({ data: 'data:image/png;base64,AAAA', requires: requires(condition) });
    const images = keepLostTargets(wren({ images: [{ data: '' }, picture(lostItem)] }), wren({ images: [picture(item())] })).images!;
    expect(images[1]).toEqual(picture(item()));
  });

  const worn = (condition: Condition) => wren({ images: [{
    requires: requires(condition),
    layered: { name: 'Worn', layers: [{ id: 'skin', name: 'Skin', variants: [{ data: 'data:image/png;base64,AAAA', requires: requires(condition) }] }] },
  }] });

  it.each([
    ['', undefined],
    [' when the pictures are compared by their files', { list: {}, hashes: new Map<string, string>() }],
  ])('comes back for a Layered Image and its Variant at once%s', (_how, media) => {
    expect(keepLostTargets(worn(lostItem), worn(item()), media)).toEqual(worn(item()));
  });
});
