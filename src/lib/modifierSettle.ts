/**
 * The Modifier settle: every change to the Modifier copies holders hold, named Effects' copies among them. It ends
 * copies, refreshes them and starts them against the story clock. A copy records the value it moved and its end
 * reverses only that (item rule Q6); min, max and regen derive from the copies in force through one Modifier delta
 * per stat and are never written into stats. Pure.
 */
import { deriveEffectiveStats, movement, negated, settleValues } from '@/lib/traitRuntime';
import { formatStatDelta } from '@/lib/statBar';
import { hasTag } from '@/lib/effects';
import { FACET_LABEL, soonestEnd } from '@/lib/inventory/effects';
import type { SlotOwner } from '@/lib/bodies';
import { faceName, storedSighting } from '@/lib/items';
import type {
  CodeBounds, Effect, ModifierCopy, ModifierLedger, EffectStatRow, EntityStatValues, Item, ItemEffectDuration, ItemStatFacet, PlayerStat, Trait,
} from '@/types';

/** One application of an Effect to a holder. */
export interface EffectApplication {
  holderId: string;
  effectId: string;
  /** Absent = the Effect's own duration. */
  duration?: ItemEffectDuration;
  /** Multiplies the Effect's stat amounts. Absent = 1. */
  power?: number;
  /** The holder that applies it. Absent = the world. */
  from?: string;
  /** The item whose use applies it, and how its Item Instance looked. */
  source?: CopySource;
}

/** One script write, which the settle lands in call order after the applications. */
export type EffectWrite =
  | ({ kind: 'apply' } & EffectApplication)
  | { kind: 'remove'; holderId: string; effectId: string }
  | { kind: 'removeTag'; holderId: string; tag: string };

/** One script call that writes an Effect, by the holder it names; the inventory settle finds the holder's stat owner. */
export type EffectCodeWrite =
  | { kind: 'apply'; effectId: string; holder: SlotOwner; duration?: ItemEffectDuration; power?: number; from?: SlotOwner }
  | { kind: 'remove'; effectId: string; holder: SlotOwner }
  | { kind: 'removeTag'; tag: string; holder: SlotOwner };

/** The item behind a copy and the face its Item Instance showed (R15). */
export type CopySource = Pick<ModifierCopy, 'itemId' | 'hidden' | 'unidentified'>;

export interface ModifierSettleState {
  ledger: ModifierLedger | undefined;
  entityStats: EntityStatValues;
  /** The story clock's `gameTime`: what applications start from and what expiry reads. */
  now: number;
  /** End every copy whose end time `now` has reached. Only the Turn Commit expires. */
  expire?: boolean;
  /** Copy ids to end, as a commit's expiry names them. A named copy ends only while `now` still reaches its end
   *  time, so a copy that a Refresh or Extend moved meanwhile holds (R30). */
  end?: readonly string[];
  applications?: readonly EffectApplication[];
  /** Script writes, landed after `applications`. */
  writes?: readonly EffectWrite[];
}

export interface ModifierSettleWorld {
  effects?: readonly Effect[];
  /** The items a copy's source names, for its unidentified face. */
  items?: readonly Item[];
}

/** Each holder's stat traits in force, which bounds derive from. */
export type HolderStatTraits = (holderId: string) => readonly Trait[];

/** One thing a settle did, in order, for the log. `hidden` marks a Hidden Effect's, which the player's log drops. */
export type EffectEvent = { effectName: string; hidden?: true } & (
  | { kind: 'started' | 'ended' }
  | { kind: 'change'; statName: string; facet: ItemStatFacet; amount: number });

/** One copy that ended. */
export interface EndedCopy {
  holderId: string;
  copyId: string;
  effectId: string;
}

export interface ModifierSettleResult {
  ledger: ModifierLedger;
  entityStats: EntityStatValues;
  events: EffectEvent[];
  /** One line per row naming a stat its holder lacks, Hidden Effects included. */
  diagnostics: string[];
  /** The `diagnostics` the player's log may show: none from a Hidden Effect. */
  playerDiagnostics: string[];
  ended: EndedCopy[];
  /** The traits Instant applications granted for good. */
  instantTraits: EffectTraitHold[];
}

