/**
 * Item stat effects: one settle turns the Item Instances into the effects in force on each owner's own stats.
 * Value changes are recorded and reverse exactly what they moved (Q6); min, max and regen derive from the
 * Item Instances as trait contributions do (Q51), and a cap carry rides on the value record (Q110). The seed,
 * the panel and the orphan drop share it. Pure.
 */
import { instanceSighting, faceName, foldSighting, isUnidentified, seenItemName, storedSighting, type StoredSighting } from '@/lib/items';
import { deriveEffectiveStats, movement, negated, settleValues } from '@/lib/traitRuntime';
import { playedEntityIds } from '@/lib/scope';
import { formatStatDelta } from '@/lib/statBar';
import type {
  AppliedItemEffect, CodeBounds, EntityStatValues, Item, ItemInstance, ItemInstanceWhere, ItemEffectLedger, ItemStatEffect,
  ItemStatFacet, PersonaRef, PlayerStat, Trait,
} from '@/types';

/** One use of an authored item: what starts its After Use effects on the Item Instance's owner. */
export interface ItemUse {
  itemId: string;
  where: ItemInstanceWhere;
  hidden: boolean;
  /** Absent = identified. */
  unidentified?: boolean;
}

/** The authored slice the settle reads. An absent slice reads as empty. */
export interface ItemEffectWorld {
  items?: readonly Item[];
  /** Who `you` is. Absent ⇒ `you` has no stats. */
  persona?: PersonaRef;
  /** The world entities, for the Custom Persona entity a `you` owner can resolve to. */
  entities?: readonly { id: string; customPersona?: boolean }[];
}

export interface ItemEffectState {
  instances: readonly ItemInstance[];
  entityStats: EntityStatValues;
  ledger: ItemEffectLedger | undefined;
  /** The uses to start this settle. */
  itemUses?: readonly ItemUse[];
}

/** One stat facet an item effect moved, for the log. */
export interface ItemEffectChange {
  /** Null for a hidden Item Instance (Q63); the unidentified face for an unidentified one (Q17). */
  itemName: string | null;
  statName: string;
  facet: ItemStatFacet;
  amount: number;
}

export interface ItemEffectResult {
  entityStats: EntityStatValues;
  ledger: ItemEffectLedger;
  changes: ItemEffectChange[];
  /** One line per row whose owner lacks its stat (Q50). */
  diagnostics: string[];
}

/** Each owner's stat traits in force, which bounds derive from. */
export type OwnerStatTraits = (ownerId: string) => readonly Trait[];

type Timing = AppliedItemEffect['timing'];

/** A source that should be in force, keyed as the ledger keys it. */
interface Wanted {
  key: string;
  ownerId: string;
  item: Item;
  timing: Timing;
  hidden: boolean;
  unidentified: boolean;
}

const BOUND_FACETS = ['min', 'max', 'regen'] as const;

const rowsOf = (item: Item | undefined, timing: ItemStatEffect['timing']) =>
  (item?.statEffects ?? []).filter((row) => row.timing === timing && row.op === 'add');

/** The entity whose own stats a `where` moves: the entity, or for `you` the played entity holding stats (Q107).
 *  `you` with no played entity keeps the key `you`, which holds no stats. */
export function statOwnerOf(where: ItemInstanceWhere, world: ItemEffectWorld, entityStats: EntityStatValues): string | null {
  if (where.kind === 'location') return null;
  if (where.kind === 'entity') return where.id;
  const played = world.persona ? playedEntityIds(world.persona, world.entities) : [];
  return played.find((id) => entityStats[id]) ?? played[0] ?? 'you';
}

/** The sources the Item Instances put in force, in instance order: one While Owned per owner and item (Q11), one
 *  While Equipped per equipped Item Instance (Q109). Hidden Item Instances count (Q63). */
function wantedSources(instances: readonly ItemInstance[], items: ReadonlyMap<string, Item>, world: ItemEffectWorld, entityStats: EntityStatValues): Map<string, Wanted> {
  const wanted = new Map<string, Wanted>();
  for (const instance of instances) {
    if (instance.item.kind !== 'item' || !(instance.quantity > 0)) continue;
    const item = items.get(instance.item.itemId);
    const ownerId = statOwnerOf(instance.where, world, entityStats);
    if (!item || ownerId === null) continue;
    const sighting = instanceSighting(instance);
    if (rowsOf(item, 'owned').length) {
      const key = `owned:${ownerId}:${item.id}`;
      const seen = wanted.get(key);
      if (seen) foldSighting(seen, sighting);
      else wanted.set(key, { key, ownerId, item, timing: 'owned', ...sighting });
    }
    if (instance.equipped && rowsOf(item, 'equipped').length) {
      const key = `equipped:${ownerId}:${instance.id}`;
      wanted.set(key, { key, ownerId, item, timing: 'equipped', ...sighting });
    }
  }
  return wanted;
}

