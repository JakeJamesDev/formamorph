/**
 * The Modifier settle: every change to the Modifier copies holders hold. Named Effects' copies, timed plain item rows'
 * copies and the copies of item sources held while their Item Instances hold all live in one ledger. It ends copies,
 * refreshes them and starts them against the story clock, and brings held copies in line with their sources. A copy
 * records the value it moved and its end reverses only that (item rule Q6); min, max and regen derive from the copies
 * in force through one Modifier delta per stat and are never written into stats. Instant rows move bounds into the
 * stats' bases for good and keep no copy. Pure.
 */
import { deriveEffectiveStats, movement, negated, settleValues } from '@/lib/traitRuntime';
import { formatStatDelta } from '@/lib/statBar';
import { clamp } from '@/lib/utils';
import { effectStatRows, effectTraitRows, hasTag } from '@/lib/effects';
import { facetLabel } from '@/lib/inventory/effects';
import { i18n } from '@/i18n/instance';
import type { SlotOwner } from '@/lib/bodies';
import { faceName, storedSighting, type StoredSighting } from '@/lib/items';
import { addBoundDeltas } from '@/lib/modifierDelta';
import { FLOAT_TOLERANCE } from '@/lib/statTerms';
import type {
  CodeBounds, Effect, HeldItemSource, HeldSource, ModifierCopy, ModifierLedger, EntityStatValues, Item, ItemEffectDuration, ItemStatFacet, PlayerStat,
  BodyModifierRow, StatModifierRow, Trait, TraitModifierRow,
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

/** One item's plain rows acting once on a holder: Instant rows act for good, timed rows start a copy each. Instant
 *  trait rows are the grants' to hold, and Instant Body rows the inventory settle's. */
export interface RowApplication {
  holderId: string;
  itemId: string;
  rows: readonly (StatModifierRow | TraitModifierRow | BodyModifierRow)[];
  /** How the Item Instance looked. */
  sighting: StoredSighting;
}

/** An item source whose stat rows should be in force on a holder. */
export interface HeldWant {
  holderId: string;
  source: HeldItemSource;
  sighting: StoredSighting;
  /** The source's stat rows this holder takes. Absent = all of them. */
  rowIds?: readonly string[];
}

/** An item's or a trait's Apply Effect row whose Effect Copy should be held on a holder while the source holds. */
export interface HeldEffectWant {
  holderId: string;
  source: HeldSource;
  sighting: StoredSighting;
  rowId: string;
  effectId: string;
  /** Absent = 1. */
  power?: number;
}

/** What an Instant write came from. A script's `name` is what owns it; a world-level script has none. */
export type InstantSource = { kind: 'ai' } | { kind: 'regen' } | { kind: 'script'; name?: string } | { kind: 'skill'; name: string };

/** One Instant Modifier write on a holder's stats: it acts once and keeps no copy. */
export interface InstantWrite {
  holderId: string;
  source: InstantSource;
  /** Stat id → max delta, moved into the stat's base for good. Lands before `values`. */
  maxes?: Readonly<Record<string, number>>;
  /** Stat id → the value a script set it to; it moves by the difference. Lands before `values`. */
  sets?: Readonly<Record<string, number>>;
  /** Stat id → value delta. */
  values?: Readonly<Record<string, number>>;
}

/** One script write, which the settle lands in call order after the applications. */
export type EffectWrite =
  | ({ kind: 'apply' } & EffectApplication)
  | { kind: 'remove'; holderId: string; effectId: string }
  | { kind: 'removeTag'; holderId: string; tag: string };

/** One script call that writes an Effect, by the holder it names; the inventory settle finds the holder's stat owner. */
export type EffectCodeWrite = {
  /** How many item calls its Script made before it, the skipped ones included. Absent ⇒ it lands after all of them, as an older save's does. */
  itemCallsBefore?: number;
} & (
  | { kind: 'apply'; effectId: string; holder: SlotOwner; duration?: ItemEffectDuration; power?: number; from?: SlotOwner }
  | { kind: 'remove'; effectId: string; holder: SlotOwner }
  | { kind: 'removeTag'; tag: string; holder: SlotOwner }
);

/** The item behind a copy and the face its Item Instance showed (R15). */
export type CopySource = Pick<ModifierCopy, 'itemId' | 'hidden' | 'unidentified'>;

export interface ModifierSettleState {
  ledger: ModifierLedger | undefined;
  entityStats: EntityStatValues;
  /** The story clock's `gameTime`: what applications start from and what expiry reads. */
  now: number;
  /** End every copy whose end time `now` has reached. Only the Turn Landing expires. */
  expire?: boolean;
  /** Copy ids to end, as a landing's expiry names them. A named copy ends only while `now` still reaches its end
   *  time, so a copy that a Refresh or Extend moved meanwhile holds (R30). */
  end?: readonly string[];
  /** Every item source whose stat rows should hold. Absent = the held stat copies stay as they are. */
  held?: readonly HeldWant[];
  /** Every Apply Effect row an item source should hold. Absent = the item-held Effect Copies stay as they are. */
  heldEffects?: readonly HeldEffectWant[];
  /** Every Apply Effect row a trait in force should hold. Absent = the trait-held Effect Copies stay as they are. */
  traitEffects?: readonly HeldEffectWant[];
  applications?: readonly EffectApplication[];
  /** Plain item rows acting once, after `applications`. */
  rowApplications?: readonly RowApplication[];
  /** AI, regen and script stat writes, after `rowApplications`, in order, on the stats as they stand. */
  instants?: readonly InstantWrite[];
  /** Script writes, landed last. */
  writes?: readonly EffectWrite[];
}

export interface ModifierSettleWorld {
  effects?: readonly Effect[];
  /** The items whose rows item copies move, and whose faces copies go by. */
  items?: readonly Item[];
  /** How a diagnostic names a holder, a stat and a trait. Absent ⇒ by id. */
  names?: SettleNames;
}

export interface SettleNames {
  holder: (id: string) => string;
  /** Null for a Hidden stat, which the player's log never names. */
  stat: (id: string) => string | null;
  /** Null for a Hidden trait, which the player's log never names. */
  trait: (id: string) => string | null;
}

/** Each holder's stat traits in force, which bounds derive from. */
export type HolderStatTraits = (holderId: string) => readonly Trait[];

/** One thing a settle did, in order, for the log. `hidden` marks a Hidden Effect's, which the player's log drops. */
export type EffectEvent = { effectName: string; hidden?: true } & (
  | { kind: 'started' | 'ended' | 'tooWeak'; holderId: string }
  | {
    kind: 'change'; holderId: string; statId: string; statName: string; facet: ItemStatFacet; amount: number; source?: InstantSource;
    /** A copy's end reversing what it moved. */
    ending?: true;
  });

/** One copy that ended. */
export interface EndedCopy {
  holderId: string;
  copyId: string;
  /** Absent for a copy no named Effect made. */
  effectId?: string;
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
  /** The timed applications that left their holder no stronger in the Effect: refused, renewed at the same power, or
   *  swapped for a copy that ended. */
  unmoved: EffectApplication[];
}

// eslint-disable-next-line no-restricted-syntax -- stat facet ids
const BOUND_FACETS = ['min', 'max', 'regen'] as const;

/** The diagnostic for a Skill's cost or row on a stat `holder` lacks. */
export const skillNoStatLine = (skill: string, holder: string, stat: string): string =>
  i18n.t(($) => $.game.modifierSettle.skillHolderNoStat, { skill, holder, stat });

/** The name a copy of a deleted Effect goes by. */
const goneName = (): string => i18n.t(($) => $.game.modifierSettle.goneEffect);

/** The name a copy of a deleted or hidden item goes by. */
export const hiddenItemName = (): string => i18n.t(($) => $.game.modifierSettle.hiddenItem);

/** The name an Instant write's events go by; empty for a world-level script. */
export const instantName = (source: InstantSource): string => {
  switch (source.kind) {
    case 'ai': return i18n.t(($) => $.game.modifierSettle.narration);
    case 'regen': return i18n.t(($) => $.game.modifierSettle.regen);
    default: return source.name ?? '';
  }
};

/** The source a trait grant names in the Logs panel. */
const effectSource = (name: string): string => i18n.t(($) => $.game.modifierSettle.effectSource, { name });
const itemSource = (name: string): string => i18n.t(($) => $.game.modifierSettle.itemSource, { name });

/** The authored Effects and items a settle reads, by id. */
export interface ModifierLookup {
  effects: ReadonlyMap<string, Effect>;
  items: ReadonlyMap<string, Item>;
}

export const lookupOf = (world: ModifierSettleWorld): ModifierLookup =>
  ({ effects: effectsById(world.effects), items: new Map((world.items ?? []).map((item) => [item.id, item])) });

/** The named Effect a copy is of, if any. */
export const effectIdOf = (copy: Pick<ModifierCopy, 'origin'>): string | undefined => (copy.origin.kind === 'effect' ? copy.origin.effectId : undefined);

/** The named Effect a copy is of, if it is one and the Effect still exists. */
export const effectOfCopy = (copy: Pick<ModifierCopy, 'origin'>, effects: ReadonlyMap<string, Effect>): Effect | undefined => {
  const effectId = effectIdOf(copy);
  return effectId === undefined ? undefined : effects.get(effectId);
};

/** A copy that holds while its item source or trait holds, rather than until an end time. */
export const isHeldCopy = (copy: Pick<ModifierCopy, 'origin'>): boolean =>
  copy.origin.kind === 'held' || copy.origin.kind === 'trait' || (copy.origin.kind === 'effect' && !!copy.origin.held);

/** The name a copy goes by: "An item" from a hidden Item Instance, the item's unidentified face from an unidentified one,
 *  else its Effect's name. */
export function copyName(effect: Pick<Effect, 'name'> | undefined, copy: CopySource, items: readonly Pick<Item, 'id' | 'name' | 'unidentifiedName'>[] = []): string {
  if (copy.hidden) return hiddenItemName();
  const item = copy.unidentified ? items.find((candidate) => candidate.id === copy.itemId) : undefined;
  return item ? faceName(item, true) : effect?.name ?? goneName();
}

/** The name any copy goes by: an Effect Copy's as `copyName` gives it, an item row's or held source's its item's face. */
export function anyCopyName(copy: ModifierCopy, lookup: ModifierLookup): string {
  const effectId = effectIdOf(copy);
  if (effectId !== undefined) return copyName(lookup.effects.get(effectId), copy, [...lookup.items.values()]);
  const item = copy.itemId === undefined ? undefined : lookup.items.get(copy.itemId);
  return copy.hidden || !item ? hiddenItemName() : faceName(item, !!copy.unidentified);
}

/** The authored Effects by id. */
export const effectsById = (effects: readonly Effect[] | undefined): Map<string, Effect> => new Map((effects ?? []).map((effect) => [effect.id, effect]));

const durationEnd = (duration: ItemEffectDuration, now: number): number | undefined =>
  (duration.kind === 'time' ? now + duration.hours : undefined);

/** A plain row's span in hours, or null when it acts at once. */
export const plainHours = (row: Pick<StatModifierRow, 'duration'>): number | null =>
  (row.duration?.kind === 'time' && row.duration.hours > 0 ? row.duration.hours : null);

type StatRowLike = Pick<StatModifierRow, 'id' | 'statId' | 'facet' | 'amount'>;

/** The stat rows a copy moves and the factor its amounts take. A copy whose source is gone moves none, and a trait's
 *  copy none: its trait's bounds derive from the traits in force. */
export function copyStatRows(copy: Pick<ModifierCopy, 'origin' | 'power'>, lookup: ModifierLookup): { rows: readonly StatRowLike[]; scale: number } {
  const { origin } = copy;
  if (origin.kind === 'effect') return { rows: effectStatRows(lookup.effects.get(origin.effectId)), scale: powerOf(copy) };
  if (origin.kind === 'trait') return { rows: [], scale: 1 };
  const rows = lookup.items.get(origin.itemId)?.modifiers ?? [];
  const stat = (row: (typeof rows)[number]): row is StatModifierRow & { when: typeof row.when } => row.kind === 'stat';
  if (origin.kind === 'row') return { rows: rows.filter((row) => row.id === origin.rowId).filter(stat), scale: 1 };
  return { rows: rows.filter((row) => row.when === origin.when).filter(stat), scale: 1 };
}

/** The trait ids a copy holds on its holder. A held stat copy holds none: its source's trait rows are grants. */
export function copyTraitIds(copy: ModifierCopy, lookup: ModifierLookup): string[] {
  const { origin } = copy;
  if (origin.kind === 'effect') return effectTraitRows(lookup.effects.get(origin.effectId)).map((row) => row.traitId);
  if (origin.kind !== 'row') return [];
  const row = lookup.items.get(origin.itemId)?.modifiers.find((one) => one.id === origin.rowId);
  return row?.kind === 'trait' && row.traitId ? [row.traitId] : [];
}

/** What one holder's copies add to each bound, by stat id. */
export function modifierBoundDeltas(copies: readonly ModifierCopy[], lookup: ModifierLookup): Map<string, CodeBounds> {
  const out = new Map<string, CodeBounds>();
  for (const copy of copies) {
    const { rows, scale } = copyStatRows(copy, lookup);
    addBoundDeltas(out, rows, scale);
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

const valueDeltas = (rows: readonly StatRowLike[], power: number): Map<string, number> => {
  const out = new Map<string, number>();
  for (const row of rows) if (row.facet === 'value') out.set(row.statId, (out.get(row.statId) ?? 0) + row.amount * power);
  return out;
};

/** `stats` with the bound rows' amounts at `power` moved into their bases for good. */
const rebased = (stats: PlayerStat[], bounds: readonly StatRowLike[], power: number): PlayerStat[] => stats.map((stat) => {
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

/** A copy id no copy of the holder has: the holder, the source and the start time, so a replay makes the same one. */
export function copyIdFor(copies: readonly ModifierCopy[], holderId: string, sourceId: string, now: number): string {
  const base = `${holderId}:${sourceId}:${now}`;
  let id = base;
  for (let n = 2; copies.some((copy) => copy.copyId === id); n += 1) id = `${base}:${n}`;
  return id;
}

/** The key a held source goes by within one holder. */
const heldParts = (source: HeldSource, rowId?: string): string[] => (source.when === 'trait'
  // eslint-disable-next-line i18next/no-literal-string -- a held source's key part
  ? ['trait', source.ownerId ?? '', source.traitId, rowId ?? '']
  : [source.itemId, source.when, source.when === 'equipped' ? source.instanceId : '', rowId ?? '']);
const heldKey = (source: HeldSource, rowId?: string): string => heldParts(source, rowId).join('\u0000');

/** The copy id a held source's copy goes by; a save conversion makes the same one. */
// eslint-disable-next-line i18next/no-literal-string -- a stored copy id
export const heldCopyId = (source: HeldSource, rowId?: string): string => `held:${heldParts(source, rowId).join(':')}`;

/** The held source a copy holds under, as `heldKey` reads it; null for a copy with an end. */
const copyHeldKey = (copy: ModifierCopy): string | null => {
  const { origin } = copy;
  if (origin.kind === 'held') return heldKey(origin);
  // eslint-disable-next-line i18next/no-literal-string -- a lookup key
  if (origin.kind === 'effect' && origin.held) return `effect\u0000${origin.effectId}\u0000${heldKey(origin.held, origin.held.rowId)}`;
  return null;
};

/** A held source as a copy's origin stores it. */
function heldSource(source: HeldItemSource): HeldItemSource;
function heldSource(source: HeldSource): HeldSource;
function heldSource(source: HeldSource): HeldSource {
  if (source.when === 'trait') return { when: 'trait', ownerId: source.ownerId, traitId: source.traitId };
  return source.when === 'equipped' ? { itemId: source.itemId, when: 'equipped', instanceId: source.instanceId } : { itemId: source.itemId, when: 'owned' };
}

/** Whether a copy is an Effect Copy held by a trait. */
export const isTraitHeldCopy = (copy: Pick<ModifierCopy, 'origin'>): boolean => copy.origin.kind === 'effect' && copy.origin.held?.when === 'trait';

/**
 * Ends the copies `state` names or whose end time has come, brings held copies in line with their sources, applies each
 * Effect application and each plain row, then lands each script write in order: an apply as an application, a removal
 * by Effect or by tag as an end. Power multiplies every stat amount. An Instant application acts once and keeps no copy.
 * A second application of a held Effect, within its source's chain under the per-source switch, follows its stack mode:
 * Refresh restarts the end time, Extend adds the new duration to it, and Stack starts another copy, ending the oldest
 * ones that its cap leaves no room for. Under Refresh and Extend a weaker application is refused, a stronger one takes
 * over the copy's power, a Permanent copy stays Permanent, and a Permanent application makes a timed copy Permanent. A
 * timed plain row starts a copy each time. A held copy stands apart from every chain and from script removal. A row
 * naming a stat the holder lacks is skipped with a diagnostic. Never changes its inputs.
 */
export function settleModifiers(state: ModifierSettleState, world: ModifierSettleWorld, traitsOf: HolderStatTraits): ModifierSettleResult {
  const lookup = lookupOf(world);
  const { effects, items } = lookup;
  const ledger: ModifierLedger = { ...state.ledger };
  let entityStats = state.entityStats;
  const events: EffectEvent[] = [];
  const diagnostics: string[] = [];
  const playerDiagnostics: string[] = [];
  const unmoved: EffectApplication[] = [];
  const report = (line: string, hidden?: boolean) => {
    diagnostics.push(line);
    if (!hidden) playerDiagnostics.push(line);
  };
  /** Reports that `holderId` has no stat `statId`, as `line` words it. */
  const reportNoStat = (holderId: string, statId: string, line: (names: { holder: string; stat: string }) => string, hidden?: boolean) => {
    const { names } = world;
    const stat = names ? names.stat(statId) : statId;
    report(line({ holder: names?.holder(holderId) ?? holderId, stat: stat ?? statId }), hidden || stat === null);
  };
  const effectOf = (copy: ModifierCopy) => effectOfCopy(copy, effects);
  /** The name and Hidden mark an event of `copy` carries; the name is the copy's face (R15). */
  const eventSource = (copy: ModifierCopy) => {
    const effect = effectOf(copy);
    return { effectName: anyCopyName(copy, lookup), ...(effect?.hidden && { hidden: true as const }) };
  };
  const ended: EndedCopy[] = [];
  const instantTraits: EffectTraitHold[] = [];

  /** Re-derives one holder's bounds under the copies now in `ledger`, then lands `deltas`. `rebase` first moves
   *  stats' bases for good. */
  const settleHolder = (
    holderId: string, deltas: Map<string, number>, followCap: boolean, rebase: (stats: PlayerStat[]) => PlayerStat[] = (stats) => stats,
  ): Record<string, number> => {
    const stats = entityStats[holderId];
    if (!stats) return {};
    const derived = deriveEffectiveStats(withModifierDeltas(rebase(stats), modifierBoundDeltas(ledger[holderId] ?? [], lookup)), traitsOf(holderId));
    const next = settleValues(stats, derived, deltas, followCap);
    entityStats = { ...entityStats, [holderId]: next };
    return movement(stats, next);
  };
  const statName = (holderId: string, statId: string) => entityStats[holderId]?.find((s) => s.id === statId)?.name ?? statId;
  /** A hidden stat's change goes unlogged, as a Hidden Effect's does. */
  const hiddenStat = (holderId: string, statId: string) => !!entityStats[holderId]?.find((s) => s.id === statId)?.hidden && { hidden: true as const };
  const has = (holderId: string, statId: string) => !!entityStats[holderId]?.some((s) => s.id === statId);
  /** Logs `moved` and each bound row at `scale` times its amount, under `source`. */
  const logMoves = (
    source: Pick<EffectEvent, 'effectName' | 'hidden'>, holderId: string, moved: Record<string, number>, bounds: readonly StatRowLike[], scale: number,
    ending = false,
  ) => {
    const face = { kind: 'change' as const, ...source, holderId, ...(ending && { ending: true as const }) };
    for (const [statId, amount] of Object.entries(moved)) {
      events.push({ ...face, ...hiddenStat(holderId, statId), statId, statName: statName(holderId, statId), facet: 'value', amount });
    }
    for (const row of bounds) {
      events.push({ ...face, ...hiddenStat(holderId, row.statId), statId: row.statId, statName: statName(holderId, row.statId), facet: row.facet, amount: scale * row.amount });
    }
  };
  const boundRows = (copy: ModifierCopy, holderId: string) =>
    copyStatRows(copy, lookup).rows.filter((row) => row.facet !== 'value' && has(holderId, row.statId));
  /** The item rows whose stat the holder has; the rest get a diagnostic under the name the player sees. */
  const itemRowsHeld = <T extends StatRowLike>(holderId: string, itemId: string, rows: readonly T[], sighting: StoredSighting): T[] => rows.filter((row) => {
    if (has(holderId, row.statId)) return true;
    const item = items.get(itemId);
    if (item) {
      const face = sighting.hidden ? hiddenItemName() : faceName(item, !!sighting.unidentified);
      reportNoStat(holderId, row.statId, (names) => i18n.t(($) => $.game.modifierSettle.itemOwnerNoStat, { item: face, ...names }));
    }
    return false;
  });

  const remove = (holderId: string, copyId: string) => {
    const rest = (ledger[holderId] ?? []).filter((held) => held.copyId !== copyId);
    if (rest.length) ledger[holderId] = rest;
    else delete ledger[holderId];
  };
  const endCopy = (holderId: string, copy: ModifierCopy) => {
    remove(holderId, copy.copyId);
    const bounds = boundRows(copy, holderId);
    const moved = settleHolder(holderId, negated(Object.entries(copy.values)), false);
    const effectId = effectIdOf(copy);
    if (effectId !== undefined) events.push({ kind: 'ended', ...eventSource(copy), holderId });
    logMoves(eventSource(copy), holderId, moved, bounds, -copyStatRows(copy, lookup).scale, true);
    ended.push({ holderId, copyId: copy.copyId, ...(effectId !== undefined && { effectId }) });
  };
  /** Adds `copy` with no values yet, so the bounds derive under it, then lands its value rows and records what moved. */
  const startCopy = (holderId: string, copy: ModifierCopy, rows: readonly StatRowLike[], power: number): ModifierCopy => {
    ledger[holderId] = [...(ledger[holderId] ?? []), copy];
    const values = settleHolder(holderId, valueDeltas(rows, power), true);
    const started = { ...copy, values };
    ledger[holderId] = ledger[holderId].map((c) => (c === copy ? started : c));
    return started;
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

  /** Ends the held copies of one kind no want names, refreshes the face of those still wanted, and starts the rest. */
  const reconcileHeld = <W extends Pick<HeldWant, 'holderId' | 'sighting'>>(
    wants: readonly W[], owns: (copy: ModifierCopy) => boolean, keyOf: (want: W) => string, start: (want: W) => void,
  ) => {
    const wanted = new Map(wants.map((want) => [`${want.holderId}\u0001${keyOf(want)}`, want]));
    for (const [holderId, copies] of Object.entries({ ...ledger })) {
      for (const copy of copies) {
        const key = copyHeldKey(copy);
        if (key === null || !owns(copy)) continue;
        const want = wanted.get(`${holderId}\u0001${key}`);
        wanted.delete(`${holderId}\u0001${key}`);
        if (!want) {
          endCopy(holderId, copy);
          continue;
        }
        if (!!copy.hidden !== !!want.sighting.hidden || !!copy.unidentified !== !!want.sighting.unidentified) {
          const { hidden: _was, unidentified: _wasUnidentified, ...rest } = copy;
          ledger[holderId] = (ledger[holderId] ?? []).map((c) => (c === copy ? { ...rest, ...storedSighting(want.sighting) } : c));
        }
      }
    }
    for (const want of wanted.values()) start(want);
  };

  const startHeldEffect = (want: HeldEffectWant) => {
      const effect = effects.get(want.effectId);
      if (!effect) return;
      const { holderId } = want;
      const power = powerOf(want);
      const face = copyName(effect, { ...('itemId' in want.source && { itemId: want.source.itemId }), ...want.sighting }, world.items);
      const rows = effectStatRows(effect).filter((row) => {
        if (has(holderId, row.statId)) return true;
        reportNoStat(holderId, row.statId, (names) => i18n.t(($) => $.game.modifierSettle.effectHolderNoStat, { effect: face, ...names }), effect.hidden);
        return false;
      });
      const copy = startCopy(holderId, {
        copyId: heldCopyId(want.source, want.rowId),
        origin: { kind: 'effect', effectId: effect.id, held: { ...heldSource(want.source), rowId: want.rowId } },
        startedAt: state.now, ...(power !== 1 && { power }), from: holderId, values: {},
        ...('itemId' in want.source && { itemId: want.source.itemId }), ...storedSighting(want.sighting),
      }, rows, power);
      events.push({ kind: 'started', ...eventSource(copy), holderId });
      logMoves(eventSource(copy), holderId, copy.values, rows.filter((row) => row.facet !== 'value'), power);
  };
  // eslint-disable-next-line i18next/no-literal-string -- a lookup key
  const heldEffectKey = (want: HeldEffectWant) => `effect\u0000${want.effectId}\u0000${heldKey(want.source, want.rowId)}`;
  const isEffectCopy = (copy: ModifierCopy) => copy.origin.kind === 'effect';
  if (state.heldEffects) reconcileHeld(state.heldEffects, (copy) => isEffectCopy(copy) && !isTraitHeldCopy(copy), heldEffectKey, startHeldEffect);
  if (state.traitEffects) reconcileHeld(state.traitEffects, isTraitHeldCopy, heldEffectKey, startHeldEffect);

  if (state.held) {
    reconcileHeld(state.held, (copy) => copy.origin.kind === 'held', (want) => heldKey(want.source), (want) => {
      const { holderId, source } = want;
      const authored = (items.get(source.itemId)?.modifiers ?? []).filter((row): row is StatModifierRow & { when: typeof row.when } => row.kind === 'stat' && row.when === source.when && (!want.rowIds || want.rowIds.includes(row.id)));
      const rows = itemRowsHeld(holderId, source.itemId, authored, want.sighting);
      const copy = startCopy(holderId, {
        copyId: heldCopyId(source), origin: { kind: 'held', ...heldSource(source) },
        startedAt: state.now, values: {}, itemId: source.itemId, ...storedSighting(want.sighting),
      }, rows, 1);
      logMoves(eventSource(copy), holderId, copy.values, rows.filter((row) => row.facet !== 'value'), 1);
    });
  }

  const land = (application: EffectApplication) => {
    const effect = effects.get(application.effectId);
    if (!effect) {
      report(i18n.t(($) => $.game.modifierSettle.noEffect, { id: application.effectId }));
      return;
    }
    const { holderId } = application;
    const power = powerOf(application);
    const duration = application.duration ?? effect.duration;
    const source = application.source ?? {};
    const face = { effectName: copyName(effect, source, world.items), ...(effect.hidden && { hidden: true as const }) };
    const rowsHeld = (rows: readonly StatRowLike[], diagnose: boolean) => rows.filter((row) => {
      if (has(holderId, row.statId)) return true;
      if (diagnose) {
        reportNoStat(holderId, row.statId, (names) => i18n.t(($) => $.game.modifierSettle.effectHolderNoStat, { effect: face.effectName, ...names }), effect.hidden);
      }
      return false;
    });
    if (duration.kind === 'instant') {
      // Acts once and keeps no copy: bounds move the stats' bases, values move, traits are granted for good.
      const rows = rowsHeld(effectStatRows(effect), true);
      const bounds = rows.filter((row) => row.facet !== 'value');
      const moved = settleHolder(holderId, valueDeltas(rows, power), true, (stats) => rebased(stats, bounds, power));
      logMoves(face, holderId, moved, bounds, power);
      for (const row of effectTraitRows(effect)) {
        instantTraits.push({ holderId, traitId: row.traitId, sourceLabel: effectSource(face.effectName), ...(effect.hidden && { hidden: true as const }) });
      }
      return;
    }
    const chained = (copy: ModifierCopy) => copy.origin.kind === 'effect' && copy.origin.effectId === effect.id && !copy.origin.held;
    // Expiry comes before applications: the holder's copies of it whose end time `now` reached end first (R30).
    for (const due of (ledger[holderId] ?? []).filter((copy) => chained(copy) && copy.endsAt !== undefined && state.now >= copy.endsAt)) {
      endCopy(holderId, due);
    }
    const endsAt = durationEnd(duration, state.now);
    const copies = ledger[holderId] ?? [];
    // One chain per source under the per-source switch, else one for the holder.
    const own = copies.filter((copy) => chained(copy) && (!effect.perSource || copy.from === application.from));
    const held = effect.stackMode === 'stack' ? undefined : own[0];
    if (held) {
      const heldPower = powerOf(held);
      // A weaker application is refused.
      if (power < heldPower) {
        events.push({ kind: 'tooWeak', ...face, holderId });
        return;
      }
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
      next = { ...next, renewals: (held.renewals ?? 0) + 1 };
      ledger[holderId] = copies.map((copy) => (copy === held ? next : copy));
      if (power > heldPower) {
        // The stronger copy moves the difference and records what actually moved, so its end reverses exactly that.
        const rows = rowsHeld(effectStatRows(effect), false);
        const moved = settleHolder(holderId, valueDeltas(rows, power - heldPower), true);
        const values = { ...next.values };
        for (const [statId, amount] of Object.entries(moved)) values[statId] = (values[statId] ?? 0) + amount;
        const upgraded = { ...next, values };
        ledger[holderId] = ledger[holderId].map((copy) => (copy === next ? upgraded : copy));
        logMoves(eventSource(upgraded), holderId, moved, rows.filter((row) => row.facet !== 'value'), power - heldPower);
      }
      return;
    }
    // Made before the cap ends any copy, so the new copy never takes the id of one it replaces.
    const copyId = copyIdFor(copies, holderId, effect.id, state.now);
    if (effect.stackMode === 'stack' && effect.maxCopies) {
      // Ledger order is the order copies started in.
      for (const oldest of own.slice(0, Math.max(0, own.length - effect.maxCopies + 1))) endCopy(holderId, oldest);
    }
    const rows = rowsHeld(effectStatRows(effect), true);
    const copy = startCopy(holderId, {
      copyId, origin: { kind: 'effect', effectId: effect.id }, startedAt: state.now,
      ...(endsAt !== undefined && { endsAt }), ...(power !== 1 && { power }), ...(application.from !== undefined && { from: application.from }), values: {},
      ...(source.itemId && { itemId: source.itemId }), ...storedSighting(source),
    }, rows, power);
    events.push({ kind: 'started', ...eventSource(copy), holderId });
    logMoves(eventSource(copy), holderId, copy.values, rows.filter((row) => row.facet !== 'value'), power);
  };

  /** The summed power of the copies applications of `effectId` started on the holder. */
  const powerHeld = ({ holderId, effectId }: EffectApplication): number => (ledger[holderId] ?? []).reduce(
    (sum, copy) => (copy.origin.kind === 'effect' && copy.origin.effectId === effectId && !copy.origin.held ? sum + powerOf(copy) : sum), 0,
  );
  const apply = (application: EffectApplication) => {
    const before = powerHeld(application);
    land(application);
    const duration = application.duration ?? effects.get(application.effectId)?.duration;
    // The margin covers fractions that add up in another order once a copy is swapped.
    if (duration && duration.kind !== 'instant' && powerHeld(application) < before + FLOAT_TOLERANCE) unmoved.push(application);
  };

  const applyRows = ({ holderId, itemId, rows, sighting }: RowApplication) => {
    const item = items.get(itemId);
    if (!item) return;
    const face = { effectName: sighting.hidden ? hiddenItemName() : faceName(item, !!sighting.unidentified) };
    const stats = rows.filter((row): row is StatModifierRow => row.kind === 'stat');
    // Instant rows act for good: bounds move the stats' bases, and nothing records them (Q111).
    const instant = itemRowsHeld(holderId, itemId, stats.filter((row) => plainHours(row) === null), sighting);
    if (instant.length && entityStats[holderId]) {
      const bounds = instant.filter((row) => row.facet !== 'value');
      const moved = settleHolder(holderId, valueDeltas(instant, 1), true, (current) => rebased(current, bounds, 1));
      logMoves(face, holderId, moved, bounds, 1);
    }
    // Each timed row starts its own copy, beside any it already runs.
    for (const row of rows) {
      const hours = plainHours(row);
      if (hours === null) continue;
      if (row.kind === 'stat' && !itemRowsHeld(holderId, itemId, [row], sighting).length) continue;
      const copy = startCopy(holderId, {
        copyId: copyIdFor(ledger[holderId] ?? [], holderId, `${itemId}:${row.id}`, state.now), origin: { kind: 'row', itemId, rowId: row.id },
        startedAt: state.now, endsAt: state.now + hours, values: {}, itemId, ...storedSighting(sighting),
      }, row.kind === 'stat' ? [row] : [], 1);
      if (row.kind === 'stat') logMoves(face, holderId, copy.values, row.facet === 'value' ? [] : [row], 1);
    }
  };

  const removeWhere = (holderId: string, match: (effect: Effect | undefined) => boolean) => {
    for (const copy of ledger[holderId] ?? []) {
      if (copy.origin.kind === 'effect' && !copy.origin.held && match(effects.get(copy.origin.effectId))) endCopy(holderId, copy);
    }
  };

  /** Lands one Instant write on the bounds and values as they stand: a max moves its base for good, floored at the
   *  min, and the value clamps into the range. Logs what actually moved, and each stat a Skill's holder lacks. */
  const landInstant = ({ holderId, source, maxes = {}, sets = {}, values = {} }: InstantWrite) => {
    const stats = entityStats[holderId];
    if (source.kind === 'skill') {
      for (const statId of new Set([...Object.keys(maxes), ...Object.keys(values)])) {
        if (!has(holderId, statId)) report(skillNoStatLine(source.name, holderId, statId));
      }
    }
    if (!stats) return;
    const moves: EffectEvent[] = [];
    let moved = false;
    const next = stats.map((stat) => {
      const maxAsk = maxes[stat.id] ?? 0;
      const valueAsk = values[stat.id] ?? 0;
      const set = sets[stat.id];
      if (!maxAsk && !valueAsk && set === undefined) return stat;
      const max = Math.max(stat.min, stat.max + maxAsk);
      const from = set ?? (maxAsk ? clamp(stat.value, stat.min, max) : stat.value);
      const value = clamp(from + valueAsk, stat.min, max);
      if (max === stat.max && value === stat.value) return stat;
      moved = true;
      // A hidden stat's change goes unlogged, as a Hidden Effect's does.
      const face = { effectName: instantName(source), source, holderId, statId: stat.id, ...(stat.hidden && { hidden: true as const }) };
      if (max !== stat.max) moves.push({ kind: 'change', ...face, statName: stat.name, facet: 'max', amount: max - stat.max });
      if (value !== stat.value) moves.push({ kind: 'change', ...face, statName: stat.name, facet: 'value', amount: value - stat.value });
      if (max === stat.max) return { ...stat, value };
      // A stat with no base yet has it recovered from its bounds, AI move included.
      return { ...stat, max, value, ...(stat.baseMax !== undefined && { baseMax: stat.baseMax + max - stat.max }) };
    });
    if (!moved) return;
    entityStats = { ...entityStats, [holderId]: next };
    events.push(...moves);
  };

  for (const application of state.applications ?? []) apply(application);
  for (const application of state.rowApplications ?? []) applyRows(application);
  for (const write of state.instants ?? []) landInstant(write);
  for (const write of state.writes ?? []) {
    if (write.kind === 'apply') apply(write);
    else if (write.kind === 'remove') removeWhere(write.holderId, (effect) => effect?.id === write.effectId);
    else removeWhere(write.holderId, (effect) => !!effect && hasTag(effect, write.tag));
  }

  return { ledger, entityStats, events, diagnostics, playerDiagnostics, ended, instantTraits, unmoved };
}

/** One holder's `stats` after `writes` land through the settle as Instant Modifiers, and the events they made. */
export function settleInstants(
  stats: readonly PlayerStat[], writes: readonly Omit<InstantWrite, 'holderId'>[], holderId: string,
): { stats: PlayerStat[]; events: EffectEvent[] } {
  const result = settleModifiers(
    { ledger: undefined, entityStats: { [holderId]: [...stats] }, now: 0, instants: writes.map((write) => ({ ...write, holderId })) }, {}, () => [],
  );
  return { stats: result.entityStats[holderId], events: result.events };
}

/**
 * `ledger` with what the applications made at `from` since `before` set, moved to `to`: new copies' start and
 * end, and Refresh end times. An Extend's end reads the held copy, never the clock, so it stays (R32). Held copies
 * have no end and stay.
 */
export function retimeCopies(
  ledger: ModifierLedger, before: ModifierLedger | undefined, from: number, to: number, effects: readonly Effect[] | undefined,
): ModifierLedger {
  const shift = to - from;
  if (!shift) return ledger;
  const extendIds = new Set((effects ?? []).filter((effect) => effect.stackMode === 'extend').map((effect) => effect.id));
  let changed = false;
  const retimed = Object.fromEntries(Object.entries(ledger).map(([holderId, copies]) => [holderId, copies.map((copy) => {
    if (isHeldCopy(copy)) return copy;
    const prior = before?.[holderId]?.find((earlier) => earlier.copyId === copy.copyId);
    const started = !prior && copy.startedAt === from;
    const effectId = effectIdOf(copy);
    const refreshed = !!prior && copy.endsAt !== prior.endsAt && !(effectId !== undefined && extendIds.has(effectId));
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
  switch (event.kind) {
    case 'started': return i18n.t(($) => $.game.modifierSettle.started, { name });
    case 'ended': return i18n.t(($) => $.game.modifierSettle.ended, { name });
    case 'tooWeak': return i18n.t(($) => $.game.modifierSettle.tooWeak, { name });
  }
  const amount = formatStatDelta(event.amount);
  if (amount === null) return null;
  const change = i18n.t(($) => $.game.modifierSettle.change, { stat: facetLabel(event.facet, resolve(event.statName)), amount });
  return name ? i18n.t(($) => $.game.modifierSettle.named, { name, change }) : change;
}

/** Whether the player's log shows `event`: never a Hidden Effect's or a regen tick's. */
const logged = (event: EffectEvent): boolean => !event.hidden && !(event.kind === 'change' && event.source?.kind === 'regen');

/** One settle's lines in the player's log: each event, then each diagnostic, none from a Hidden Effect. */
export const effectLog = (
  result: { events: readonly EffectEvent[]; playerDiagnostics: readonly string[] }, resolve?: (text: string) => string,
): string[] => [
  ...result.events.flatMap((event) => (logged(event) ? effectEventLine(event, resolve) ?? [] : [])),
  ...result.playerDiagnostics,
];

/** One trait a Modifier copy holds on its holder. */
export interface EffectTraitHold {
  holderId: string;
  traitId: string;
  /** "Effect Blessed", "Item Lantern": what a diagnostic names. */
  sourceLabel: string;
  /** Only Hidden Effects hold it, so the player's log never names one. */
  hidden?: true;
}

/** The traits the copies in `ledger` hold, one per holder and trait. A visible Effect's hold wins over a Hidden one's. */
export function effectTraitHolds(ledger: ModifierLedger | undefined, world: ModifierSettleWorld): EffectTraitHold[] {
  const lookup = lookupOf(world);
  const holds = new Map<string, EffectTraitHold>();
  for (const [holderId, copies] of Object.entries(ledger ?? {})) {
    for (const copy of copies) {
      const effectId = effectIdOf(copy);
      const effect = effectOfCopy(copy, lookup.effects);
      if (effectId !== undefined && !effect) continue;
      const sourceLabel = (effect ? effectSource : itemSource)(anyCopyName(copy, lookup));
      for (const traitId of copyTraitIds(copy, lookup)) {
        const key = `${holderId}:${traitId}`;
        const held = holds.get(key);
        if (held && (!held.hidden || effect?.hidden)) continue;
        holds.set(key, { holderId, traitId, sourceLabel, ...(effect?.hidden && { hidden: true as const }) });
      }
    }
  }
  return [...holds.values()];
}

const hoursLeftOf = (copy: ModifierCopy, now: number): number | null => (copy.endsAt === undefined ? null : Math.max(0, copy.endsAt - now));

/** The sooner of two times left; null (Permanent) is last. */
const soonerLeft = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));

/** One held Effect as a script reads it: a holder's copies of it grouped. */
export interface HeldEffectRow {
  name: string;
  tags: readonly string[];
  /** Hours until its soonest copy ends; null = Permanent. */
  hoursLeft: number | null;
  copies: number;
}

/** A holder's copies grouped by Effect, soonest end first, Permanent last. A copy of a deleted Effect, and a copy no
 *  named Effect made, is left out. */
export function heldEffectRows(copies: readonly ModifierCopy[], effects: ReadonlyMap<string, Effect>, now: number, nameOf: (effect: Effect) => string = (e) => e.name): HeldEffectRow[] {
  const rows = new Map<string, HeldEffectRow>();
  for (const copy of copies) {
    const effect = effectOfCopy(copy, effects);
    if (!effect) continue;
    const left = hoursLeftOf(copy, now);
    const row = rows.get(effect.id);
    if (!row) rows.set(effect.id, { name: nameOf(effect), tags: effect.tags ?? [], hoursLeft: left, copies: 1 });
    else rows.set(effect.id, { ...row, copies: row.copies + 1, hoursLeft: soonerLeft(row.hoursLeft, left) });
  }
  return [...rows.values()].sort((a, b) => (a.hoursLeft ?? Infinity) - (b.hoursLeft ?? Infinity));
}