const BOUND_FACETS = ['min', 'max', 'regen'] as const;

/** The name a copy of a deleted Effect goes by. */
const GONE_NAME = 'An Effect';

/** The name a copy goes by: "An item" from a hidden Item Instance, the item's unidentified face from an unidentified one,
 *  else its Effect's name. */
export function copyName(effect: Pick<Effect, 'name'> | undefined, copy: CopySource, items: readonly Pick<Item, 'id' | 'name' | 'unidentifiedName'>[] = []): string {
  if (copy.hidden) return 'An item';
  const item = copy.unidentified ? items.find((candidate) => candidate.id === copy.itemId) : undefined;
  return item ? faceName(item, true) : effect?.name ?? GONE_NAME;
}

/** The authored Effects by id. */
export const effectsById = (effects: readonly Effect[] | undefined): Map<string, Effect> => new Map((effects ?? []).map((effect) => [effect.id, effect]));

const durationEnd = (duration: ItemEffectDuration, now: number): number | undefined =>
  (duration.kind === 'time' ? now + duration.hours : undefined);

/** What one holder's copies add to each bound, by stat id. */
export function modifierBoundDeltas(copies: readonly ModifierCopy[], effects: ReadonlyMap<string, Effect>): Map<string, CodeBounds> {
  const out = new Map<string, CodeBounds>();
  for (const copy of copies) {
    for (const row of effects.get(copy.origin.effectId)?.statRows ?? []) {
      if (row.facet === 'value') continue;
      const delta = out.get(row.statId) ?? {};
      delta[row.facet] = (delta[row.facet] ?? 0) + row.amount * powerOf(copy);
      out.set(row.statId, delta);
    }
  }
  return out;
}

/** `stats` carrying exactly `deltas` as their Modifier bound deltas. */
export function withModifierDeltas(stats: readonly PlayerStat[], deltas: ReadonlyMap<string, CodeBounds>): PlayerStat[] {
  return stats.map((stat) => {
    const delta = deltas.get(stat.id);
    const { modifierDelta: _old, ...rest } = stat;
    return delta && BOUND_FACETS.some((f) => delta[f]) ? { ...rest, modifierDelta: delta } : rest;
  });
}

/** A copy's or an application's power: a finite number above 0, else 1. */
export const powerOf = ({ power }: { power?: unknown }): number =>
  (typeof power === 'number' && Number.isFinite(power) && power > 0 ? power : 1);

const valueDeltas = (rows: readonly EffectStatRow[], power: number): Map<string, number> => {
  const out = new Map<string, number>();
  for (const row of rows) if (row.facet === 'value') out.set(row.statId, (out.get(row.statId) ?? 0) + row.amount * power);
  return out;
};

/** A copy id no copy of the holder has: the holder, the Effect and the start time, so a replay makes the same one. */
export function copyIdFor(copies: readonly ModifierCopy[], holderId: string, effectId: string, now: number): string {
  const base = `${holderId}:${effectId}:${now}`;
  let id = base;
  for (let n = 2; copies.some((copy) => copy.copyId === id); n += 1) id = `${base}:${n}`;
  return id;
}

/**
 * Ends the copies `state` names or whose end time has come, applies each application, then lands each script
 * write in order: an apply as an application, a removal by Effect or by tag as an end. Power multiplies every
 * stat amount. An Instant application acts once and keeps no copy. A second application of a held Effect, within
 * its source's chain under the per-source switch, follows its stack mode: Refresh restarts the end time, Extend
 * adds the new duration to it, and Stack starts another copy, ending the oldest ones that its cap leaves no room
 * for. Under Refresh and Extend a weaker application is refused, a stronger one takes over the copy's power, a
 * Permanent copy stays Permanent, and a Permanent application makes a timed copy Permanent. A row naming a stat
 * the holder lacks is skipped with a diagnostic. Never changes its inputs.
 */
