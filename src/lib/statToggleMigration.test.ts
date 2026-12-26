/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { migrateWorld } from './version';
import { migrateEntityStatToggles } from './statToggleMigration';
import { offStatsOf, statGateHolders, statGateHolds } from './inPlayGates';
import { resolveOwners } from './owners';
import { scoped } from './scope';
import { globalStatsOf } from './statLinks';
import { detectWorldFormat } from './worldFormat';
import type { PersonaRef, Stat, Requirement, World } from '@/types';

const bundled = import.meta.glob<string>('../defaultworlds/*.json', { query: '?raw', import: 'default', eager: true });

type Raw = Record<string, unknown>;

const NEVER = { kind: 'opening', openings: [] };
const has = (id: string, extra: Raw = {}) => ({ kind: 'trait', id, name: id, ...extra });
const lacks = (id: string, extra: Raw = {}) => ({ ...has(id, extra), not: true });
const rowsOf = (...rows: Raw[][]) => rows.map((all) => ({ all }));

const trait = (id: string, toggles: Raw[] = [], extra: Raw = {}) => ({ id, name: id, modifiers: [], ...(toggles.length && { statToggles: toggles }), ...extra });
const on = (statId: string, extra: Raw = {}) => ({ statId, enabled: true, ...extra });
const off = (statId: string, extra: Raw = {}) => ({ statId, enabled: false, ...extra });

/** A world of the given stats and traits, migrated. */
const migrated = (parts: Raw): World => migrateWorld({ traits: [], entities: [], ...parts });
const statOf = (world: World, id: string) => world.stats.find((s) => s.id === id)!;
const none: PersonaRef = { source: 'none' };

/** Whether a world stat's migrated gate holds with exactly `active` world traits on. */
function liveWith(world: World, statId: string, active: string[]): boolean {
  const { gate } = resolveOwners({ traits: world.traits, traitGroups: world.traitGroups ?? [], entities: world.entities }, none);
  return statGateHolds({ ...gate, active: scoped(active, {}) }, null, statOf(world, statId).enabledWhen);
}

