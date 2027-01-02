// World Doctor's weather and percent warnings, in every Gate.
import { describe, expect, it } from 'vitest';
import { everyGateWorld, FLAT, GATE_ROWS, statOf } from '@/test/everyGateWorld';
import type { Condition, Entity, Requirement, TraitLink } from '@/types';
import { runRules, type Finding, type RuleWorld } from './rules';

const WEATHER = 'weather-condition-not-allowed';
const PERCENT = 'requirement-percent-zero-span';
const IMAGE_PERCENT = 'image-rule-percent-zero-span';

const one = (condition: Condition): Requirement[] => [{ all: [condition] }];
const weather = (kind: 'rain' | 'snow') => one({ kind: 'weather', kinds: [kind] });
const percentOf = (id: string) => one({ kind: 'stat', id, operator: '>', value: 50, unit: 'percent' });

const found = (world: RuleWorld, ...rules: string[]): Finding[] => runRules(world).filter((f) => rules.includes(f.ruleId));
const itemsOf = (findings: Finding[]) => findings.map((f) => f.items.map((i) => i.id));
/** Rows that open the same item share its findings. */
const rowsOn = (item: string) => GATE_ROWS.filter((row) => row.item === item);
const onItem = (findings: Finding[], id: string) => findings.filter((f) => f.items[0].id === id);

describe('a weather the world does not allow', () => {
  const findings = found(everyGateWorld(weather('snow')), WEATHER);

  it('warns once per Gate', () => {
    expect(findings).toHaveLength(GATE_ROWS.length);
  });

  it.each(GATE_ROWS)('warns for $gate and opens its record', ({ item, section }) => {
    const mine = onItem(findings, item);
    expect(mine).toHaveLength(rowsOn(item).length);
    for (const finding of mine) {
      expect(finding.items[0].section).toBe(section);
      expect(finding.section).toBe('overview');
    }
  });

  it('warns for an image whose link names no Media Entry', () => {
    const world = everyGateWorld([]);
    world.locations.find((l) => l.id === 'image-location')!.images = [{ mediaId: 'gone', requires: weather('snow') }];
    expect(itemsOf(found(world, WEATHER))).toEqual([['image-location']]);
  });

  it('is quiet when every Gate names an allowed weather', () => {
    expect(found(everyGateWorld(weather('rain')), WEATHER)).toEqual([]);
  });

  it('is quiet when only the stored Blueprint value of an Override names it', () => {
    expect(found(everyGateWorld(weather('rain'), weather('snow')), WEATHER)).toEqual([]);
  });
});

describe('a percent of a stat with no range', () => {
  const findings = found(everyGateWorld(percentOf('flat')), PERCENT, IMAGE_PERCENT);

  it('warns once per Gate', () => {
    expect(findings).toHaveLength(GATE_ROWS.length);
  });

  it.each(GATE_ROWS)('warns for $gate with the rule its Gate takes, in its section', ({ item, section }) => {
    const mine = onItem(findings, item);
    expect(mine.map((f) => f.ruleId).sort()).toEqual(rowsOn(item).map((row) => (row.image ? IMAGE_PERCENT : PERCENT)).sort());
    for (const finding of mine) expect(finding.section).toBe(section);
  });

  it('is quiet when the stat has a range', () => {
    expect(found(everyGateWorld(percentOf('wide')), PERCENT, IMAGE_PERCENT)).toEqual([]);
  });

  it('names the record and the picture', () => {
    const message = (item: string) => onItem(findings, item)[0].message;
    expect(message('unlocked-location')).toContain('unlocked-location');
    expect(message('image-item')).toContain('“image-item”, image 1 requires');
    expect(message('rig')).toContain('Portrait · Face');
  });

  it('numbers a picture by the slot its editor shows, past one that shows nothing', () => {
    const world = everyGateWorld(percentOf('flat'));
    const location = world.locations.find((l) => l.id === 'image-location')!;
    location.images = [{ mediaId: 'gone' }, ...location.images!];
    expect(onItem(found(world, IMAGE_PERCENT), 'image-location')[0].message).toContain('image 1 requires');
  });

  it('is quiet for a Skill when one of the entities that may use it has a range', () => {
    const world = everyGateWorld(percentOf('flat'));
    world.entities.find((e) => e.id === 'linker')!.stats = [statOf('flat')];
    const skill = onItem(found(world, PERCENT), 'skill');
    expect(skill).toEqual([]);
  });

  it('warns for a Skill when only an entity that cannot use it has a range', () => {
    const world = everyGateWorld(percentOf('mood'), [], 'a Skill');
    const user = world.entities.find((e) => e.id === 'linker')!;
    user.skills = ['skill'];
    user.stats = [statOf('mood', { min: 5, max: 5 })];
    world.entities.find((e) => e.id === 'own-owner')!.stats = [statOf('mood')];
    expect(itemsOf(found(world, PERCENT))).toEqual([['skill']]);
  });
});