export function settleModifiers(state: ModifierSettleState, world: ModifierSettleWorld, traitsOf: HolderStatTraits): ModifierSettleResult {
  const effects = effectsById(world.effects);
  const ledger: ModifierLedger = { ...state.ledger };
  let entityStats = state.entityStats;
  const events: EffectEvent[] = [];
  const diagnostics: string[] = [];
  const playerDiagnostics: string[] = [];
  const report = (line: string, effect?: Effect) => {
    diagnostics.push(line);
    if (!effect?.hidden) playerDiagnostics.push(line);
  };
  /** The name and Hidden mark an event of `copy` carries; the name is the copy's face (R15). */
  const eventSource = (effect: Effect | undefined, copy: CopySource) =>
    ({ effectName: copyName(effect, copy, world.items), ...(effect?.hidden && { hidden: true as const }) });
  const ended: EndedCopy[] = [];

  /** Re-derives one holder's bounds under the copies now in `ledger`, then lands `deltas`. `rebase` first moves
   *  stats' bases for good. */
  const settleHolder = (
    holderId: string, deltas: Map<string, number>, followCap: boolean, rebase: (stats: PlayerStat[]) => PlayerStat[] = (stats) => stats,
  ): Record<string, number> => {
    const stats = entityStats[holderId];
    if (!stats) return {};
    const derived = deriveEffectiveStats(withModifierDeltas(rebase(stats), modifierBoundDeltas(ledger[holderId] ?? [], effects)), traitsOf(holderId));
    const next = settleValues(stats, derived, deltas, followCap);
    entityStats = { ...entityStats, [holderId]: next };
    return movement(stats, next);
  };
  const statName = (holderId: string, statId: string) => entityStats[holderId]?.find((s) => s.id === statId)?.name ?? statId;
  const has = (holderId: string, statId: string) => !!entityStats[holderId]?.some((s) => s.id === statId);
  /** Logs `moved` and each bound row at `scale` times its amount. */
  const logMoves = (
    effect: Effect | undefined, copy: CopySource, holderId: string, moved: Record<string, number>, bounds: readonly EffectStatRow[], scale: number,
  ) => {
    const source = eventSource(effect, copy);
    for (const [statId, amount] of Object.entries(moved)) events.push({ kind: 'change', ...source, statName: statName(holderId, statId), facet: 'value', amount });
    for (const row of bounds) events.push({ kind: 'change', ...source, statName: statName(holderId, row.statId), facet: row.facet, amount: scale * row.amount });
  };
  const instantTraits: EffectTraitHold[] = [];
  const boundRows = (effect: Effect | undefined, holderId: string) =>
    (effect?.statRows ?? []).filter((row) => row.facet !== 'value' && has(holderId, row.statId));

  const endCopy = (holderId: string, copy: ModifierCopy) => {
    const rest = (ledger[holderId] ?? []).filter((held) => held.copyId !== copy.copyId);
    if (rest.length) ledger[holderId] = rest;
    else delete ledger[holderId];
    const effect = effects.get(copy.origin.effectId);
    const bounds = boundRows(effect, holderId);
    const moved = settleHolder(holderId, negated(Object.entries(copy.values)), false);
    events.push({ kind: 'ended', ...eventSource(effect, copy) });
    logMoves(effect, copy, holderId, moved, bounds, -powerOf(copy));
    ended.push({ holderId, copyId: copy.copyId, effectId: copy.origin.effectId });
  };

  // Soonest end first, so the log reads in story order.
  const ending: [string, ModifierCopy][] = [];
  const named = new Set(state.end ?? []);
  for (const [holderId, copies] of Object.entries(ledger)) {
    for (const copy of copies) {
      const due = copy.endsAt !== undefined && state.now >= copy.endsAt;
      if (due && (state.expire || named.has(copy.copyId))) ending.push([holderId, copy]);
    }
  }
  ending.sort(([, a], [, b]) => (a.endsAt ?? Infinity) - (b.endsAt ?? Infinity));
  for (const [holderId, copy] of ending) endCopy(holderId, copy);

  const apply = (application: EffectApplication) => {
    const effect = effects.get(application.effectId);
    if (!effect) {
      report(`No Effect ${application.effectId}`);
      return;
    }
    const { holderId } = application;
    const power = powerOf(application);
    const duration = application.duration ?? effect.duration;
    const source = application.source ?? {};
    const rowsHeld = (rows: readonly EffectStatRow[], diagnose: boolean) => rows.filter((row) => {
      if (has(holderId, row.statId)) return true;
      if (diagnose) report(`Effect ${effect.name}: holder ${holderId} has no stat ${row.statId}`, effect);
      return false;
    });
    if (duration.kind === 'instant') {
      // Acts once and keeps no copy: bounds move the stats' bases, values move, traits are granted for good.
      const rows = rowsHeld(effect.statRows, true);
      const bounds = rows.filter((row) => row.facet !== 'value');
      const rebase = (stats: PlayerStat[]) => stats.map((stat) => {
        const own = bounds.filter((row) => row.statId === stat.id);
        if (!own.length) return stat;
        const sum = (facet: ItemStatFacet) => own.filter((row) => row.facet === facet).reduce((n, row) => n + row.amount * power, 0);
        return {
          ...stat,
          baseMin: (stat.baseMin ?? stat.min) + sum('min'),
          baseMax: (stat.baseMax ?? stat.max) + sum('max'),
          baseRegen: (stat.baseRegen ?? stat.regen ?? 0) + sum('regen'),
        };
      });
      const moved = settleHolder(holderId, valueDeltas(rows, power), true, rebase);
      logMoves(effect, source, holderId, moved, bounds, power);
      for (const row of effect.traitRows) {
        if (row.traitId) instantTraits.push({ holderId, traitId: row.traitId, effectName: effect.name, ...(effect.hidden && { hidden: true as const }) });
      }
      return;
    }
    // Expiry comes before applications: the holder's copies of it whose end time `now` reached end first (R30).
    for (const due of (ledger[holderId] ?? []).filter((copy) => copy.origin.effectId === effect.id && copy.endsAt !== undefined && state.now >= copy.endsAt)) {
      endCopy(holderId, due);
    }
    const endsAt = durationEnd(duration, state.now);
    const copies = ledger[holderId] ?? [];
    // One chain per source under the per-source switch, else one for the holder.
    const own = copies.filter((copy) => copy.origin.effectId === effect.id && (!effect.perSource || copy.from === application.from));
    const held = effect.stackMode === 'stack' ? undefined : own[0];
    if (held) {
      const heldPower = powerOf(held);
      // A weaker application is refused.
      if (power < heldPower) return;
      let next: ModifierCopy = held;
      if (held.endsAt !== undefined) {
        const end = effect.stackMode === 'extend' ? durationEnd(duration, held.endsAt) : endsAt;
        const { endsAt: _was, ...rest } = held;
        next = { ...rest, ...(end !== undefined && { endsAt: end }) };
      }
      if (power > heldPower) {
        const { power: _old, ...rest } = next;
        next = { ...rest, ...(power !== 1 && { power }) };
      }
      ledger[holderId] = copies.map((copy) => (copy === held ? next : copy));
      if (power > heldPower) {
        // The stronger copy moves the difference and records what actually moved, so its end reverses exactly that.
        const rows = rowsHeld(effect.statRows, false);
        const moved = settleHolder(holderId, valueDeltas(rows, power - heldPower), true);
        const values = { ...next.values };
        for (const [statId, amount] of Object.entries(moved)) values[statId] = (values[statId] ?? 0) + amount;
        const upgraded = { ...next, values };
        ledger[holderId] = ledger[holderId].map((copy) => (copy === next ? upgraded : copy));
        logMoves(effect, upgraded, holderId, moved, rows.filter((row) => row.facet !== 'value'), power - heldPower);
      }
      return;
    }
    // Made before the cap ends any copy, so the new copy never takes the id of one it replaces.
    const copyId = copyIdFor(copies, holderId, effect.id, state.now);
    if (effect.stackMode === 'stack' && effect.maxCopies) {
      // Ledger order is the order copies started in.
      for (const oldest of own.slice(0, Math.max(0, own.length - effect.maxCopies + 1))) endCopy(holderId, oldest);
    }
    const rows = rowsHeld(effect.statRows, true);
    const copy: ModifierCopy = {
      copyId, origin: { kind: 'effect', effectId: effect.id }, startedAt: state.now,
      ...(endsAt !== undefined && { endsAt }), ...(power !== 1 && { power }), ...(application.from !== undefined && { from: application.from }), values: {},
      ...(source.itemId && { itemId: source.itemId }), ...storedSighting(source),
    };
    ledger[holderId] = [...(ledger[holderId] ?? []), copy];
    const values = settleHolder(holderId, valueDeltas(rows, power), true);
    ledger[holderId] = ledger[holderId].map((c) => (c === copy ? { ...copy, values } : c));
    events.push({ kind: 'started', ...eventSource(effect, copy) });
    logMoves(effect, copy, holderId, values, rows.filter((row) => row.facet !== 'value'), power);
  };
  const removeWhere = (holderId: string, match: (effect: Effect | undefined) => boolean) => {
    for (const copy of ledger[holderId] ?? []) if (match(effects.get(copy.origin.effectId))) endCopy(holderId, copy);
  };

  for (const application of state.applications ?? []) apply(application);
  for (const write of state.writes ?? []) {
    if (write.kind === 'apply') apply(write);
    else if (write.kind === 'remove') removeWhere(write.holderId, (effect) => effect?.id === write.effectId);
    else removeWhere(write.holderId, (effect) => !!effect && hasTag(effect, write.tag));
  }

  return { ledger, entityStats, events, diagnostics, playerDiagnostics, ended, instantTraits };
}