describe('migrateWorld: stat toggles become Enabled Requirements', () => {
  it('turns a default-off stat with "on" toggles into one row per toggle', () => {
    const world = migrated({ stats: [{ id: 'fury', name: 'Fury', enabled: false }], traits: [trait('a', [on('fury')]), trait('b', [on('fury')])] });
    expect(statOf(world, 'fury').enabledWhen).toEqual(rowsOf([has('a')], [has('b')]));
    expect(statOf(world, 'fury')).not.toHaveProperty('enabled');
    expect(world.traits.every((t) => !('statToggles' in t))).toBe(true);
    expect(liveWith(world, 'fury', [])).toBe(false);
    expect(liveWith(world, 'fury', ['b'])).toBe(true);
  });

  it('turns a default-on stat with "off" toggles into one row of Not clauses', () => {
    const world = migrated({ stats: [{ id: 'calm', name: 'Calm' }], traits: [trait('a', [off('calm')]), trait('b', [off('calm')])] });
    expect(statOf(world, 'calm').enabledWhen).toEqual(rowsOf([lacks('a'), lacks('b')]));
    expect(liveWith(world, 'calm', [])).toBe(true);
    expect(liveWith(world, 'calm', ['a'])).toBe(false);
  });

  it('keeps a default-on stat on with neither toggle, and on when the "on" trait fights the "off" one', () => {
    const world = migrated({ stats: [{ id: 'calm', name: 'Calm' }], traits: [trait('a', [on('calm')]), trait('b', [off('calm')])] });
    expect(statOf(world, 'calm').enabledWhen).toEqual(rowsOf([lacks('b')], [has('a')]));
    expect(liveWith(world, 'calm', [])).toBe(true);
    expect(liveWith(world, 'calm', ['b'])).toBe(false);
    expect(liveWith(world, 'calm', ['a', 'b'])).toBe(true);
  });

  it('drops the "off" toggles of a default-off stat, so two traits that fought over it leave it on', () => {
    const world = migrated({ stats: [{ id: 'fury', name: 'Fury', enabled: false }], traits: [trait('a', [on('fury')]), trait('b', [off('fury')])] });
    expect(statOf(world, 'fury').enabledWhen).toEqual(rowsOf([has('a')]));
    expect(liveWith(world, 'fury', ['a', 'b'])).toBe(true);
  });

  it('keeps a default-off stat with no "on" toggle off behind a row that never holds', () => {
    const world = migrated({ stats: [{ id: 'fury', name: 'Fury', enabled: false }], traits: [trait('b', [off('fury')])] });
    expect(statOf(world, 'fury').enabledWhen).toEqual(rowsOf([NEVER]));
    expect(liveWith(world, 'fury', [])).toBe(false);
    expect(liveWith(world, 'fury', ['b'])).toBe(false);
  });

  it('leaves a stat with no default and no toggle, and a default-on stat with only "on" toggles, ungated', () => {
    const world = migrated({ stats: [{ id: 'calm', name: 'Calm', enabled: true }, { id: 'plain', name: 'Plain' }], traits: [trait('a', [on('calm')])] });
    expect(statOf(world, 'calm')).toEqual({ id: 'calm', name: 'Calm' });
    expect(statOf(world, 'plain')).toEqual({ id: 'plain', name: 'Plain' });
  });

  it('turns Option toggles into Option Conditions: a choice value, and a boolean on and off', () => {
    const world = migrated({
      stats: [{ id: 'fury', name: 'Fury', enabled: false }, { id: 'calm', name: 'Calm' }],
      options: [
        { id: 'mode', name: 'Mode', type: 'choice', default: 'easy', values: [{ id: 'hard', name: 'Hard', statToggles: [on('fury')] }, { id: 'easy', name: 'Easy' }] },
        { id: 'gore', name: 'Gore', type: 'boolean', default: false, onStatToggles: [on('fury')], offStatToggles: [off('calm')] },
      ],
    });
    const mode = { kind: 'option', id: 'mode', name: 'Mode' };
    const gore = { kind: 'option', id: 'gore', name: 'Gore' };
    expect(statOf(world, 'fury').enabledWhen).toEqual(rowsOf([{ ...mode, valueId: 'hard', valueName: 'Hard' }], [gore]));
    // An "off" toggle while the Option is off: the stat is on only while the Option is on.
    expect(statOf(world, 'calm').enabledWhen).toEqual(rowsOf([gore]));
    expect(JSON.stringify(world.options)).not.toMatch(/StatToggles|statToggles/);
  });

  it('ANDs the new Requirements with an Enabled gate the stat already had', () => {
    const time = { kind: 'time', dayparts: ['night'] };
    const world = migrated({ stats: [{ id: 'fury', name: 'Fury', enabled: false, enabledWhen: rowsOf([time]) }], traits: [trait('a', [on('fury')]), trait('b', [on('fury')])] });
    expect(statOf(world, 'fury').enabledWhen).toEqual(rowsOf([time, has('a')], [time, has('b')]));
  });

  it('is idempotent on a migrated world', () => {
    const raw = {
      stats: [{ id: 'fury', name: 'Fury', enabled: false }, { id: 'calm', name: 'Calm' }],
      traits: [trait('a', [on('fury'), off('calm')])],
      entities: [{ id: 'e', name: 'E', stats: [{ id: 'own', name: 'Own', enabled: false }], traits: [trait('t', [on('own'), on('calm', { target: 'global' })])] }],
    };
    const once = migrated(structuredClone(raw));
    expect(migrateWorld(structuredClone(once))).toEqual(once);
  });
});