describe('a percent in a Blueprint Gate', () => {
  const BLUEPRINT_STAT = statOf('fury', { min: 3, max: 3, groupId: 'sbp' });
  const link: TraitLink = { id: 'l-smite', originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null };
  const statLink = { id: 'l-fury', originalId: 'fury', kind: 'stat' as const, originalName: 'fury', groupId: null };
  const entity = (id: string, extra: Partial<Entity>): Entity => ({ id, name: id, locations: ['start'], ...extra });
  const range = (id: string) => statOf(id, { min: 0, max: 10 });

  const world = (entities: Entity[], gate: 'trait' | 'stat'): RuleWorld => ({
    ...everyGateWorld([]),
    traits: gate === 'trait' ? [{ id: 'smite', name: 'Smite', modifiers: [], groupId: 'bp', requires: percentOf('fury') }] : [],
    stats: [FLAT, BLUEPRINT_STAT, ...(gate === 'stat' ? [statOf('wrath', { groupId: 'sbp', enabledWhen: percentOf('fury') })] : [])],
    entities,
  });
  const linked = (id: string, gate: 'trait' | 'stat', extra: Partial<Entity> = {}) => entity(id, {
    ...(gate === 'trait' ? { traitLinks: [link], statLinks: [statLink] } : { statLinks: [statLink, { ...statLink, id: 'l-wrath', originalId: 'wrath', originalName: 'wrath' }] }),
    ...extra,
  });
  const percent = (w: RuleWorld) => itemsOf(found(w, PERCENT));

  describe.each([['trait', 'smite'], ['stat', 'wrath']] as const)('on a Blueprint %s', (gate, item) => {
    it('warns once, on the Blueprint, when every stat its linking entities read has no range', () => {
      expect(percent(world([linked('a', gate), linked('b', gate)], gate))).toEqual([[item]]);
    });

    it('reads the Blueprint stat when no entity links it', () => {
      expect(percent(world([], gate))).toEqual([[item]]);
    });

    it('is quiet when one linking entity has a range', () => {
      const ranged = linked('b', gate, { stats: [range('fury')], statLinks: gate === 'stat' ? [{ ...statLink, id: 'l-wrath', originalId: 'wrath', originalName: 'wrath' }] : [] });
      expect(percent(world([linked('a', gate), ranged], gate))).toEqual([]);
    });
  });

  it('reports a link only for a Condition its Override adds', () => {
    const override = { smite: { requires: { value: [...percentOf('fury'), ...percentOf('flat')], blueprint: percentOf('fury') } } };
    const w = world([linked('a', 'trait', { traitLinks: [{ ...link, overrides: override }] })], 'trait');
    expect(percent(w).sort()).toEqual([['l-smite'], ['smite']]);
  });
});

describe('an Override for an item that its Link no longer brings', () => {
  const override = { value: weather('snow'), blueprint: [] };
  /** `kept` sits in the linked group `kit`, or beside it in Blueprints. */
  const linking = (inside: boolean): RuleWorld => {
    const world = everyGateWorld([]);
    const at = inside ? 'kit' : 'bp';
    const statAt = inside ? 'skit' : 'sbp';
    return {
      ...world,
      traits: [...world.traits, { id: 'kept', name: 'kept', modifiers: [], groupId: at }],
      traitGroups: [...world.traitGroups!, { id: 'kit', name: 'kit', parentId: 'bp' }],
      stats: [...world.stats, statOf('kept-stat', { groupId: statAt })],
      statGroups: [...world.statGroups!, { id: 'skit', name: 'kit', parentId: 'sbp' }],
      entities: [...world.entities, {
        id: 'holder', name: 'holder',
        traitLinks: [{ id: 'l1', originalId: 'kit', kind: 'group', originalName: 'kit', groupId: null, overrides: { kept: { requires: override } } }],
        statLinks: [{ id: 'l2', originalId: 'skit', kind: 'group', originalName: 'kit', groupId: null, overrides: { 'kept-stat': { enabledWhen: override } } }],
      } as Entity],
    };
  };

  it('gives no finding', () => {
    expect(found(linking(false), WEATHER)).toEqual([]);
  });

  it('counts again when the item is back in the group', () => {
    expect(found(linking(true), WEATHER)).toHaveLength(2);
  });
});
