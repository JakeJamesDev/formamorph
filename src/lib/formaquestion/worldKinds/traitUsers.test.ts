// What uses a trait, held to the world's types: a new place that can name a trait fails typecheck here until it has a case.
import { describe, expect, it } from 'vitest';
import type { TraitRequirementRow, World } from '@/types';
import { pageContextOf } from './pageContext';
import { isSkip, skip, type Skip } from './skips';
import { traitUsers } from './traitUsers';
import type { WorldIndexInput } from './worldLists';

type Join<Path extends string, Key extends string> = string extends Key ? `${Path}.*` : Path extends '' ? Key : `${Path}.${Key}`;
/** Each path under `T` that holds Requirement Rows, or names a trait by id: a row or a link. */
type Walk<T, Path extends string, Depth extends unknown[]> =
  Depth['length'] extends 10 ? `too deep: ${Path}` :
  T extends readonly (infer Element)[] ? Walk<Element, Path, Depth> :
  T extends object ? { [Key in keyof T & string]-?: Place<NonNullable<T[Key]>, Key, Join<Path, Key>, Depth> }[keyof T & string] : never;
type Place<Value, Key extends string, Path extends string, Depth extends unknown[]> =
  Key extends 'traitId' | 'traitIds' | 'originalId' ? Path :
  [Value] extends [readonly TraitRequirementRow[]] ? Path : Walk<Value, Path, [...Depth, 0]>;

type TraitPlace = Walk<World, '', []>;

const OATH: TraitRequirementRow[] = [{ all: [{ kind: 'trait', id: 'oath' }] }];
const GIVES = { id: 'm1', kind: 'trait' as const, traitId: 'oath', when: 'used' as const };
const ruled = [{ mediaId: 'pic', requires: OATH }];
const blankStat = { name: 'Grit', type: 'number' as const, description: '', min: 0, max: 10, regen: 0, descriptors: [] };

const world = (patch: object): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [], locations: [], entities: [], traits: [], dictionaries: [], items: [], ...patch,
}) as WorldIndexInput;

/** A trait link's override on the Blueprint trait `guard`. */
const linkOverride = (fields: object) => ({
  traits: [{ id: 'guard', name: 'Guard', modifiers: [] }],
  entities: [{ id: 'mara', name: 'Mara', traitLinks: [{ id: 'l1', originalId: 'guard', kind: 'trait', originalName: 'Guard', overrides: { guard: fields } }] }],
});

interface Case {
  patch: object;
  lines: string[];
}