/**
 * `ledger` with what the applications made at `from` since `before` set, moved to `to`: new copies' start and
 * end, and Refresh end times. An Extend's end reads the held copy, never the clock, so it stays (R32).
 */
export function retimeCopies(
  ledger: ModifierLedger, before: ModifierLedger | undefined, from: number, to: number, effects: readonly Effect[] | undefined,
): ModifierLedger {
  const shift = to - from;
  if (!shift) return ledger;
  const extendIds = new Set((effects ?? []).filter((effect) => effect.stackMode === 'extend').map((effect) => effect.id));
  let changed = false;
  const retimed = Object.fromEntries(Object.entries(ledger).map(([holderId, copies]) => [holderId, copies.map((copy) => {
    const prior = before?.[holderId]?.find((earlier) => earlier.copyId === copy.copyId);
    const started = !prior && copy.startedAt === from;
    const refreshed = !!prior && copy.endsAt !== prior.endsAt && !extendIds.has(copy.origin.effectId);
    if (!started && !refreshed) return copy;
    changed = true;
    return {
      ...copy, ...(started && { startedAt: to }), ...(copy.endsAt !== undefined && { endsAt: copy.endsAt + shift }),
    };
  })]));
  return changed ? retimed : ledger;
}

/** The log line for one event: "Blessed started", "Blessed: Strength +2". Null when a change rounds to nothing. */
export function effectEventLine(event: EffectEvent, resolve: (text: string) => string = (text) => text): string | null {
  const name = resolve(event.effectName);
  if (event.kind !== 'change') return `${name} ${event.kind}`;
  const amount = formatStatDelta(event.amount);
  return amount === null ? null : `${name}: ${FACET_LABEL[event.facet](resolve(event.statName))} ${amount}`;
}