describe('migrateWorld: whose stat a toggle reaches', () => {
  const bp = { id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' };
  const tbp = { id: 'tbp', name: 'Blueprints', parentId: null, system: 'blueprints' };

  it('puts an entity trait\'s toggle on its own stat read from the holder, and a global one on the world stat read from the entity', () => {
    const world = migrated({
      stats: [{ id: 'calm', name: 'Calm', enabled: false }],
      entities: [{ id: 'e', name: 'Eve', stats: [{ id: 'own', name: 'Own', enabled: false }], traits: [trait('t', [on('own'), on('calm', { target: 'global' })])] }],
    });
    expect(world.entities[0].stats![0].enabledWhen).toEqual(rowsOf([has('t')]));
    expect(statOf(world, 'calm').enabledWhen).toEqual(rowsOf([has('t', { owner: { kind: 'entity', id: 'e', name: 'Eve' } })]));
    expect(world.entities[0].traits![0]).not.toHaveProperty('statToggles');
  });

  it('puts a Blueprint trait\'s toggle on the Blueprint stat, and a global one once per linking entity', () => {
    const world = migrated({
      stats: [{ id: 'bstat', name: 'B', groupId: 'sbp', enabled: false }, { id: 'calm', name: 'Calm', enabled: false }],
      statGroups: [bp], traitGroups: [tbp],
      traits: [trait('bt', [on('bstat'), on('calm', { target: 'global' })], { groupId: 'tbp' })],
      entities: ['e1', 'e2'].map((id) => ({
        id, name: id,
        statLinks: [{ id: `sl-${id}`, originalId: 'bstat', kind: 'stat', originalName: 'B', groupId: null }],
        traitLinks: [{ id: `tl-${id}`, originalId: 'bt', kind: 'trait', originalName: 'bt', groupId: null }],
      })),
    });
    expect(statOf(world, 'bstat').enabledWhen).toEqual(rowsOf([has('bt')]));
    expect(statOf(world, 'calm').enabledWhen).toEqual(rowsOf(
      [has('bt', { owner: { kind: 'entity', id: 'e1', name: 'e1' } })], [has('bt', { owner: { kind: 'entity', id: 'e2', name: 'e2' } })],
    ));
  });

  it('turns a Link\'s `enabled` override into its own Enabled Requirements, its own trait\'s toggles included', () => {
    const world = migrated({
      stats: [{ id: 'bstat', name: 'B', groupId: 'sbp' }], statGroups: [bp],
      entities: [{
        id: 'e', name: 'Eve', traits: [trait('own', [on('bstat')])],
        statLinks: [{ id: 'sl', originalId: 'bstat', kind: 'stat', originalName: 'B', groupId: null, overrides: { bstat: { enabled: { value: false, blueprint: true } } } }],
      }],
    });
    const override = world.entities[0].statLinks![0].overrides!.bstat;
    expect(override).not.toHaveProperty('enabled');
    expect(override.enabledWhen).toEqual({ value: rowsOf([has('own')]), blueprint: [] });
    // The trait reached the stat through the override, so the shared Blueprint stat stays ungated.
    expect(statOf(world, 'bstat')).not.toHaveProperty('enabledWhen');
    expect(detectWorldFormat(world)).toBe(15);
  });

  it('reads a Blueprint trait linked through its group as linked', () => {
    const world = migrated({
      stats: [{ id: 'calm', name: 'Calm', enabled: false }],
      traitGroups: [tbp, { id: 'class', name: 'Class', parentId: 'tbp' }],
      traits: [trait('bt', [on('calm', { target: 'global' })], { groupId: 'class' })],
      entities: [{ id: 'e', name: 'Eve', traitLinks: [{ id: 'tl', originalId: 'class', kind: 'group', originalName: 'Class', groupId: null }] }],
    });
    expect(statOf(world, 'calm').enabledWhen).toEqual(rowsOf([has('bt', { owner: { kind: 'entity', id: 'e', name: 'Eve' } })]));
  });

  it('puts an owned Option toggle on a linked stat onto that Link\'s override, and drops it with no override', () => {
    const link = (id: string, overrides?: Raw) => ({ id: `sl-${id}`, originalId: 'bstat', kind: 'stat', originalName: 'B', groupId: null, ...(overrides && { overrides }) });
    const world = migrated({
      stats: [{ id: 'bstat', name: 'B', groupId: 'sbp' }], statGroups: [bp],
      entities: [
        { id: 'e1', name: 'E1', statLinks: [link('e1', { bstat: { enabled: { value: false, blueprint: true } } })] },
        { id: 'e2', name: 'E2', statLinks: [link('e2')] },
      ],
      options: [{ id: 'mode', name: 'Mode', type: 'choice', default: 'easy', values: [
        { id: 'hard', name: 'Hard', statToggles: [on('bstat', { ownerId: 'e1' }), on('bstat', { ownerId: 'e2' })] }, { id: 'easy', name: 'Easy' },
      ] }],
    });
    const hard = { kind: 'option', id: 'mode', name: 'Mode', valueId: 'hard', valueName: 'Hard' };
    expect(world.entities[0].statLinks![0].overrides!.bstat.enabledWhen!.value).toEqual(rowsOf([hard]));
    // The shared Blueprint stat would move every holder, so e2's toggle drops.
    expect(statOf(world, 'bstat')).not.toHaveProperty('enabledWhen');
  });

  it('puts an entity\'s own trait reaching a linked stat with no override on the Blueprint stat, read from the holder', () => {
    const world = migrated({
      stats: [{ id: 'bstat', name: 'B', groupId: 'sbp', enabled: false }], statGroups: [bp],
      entities: [{ id: 'e', name: 'Eve', traits: [trait('own', [on('bstat')])], statLinks: [{ id: 'sl', originalId: 'bstat', kind: 'stat', originalName: 'B', groupId: null }] }],
    });
    expect(statOf(world, 'bstat').enabledWhen).toEqual(rowsOf([has('own')]));
  });

  it('migrates an entity card on its own, dropping a toggle on a stat the card lacks', () => {
    const card = migrateEntityStatToggles({
      id: 'e', name: 'Eve', stats: [{ id: 'own', name: 'Own', enabled: false }], traits: [trait('t', [on('own'), on('calm', { target: 'global' })])],
    }) as Raw;
    expect(card.stats).toEqual([{ id: 'own', name: 'Own', enabledWhen: rowsOf([has('t')]) }]);
    expect(card.traits).toEqual([trait('t')]);
  });
});

/** One owner's raw stats under its own traits' toggles, read the old way (global-target and Option toggles left out;
 *  the bundled set has none): on unless `enabled: false`, then every
 *  active trait's toggles in order, the later winning. The behavior the migration must keep. */
function oldLive(raw: Raw, ownerId: string | null, active: readonly string[]): Record<string, boolean> {
  const entity = ownerId === null ? null : (raw.entities as Raw[]).find((e) => e.id === ownerId)!;
  const stats = ((entity ? entity.stats : raw.stats) ?? []) as Raw[];
  const traits = ((entity ? entity.traits : raw.traits) ?? []) as Raw[];
  const out = Object.fromEntries(stats.map((s) => [s.id as string, s.enabled !== false]));
  for (const t of traits.filter((t) => active.includes(t.id as string))) {
    for (const toggle of (t.statToggles ?? []) as Raw[]) {
      if (toggle.target !== 'global' && (toggle.statId as string) in out) out[toggle.statId as string] = toggle.enabled as boolean;
    }
  }
  return out;
}

describe('every bundled world', () => {
  for (const [path, text] of Object.entries(bundled)) {
    it(`${path.split('/').pop()} keeps each owner's live stats under its own trait toggles, with no trait on and with each trait on alone`, () => {
      const raw = JSON.parse(text) as Raw;
      const world = migrateWorld(JSON.parse(text));
      const { gate } = resolveOwners({ traits: world.traits, traitGroups: world.traitGroups ?? [], entities: world.entities }, none);
      const holders = statGateHolders(globalStatsOf(world.stats, world.statGroups ?? []), world.entities);
      const owners: [string | null, string[]][] = [
        [null, world.traits.map((t) => t.id)],
        ...world.entities.map((e): [string, string[]] => [e.id, (e.traits ?? []).map((t) => t.id)]),
      ];
      for (const [ownerId, traitIds] of owners) {
        for (const active of [[], ...traitIds.map((id) => [id])]) {
          const input = { ...gate, active: ownerId === null ? scoped(active, {}) : scoped([], { [ownerId]: active }) };
          const offNow = offStatsOf(holders, input);
          const offSet = (ownerId === null ? offNow.global : offNow.owners[ownerId]) ?? new Set<string>();
          const before = oldLive(raw, ownerId, active);
          const after = Object.fromEntries(Object.keys(before).map((id) => [id, !offSet.has(id)]));
          expect({ ownerId, active, live: after }).toEqual({ ownerId, active, live: before });
        }
      }
    });
  }

  it('moves Rampage\'s Berserk default and toggle onto the stat', () => {
    const world = migrateWorld(JSON.parse(bundled['../defaultworlds/rampage.json']));
    const gated = world.entities.flatMap((e) => (e.stats ?? []).filter((s: Stat) => s.enabledWhen?.length).map((s) => [s.name, s.enabledWhen] as const));
    expect(gated).toHaveLength(1);
    const [name, requirements] = gated[0];
    expect(name).toBe('Berserk');
    expect((requirements as Requirement[])[0].all).toMatchObject([{ kind: 'trait', name: 'Berserk State' }]);
  });
});