/** What the sources in `applied` add to each of one owner's bounds, by stat id. */
export function itemBoundDeltas(
  applied: Readonly<Record<string, AppliedItemEffect>>, ownerId: string, items: ReadonlyMap<string, Item>,
): Map<string, CodeBounds> {
  const out = new Map<string, CodeBounds>();
  const add = (row: ItemStatEffect) => {
    if (row.facet === 'value') return;
    const delta = out.get(row.statId) ?? {};
    delta[row.facet] = (delta[row.facet] ?? 0) + row.amount;
    out.set(row.statId, delta);
  };
  for (const entry of Object.values(applied)) {
    if (entry.ownerId === ownerId) for (const row of rowsOf(items.get(entry.itemId), entry.timing)) add(row);
  }
  return out;
}

/** `stats` carrying exactly `deltas` as their item bound deltas. */
export function withItemDeltas(stats: readonly PlayerStat[], deltas: ReadonlyMap<string, CodeBounds>): PlayerStat[] {
  return stats.map((stat) => {
    const delta = deltas.get(stat.id);
    const { itemDelta: _old, ...rest } = stat;
    return delta && BOUND_FACETS.some((f) => delta[f]) ? { ...rest, itemDelta: delta } : rest;
  });
}

const valueRowDeltas = (rows: readonly ItemStatEffect[]): Map<string, number> => {
  const out = new Map<string, number>();
  for (const row of rows) if (row.facet === 'value') out.set(row.statId, (out.get(row.statId) ?? 0) + row.amount);
  return out;
};

/**
 * Brings the item effects in line with the Item Instances: each source no longer in force reverses its record,
 * each new one applies and records what moved, and each owner's On First Obtain effects apply once (Q4). An
 * owner without a row's stat skips that row with a diagnostic. Never changes its inputs.
 */
export function settleItemEffects(state: ItemEffectState, world: ItemEffectWorld, traitsOf: OwnerStatTraits): ItemEffectResult {
  const items = new Map((world.items ?? []).map((item) => [item.id, item]));
  let entityStats = state.entityStats;
  const applied: Record<string, AppliedItemEffect> = { ...state.ledger?.applied };
  const firstObtained: Record<string, string[]> = { ...state.ledger?.firstObtained };
  const changes: ItemEffectChange[] = [];
  const diagnostics: string[] = [];
  const wanted = wantedSources(state.instances, items, world, entityStats);

  /** Re-derives one owner's bounds under the sources now in `applied`, then lands `deltas`. */
  const settleOwner = (ownerId: string, deltas: Map<string, number>, followCap: boolean): Record<string, number> => {
    const stats = entityStats[ownerId];
    if (!stats) return {};
    const derived = deriveEffectiveStats(withItemDeltas(stats, itemBoundDeltas(applied, ownerId, items)), traitsOf(ownerId));
    const next = settleValues(stats, derived, deltas, followCap);
    entityStats = { ...entityStats, [ownerId]: next };
    return movement(stats, next);
  };

  const statName = (ownerId: string, statId: string) => entityStats[ownerId]?.find((s) => s.id === statId)?.name ?? statId;
  const logMoves = (itemName: string | null, ownerId: string, moved: Record<string, number>, bounds: readonly ItemStatEffect[], sign: 1 | -1) => {
    for (const [statId, amount] of Object.entries(moved)) changes.push({ itemName, statName: statName(ownerId, statId), facet: 'value', amount });
    for (const row of bounds) changes.push({ itemName, statName: statName(ownerId, row.statId), facet: row.facet, amount: sign * row.amount });
  };
  /** The rows of `item` whose stat `ownerId` has; the rest get a diagnostic under the name the player sees. */
  const ownedRows = (item: Item, ownerId: string, rows: readonly ItemStatEffect[], unidentified: boolean) => rows.filter((row) => {
    const has = !!entityStats[ownerId]?.some((s) => s.id === row.statId);
    if (!has) diagnostics.push(`Item ${faceName(item, unidentified)}: owner ${ownerId} has no stat ${row.statId}`);
    return has;
  });

  for (const [key, entry] of Object.entries(applied)) {
    const still = wanted.get(key);
    if (still) {
      if (!!entry.hidden !== still.hidden || !!entry.unidentified !== still.unidentified) {
        const { hidden: _was, unidentified: _wasUnidentified, ...rest } = entry;
        applied[key] = { ...rest, ...storedSighting(still) };
      }
      continue;
    }
    delete applied[key];
    const item = items.get(entry.itemId);
    const moved = settleOwner(entry.ownerId, negated(Object.entries(entry.values)), false);
    const bounds = rowsOf(item, entry.timing).filter((row) => row.facet !== 'value' && entityStats[entry.ownerId]?.some((s) => s.id === row.statId));
    logMoves(item ? seenItemName(item, entry) : null, entry.ownerId, moved, bounds, -1);
  }

  for (const source of wanted.values()) {
    if (applied[source.key]) continue;
    const rows = ownedRows(source.item, source.ownerId, rowsOf(source.item, source.timing), source.unidentified);
    applied[source.key] = {
      ownerId: source.ownerId, itemId: source.item.id, timing: source.timing, values: {},
      ...storedSighting(source),
    };
    const values = settleOwner(source.ownerId, valueRowDeltas(rows), true);
    applied[source.key] = { ...applied[source.key], values };
    logMoves(seenItemName(source.item, source), source.ownerId, values, rows.filter((row) => row.facet !== 'value'), 1);
  }

  /** Rows that act for good: bounds move the stat's bases, and nothing records them (Q111). */
  const applyForGood = (ownerId: string, item: Item, rows: readonly ItemStatEffect[], seen: StoredSighting) => {
    const stats = entityStats[ownerId];
    if (!stats || !rows.length) return;
    const rebased = stats.map((stat) => {
      const own = rows.filter((row) => row.statId === stat.id && row.facet !== 'value');
      if (!own.length) return stat;
      const sum = (facet: ItemStatFacet) => own.filter((row) => row.facet === facet).reduce((n, row) => n + row.amount, 0);
      return {
        ...stat,
        baseMin: (stat.baseMin ?? stat.min) + sum('min'),
        baseMax: (stat.baseMax ?? stat.max) + sum('max'),
        baseRegen: (stat.baseRegen ?? stat.regen ?? 0) + sum('regen'),
      };
    });
    const derived = deriveEffectiveStats(withItemDeltas(rebased, itemBoundDeltas(applied, ownerId, items)), traitsOf(ownerId));
    const next = settleValues(stats, derived, valueRowDeltas(rows), true);
    entityStats = { ...entityStats, [ownerId]: next };
    logMoves(seenItemName(item, seen), ownerId, movement(stats, next), rows.filter((row) => row.facet !== 'value'), 1);
  };

  for (const instance of state.instances) {
    if (instance.item.kind !== 'item' || !(instance.quantity > 0)) continue;
    const item = items.get(instance.item.itemId);
    const ownerId = statOwnerOf(instance.where, world, entityStats);
    // An owner with no stats yet, such as `you` before a persona, keeps its First Obtain for later.
    const stats = ownerId === null ? undefined : entityStats[ownerId];
    if (!item || ownerId === null || !stats || firstObtained[ownerId]?.includes(item.id) || !rowsOf(item, 'firstObtain').length) continue;
    firstObtained[ownerId] = [...firstObtained[ownerId] ?? [], item.id];
    applyForGood(ownerId, item, ownedRows(item, ownerId, rowsOf(item, 'firstObtain'), isUnidentified(instance)), instanceSighting(instance));
  }

  // A use applies each After Use row for good; timed work is an Effect the item applies.
  for (const itemUse of state.itemUses ?? []) {
    const item = items.get(itemUse.itemId);
    const ownerId = item ? statOwnerOf(itemUse.where, world, entityStats) : null;
    if (!item || ownerId === null) continue;
    applyForGood(ownerId, item, ownedRows(item, ownerId, rowsOf(item, 'used'), !!itemUse.unidentified), itemUse);
  }

  const ledger: ItemEffectLedger = {
    ...(Object.keys(applied).length && { applied }),
    ...(Object.keys(firstObtained).length && { firstObtained }),
  };
  return { entityStats, ledger, changes, diagnostics };
}

