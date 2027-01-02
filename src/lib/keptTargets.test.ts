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

describe('a lost target in a gallery Layered Image the world edited', () => {
  const gate = (condition: Condition) => [{ all: [condition] }];
  const lamp = item();
  const rope = item({ id: 'rope', name: 'Rope' });
  const lantern = item({ id: 'lantern', name: 'Lantern' });
  type Variant = [data: string, condition?: Condition];
  type Layer = [id: string, name: string, variants: Variant[]];
  const rig = (name: string, own: Condition, layers: Layer[]) => ({
    requires: gate(own),
    layered: {
      name,
      layers: layers.map(([id, layerName, variants]) => ({
        id, name: layerName,
        variants: variants.map(([data, condition]) => ({ data, ...(condition && { requires: gate(condition) }) })),
      })),
    },
  });
  type Rig = ReturnType<typeof rig>;
  const out = (content: Rig[], stored: Rig[]) => keepLostTargets(wren({ images: content }), wren({ images: stored })).images;

  const skin = (condition: Condition): Layer => ['skin', 'Skin', [['a', condition], ['b']]];
  const hair = (condition: Condition): Layer => ['hair', 'Hair', [['c', condition]]];
  const stored = [rig('Worn', lamp, [skin(rope), hair(lantern)])];

  it.each<[string, (own: Condition, a: Condition, c: Condition) => Rig]>([
    ['a Layer renamed', (own, a, c) => rig('Worn', own, [['skin', 'Body', [['a', a], ['b']]], hair(c)])],
    ['a Variant added', (own, a, c) => rig('Worn', own, [['skin', 'Skin', [['new'], ['a', a], ['b']]], hair(c)])],
    ['a Variant removed', (own, a, c) => rig('Worn', own, [['skin', 'Skin', [['a', a]]], hair(c)])],
    ['Layers reordered', (own, a, c) => rig('Worn', own, [hair(c), skin(a)])],
  ])('keeps the targets after %s', (_edit, edited) => {
    expect(out([edited(lostItem, lostItem, lostItem)], stored)).toEqual([edited(lamp, rope, lantern)]);
  });

  it('pairs a Layer by name when its id changed, but never with a Layer another one holds by id', () => {
    const fresh: Layer = ['new-id', 'Skin', [['a', lostItem], ['b']]];
    expect(out([rig('Worn', lamp, [fresh])], stored)).toEqual([rig('Worn', lamp, [['new-id', 'Skin', [['a', rope], ['b']]]])]);
    const beside = rig('Worn', lamp, [['skin', 'Old', [['a', rope], ['b']]], fresh]);
    expect(out([beside], stored)).toEqual([beside]);
  });

  it('keeps every target of an unedited gallery that holds the same files twice', () => {
    const twice = (a: Condition, b: Condition) => [rig('Worn', a, [skin(a)]), rig('Worn', b, [skin(b)])];
    expect(out(twice(lostItem, lostItem), twice(lamp, rope))).toEqual(twice(lamp, rope));
  });

  it('lets the name decide between two with the same files, in either order', () => {
    const red = (c: Condition) => rig('Red', c, [skin(c)]);
    const blue = (c: Condition) => rig('Blue', c, [skin(c)]);
    expect(out([blue(lostItem), red(lostItem)], [red(lamp), blue(rope)])).toEqual([blue(rope), red(lamp)]);
  });

  it('takes none when two with the same files and name moved', () => {
    const extra = rig('Other', lantern, [hair(lantern)]);
    const content = [extra, rig('Worn', lostItem, [skin(lostItem)])];
    expect(out(content, [rig('Worn', lamp, [skin(lamp)]), rig('Worn', rope, [skin(rope)])])).toEqual(content);
  });

  it('does not take by name the picture another entry holds by its files', () => {
    const renamed = rig('Worn', lostItem, [['skin', 'Skin', [['a', lostItem], ['z']]]]);
    const holder = rig('Other', lostItem, [skin(lostItem)]);
    expect(out([holder, renamed], [rig('Worn', lamp, [skin(rope)])])).toEqual([rig('Other', lamp, [skin(rope)]), renamed]);
  });

  it('keeps two Variants that share a picture apart only while the Layer is unchanged', () => {
    const pair = (a: Condition, b: Condition, more: Variant[] = []) => rig('Worn', lamp, [['skin', 'Skin', [['a', a], ['a', b], ...more]]]);
    expect(out([pair(lostItem, lostItem)], [pair(rope, lantern)])).toEqual([pair(rope, lantern)]);
    const grown = pair(lostItem, lostItem, [['new']]);
    expect(out([grown], [pair(rope, lantern)])).toEqual([grown]);
  });
  const named = (name: string, c: Condition) => rig(name, c, [skin(c)]);

  it('leaves a new picture with the same files lost, beside the one that holds them by name', () => {
    const content = [named('Red', lostItem), named('Blue', lostItem)];
    expect(out(content, [named('Red', lamp)])).toEqual([named('Red', lamp), content[1]]);
  });

  it('gives neither of two edited copies the one picture with their name', () => {
    const edited = (file: string) => rig('Worn', lostItem, [['skin', 'Skin', [[file, lostItem]]]]);
    const content = [edited('x'), edited('y')];
    expect(out(content, [named('Worn', lamp)])).toEqual(content);
  });

  it('counts the same files before any is taken, so the last one left is not used', () => {
    const content = [named('Green', lostItem), named('Red', lostItem)];
    expect(out(content, [named('Red', lamp), named('Blue', rope)])).toEqual([content[0], named('Red', lamp)]);
  });

  it('gives neither of two Variants the one stored Variant with their picture', () => {
    const worn = (variants: Variant[]) => rig('Worn', lamp, [['skin', 'Skin', variants]]);
    const content = worn([['a', lostItem], ['a', lostItem]]);
    expect(out([content], [worn([['a', rope]])])).toEqual([content]);
  });

  it('gives neither of two Layers the one stored Layer with their name', () => {
    const layer = (id: string): Layer => [id, 'Skin', [['a', lostItem]]];
    const content = rig('Worn', lamp, [layer('one'), layer('two')]);
    expect(out([content], [rig('Worn', lamp, [['skin', 'Skin', [['a', rope]]]])])).toEqual([content]);
  });
});
