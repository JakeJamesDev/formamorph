import { describe, expect, it } from 'vitest';
import { effectStatRows, effectTraitRows, parseEffects } from './effects';
import { migrateTimedRows } from './timedRowMigration';
import { migrateItemRows } from './itemRowMigration';
import { settleModifiers } from './modifierSettle';
import { seedStatBases } from './traitRuntime';
import { bundledWorldIds, bundledWorldText } from '@/test/bundledWorldFiles';
import type { PlayerStat, World } from '@/types';

const worlds = bundledWorldIds().map((id) => [id, JSON.parse(bundledWorldText(id)) as World] as const);

describe.each(worlds)('the bundled %s world', (_id, world) => {
  it('stores its Effects in the shape the app reads', () => {
    expect(world.effects ?? []).toEqual(parseEffects(world.effects));
  });

  it('stores its items in the migrated shape, and migration changes nothing', () => {
    expect((world.items ?? []).filter((item) => !Array.isArray(item.modifiers))).toEqual([]);
    // The timed-row and item-row steps are the only ones that touch items and Effects; the full migrateWorld reads the images too.
    const slice: Record<string, unknown> = structuredClone({ items: world.items, effects: world.effects });
    migrateTimedRows(slice);
    migrateItemRows(slice);
    expect(slice).toEqual({ items: world.items, effects: world.effects });
  });

  it('applies only Effects it has, whose rows name its own stats and traits', () => {
    const text = JSON.stringify(world);
    const effectIds = new Set((world.effects ?? []).map((effect) => effect.id));
    const applied = (world.items ?? []).flatMap((item) => item.modifiers.flatMap((row) => (row.kind === 'effect' ? [row.effectId] : [])));
    expect(applied.filter((id) => !effectIds.has(id))).toEqual([]);
    const statIds = new Set((world.stats ?? []).map((stat) => stat.id));
    for (const effect of world.effects ?? []) {
      expect(effectStatRows(effect).filter((row) => !statIds.has(row.statId))).toEqual([]);
      // A trait lives in the world's, an entity's or a Blueprint's list, so any record with its id will do.
      for (const row of effectTraitRows(effect)) expect(text).toMatch(new RegExp(`"id":"${row.traitId}"`));
    }
  });
});

describe('the emberwatch items that applied timed rows', () => {
  const world = worlds.find(([id]) => id === 'emberwatch')![1];
  const item = (name: string) => world.items!.find((candidate) => candidate.name === name)!;
  const hero = () => ({ hero: seedStatBases((world.stats ?? []).map((stat) => ({ ...stat, value: stat.min })) as PlayerStat[]) });

  it.each([['Ember Ash Tea', 'faith', 3, 8], ['Grave Chill Salve', 'health', 2, 24]] as const)(
    '%s still raises %s regen by %i for %i hours',
    (name, statId, amount, hours) => {
      const applications = item(name).modifiers.flatMap((row) => (row.kind === 'effect' ? [{ holderId: 'hero', effectId: row.effectId }] : []));
      const used = settleModifiers({ ledger: undefined, entityStats: hero(), now: 0, applications }, world, () => []);
      const regen = (stats: typeof used.entityStats) => stats.hero.find((stat) => stat.id === statId)!.modifierDelta?.regen ?? 0;
      expect(regen(used.entityStats)).toBe(amount);
      expect(used.ledger.hero[0].endsAt).toBe(hours);
      const ended = settleModifiers({ ledger: used.ledger, entityStats: used.entityStats, now: hours, expire: true }, world, () => []);
      expect(regen(ended.entityStats)).toBe(0);
    },
  );

  it("raises Maelis's Ward Scroll ward for eight hours, past the one hour the Skill gives", () => {
    const [ward] = item("Maelis's Ward Scroll").modifiers.flatMap((row) => (row.kind === 'effect' ? [row] : []));
    const read = (scroll: boolean) => {
      const applications = [{ holderId: 'hero', effectId: ward.effectId, ...(scroll && ward.duration && { duration: ward.duration }) }];
      const used = settleModifiers({ ledger: undefined, entityStats: hero(), now: 0, applications }, world, () => []);
      return { max: used.entityStats!.hero.find((stat) => stat.id === 'health')!.max, endsAt: used.ledger.hero[0].endsAt };
    };
    expect([read(true), read(false)]).toEqual([{ max: 120, endsAt: 8 }, { max: 120, endsAt: 1 }]);
  });
});
