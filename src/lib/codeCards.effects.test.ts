import { describe, expect, it } from 'vitest';
import { blankItem } from '@/lib/items';
import { blankSkill } from '@/lib/skills';
import { codeCard, type CodeCard } from './codeCards';
import { buildWorldIndex } from './formaquestion/worldIndex';
import type { WorldIndexInput } from './formaquestion/worldKinds/worldLists';
import { statBoxLookups, traitBoxSelf, type CodeCardWorld, type CodeHeldRef } from './codeWorldLookup';
import { cardWorldNames, statBoxAnalysisOptions } from './statCodeBoxOptions';
import { EFFECT_SCRIPT_SURFACE, scriptSurface, WORLD_SCRIPT_SURFACE } from './statCodeSurface';
import type { Effect, Entity, Item, Skill, Stat, Trait } from '@/types';

const effect = (id: string, name: string, extra: Partial<Effect> = {}): Effect =>
  ({ id, name, description: '', duration: { kind: 'time', hours: 1 }, modifiers: [], ...extra });
const vigor: Stat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 1, regen: 0, descriptors: [] };
const apply = (effectId: string, id = `apply-${effectId}`) => ({ id, kind: 'effect' as const, effectId });
const trait = (id: string, name: string, extra: Partial<Trait> = {}): Trait => ({ id, name, modifiers: [], ...extra });
const vial = (id: string, name: string, effectId: string): Item =>
  ({ ...blankItem(id, name), modifiers: [{ ...apply(effectId), when: 'used' }, { ...apply(effectId, 'again'), when: 'owned' }] });
const bite = (effectId: string): Skill => ({ ...blankSkill('Bite'), id: 'bite', rows: [apply(effectId)] });
const mara = (extra: Partial<Entity>): Entity => ({ id: 'mara', name: 'Mara', playerDescription: '', aiDescription: '', ...extra }) as Entity;

/** Poisoned is given by an item (with two rows), a Skill, a world trait and Mara's own trait. */
const full = effect('p', 'Poisoned', {
  description: 'Slow venom.', duration: { kind: 'permanent' }, stackMode: 'stack', maxCopies: 3, perSource: true, hidden: true,
  tags: ['poison', 'curse'],
  modifiers: [
    { id: 'm1', kind: 'stat', statId: 'vigor', facet: 'max', amount: -10 },
    { id: 'm2', kind: 'trait', traitId: 'brave' },
    { id: 'm3', kind: 'body', pick: { kind: 'none' } },
    { id: 'm4', kind: 'skill', skillId: 'bite' },
  ],
});

interface Given {
  effects: Effect[];
  items?: Item[];
  skills?: Skill[];
  traits?: Trait[];
  entities?: Entity[];
  bodies?: { id: string; name: string }[];
}

function lists({ effects, items = [], skills = [], traits = [], entities = [], bodies = [] }: Given) {
  return {
    stats: [vigor], statGroups: [], traits, traitGroups: [], entities, entityGroups: [], placeholders: [], placeholderGroups: [],
    dictionaries: [], locations: [], items, skills, effects, bodies,
  };
}

const sources = { items: [vial('vial', 'Venom Vial', 'p')], skills: [bite('p')], traits: [trait('brave', 'Brave', { modifiers: [apply('p')] })] };
const entities = [mara({ traits: [trait('venomous', 'Venomous', { modifiers: [apply('p')] })] })];

function card(given: Given, doc: string, held?: CodeHeldRef): CodeCard | null {
  const world = lists(given) as unknown as CodeCardWorld;
  const lookup = statBoxLookups(world)({ owner: null, timing: 'after', self: traitBoxSelf('', ''), ...(held && { held }) });
  const options = statBoxAnalysisOptions(cardWorldNames(world), {
    selfName: '', surface: scriptSurface(held ? EFFECT_SCRIPT_SURFACE : WORLD_SCRIPT_SURFACE, held ? 'eachTurn' : 'after'), lookup,
  });
  return codeCard(doc.replace('|', ''), doc.indexOf('|'), options);
}

const rows = (found: CodeCard | null) => found?.rows?.map((row) => `${row.label}: ${row.value}`);