export const FACET_LABEL: Record<ItemStatFacet, (name: string) => string> = {
  value: (name) => name,
  min: (name) => `Min ${name}`,
  max: (name) => `Max ${name}`,
  regen: (name) => `${name} Regen`,
};

/** The log line for one change: "Iron Sword: Strength +2", or "An item: …" when hidden (Q106). Null when the
 *  change rounds to nothing. */
export function itemEffectLine(change: ItemEffectChange, resolve: (text: string) => string = (text) => text): string | null {
  const amount = formatStatDelta(change.amount);
  if (amount === null) return null;
  const item = change.itemName === null ? 'An item' : resolve(change.itemName);
  return `${item}: ${FACET_LABEL[change.facet](resolve(change.statName))} ${amount}`;
}

/** One held Effect as the panel's Effects list shows it. */
export interface TimedEffectView {
  key: string;
  /** The name the copy goes by. */
  itemName: string | null;
  /** "Strength +2, Max Health +5". Empty for an Effect that moves no stat. */
  effect: string;
  /** Null = Permanent. */
  hoursLeft: number | null;
}

/** Soonest end first, Permanent last (Q40). */
export const soonestEnd = (a: Pick<TimedEffectView, 'hoursLeft'>, b: Pick<TimedEffectView, 'hoursLeft'>): number => {
  if (a.hoursLeft === null || b.hoursLeft === null) return (a.hoursLeft === null ? 1 : 0) - (b.hoursLeft === null ? 1 : 0);
  return a.hoursLeft - b.hoursLeft;
};

/** Every log line of one settle: each change, then each diagnostic. */
export const itemEffectLog = (result: Pick<ItemEffectResult, 'changes' | 'diagnostics'>, resolve?: (text: string) => string): string[] => [
  ...result.changes.flatMap((change) => itemEffectLine(change, resolve) ?? []),
  ...result.diagnostics,
];
