/** A character whose only tie to a Blueprint is a band Pin on a linked stat, so it holds no Copy. */
import { readPins } from '@/lib/chipFields';
import type { Entity, Placeholder, PlaceholderGroup, PlaceholderPin, Stat, StatGroup } from '@/types';


export const BLUEPRINT_GROUP: PlaceholderGroup = { id: 'g-bp', name: 'Blueprints', parentId: null, system: 'blueprints' };
export const garb: Placeholder = { id: 'garb', name: 'Garb', groupId: 'g-bp', values: [{ id: 'v-plate', text: 'plate' }] };
export const platePin: PlaceholderPin = { placeholderId: 'garb', value: 'plate', valueId: 'v-plate' };

/** The Blueprint stat Albus links. An import into a world without it drops the Link, Pins and all. */
export const trustStats: { stats: Stat[]; statGroups: StatGroup[] } = {
  stats: [{ id: 'w-trust', name: 'Trust', type: 'number', description: '', min: 0, max: 100, regen: 0, groupId: 'sg-bp', descriptors: [] }],
  statGroups: [{ id: 'sg-bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
};

const band = (pins: PlaceholderPin[]) => ({ id: 'b', threshold: 50, description: '', placeholderPins: pins });

export const albusWith = (value: PlaceholderPin[], blueprint: PlaceholderPin[] = []): Entity => ({
  id: 'albus', name: 'Albus', persona: true,
  statLinks: [{
    id: 'sl', originalId: 'w-trust', kind: 'stat', originalName: 'Trust', groupId: null,
    overrides: {
      'w-trust': { descriptors: { value: value.length ? [band(value)] : [], blueprint: blueprint.length ? [band(blueprint)] : [] } },
    },
  }],
});

export const albus = albusWith([platePin]);

export const pinsOf = (entity: Entity): PlaceholderPin[] => readPins('entity', entity);