/** One settle's lines in the player's log: each event, then each diagnostic, none from a Hidden Effect. */
export const effectLog = (result: Pick<ModifierSettleResult, 'events' | 'playerDiagnostics'>, resolve?: (text: string) => string): string[] => [
  ...result.events.flatMap((event) => (event.hidden ? [] : effectEventLine(event, resolve) ?? [])),
  ...result.playerDiagnostics,
];

/** One trait an Effect Copy holds on its holder. */
export interface EffectTraitHold {
  holderId: string;
  traitId: string;
  effectName: string;
  /** Only Hidden Effects hold it, so the player's log never names one. */
  hidden?: true;
}

/** The traits the copies in `ledger` hold, one per holder and trait. A visible Effect's hold wins over a Hidden one's. */
export function effectTraitHolds(ledger: ModifierLedger | undefined, effects: readonly Effect[] | undefined): EffectTraitHold[] {
  const byId = effectsById(effects);
  const holds = new Map<string, EffectTraitHold>();
  for (const [holderId, copies] of Object.entries(ledger ?? {})) {
    for (const copy of copies) {
      const effect = byId.get(copy.origin.effectId);
      if (!effect) continue;
      for (const row of effect.traitRows) {
        const key = `${holderId}:${row.traitId}`;
        const held = holds.get(key);
        if (!row.traitId || (held && (!held.hidden || effect.hidden))) continue;
        holds.set(key, { holderId, traitId: row.traitId, effectName: effect.name, ...(effect.hidden && { hidden: true as const }) });
      }
    }
  }
  return [...holds.values()];
}