describe('an Effect card', () => {
  it('shows every row in order, and the description', () => {
    const found = card({ effects: [full], ...sources, entities }, 'return effects.Poisoned|;');
    expect(found?.signature).toEqual({ kind: 'effect', path: 'effects.Poisoned', type: 'Effect' });
    expect(found?.description).toBe('Slow venom.');
    expect(rows(found)).toEqual([
      'Duration: Until Removed',
      'When Applied Again: Stack, up to 3 copies',
      'Separate by Source: Yes',
      'Changes: Max Vigor −10, Trait Brave, No Body, Skill Bite',
      'Tags: poison, curse',
      'Hidden: Yes',
      'Comes From: Item Venom Vial, Skill Bite, Trait Brave, Trait Venomous of Mara',
    ]);
    expect(found?.item).toEqual({ kind: 'effect', effectId: 'p' });
  });

  it('shows Duration only at its defaults', () => {
    const found = card({ effects: [effect('p', 'Poisoned')] }, 'return effects.Poisoned|;');
    expect(found?.description).toBeUndefined();
    expect(rows(found)).toEqual(['Duration: 1 hour']);
  });

  it.each<[Partial<Effect>, string]>([
    [{ stackMode: 'extend' }, 'Extend'],
    [{ stackMode: 'stack' }, 'Stack'],
    [{ stackMode: 'stack', maxCopies: 1 }, 'Stack, up to 1 copy'],
  ])('says when applied again for %o', (patch, value) => {
    expect(rows(card({ effects: [effect('p', 'Poisoned', patch)] }, 'return effects.Poisoned|;')))
      .toContain(`When Applied Again: ${value}`);
  });

  it('words an instant duration', () => {
    expect(rows(card({ effects: [effect('p', 'Poisoned', { duration: { kind: 'instant' } })] }, 'return effects.Poisoned|;'))).toEqual(['Duration: Instant']);
  });

  it('names a picked body, keeps a gone stat’s change, and leaves out other gone targets', () => {
    const changed = effect('p', 'Poisoned', { modifiers: [
      { id: 'm1', kind: 'body', pick: { kind: 'body', id: 'wolf' } },
      { id: 'm2', kind: 'trait', traitId: 'gone' },
      { id: 'm3', kind: 'skill', skillId: 'gone' },
      { id: 'm4', kind: 'stat', statId: 'gone', facet: 'max', amount: 5 },
    ] });
    const found = card({ effects: [changed], bodies: [{ id: 'wolf', name: 'Wolf' }] }, 'return effects.Poisoned|;');
    const changes = rows(found)?.find((row) => row.startsWith('Changes: '));
    expect(changes).toBe('Changes: Body Wolf, Max a missing stat +5');
  });

  it('names a Link’s trait by its own name, and a deleted one as deleted', () => {
    const override = (id: string) => ({ modifiers: { value: [apply('p', id)], blueprint: [] } });
    const link = (originalId: string, overrides: Record<string, unknown>) =>
      ({ id: `l-${originalId}`, originalId, originalName: originalId, kind: 'trait', groupId: null, overrides });
    const bram = mara({ id: 'bram', name: 'Bram', traits: [trait('calm', 'Calm'), trait('venom', 'Venom')] });
    const linked = mara({ traitLinks: [
      link('venom', { venom: override('a') }),
      link('gone', { gone: override('b') }),
      link('calm', { calm: { scripts: { value: [], blueprint: [] } } }),
      link('brave', { brave: { modifiers: { value: [apply('another')], blueprint: [] } } }),
    ] as unknown as Entity['traitLinks'] });
    const given = { effects: [effect('p', 'Poisoned')], traits: [trait('brave', 'Brave')], entities: [bram, linked] };
    expect(card(given, 'return effects.Poisoned|;')?.rows?.at(-1)?.value).toBe('Trait Venom of Mara, Deleted trait of Mara');
  });

  it('cuts a long source list', () => {
    const items = Array.from({ length: 14 }, (_, i) => vial(`i${i}`, `Vial ${i}`, 'p'));
    const found = card({ effects: [effect('p', 'Poisoned')], items }, 'return effects.Poisoned|;');
    expect(found?.rows?.at(-1)?.value).toMatch(/Item Vial 11 and 2 more$/);
  });

  it('names a Link’s override with its character, and not an un-overridden link', () => {
    const linked = mara({ traitLinks: [{ id: 'l1', originalId: 'brave', originalName: 'Brave', kind: 'trait', groupId: null, overrides: { brave: { modifiers: { value: [apply('p')], blueprint: [] } } } }] as Entity['traitLinks'] });
    const plain = mara({ traitLinks: [{ id: 'l1', originalId: 'brave', originalName: 'Brave', kind: 'trait', groupId: null }] as Entity['traitLinks'] });
    const given = { effects: [effect('p', 'Poisoned')], traits: [trait('brave', 'Brave', { modifiers: [apply('p')] })] };
    expect(card({ ...given, entities: [linked] }, 'return effects.Poisoned|;')?.rows?.at(-1)?.value)
      .toBe('Trait Brave, Trait Brave of Mara');
    expect(card({ ...given, entities: [plain] }, 'return effects.Poisoned|;')?.rows?.at(-1)?.value).toBe('Trait Brave');
  });

  it('describes the later of two Effects with one name, with the row', () => {
    const found = card({ effects: [effect('a', 'Poisoned'), effect('b', 'Poisoned', { hidden: true })] }, 'return effects.Poisoned|;');
    expect(found?.item).toEqual({ kind: 'effect', effectId: 'b' });
    expect(rows(found)).toContain('Same Name: 2 Effects');
  });

  it('has no card for a name the world lacks', () => {
    expect(card({ effects: [full] }, 'return effects.Poisond|;')).toBeNull();
  });

  it('agrees with the help about who gives it', () => {
    const overriding = mara({ id: 'odo', name: 'Odo', traitLinks: [
      { id: 'l1', originalId: 'brave', originalName: 'Brave', kind: 'trait', groupId: null, overrides: { brave: { modifiers: { value: [apply('p')], blueprint: [] } } } },
    ] as Entity['traitLinks'] });
    const given = { effects: [effect('p', 'Poisoned')], ...sources, entities: [...entities, overriding] };
    const world = { ...lists(given), worldOverview: { name: 'W', tags: [] } } as unknown as WorldIndexInput;
    const page = buildWorldIndex(world).sectionsOf({ kind: 'world', worldKind: 'effect', id: 'p', name: 'Poisoned' })
      .map((section) => section.markdown).join('\n');
    // The help says where an override sits as “, linked on”; the card says “of”, as for an own trait.
    const helped = [...page.matchAll(/^- (Item|Skill|Trait) ([^(\n]+?)(?: \(.*)?$/gm)].map((match) => `${match[1]} ${match[2].replace(', linked on ', ' of ')}`);
    const carded = card(given, 'return effects.Poisoned|;')?.rows?.at(-1)?.value.split(', ');
    expect(new Set(helped)).toEqual(new Set(carded));
    expect(carded).toHaveLength(5);
  });
});

describe('self in an Effect script', () => {
  const held: CodeHeldRef = { kind: 'effect', id: 'b' };
  const given = { effects: [effect('a', 'Poisoned'), effect('b', 'Poisoned', { description: 'The later one.', hidden: true })] };

  it('keeps its general line and gains that Effect’s details', () => {
    const found = card(given, 'return self|.name;', held);
    expect(found?.signature.path).toBe('self');
    expect(found?.description).toBeTruthy();
    expect(found?.recordDescription).toBe('The later one.');
    expect(rows(found)).toEqual(['Duration: 1 hour', 'Hidden: Yes']);
    expect(found?.item).toEqual({ kind: 'effect', effectId: 'b' });
  });

  it('lists a self line as a use of its own Effect only', () => {
    const withCode = (id: string, code: string) => effect(id, id, { scripts: [{ id: `s-${id}`, timing: 'eachTurn', code }] });
    const world = lists({ effects: [withCode('a', 'const x = self.name;'), withCode('b', '// b\nreturn self.tags;')] }) as unknown as CodeCardWorld;
    const lookup = statBoxLookups(world)({ owner: null, timing: 'after', self: traitBoxSelf('', '') });
    expect(lookup.uses({ kind: 'effect', effectId: 'b' }).map((use) => [use.rowId, use.line])).toEqual([['b', 2]]);
  });
});