const PLACES: Record<TraitPlace, Case | Skip> = {
  'traits.requires': { patch: { traits: [{ id: 't', name: 'Vow', modifiers: [], requires: OATH }] }, lines: ['Trait Vow (Requires)'] },
  'traits.modifiers.traitId': { patch: { traits: [{ id: 't', name: 'Vow', modifiers: [GIVES] }] }, lines: ['Trait Vow (gives it)'] },
  'entities.traits.requires': {
    patch: { entities: [{ id: 'mara', name: 'Mara', traits: [{ id: 't', name: 'Shy', modifiers: [], requires: OATH }] }] },
    lines: ['Trait Shy of Mara (Requires)'],
  },
  'entities.traits.modifiers.traitId': {
    patch: { entities: [{ id: 'mara', name: 'Mara', traits: [{ id: 't', name: 'Shy', modifiers: [GIVES] }] }] },
    lines: ['Trait Shy of Mara (gives it)'],
  },
  'entities.traitLinks.overrides.*.requires.value': {
    patch: linkOverride({ requires: { value: OATH, blueprint: [] } }), lines: ['Trait Guard, linked on Mara (Requires)'],
  },
  'entities.traitLinks.overrides.*.modifiers.value.traitId': {
    patch: linkOverride({ modifiers: { value: [GIVES], blueprint: [] } }), lines: ['Trait Guard, linked on Mara (gives it)'],
  },
  'entities.traitLinks.overrides.*.requires.blueprint': skip('The Blueprint\'s value when the override was made'),
  'entities.traitLinks.overrides.*.modifiers.blueprint.traitId': skip('The Blueprint\'s value when the override was made'),
  'entities.traitLinks.originalId': {
    patch: {
      traits: [{ id: 'oath', name: 'Oath', modifiers: [] }],
      entities: [{ id: 'mara', name: 'Mara', traitLinks: [{ id: 'l1', originalId: 'oath', kind: 'trait', originalName: 'Oath' }] }],
    },
    lines: ['Entity Mara (links it)'],
  },
  'entities.statLinks.originalId': skip('A link to a stat'),
  'entities.enabledWhen': { patch: { entities: [{ id: 'mara', name: 'Mara', enabledWhen: OATH }] }, lines: ['Entity Mara (Enabled)'] },
  'entities.routines.requires': {
    patch: { entities: [{ id: 'mara', name: 'Mara', routines: [{ id: 'r1', name: 'Watch', requires: OATH, starts: [] }] }] },
    lines: ['Entity Mara (Watch, Requires)'],
  },
  'entities.images.requires': {
    patch: { entities: [{ id: 'mara', name: 'Mara', images: ruled }] }, lines: ['Entity Mara (Visibility Rule of Image 1)'],
  },
  'entities.images.layered.layers.variants.requires': skip('A picture outside a world: in a world its rules are on the Media List'),
  'entities.stats.enabledWhen': {
    patch: { entities: [{ id: 'mara', name: 'Mara', stats: [{ ...blankStat, id: 'g', enabledWhen: OATH }] }] },
    lines: ['Stat Grit of Mara (Enabled)'],
  },
  'entities.statLinks.overrides.*.enabledWhen.value': {
    patch: {
      stats: [{ ...blankStat, id: 'grit' }],
      entities: [{ id: 'mara', name: 'Mara', statLinks: [{ id: 'l1', originalId: 'grit', kind: 'stat', originalName: 'Grit', overrides: { grit: { enabledWhen: { value: OATH, blueprint: [] } } } }] }],
    },
    lines: ['Stat Grit, linked on Mara (Enabled)'],
  },
  'entities.statLinks.overrides.*.enabledWhen.blueprint': skip('The Blueprint\'s value when the override was made'),
  'stats.enabledWhen': { patch: { stats: [{ ...blankStat, id: 'g', enabledWhen: OATH }] }, lines: ['Stat Grit (Enabled)'] },
  'locations.enabledWhen': { patch: { locations: [{ id: 'l', name: 'Gate', enabledWhen: OATH }] }, lines: ['Location Gate (Enabled)'] },
  'locations.unlockedWhen': { patch: { locations: [{ id: 'l', name: 'Gate', unlockedWhen: OATH }] }, lines: ['Location Gate (Unlocked)'] },
  'locations.images.requires': {
    patch: { locations: [{ id: 'l', name: 'Gate', images: ruled }] }, lines: ['Location Gate (Visibility Rule of Image 1)'],
  },
  'locations.images.layered.layers.variants.requires': skip('A picture outside a world: in a world its rules are on the Media List'),
  'items.equipRequires': {
    patch: { items: [{ id: 'i', name: 'Ring', modifiers: [], equipRequires: OATH }] }, lines: ['Item Ring (Equip Requirements)'],
  },
  'items.modifiers.traitId': {
    patch: { items: [{ id: 'i', name: 'Ring', modifiers: [GIVES], equipRequires: [] }] }, lines: ['Item Ring (After Use)'],
  },
  'items.images.requires': {
    patch: { items: [{ id: 'i', name: 'Ring', modifiers: [], equipRequires: [], images: ruled }] },
    lines: ['Item Ring (Visibility Rule of Image 1)'],
  },
  'items.images.layered.layers.variants.requires': skip('A picture outside a world: in a world its rules are on the Media List'),
  'effects.modifiers.traitId': {
    patch: { effects: [{ id: 'e', name: 'Chill', description: '', duration: { kind: 'permanent' }, modifiers: [GIVES] }] },
    lines: ['Effect Chill (gives it)'],
  },
  'skills.requires': {
    patch: { skills: [{ id: 'k', name: 'Mend', description: '', target: 'one', rows: [], requires: OATH }] }, lines: ['Skill Mend (Requirements)'],
  },
  'options.values.rows.traitId': {
    patch: {
      options: [{ id: 'p', name: 'Start', type: 'preset', mode: 'overlay', values: [{ id: 'v', name: 'Sworn', description: '', rows: [{ kind: 'trait', traitId: 'oath', on: true }] }] }],
    },
    lines: ['Preset Start, value Sworn (turns it on)'],
  },
  'worldOverview.mediaList.*.layers.variants.requires': {
    patch: {
      worldOverview: {
        name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [],
        mediaList: { m: { kind: 'layered', name: 'Portrait', layers: [{ id: 'y', name: 'Face', variants: [{ id: 'v', mediaId: 'pic', requires: OATH }] }] } },
      },
    },
    lines: ['Layered Image Portrait (Layer Face)'],
  },
  'worldOverview.mapBackground.images.requires': {
    patch: {
      worldOverview: {
        name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [],
        mapBackground: { images: ruled, frame: { x: 0, y: 0, width: 1, height: 1 }, opacity: 1 },
      },
    },
    lines: ['Map Background (Visibility Rule of Image 1)'],
  },
  'worldOverview.mapBackground.images.layered.layers.variants.requires': skip('A picture outside a world: in a world its rules are on the Media List'),
  'bodies.backdrop.image.requires': skip('The editor offers no Visibility Rule on a Body backdrop'),
  'bodies.backdrop.image.layered.layers.variants.requires': skip('A picture outside a world: in a world its rules are on the Media List'),
};

describe('each place that can name a trait', () => {
  const cases = Object.entries(PLACES).flatMap(([place, entry]) => (isSkip(entry) ? [] : [[place, entry] as const]));

  it.each(cases)('%s', (_place, { patch, lines }) => {
    expect(traitUsers({ id: 'oath' }, pageContextOf(world(patch)))).toEqual(lines);
  });
});