/** One held Effect as the Effects list shows it. */
export interface EffectView {
  key: string;
  name: string;
  /** "Strength +2, Max Health +5, Hasted"; empty when it has no row. */
  summary: string;
  /** Null = Permanent. */
  hoursLeft: number | null;
}

const hoursLeftOf = (copy: ModifierCopy, now: number): number | null => (copy.endsAt === undefined ? null : Math.max(0, copy.endsAt - now));

/** The sooner of two times left; null (Permanent) is last. */
const soonerLeft = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));

/** The visible Effects `holderIds` hold, one row per holder, Effect and shown face, soonest end first, Permanent
 *  last. A row of several copies counts them in its name, totals their stat rows and lists each trait once.
 *  `statName` and `traitName` name a holder's stat and trait; `items` give a copy's unidentified face. */
export function effectViews(
  ledger: ModifierLedger | undefined, effects: readonly Effect[] | undefined, holderIds: readonly string[], now: number,
  statName: (holderId: string, statId: string) => string, items: readonly Item[] = [],
  traitName: (holderId: string, traitId: string) => string = (_holder, traitId) => traitId,
): EffectView[] {
  const byId = effectsById(effects);
  const groups = new Map<string, { holderId: string; effect: Effect; name: string; copies: number; power: number; hoursLeft: number | null }>();
  for (const holderId of holderIds) {
    for (const copy of ledger?.[holderId] ?? []) {
      const effect = byId.get(copy.origin.effectId);
      if (!effect || effect.hidden) continue;
      const name = copyName(effect, copy, items);
      const key = JSON.stringify([holderId, effect.id, name]);
      const group = groups.get(key);
      const left = hoursLeftOf(copy, now);
      if (!group) groups.set(key, { holderId, effect, name, copies: 1, power: powerOf(copy), hoursLeft: left });
      else groups.set(key, { ...group, copies: group.copies + 1, power: group.power + powerOf(copy), hoursLeft: soonerLeft(group.hoursLeft, left) });
    }
  }
  return [...groups].map(([key, { holderId, effect, name, copies, power, hoursLeft }]) => {
    const summary = [
      ...effect.statRows.flatMap((row) => {
        const amount = formatStatDelta(row.amount * power);
        return amount === null || !row.statId ? [] : [`${FACET_LABEL[row.facet](statName(holderId, row.statId))} ${amount}`];
      }),
      ...effect.traitRows.flatMap((row) => (row.traitId ? [traitName(holderId, row.traitId)] : [])),
    ].join(', ');
    return { key, name: copies > 1 ? `${name} ×${copies}` : name, summary, hoursLeft };
  }).sort(soonestEnd);
}

/** One held Effect as a script reads it: a holder's copies of it grouped. */
export interface HeldEffectRow {
  name: string;
  tags: readonly string[];
  /** Hours until its soonest copy ends; null = Permanent. */
  hoursLeft: number | null;
  copies: number;
}

/** A holder's copies grouped by Effect, soonest end first, Permanent last. A copy of a deleted Effect is left out. */
export function heldEffectRows(copies: readonly ModifierCopy[], effects: ReadonlyMap<string, Effect>, now: number, nameOf: (effect: Effect) => string = (e) => e.name): HeldEffectRow[] {
  const rows = new Map<string, HeldEffectRow>();
  for (const copy of copies) {
    const effect = effects.get(copy.origin.effectId);
    if (!effect) continue;
    const left = hoursLeftOf(copy, now);
    const row = rows.get(effect.id);
    if (!row) rows.set(effect.id, { name: nameOf(effect), tags: effect.tags ?? [], hoursLeft: left, copies: 1 });
    else rows.set(effect.id, { ...row, copies: row.copies + 1, hoursLeft: soonerLeft(row.hoursLeft, left) });
  }
  return [...rows.values()].sort((a, b) => (a.hoursLeft ?? Infinity) - (b.hoursLeft ?? Infinity));
}
