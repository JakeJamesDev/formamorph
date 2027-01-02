// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { buildTree } from '@/lib/groupTree';
import { offeredWorldTraits } from '@/lib/traitTree';
import { migrateWorld } from '@/lib/version';
import { blueprintWorld, CONTENT_KINDS, MASK, OGG, PNG, type ContentKind } from '@/test/worldArrivalKinds';
import type {
  Body, Dictionary, Effect, EffectRow, Entity, MediaFileEntry, Placeholder, PlaceholderGroup, Skill, SkillRow, StatTerm, Stat, Trait, TraitGroup,
  TraitRow, World, WorldOverview, WorldVrm,
} from '@/types';
import { applyArrivals, loadArrivals, type ArrivalWorld, type ProtectedCopy } from './index';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));

/** Load, then Apply, one Keep per protected copy. */
async function keep<W extends ArrivalWorld>(incoming: W, previous: ArrivalWorld, protect: readonly ProtectedCopy[]): Promise<W> {
  const reads = await loadArrivals([], incoming.worldOverview);
  const arrived = applyArrivals(incoming, protect.map((copy) => ({ ...copy, kind: 'keep' as const, previous })), reads);
  expect(arrived.chipsRemoved).toBe(0);
  return arrived.world;
}

const link = { libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1', sourceName: 'Marsh Warden' };
const mine: Entity = { id: 'e-mine', name: 'Marsh Warden', aiDescription: 'My own warden.', link: { ...link, localReplacement: true } };
const theirs: Entity = {
  id: 'e-theirs', name: 'Marsh Warden', aiDescription: 'The warden as the author wrote it.', link: { ...link, sourceRevision: 'R2' },
};
const theBook = {
  id: 'd-mine', name: 'Marsh Lore', description: 'My notes.', enabled: true,
  entries: [{ id: 'x', name: 'Reeds', key: ['reeds'], value: 'Mine.' }],
  link: { libraryId: 'lib-b', sourceId: 'src-b', sourceRevision: 'R1' },
} as Dictionary;

const ACTIONS = ['keep', 'unlink'] as const;
const protect = (action: ProtectedCopy['action'], itemId = 'e-mine', installed?: ProtectedCopy['installed']): ProtectedCopy[] =>
  [{ itemId, sourceId: 'src-a', action, ...(installed ? { installed } : {}) }];

/** A world as the update writes it: the author's new content, with room for what the Keep brings. */
const worldWith = (over: Partial<World>): World => ({
  id: 'w1', worldOverview: { name: 'Sedge Landing' },
  stats: [], locations: [], entities: [theirs], traits: [], statUpdates: [], dictionaries: [],
  ...over,
}) as World;

const chip = (id: string) => `{{ph:${id}:world:p1}}`;
const placeholder = (id: string, over: Partial<Placeholder> = {}): Placeholder =>
  ({ id, name: id, values: [{ id: `${id}-v`, text: id }], ...over });
const trait = (id: string, over: Partial<Trait> = {}): Trait => ({ id, name: id, modifiers: [], ...over });
const stat = (id: string, over: Partial<Stat> = {}): Stat => ({ id, name: id, type: 'number', min: 0, max: 10, value: 5, ...over }) as Stat;
const row = (statId: string) => ({ id: `r-${statId}`, kind: 'stat' as const, statId, facet: 'value' as const, amount: 1 });
const linkTo = <K extends string>(originalId: string, kind: K) => ({ id: `k-${originalId}`, originalId, kind, originalName: originalId, groupId: null });

const skill = (id: string, rows: SkillRow[] = [], over: Partial<Skill> = {}): Skill =>
  ({ id, name: id, description: '', target: 'one', rows, ...over });
const effect = (id: string, modifiers: EffectRow[] = [], over: Partial<Effect> = {}): Effect =>
  ({ id, name: id, description: '', duration: { kind: 'permanent' }, modifiers, ...over });
const bodyOf = (id: string, slotIds: string[] = [], over: Partial<Body> = {}): Body =>
  ({ id, name: id, entries: slotIds.map((slotId) => ({ slotId, boxes: [] })), backdrop: { kind: 'humanoid' }, aspect: 1, ...over });
const slot = (id: string) => ({ id, name: id });
const applies = (effectId: string) => ({ id: `a-${effectId}`, kind: 'effect' as const, effectId });
const grants = (skillId: string) => ({ id: `g-${skillId}`, kind: 'skill' as const, skillId });
const setsBody = (bodyId: string) => ({ id: `b-${bodyId}`, kind: 'body' as const, pick: { kind: 'body' as const, id: bodyId } });
const changes = (statId: string, on?: 'user') => ({ ...row(statId), ...(on && { on }) });

const image = (id: string, name: string, data = `data:image/png;base64,${id}`): MediaFileEntry => ({ id, name, kind: 'image', data });
const avatar = (name: string, data: string): WorldVrm => ({ name, file: { data, type: 'model/vrm', name: `${name}.vrm`, size: 1 } });
const holding = (over: Partial<WorldOverview>) => ({ worldOverview: { name: 'Sedge Landing', ...over } as WorldOverview });

const LISTS = [
  'traits', 'traitGroups', 'stats', 'statGroups', 'placeholders', 'placeholderGroups', 'skills', 'effects', 'bodies', 'slots',
] as const;
/** The ids each list of `world` holds, less the empty lists. */
const idsIn = (world: ArrivalWorld) => Object.fromEntries(LISTS.flatMap((list) => {
  const ids = (world[list] ?? []).map((each) => each.id);
  return ids.length ? [[list, ids]] : [];
}));

interface KeepCase {
  brings?: Partial<Entity>;
  previous?: Partial<ArrivalWorld>;
  /** The kept item, when it is not the entity. */
  itemId?: string;
  plays: (world: World, kept: Entity) => void;
}

const CASES: Record<ContentKind, KeepCase> = {
  avatar: {
    brings: { vrmPick: { kind: 'world', id: 'v-mine' } },
    previous: holding({ vrmStore: { 'v-mine': avatar('Mine', 'mine') } }),
    plays: (world, kept) => {
      expect(kept.vrmPick).toEqual({ kind: 'world', id: 'v-mine' });
      expect(world.worldOverview.vrmStore?.['v-mine'].file.data).toBe('mine');
    },
  },
  image: {
    brings: { images: [{ mediaId: 'm-face' }] },
    previous: holding({ mediaList: { 'm-face': image('m-face', 'face', PNG) } }),
    plays: (world) => expect(world.worldOverview.mediaList?.['m-face']).toMatchObject({ name: 'face', data: PNG }),
  },
  layeredImage: {
    brings: { images: [{ mediaId: 'm-rig' }] },
    previous: holding({
      mediaList: {
        'm-rig': { id: 'm-rig', name: 'rig', kind: 'layered', layers: [{ id: 'l1', name: 'Coat', variants: [{ mediaId: 'm-coat' }] }] },
        'm-coat': image('m-coat', 'coat', MASK),
      },
    }),
    plays: (world) => expect(Object.keys(world.worldOverview.mediaList ?? {})).toEqual(['m-rig', 'm-coat']),
  },
  sound: {
    brings: { sound: { mediaId: 'm-hum' } },
    previous: holding({ mediaList: { 'm-hum': { id: 'm-hum', name: 'hum', kind: 'sound', data: OGG } } }),
    plays: (world) => expect(world.worldOverview.mediaList?.['m-hum']).toMatchObject({ data: OGG }),
  },
  chipInText: {
    brings: { aiDescription: `Wears ${chip('w-garb')}.` },
    plays: (world, kept) => {
      expect(kept.aiDescription).toBe(`Wears ${chip('w-garb')}.`);
      expect(idsIn(world)).toEqual({ placeholders: ['w-garb'], placeholderGroups: ['w-bp-placeholders'] });
    },
  },
  copy: {
    brings: { placeholders: [placeholder('c-garb', { blueprintId: 'w-garb' })] },
    plays: (world) => expect(world.placeholders).toEqual(blueprintWorld().placeholders),
  },
  linkedTrait: {
    brings: { traitLinks: [linkTo('w-brave', 'trait')] },
    plays: (world) => expect(idsIn(world)).toEqual({ traits: ['w-brave'], traitGroups: ['w-bp-traits'] }),
  },
  linkedStat: {
    brings: { statLinks: [linkTo('w-vigor', 'stat')] },
    plays: (world) => expect(idsIn(world)).toEqual({ stats: ['w-vigor'], statGroups: ['w-bp-stats'] }),
  },
  linkedGroup: {
    brings: { traitLinks: [linkTo('w-virtues', 'group')] },
    plays: (world) => {
      expect(idsIn(world)).toEqual({ traits: ['w-kind'], traitGroups: ['w-bp-traits', 'w-virtues'] });
      expect(world.traits[0].groupId).toBe('w-virtues');
    },
  },
  skill: {
    brings: { skills: ['a-skill'] },
    previous: { skills: [skill('a-skill', [applies('an-effect')])], effects: [effect('an-effect')] },
    plays: (world, kept) => {
      expect(kept.skills).toEqual(['a-skill']);
      expect(idsIn(world)).toEqual({ skills: ['a-skill'], effects: ['an-effect'] });
    },
  },
  effect: {
    brings: { traits: [trait('own', { modifiers: [applies('an-effect')] })] },
    previous: { effects: [effect('an-effect', [grants('a-skill')])], skills: [skill('a-skill')] },
    plays: (world) => expect(idsIn(world)).toEqual({ effects: ['an-effect'], skills: ['a-skill'] }),
  },
  body: {
    brings: { body: { kind: 'body', id: 'a-body' } },
    previous: {
      bodies: [bodyOf('a-body', ['head'], { backdrop: { kind: 'image', image: { mediaId: 'm-doll' } } })], slots: [slot('head')],
      ...holding({ mediaList: { 'm-doll': image('m-doll', 'doll', PNG) } }),
    },
    plays: (world, kept) => {
      expect(kept.body).toEqual({ kind: 'body', id: 'a-body' });
      expect(idsIn(world)).toEqual({ bodies: ['def', 'a-body'], slots: ['head'] });
      expect(world.worldOverview.mediaList?.['m-doll']).toMatchObject({ data: PNG });
    },
  },
  dictionary: {
    itemId: 'd-mine',
    previous: {
      dictionaries: [{ ...theBook, entries: [{ ...theBook.entries[0], value: `Speaks ${chip('tone')}.` }] }],
      placeholders: [placeholder('tone'), placeholder('unused')],
    },
    plays: (world) => {
      expect(world.dictionaries[0].entries[0].value).toBe(`Speaks ${chip('tone')}.`);
      expect(idsIn(world)).toEqual({ placeholders: ['tone'] });
    },
  },
};

describe('a Keep arrival', () => {
  describe.each(ACTIONS)('on %s', (action) => {
    it.each(CONTENT_KINDS)('holds its %s in a new world that lacks it', async (kind) => {
      const { brings, previous, itemId = 'e-mine', plays } = CASES[kind];
      const kept = { ...mine, ...brings };
      const incoming = worldWith(kind === 'body' ? { bodies: [bodyOf('def')] } : {});
      const world = await keep(incoming, { ...blueprintWorld(), entities: [kept], ...previous }, protect(action, itemId));

      plays(world, world.entities[0]);
    });
  });

  it('gives the same world on Unlink as on Keep Mine, less the link record', async () => {
    const previous = richWorld({ ...mine, traitLinks: [linkTo('g-outer', 'group')], aiDescription: chip('said') });
    const [kept, unlinked] = [await keep(worldWith({}), previous, protect('keep')), await keep(worldWith({}), previous, protect('unlink'))];
    const { link: held, ...rest } = kept.entities[0];

    expect(held).toBeDefined();
    expect(unlinked).toEqual({ ...kept, entities: [rest] });
  });
});

/** A previous world with Blueprints in nested folders, ones that use others, and parts nothing uses. */
const richWorld = (...entities: Entity[]): ArrivalWorld => ({
  entities,
  traitGroups: [
    { id: 'bp-t', name: 'Blueprints', parentId: null, system: 'blueprints' },
    { id: 'g-outer', name: 'Outer', parentId: 'bp-t', aiDescription: chip('group-said') },
    { id: 'g-inner', name: 'Inner', parentId: 'g-outer' },
    { id: 'g-root', name: 'Global', parentId: null },
  ],
  traits: [
    trait('t-inner', { groupId: 'g-inner' }), trait('t-outer', { groupId: 'g-outer' }),
    trait('t-top', {
      groupId: 'bp-t', aiDescription: chip('said'), placeholderPins: [{ placeholderId: 'pinned', value: chip('pin-said') }],
      modifiers: [row('s-top'), row('s-global'), { id: 'r2', kind: 'trait', traitId: 't-unused' }],
    }),
    trait('t-unused', { groupId: 'bp-t' }), trait('t-global', { groupId: 'g-root' }),
  ],
  statGroups: [
    { id: 'bp-s', name: 'Blueprints', parentId: null, system: 'blueprints' },
    { id: 'sg-outer', name: 'Outer', parentId: 'bp-s', aiDescription: chip('group-said') },
    { id: 'sg-inner', name: 'Inner', parentId: 'sg-outer' },
  ],
  stats: [
    stat('s-inner', { groupId: 'sg-inner' }), stat('s-outer', { groupId: 'sg-outer' }), stat('s-top', { groupId: 'bp-s' }),
    stat('s-told', {
      groupId: 'bp-s', description: chip('said'),
      descriptors: [{ id: 'd1', threshold: 5, description: chip('band-said'), placeholderPins: [{ placeholderId: 'pinned', value: 'x' }] }],
    }),
    stat('s-unused', { groupId: 'bp-s' }), stat('s-global'),
  ],
  placeholderGroups: [
    { id: 'bp-p', name: 'Blueprints', parentId: null, system: 'blueprints' }, { id: 'pg-in', name: 'Clothes', parentId: 'bp-p' },
    { id: 'pg-out', name: 'Weather', parentId: null },
  ],
  placeholders: [
    placeholder('garb', { groupId: 'pg-in', values: [{ id: 'v1', text: `${chip('cloth')} coat`, pins: [{ placeholderId: 'value-pinned', value: 'x' }] }] }),
    // Uses the one that uses it, so a walk that visits a part twice never ends.
    placeholder('cloth', { groupId: 'bp-p', values: [{ id: 'v2', text: chip('garb') }] }),
    ...['said', 'group-said', 'band-said', 'pinned', 'pin-said', 'value-pinned', 'unused'].map((id) => placeholder(id)),
  ],
});

const override = <T>(value: T, blueprint: T) => ({ value, blueprint });

describe('the walk from a kept entity', () => {
  it.each<[string, Partial<Entity>, ReturnType<typeof idsIn>]>([
    ['its text', { aiDescription: chip('said') }, { placeholders: ['said'] }],
    ['a Blueprint in its text, and what the values and their Pins use', { aiDescription: chip('garb') },
      { placeholders: ['garb', 'cloth', 'value-pinned'], placeholderGroups: ['bp-p'] }],
    ['its own trait’s text, Pins and stat rows', {
      traits: [trait('own', {
        name: chip('said'), modifiers: [row('s-top')], placeholderPins: [{ placeholderId: 'pinned', value: chip('pin-said') }],
      })],
    }, { stats: ['s-top'], statGroups: ['bp-s'], placeholders: ['said', 'pinned', 'pin-said'] }],
    ['its own stat’s text and Pins', {
      stats: [stat('own', { descriptors: [{ id: 'd', threshold: 1, description: chip('said'), placeholderPins: [{ placeholderId: 'pinned', value: '' }] }] })],
    }, { placeholders: ['said', 'pinned'] }],
    ['the text of its own trait and stat groups', {
      traitGroups: [{ id: 'own-g', name: 'Own', parentId: null, aiDescription: chip('said') }],
      statGroups: [{ id: 'own-sg', name: 'Own', parentId: null, aiDescription: chip('group-said') }],
    }, { placeholders: ['said', 'group-said'] }],
    ['a linked trait, and the stat, text and Pins it uses', { traitLinks: [linkTo('t-top', 'trait')] }, {
      traits: ['t-top'], traitGroups: ['bp-t'], stats: ['s-top'], statGroups: ['bp-s'], placeholders: ['said', 'pinned', 'pin-said'],
    }],
    ['a linked trait’s Overrides', {
      traitLinks: [{
        ...linkTo('t-unused', 'trait'),
        overrides: { 't-unused': {
          modifiers: override([row('s-top')], []), placeholderPins: override([{ placeholderId: 'pinned', value: chip('pin-said') }], []),
        } },
      }],
    }, { traits: ['t-unused'], traitGroups: ['bp-t'], stats: ['s-top'], statGroups: ['bp-s'], placeholders: ['pinned', 'pin-said'] }],
    ['no Pin that only the Blueprint side of an Override has', {
      traitLinks: [{ ...linkTo('t-unused', 'trait'), overrides: { 't-unused': { placeholderPins: override([], [{ placeholderId: 'pinned', value: 'x' }]) } } }],
      statLinks: [{
        ...linkTo('s-top', 'stat'),
        overrides: { 's-top': { descriptors: override(
          [{ id: 'd', threshold: 1, description: '', placeholderPins: [{ placeholderId: 'said', value: 'x' }] }],
          [{ id: 'd', threshold: 1, description: '', placeholderPins: [{ placeholderId: 'pinned', value: 'x' }] }],
        ) } },
      }],
    }, { traits: ['t-unused'], traitGroups: ['bp-t'], stats: ['s-top'], statGroups: ['bp-s'], placeholders: ['said'] }],
    ['no Blueprint stat that its own trait’s row names when it owns a stat with that id', {
      stats: [stat('s-top')], traits: [trait('own', { modifiers: [row('s-top')] })],
    }, {}],
    ['a linked trait group with everything below it', { traitLinks: [linkTo('g-outer', 'group')] }, {
      traits: ['t-inner', 't-outer'], traitGroups: ['bp-t', 'g-outer', 'g-inner'], placeholders: ['group-said'],
    }],
    ['a linked stat, and the text and Pins it uses', { statLinks: [linkTo('s-told', 'stat')] }, {
      stats: ['s-told'], statGroups: ['bp-s'], placeholders: ['said', 'band-said', 'pinned'],
    }],
    ['a linked stat’s Overrides', {
      statLinks: [{ ...linkTo('s-top', 'stat'), overrides: { 's-top': { description: override(chip('said'), chip('unused')) } } }],
    }, { stats: ['s-top'], statGroups: ['bp-s'], placeholders: ['said'] }],
    ['a linked stat group with everything below it', { statLinks: [linkTo('sg-outer', 'group')] }, {
      stats: ['s-inner', 's-outer'], statGroups: ['bp-s', 'sg-outer', 'sg-inner'], placeholders: ['group-said'],
    }],
    ['a Copy’s Blueprint and the text the Copy changes', {
      placeholders: [placeholder('own', { blueprintId: 'cloth', valueOverrides: { v2: { text: override(chip('said'), chip('garb')) } } })],
    }, { placeholders: ['garb', 'cloth', 'said', 'value-pinned'], placeholderGroups: ['bp-p'] }],
    ['no Condition, script, row that gives a trait, Global Stat or Global Trait', {
      traitLinks: [linkTo('t-global', 'trait')],
      traits: [trait('own', {
        modifiers: [row('s-global'), { id: 'r', kind: 'trait', traitId: 't-unused' }],
        requires: [{ all: [
          { kind: 'stat', id: 's-top', operator: '>=', value: 1, unit: 'raw' }, { kind: 'trait', id: 't-unused' }, { kind: 'item', id: 'i-lamp', status: 'owned' },
        ] }],
        scripts: [{ id: 's', timing: 'start', code: 'stats["s-top"].value = 1;' }],
      })],
    }, {}],
  ])('follows %s', async (_, brings, expected) => {
    const kept = { ...mine, ...brings };
    const world = await keep(worldWith({}), richWorld(kept), protect('keep'));

    expect(idsIn(world)).toEqual(expected);
    const { link: _record, ...content } = world.entities[0];
    const { link: _mine, ...before } = kept;
    expect(content).toEqual(before);
  });

  it('follows a kept dictionary’s own placeholders', async () => {
    const book = { ...theBook, placeholders: [placeholder('own', { values: [{ id: 'v', text: chip('said') }] })] };
    const world = await keep(worldWith({}), { ...richWorld(), dictionaries: [book] }, protect('keep', 'd-mine'));

    expect(idsIn(world)).toEqual({ placeholders: ['said'] });
  });

  it('brings the Blueprint stat a linked trait names for the entity that does not own it', async () => {
    const link = { traitLinks: [linkTo('t-top', 'trait')] };
    const world = await keep(
      worldWith({}), richWorld({ ...mine, ...link, stats: [stat('s-top')] }, { ...mine, id: 'e-other', ...link }),
      [...protect('keep'), ...protect('keep', 'e-other')],
    );

    expect(world.stats.map((each) => each.id)).toEqual(['s-top']);
  });

  it('brings a Blueprint two kept entities use once', async () => {
    const other: Entity = { ...mine, id: 'e-other', traitLinks: [linkTo('t-top', 'trait')] };
    const world = await keep(
      worldWith({}), richWorld({ ...mine, traitLinks: [linkTo('t-top', 'trait')] }, other), [...protect('keep'), ...protect('keep', 'e-other')],
    );

    expect(world.entities.map((entity) => entity.id)).toEqual(['e-mine', 'e-other']);
    expect(world.traits.map((each) => each.id)).toEqual(['t-top']);
    expect(world.stats.map((each) => each.id)).toEqual(['s-top']);
  });

  it('gives the same world when the same update runs again on its result', async () => {
    const previous: ArrivalWorld = {
      ...richWorld({
        ...mine, aiDescription: `${chip('garb')} ${chip('said')}`, traitLinks: [linkTo('t-top', 'trait'), linkTo('g-outer', 'group')],
        statLinks: [linkTo('sg-inner', 'group')], images: [{ mediaId: 'm-face' }], vrmPick: { kind: 'world', id: 'v' },
      }),
      ...holding({ mediaList: { 'm-face': image('m-face', 'face') }, vrmStore: { v: avatar('Warden', 'mine') } }),
    };
    const incoming = worldWith({
      traitGroups: [{ id: 'bp-t', name: 'Taken', parentId: null }],
      ...holding({ mediaList: { 'm-author': image('m-author', 'face') }, vrmStore: { v: avatar('Warden', 'theirs') } }),
    });
    const first = await keep(incoming, previous, protect('keep'));

    expect(await keep(incoming, first, protect('keep'))).toEqual(first);
  });
});

describe('where a kept part goes', () => {
  const blueprints = { id: 'new-root', name: 'Blueprints', parentId: null, system: 'blueprints' as const };
  const linksTop: Entity = { ...mine, traitLinks: [linkTo('t-top', 'trait')], statLinks: [linkTo('s-top', 'stat')], aiDescription: chip('garb') };

  it('leaves the author’s part with the same id in its place, and brings nothing that only the old one used', async () => {
    const traits = [trait('t-top', { name: 'Author’s', groupId: 'g-new' }), trait('t-last', { groupId: 'g-new' })];
    const incoming = worldWith({ traits, traitGroups: [{ ...blueprints }, { id: 'g-new', name: 'New', parentId: 'new-root' }] });
    const world = await keep(incoming, richWorld({ ...mine, traitLinks: [linkTo('t-top', 'trait')] }), protect('keep'));

    expect(world.traits).toBe(incoming.traits);
    expect(idsIn(world)).toEqual({ traits: ['t-top', 't-last'], traitGroups: ['new-root', 'g-new'] });
  });

  it('leaves the author’s group with the same id as it is, and brings nothing from inside the old one', async () => {
    const incoming = worldWith({ traitGroups: [{ ...blueprints }, { id: 'g-outer', name: 'Outer', parentId: 'new-root' }] });
    const world = await keep(incoming, richWorld({ ...mine, traitLinks: [linkTo('g-outer', 'group')] }), protect('keep'));

    expect(world).toEqual({ ...incoming, entities: world.entities });
  });

  it('counts a part that an entity of the new version owns as there', async () => {
    const owner: Entity = { id: 'e-owner', name: 'Owner', traits: [trait('t-top')], placeholders: [placeholder('garb')] };
    const world = await keep(worldWith({ entities: [theirs, owner] }), richWorld({ ...linksTop, statLinks: undefined }), protect('keep'));

    expect(idsIn(world)).toEqual({});
  });

  // Remove Blueprints leaves each linked stat on its entity under the Blueprint's id, and a Link reads world stats only.
  it('brings a linked stat back when another entity of the new version owns a stat with its id', async () => {
    const owner: Entity = { id: 'e-owner', name: 'Owner', stats: [stat('s-top')] };
    const world = await keep(
      worldWith({ entities: [theirs, owner] }), richWorld({ ...mine, statLinks: [linkTo('s-top', 'stat')] }), protect('keep'),
    );

    expect(idsIn(world)).toEqual({ stats: ['s-top'], statGroups: ['bp-s'] });
    expect(world.entities[1]).toBe(owner);
  });

  it('leaves the author’s stat and Blueprint placeholder with the same id as they are', async () => {
    const incoming = worldWith({
      stats: [stat('s-top', { name: 'Author’s', groupId: 'new-root' })], statGroups: [blueprints],
      placeholders: [placeholder('garb', { name: 'Author’s', groupId: 'new-root' })], placeholderGroups: [blueprints],
    });
    const world = await keep(incoming, richWorld({ ...linksTop, traitLinks: undefined }), protect('keep'));

    expect(world).toEqual({ ...incoming, entities: world.entities });
  });

  it('shows after the author’s parts in the same folder, in the order it had', async () => {
    const previous = richWorld({
      ...mine, traitLinks: [linkTo('t-unused', 'trait'), linkTo('t-outer', 'trait'), linkTo('g-inner', 'group')],
      statLinks: [linkTo('s-top', 'stat')],
    });
    const order: Record<string, number> = { 't-unused': 1, 't-outer': 2, 'g-inner': 3, 't-inner': 0, 's-top': 0 };
    const ordered = <T extends { id: string }>(list: T[] = []) => list.map((each) => (each.id in order ? { ...each, order: order[each.id] } : each));
    const incoming = worldWith({
      traitGroups: [blueprints, { id: 'g-new', name: 'New', parentId: 'new-root', order: 4 }],
      traits: [trait('new', { groupId: 'new-root', order: 9 })],
      statGroups: [blueprints], stats: [stat('new', { groupId: 'new-root' })],
    });
    const arranged = {
      ...previous, traits: ordered(previous.traits), traitGroups: ordered(previous.traitGroups), stats: ordered(previous.stats),
    };
    const world = await keep(incoming, arranged, protect('keep'));
    const shown = (nodes: ReturnType<typeof buildTree>): unknown[] =>
      nodes.map((node) => (node.kind === 'group' ? [node.id, ...shown(node.children)] : node.id));

    expect(shown(buildTree(world.traitGroups ?? [], world.traits))).toEqual([['new-root', ['g-new'], 'new', 't-unused', 't-outer', ['g-inner', 't-inner']]]);
    expect(shown(buildTree(world.statGroups ?? [], world.stats))).toEqual([['new-root', 'new', 's-top']]);
    expect(await keep(incoming, world, protect('keep'))).toEqual(world);
  });

  it('uses the Blueprints folders the new version has', async () => {
    const world = await keep(
      worldWith({ traitGroups: [{ ...blueprints }], statGroups: [{ ...blueprints }], placeholderGroups: [{ ...blueprints }] }),
      richWorld(linksTop), protect('keep'),
    );

    expect([world.traitGroups, world.statGroups, world.placeholderGroups]).toEqual([[blueprints], [blueprints], [blueprints]]);
    expect(world.traits.map((each) => each.groupId)).toEqual(['new-root']);
    expect(world.stats.map((each) => each.groupId)).toEqual(['new-root']);
    const folders = Object.fromEntries((world.placeholders ?? []).map((each) => [each.id, each.groupId]));
    expect(folders).toEqual({ garb: 'new-root', cloth: 'new-root', said: undefined, pinned: undefined, 'pin-said': undefined, 'value-pinned': undefined });
  });

  it('puts a trait at the top of Blueprints when its old folder is there without it, so no other entity gains it', async () => {
    const authors: Entity = { id: 'e-author', name: 'Author’s', traitLinks: [linkTo('g-outer', 'group')] };
    const world = await keep(
      worldWith({ entities: [theirs, authors], traitGroups: [{ ...blueprints }, { id: 'g-outer', name: 'Outer', parentId: 'new-root' }] }),
      richWorld({ ...mine, traitLinks: [linkTo('t-outer', 'trait')] }), protect('keep'),
    );

    expect(world.traits).toEqual([trait('t-outer', { groupId: 'new-root', order: 2 })]);
    expect(world.entities[1]).toBe(authors);
  });

  it('puts a linked inner group at the top of Blueprints when its parent is not linked', async () => {
    const world = await keep(worldWith({}), richWorld({ ...mine, traitLinks: [linkTo('g-inner', 'group')] }), protect('keep'));

    expect(world.traitGroups?.map((group) => [group.id, group.parentId])).toEqual([['bp-t', null], ['g-inner', 'bp-t']]);
    expect(world.traits.map((each) => [each.id, each.groupId])).toEqual([['t-inner', 'g-inner']]);
  });

  it('keeps a linked trait a Blueprint when its old folder left Blueprints, and the Link survives a load', async () => {
    const kept: Entity = { ...mine, traitLinks: [linkTo('t-outer', 'trait')] };
    const world = await keep(worldWith({ traitGroups: [{ id: 'g-outer', name: 'Outer', parentId: null }] }), richWorld(kept), protect('keep'));
    const loaded = migrateWorld(world);

    expect(loaded.entities[0].traitLinks).toEqual(kept.traitLinks);
    expect(offeredWorldTraits(loaded.traits, loaded.traitGroups ?? []).traits).toEqual([]);
  });

  it('gives the added Blueprints folder a fresh id when an ordinary folder has its id', async () => {
    const taken: TraitGroup = { id: 'bp-t', name: 'Taken', parentId: null };
    const world = await keep(worldWith({ traitGroups: [taken] }), richWorld({ ...mine, traitLinks: [linkTo('t-unused', 'trait')] }), protect('keep'));
    const [first, root] = world.traitGroups!;

    expect(first).toBe(taken);
    expect(root).toMatchObject({ name: 'Blueprints', system: 'blueprints', parentId: null });
    expect(root.id).not.toBe('bp-t');
    expect(world.traits[0].groupId).toBe(root.id);
  });

  it.each<[string, PlaceholderGroup[], string | undefined]>([
    ['keeps its folder when the new version has it', [{ id: 'pg-out', name: 'Weather', parentId: null }], 'pg-out'],
    ['leaves a folder the new version lacks', [], undefined],
    ['leaves a folder that is now inside Blueprints', [{ ...blueprints }, { id: 'pg-out', name: 'Weather', parentId: 'new-root' }], undefined],
  ])('a shared placeholder %s', async (_, placeholderGroups, folder) => {
    const previous = { ...richWorld({ ...mine, aiDescription: chip('fog') }), placeholders: [placeholder('fog', { groupId: 'pg-out' })] };
    const world = await keep(worldWith({ placeholderGroups }), previous, protect('keep'));

    expect(world.placeholders).toEqual([placeholder('fog', folder ? { groupId: folder } : {})]);
    expect(world.placeholderGroups).toBe(placeholderGroups);
  });

  it('goes to the end of its list, under its own name even when the new version has another with it', async () => {
    const world = await keep(
      worldWith({
        traits: [trait('new', { name: 't-top' })], stats: [stat('new')], statGroups: [{ id: 'sg', name: 'S', parentId: null }],
        placeholders: [placeholder('new')],
      }),
      richWorld(linksTop), protect('keep'),
    );

    expect(world.traits.map((each) => [each.id, each.name])).toEqual([['new', 't-top'], ['t-top', 't-top']]);
    expect(world.stats.map((each) => each.id)).toEqual(['new', 's-top']);
    expect(world.statGroups?.map((each) => each.id)).toEqual(['sg', 'bp-s']);
    expect(world.placeholders?.map((each) => each.id)[0]).toBe('new');
  });

  it('returns the world itself when no copy is kept, and every unchanged part as it was', async () => {
    const incoming = worldWith({});
    expect(await keep(incoming, richWorld(mine), [])).toBe(incoming);
    expect(await keep(incoming, richWorld(mine), protect('keep', 'e-gone'))).toBe(incoming);

    const world = await keep(incoming, richWorld(mine), protect('keep'));
    expect(Object.keys(world).filter((key) => world[key as keyof World] !== incoming[key as keyof World])).toEqual(['entities']);
  });
});

describe('a kept copy in the new world', () => {
  const copy = (id: string, text: string, record: Entity['link'] = link): Entity => ({ id, name: 'Marsh Warden', aiDescription: text, link: record });
  const authors = (id: string) => copy(id, 'Author', { sourceId: 'src-a' });
  const texts = (world: World) => world.entities.map((item) => [item.id, item.aiDescription]);

  /** What a dropped requirement protects: the author may have embedded their copy with no record. */
  const protectDropped = (): ProtectedCopy[] => [{ itemId: 'e-mine', sourceId: 'src-a', action: 'unlink', embedded: true }];

  it('keeps the player content over the author version and records the revision they declined', async () => {
    const next = await keep(
      worldWith({ entities: [theirs] }), { entities: [mine] },
      protect('keep', 'e-mine', { sourceId: 'src-a', libraryId: 'lib-a', name: 'Marsh Warden', revision: 'R2' }),
    );

    expect(next.entities).toHaveLength(1);
    expect(next.entities[0].aiDescription).toBe('My own warden.');
    expect(next.entities[0].link).toMatchObject({
      libraryId: 'lib-a', reviewedRevision: 'R2', localReplacement: true,
    });
  });

  it('unlinks a protected copy and keeps its content', async () => {
    const next = await keep(worldWith({ entities: [theirs] }), { entities: [mine] }, protect('unlink'));

    expect(next.entities[0].aiDescription).toBe('My own warden.');
    expect(next.entities[0].link).toBeUndefined();
  });

  it('keeps a dropped requirement the author removed from the world outright', async () => {
    const next = await keep(worldWith({ entities: [] }), { entities: [mine] }, protect('unlink'));

    expect(next.entities).toHaveLength(1);
    expect(next.entities[0].aiDescription).toBe('My own warden.');
    expect(next.entities[0].link).toBeUndefined();
  });

  it('stands in for the copy a dropped requirement leaves embedded, rather than adding a second one', async () => {
    // Publishing an unchecked source embeds its content with the link record stripped, so the incoming
    // copy names no listing at all. Matching it by name is what keeps the world from holding two wardens.
    const { link: _embedded, ...embedded } = theirs;
    const next = await keep(
      worldWith({ entities: [embedded as Entity] }), { entities: [mine] }, protectDropped(),
    );

    expect(next.entities).toHaveLength(1);
    expect(next.entities[0].aiDescription).toBe('My own warden.');
  });

  it('never takes the slot of an unrelated namesake when the source is still required', async () => {
    // A still-required source always publishes a copy naming it, so a copy naming nothing is somebody
    // else's. Matching this one by name would silently replace content the update was never about.
    const namesake = {
      id: 'e-namesake', name: 'Marsh Warden', aiDescription: 'An unrelated warden the author wrote.',
    } as Entity;
    // `keep` with no `embedded`: the row is a changed requirement, not a dropped one.
    const next = await keep(
      worldWith({ entities: [namesake] }), { entities: [mine] }, [{ itemId: 'e-mine', sourceId: 'src-a', action: 'keep' }],
    );

    expect(next.entities).toHaveLength(2);
    expect(next.entities[0].aiDescription).toBe('An unrelated warden the author wrote.');
  });

  it('never takes the slot of a copy that follows a different listing', async () => {
    const other = {
      id: 'e-other', name: 'Marsh Warden', link: { libraryId: 'lib-z', sourceId: 'src-z', sourceRevision: 'R1' },
      aiDescription: 'A different warden, from a different source.',
    } as Entity;
    const next = await keep(worldWith({ entities: [other] }), { entities: [mine] }, protectDropped());

    expect(next.entities).toHaveLength(2);
    expect(next.entities[0].aiDescription).toBe('A different warden, from a different source.');
  });

  it('carries over a shared placeholder the kept copy reaches and the new world lacks', async () => {
    const shared = placeholder('ph-1', { name: 'Fen Dialect' });
    const chipped = { ...mine, aiDescription: 'Speaks {{ph:ph-1:world:pl-1}}.' } as Entity;
    const next = await keep(
      worldWith({ entities: [theirs], placeholders: [placeholder('ph-2', { name: 'Weather' })] }),
      { entities: [chipped], placeholders: [shared, placeholder('ph-9', { name: 'Unused' })] },
      protect('keep'),
    );

    expect(next.placeholders?.map((p) => p.id)).toEqual(['ph-2', 'ph-1']);
  });

  it('leaves a shared placeholder the new world already has alone', async () => {
    const shared = placeholder('ph-1', { name: 'Fen Dialect' });
    const chipped = { ...mine, aiDescription: 'Speaks {{ph:ph-1:world:pl-1}}.' } as Entity;
    const next = await keep(
      worldWith({ entities: [theirs], placeholders: [shared] }),
      { entities: [chipped], placeholders: [shared] },
      protect('keep'),
    );

    expect(next.placeholders).toHaveLength(1);
  });

  it('drops a folder and a location the new world no longer has', async () => {
    const placed = { ...mine, groupId: 'g-old', locations: ['loc-old', 'loc-kept'] } as Entity;
    const next = await keep(
      worldWith({
        entities: [theirs],
        entityGroups: [{ id: 'g-new', name: 'Wardens', parentId: null }],
        locations: [{ id: 'loc-kept', name: 'The Landing' }] as World['locations'],
      }),
      { entities: [placed] },
      protect('keep'),
    );

    expect(next.entities[0].groupId).toBeUndefined();
    expect(next.entities[0].locations).toEqual(['loc-kept']);
  });

  describe('the media a kept copy shows', () => {
    it.each(['keep', 'unlink'] as const)('brings its images, sound and Avatar into a new world that lacks them, on %s', async (action) => {
      const kept: Entity = {
        ...mine, images: [{ mediaId: 'm-face' }], sound: { mediaId: 'm-hum' }, vrmPick: { kind: 'world', id: 'v-mine' },
      };
      const hum: MediaFileEntry = { id: 'm-hum', name: 'hum', kind: 'sound', data: 'data:audio/ogg;base64,hum' };
      const previous = {
        entities: [kept],
        ...holding({ mediaList: { 'm-face': image('m-face', 'face'), 'm-hum': hum, 'm-other': image('m-other', 'other') }, vrmStore: { 'v-mine': avatar('Mine', 'mine') } }),
      };
      const author = image('m-author', 'portrait');

      const next = await keep(worldWith({ entities: [theirs], ...holding({ mediaList: { 'm-author': author } }) }), previous, protect(action));

      expect(next.entities[0]).toMatchObject({ images: kept.images, sound: kept.sound, vrmPick: kept.vrmPick });
      expect(next.worldOverview.mediaList).toEqual({ 'm-author': author, 'm-face': image('m-face', 'face'), 'm-hum': hum });
      expect(next.worldOverview.vrmStore).toEqual({ 'v-mine': avatar('Mine', 'mine') });
    });

    it('brings a Layered Image with every Variant it draws', async () => {
      const rig = { id: 'm-rig', name: 'rig', kind: 'layered' as const, layers: [{ id: 'l1', name: 'Coat', variants: [{ mediaId: 'm-red' }, { mediaId: 'm-blue' }] }] };
      const mediaList = { 'm-rig': rig, 'm-red': image('m-red', 'red'), 'm-blue': image('m-blue', 'blue') };

      const next = await keep(
        worldWith({ entities: [theirs] }), { entities: [{ ...mine, images: [{ mediaId: 'm-rig' }] }], ...holding({ mediaList }) }, protect('keep'),
      );

      expect(next.worldOverview.mediaList).toEqual(mediaList);
    });

    it('renames a carried image whose name the new world gives to another, and leaves an entry both hold alone', async () => {
      const next = await keep(
        worldWith({ entities: [theirs], ...holding({ mediaList: { 'm-author': image('m-author', 'Face'), 'm-both': image('m-both', 'coat', 'data:image/png;base64,full') } }) }),
        {
          entities: [{ ...mine, images: [{ mediaId: 'm-face' }, { mediaId: 'm-both' }] }],
          ...holding({ mediaList: { 'm-face': image('m-face', 'face'), 'm-both': image('m-both', 'coat', 'data:image/webp;base64,small') } }),
        },
        protect('keep'),
      );

      expect(next.worldOverview.mediaList).toEqual({
        'm-author': image('m-author', 'Face'), 'm-both': image('m-both', 'coat', 'data:image/png;base64,full'),
        'm-face': { ...image('m-face', 'face'), name: 'face (2)' },
      });
    });

    it('keeps the player’s Avatar beside the author’s when both sit under one id', async () => {
      const previous = { entities: [{ ...mine, vrmPick: { kind: 'world' as const, id: 'v' } }], ...holding({ vrmStore: { v: avatar('Warden', 'mine') } }) };

      const next = await keep(
        worldWith({ entities: [theirs], ...holding({ vrmStore: { v: avatar('Warden', 'theirs') } }) }), previous, protect('keep'),
      );

      const pick = next.entities[0].vrmPick as { kind: 'world'; id: string };
      expect(pick.id).not.toBe('v');
      expect(next.worldOverview.vrmStore?.[pick.id].file.data).toBe('mine');
      expect(next.worldOverview.vrmStore?.v.file.data).toBe('theirs');
    });

    it('changes no store when the new world already holds what the kept copy shows', async () => {
      const both = holding({ mediaList: { 'm-face': image('m-face', 'face') }, vrmStore: { v: avatar('Warden', 'same') } });
      const incoming = worldWith({ entities: [theirs], ...both });

      const next = await keep(
        incoming, { entities: [{ ...mine, images: [{ mediaId: 'm-face' }], vrmPick: { kind: 'world', id: 'v' } }], ...both }, protect('keep'),
      );

      expect(next.worldOverview).toBe(incoming.worldOverview);
    });
  });

  it('protects a book the same way, in the dictionary list', async () => {
    const book = {
      id: 'd-mine', name: 'Marsh Lore', description: 'My notes.',
      entries: [{ id: 'x', name: 'Reeds', key: ['reeds'], value: 'Mine.' }],
      link: { libraryId: 'lib-b', sourceId: 'src-b', sourceRevision: 'R1' },
    } as Dictionary;
    const authored = { ...book, id: 'd-theirs', description: 'Their notes.' } as Dictionary;

    const next = await keep(
      worldWith({ dictionaries: [authored] }), { dictionaries: [book] },
      [{ itemId: 'd-mine', sourceId: 'src-b', action: 'keep' }],
    );

    expect(next.dictionaries[0].description).toBe('My notes.');
  });

  it.each([['a', 'b'], ['b', 'a']])('places by id before listing, with %s listed first', async (one, two) => {
    const previous = { entities: [copy(one, `text-${one}`), copy(two, `text-${two}`)] };
    const both: ProtectedCopy[] = [one, two].map((itemId) => ({ itemId, sourceId: 'src-a', action: 'keep' }));

    const next = await keep(worldWith({ entities: [authors('b')] }), previous, both);

    expect(texts(next).sort()).toEqual([['a', 'text-a'], ['b', 'text-b']]);
  });

  it('leaves the author version with the copy the player updated, and adds the kept one', async () => {
    const previous = { entities: [copy('a', 'First'), copy('b', 'Second')] };

    const next = await keep(
      worldWith({ entities: [authors('b')] }), previous, [{ itemId: 'a', sourceId: 'src-a', action: 'keep' }],
    );

    expect(texts(next)).toEqual([['b', 'Author'], ['a', 'First']]);
  });

  it('takes the item with its id, whatever its name and link', async () => {
    const renamed = { id: 'e-mine', name: 'Fen Keeper', aiDescription: 'Author' } as Entity;

    const next = await keep(
      worldWith({ entities: [renamed] }), { entities: [copy('e-mine', 'Mine')] },
      [{ itemId: 'e-mine', sourceId: 'src-a', action: 'keep' }],
    );

    expect(texts(next)).toEqual([['e-mine', 'Mine']]);
  });

  it('never takes by name an item that is another item in the previous world', async () => {
    const namesake = { id: 'e-own', name: 'Marsh Warden', aiDescription: 'Independent' } as Entity;

    const next = await keep(
      worldWith({ entities: [namesake] }), { entities: [copy('e-mine', 'Mine'), namesake] },
      [{ itemId: 'e-mine', sourceId: 'src-a', action: 'unlink', embedded: true }],
    );

    expect(texts(next)).toEqual([['e-own', 'Independent'], ['e-mine', 'Mine']]);
  });
});

const term = (of: 'user' | 'target', statId: string): StatTerm => ({ id: `t-${of}-${statId}`, of, statId, part: 'value', multiplier: 1 });
const scaled = (base: ReturnType<typeof changes>, [of, statId]: ['user' | 'target', string]) =>
  ({ ...base, scale: { direction: 'raise' as const, terms: [term(of, statId)] } });

/** A previous world whose Skills, Effects and Bodies use one another, and parts nothing uses. */
const fightWorld = (...entities: Entity[]): ArrivalWorld => ({
  entities,
  statGroups: [{ id: 'bp-s', name: 'Blueprints', parentId: null, system: 'blueprints' }],
  stats: ['s-cost', 's-user', 's-other', 's-fx', 's-unused'].map((id) => stat(id, { groupId: 'bp-s' })),
  traitGroups: [{ id: 'bp-t', name: 'Blueprints', parentId: null, system: 'blueprints' }],
  traits: [
    trait('t-skilled', { groupId: 'bp-t', modifiers: [grants('k-loop'), applies('f-body'), setsBody('b-trait')] }),
  ],
  skillGroups: [{ id: 'kg', name: 'Arts', parentId: null }],
  skills: [
    skill('k-loop', [applies('f-loop')]),
    skill('k-cost', [], { cost: { statId: 's-cost', amount: 1 } }),
    skill('k-user', [changes('s-user', 'user')]),
    skill('k-self', [changes('s-user')], { target: 'self' }),
    skill('k-other', [changes('s-other')]),
    skill('k-fx', [applies('f-stat')]),
    skill('k-cure', [{ id: 'r', kind: 'removeEffects', pick: { kind: 'effect', effectId: 'f-unused' } }]),
    skill('k-unused'),
    skill('k-user-term', [scaled(changes('s-other'), ['user', 's-user'])]),
    skill('k-target-term', [scaled(changes('s-cost', 'user'), ['target', 's-user'])]),
    skill('k-self-term', [scaled(changes('s-cost'), ['target', 's-user'])], { target: 'self' }),
    skill('k-power-term', [{ ...applies('f-loop'), scale: { terms: [term('user', 's-user'), term('target', 's-other')] } }]),
    skill('k-gone-term', [scaled(changes('s-cost', 'user'), ['target', 's-gone'])]),
  ],
  effects: [
    effect('f-loop', [grants('k-loop')]),
    effect('f-body', [setsBody('b-effect'), { id: 'r', kind: 'trait', traitId: 't-skilled' }]),
    effect('f-stat', [row('s-fx')]),
    effect('f-unused'),
  ],
  bodies: [bodyOf('b-default', ['head']), bodyOf('b-picked', ['tail']), bodyOf('b-trait', ['head']), bodyOf('b-effect', ['wing']), bodyOf('b-unused', ['hoof'])],
  slots: ['head', 'tail', 'wing', 'hoof'].map(slot),
});

const newBody = () => worldWith({ bodies: [bodyOf('new-def')], slots: [] });
const own = (modifiers: TraitRow[]): Partial<Entity> => ({ traits: [trait('own', { modifiers })] });

describe('the walk to Skills, Effects and Bodies', () => {
  const stats = (...ids: string[]) => ({ stats: ids, statGroups: ['bp-s'] });

  it.each<[string, Partial<Entity>, ReturnType<typeof idsIn>]>([
    ['its Skill list, through a loop of grant and apply', { skills: ['k-loop'] }, { skills: ['k-loop'], effects: ['f-loop'] }],
    ['the Blueprint stat a Skill costs', { skills: ['k-cost'] }, { skills: ['k-cost'], ...stats('s-cost') }],
    ['the Blueprint stat a row on others changes', { skills: ['k-other'] }, { skills: ['k-other'], ...stats('s-other') }],
    ['the Blueprint stat an Effect changes', { skills: ['k-fx'] }, { skills: ['k-fx'], effects: ['f-stat'], ...stats('s-fx') }],
    ['no owned stat that a Skill costs', { skills: ['k-cost'], stats: [stat('s-cost')] }, { skills: ['k-cost'] }],
    ['no owned stat that a row on the user changes', { skills: ['k-user'], stats: [stat('s-user')] }, { skills: ['k-user'] }],
    ['no owned stat that a Self row changes', { skills: ['k-self'], stats: [stat('s-user')] }, { skills: ['k-self'] }],
    ['an owned stat that a row on others changes', { skills: ['k-other'], stats: [stat('s-other')] },
      { skills: ['k-other'], ...stats('s-other') }],
    ['an owned stat that an Effect changes', { skills: ['k-fx'], stats: [stat('s-fx')] },
      { skills: ['k-fx'], effects: ['f-stat'], ...stats('s-fx') }],
    ['nothing for a Remove Effects row', { skills: ['k-cure'] }, { skills: ['k-cure'] }],
    ['the Blueprint stats a user term and its row read', { skills: ['k-user-term'] }, { skills: ['k-user-term'], ...stats('s-user', 's-other') }],
    ['no owned stat that a user term on a row on others reads', { skills: ['k-user-term'], stats: [stat('s-user')] },
      { skills: ['k-user-term'], ...stats('s-other') }],
    ['an owned stat that a target term on a row on the user reads', { skills: ['k-target-term'], stats: [stat('s-user'), stat('s-cost')] },
      { skills: ['k-target-term'], ...stats('s-user') }],
    ['no owned stat that a target term of a Self Skill reads', { skills: ['k-self-term'], stats: [stat('s-user'), stat('s-cost')] },
      { skills: ['k-self-term'] }],
    ['only the target term’s owned stat of an Apply Effect row', { skills: ['k-power-term'], stats: [stat('s-user'), stat('s-other')] },
      { skills: ['k-loop', 'k-power-term'], effects: ['f-loop'], ...stats('s-other') }],
    ['nothing for a term whose stat is gone', { skills: ['k-gone-term'], stats: [stat('s-cost')] }, { skills: ['k-gone-term'] }],
    ['the rows of its own trait', own([grants('k-cost'), applies('f-loop'), setsBody('b-trait')]), {
      skills: ['k-loop', 'k-cost'], effects: ['f-loop'], bodies: ['new-def', 'b-trait'], slots: ['head'], ...stats('s-cost'),
    }],
    ['the rows of a Link’s Overrides', {
      traitLinks: [{ ...linkTo('gone', 'trait'), overrides: { gone: { modifiers: override([applies('f-stat')], []) } } }],
    }, { effects: ['f-stat'], ...stats('s-fx') }],
    ['the rows of a carried Blueprint trait', { traitLinks: [linkTo('t-skilled', 'trait')] }, {
      traits: ['t-skilled'], traitGroups: ['bp-t'], skills: ['k-loop'], effects: ['f-loop', 'f-body'],
      bodies: ['new-def', 'b-trait', 'b-effect'], slots: ['head', 'wing'],
    }],
    ['the Body it picks, with its slots', { body: { kind: 'body', id: 'b-picked' } }, { bodies: ['new-def', 'b-picked'], slots: ['tail'] }],
    ['no Body for no pick', {}, { bodies: ['new-def'] }],
    ['no Body for a None pick', { body: { kind: 'none' } }, { bodies: ['new-def'] }],
  ])('follows %s', async (_, brings, expected) => {
    const kept = { ...mine, ...brings };
    const world = await keep(newBody(), fightWorld(kept), protect('keep'));

    expect(idsIn(world)).toEqual({ bodies: ['new-def'], ...expected });
    const { link: _record, ...content } = world.entities[0];
    const { link: _mine, ...before } = kept;
    expect(content).toEqual(before);
  });

  it('gives a new version with no Bodies none, and no slot', async () => {
    const kept = { ...mine, body: { kind: 'body' as const, id: 'b-picked' }, ...own([setsBody('b-trait')]) };
    const incoming = worldWith({});
    const world = await keep(incoming, fightWorld(kept), protect('keep'));

    expect(idsIn(world)).toEqual({});
    expect(world.entities[0].body).toEqual({ kind: 'body', id: 'b-picked' });
  });

  it('leaves the author’s Skill, Effect, Body and slot with the same id as they are', async () => {
    const incoming = worldWith({
      skills: [skill('k-loop', [], { name: 'Author’s' })], effects: [effect('f-stat', [], { name: 'Author’s' })],
      bodies: [bodyOf('new-def'), bodyOf('b-picked')], slots: [slot('tail')],
    });
    const kept: Entity = { ...mine, skills: ['k-loop'], body: { kind: 'body', id: 'b-picked' }, ...own([applies('f-stat')]) };
    const world = await keep(incoming, fightWorld(kept), protect('keep'));

    expect(world).toEqual({ ...incoming, entities: world.entities });
  });

  it('keeps the folder of a Skill and an Effect only when the new version has it, after the author’s parts', async () => {
    const previous: ArrivalWorld = {
      ...fightWorld({ ...mine, skills: ['k-cost', 'k-other'], ...own([applies('f-stat')]) }),
      effectGroups: [{ id: 'eg', name: 'Ails', parentId: null }],
    };
    previous.skills = previous.skills!.map((each) => ({ ...each, groupId: 'kg', order: 0 }));
    previous.effects = previous.effects!.map((each) => ({ ...each, groupId: 'eg' }));
    const incoming = worldWith({ skillGroups: [{ id: 'kg', name: 'Arts', parentId: null }], skills: [skill('new', [], { groupId: 'kg', order: 3 })] });
    const world = await keep(incoming, previous, protect('keep'));

    expect(world.skills?.map((each) => [each.id, each.groupId, each.order])).toEqual([
      ['new', 'kg', 3], ['k-cost', 'kg', 4], ['k-other', 'kg', 5],
    ]);
    expect(world.effects?.map((each) => [each.id, each.groupId])).toEqual([['f-stat', null]]);
    expect(world.skillGroups).toBe(incoming.skillGroups);
  });

  it('gives the same world when the same update runs again on its result', async () => {
    const kept: Entity = { ...mine, skills: ['k-loop', 'k-cost'], body: { kind: 'body', id: 'b-picked' } };
    const first = await keep(newBody(), fightWorld(kept), protect('keep'));

    expect(await keep(newBody(), first, protect('keep'))).toEqual(first);
  });
});
