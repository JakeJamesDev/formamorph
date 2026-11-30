// The breakdown view-model: what acts on each stat, what grants each trait, and what set each Body. Pure.
import { bodyLabel } from '@/lib/bodies';
import { bodyWinners, type BodyPickLookup } from '@/lib/bodySources';
import { faceName, foldSighting, instanceSighting, type SourceSighting } from '@/lib/items';
import { effectTraitOwnerOf, grantKey, wantedGrants } from '@/lib/inventory/grants';
import {
  HIDDEN_ITEM, anyCopyName, copyStatRows, copyTraitIds, effectIdOf, effectOfCopy, effectTraitHolds, isHeldCopy, isTraitHeldCopy, type ModifierLookup,
} from '@/lib/modifierSettle';
import { traitChain, withoutTraitHeld } from '@/lib/traitChain';
import { traitStatRows } from '@/lib/traitRows';
import type { TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import type { Body, BodySourceOn, Item, ItemInstance, ModifierCopy, ModifierLedger, PlayerStat, Trait } from '@/types';
import type {
  BodySourceView, ModifierLineView, ModifierSource, ModifierTime, StatBreakdownView, StatFacet, TraitSourceView,
} from '@/components/game/modifiers/types';

/** How an owner's trait, or an Option value's rows, reads as a source. */
export type TraitSourceOf = (ownerId: string | null, traitId: string) => ModifierSource;

/** A trait whose stat rows act on the holder's stats, with the owner it is of. */
export interface StatTraitSource {
  ownerId: string | null;
  trait: Trait;
}

/** One holder's stats and what acts on them. */
export interface StatBreakdownInput {
  stats: readonly PlayerStat[];
  /** The holder's Modifier copies, its traits' value copies included. */
  copies: readonly ModifierCopy[];
  /** The traits and Option rows whose bound rows are in force on these stats. */
  statTraits: readonly StatTraitSource[];
  /** The story clock's `gameTime`. */
  now: number;
}

const HELD: ModifierTime = { kind: 'held' };

/** How long a copy keeps acting. */
export const copyTime = (copy: ModifierCopy, now: number): ModifierTime => {
  if (isHeldCopy(copy)) return HELD;
  return copy.endsAt === undefined ? { kind: 'permanent' } : { kind: 'timed', hoursLeft: Math.max(0, copy.endsAt - now) };
};

/** What a copy names as its cause: its trait, a Hidden Effect as unknown, else the name the log gives it. */
export function copySource(copy: ModifierCopy, lookup: ModifierLookup, traitName: TraitSourceOf): ModifierSource {
  if (copy.origin.kind === 'trait') return traitName(copy.origin.ownerId, copy.origin.traitId);
  if (effectOfCopy(copy, lookup.effects)?.hidden) return { name: null, hidden: true };
  return { name: anyCopyName(copy, lookup) };
}

const BOUND_FACETS = ['min', 'max', 'regen'] as const;

/** Each stat's breakdown, by stat id: Base, the value's Modifiers, then each bound's. A line's amount is what it moves. */
export function statBreakdowns(input: StatBreakdownInput, lookup: ModifierLookup, traitName: TraitSourceOf): Record<string, StatBreakdownView> {
  const out: Record<string, StatBreakdownView> = {};
  for (const stat of input.stats) {
    const facets: Partial<Record<StatFacet, ModifierLineView[]>> = {};
    const push = (facet: StatFacet, line: ModifierLineView) => { (facets[facet] ??= []).push(line); };
    let moved = 0;
    for (const copy of input.copies) {
      const source = copySource(copy, lookup, traitName);
      const time = copyTime(copy, input.now);
      const value = copy.values[stat.id] ?? 0;
      if (value !== 0) {
        moved += value;
        push('value', { key: `${copy.copyId}:value`, source, amount: value, time });
      }
      const { rows, scale } = copyStatRows(copy, lookup);
      for (const facet of BOUND_FACETS) {
        const amount = rows.filter((row) => row.statId === stat.id && row.facet === facet).reduce((sum, row) => sum + row.amount * scale, 0);
        if (amount !== 0) push(facet, { key: `${copy.copyId}:${facet}`, source, amount, time });
      }
    }
    for (const { ownerId, trait } of input.statTraits) {
      const rows = traitStatRows(trait).filter((row) => row.statId === stat.id);
      for (const facet of BOUND_FACETS) {
        const amount = rows.filter((row) => row.facet === facet).reduce((sum, row) => sum + row.amount, 0);
        if (amount !== 0) push(facet, { key: `trait:${ownerId ?? ''}:${trait.id}:${facet}`, source: traitName(ownerId, trait.id), amount, time: HELD });
      }
    }
    out[stat.id] = { base: stat.value - moved, facets };
  }
  return out;
}

/** What grants traits, keyed by `grantKey(owner id, trait id)`. */
export interface TraitGrantInput {
  /** The items holding each grant While Owned or Equipped, as `wantedGrants` gives them. */
  items: ReadonlyMap<string, readonly (SourceSighting & { item: Item })[]>;
  /** Every trait in force whose rows grant each one, as `traitChain` gives them. */
  traits: ReadonlyMap<string, readonly StatTraitSource[]>;
  /** The Modifier copies by holder, whose trait rows grant on the owner `traitOwnerOf` names. */
  ledger: ModifierLedger | undefined;
  traitOwnerOf: (holderId: string, traitId: string) => string;
  now: number;
}

const sooner = (a: ModifierTime, b: ModifierTime): ModifierTime => {
  if (a.kind === 'timed' && b.kind === 'timed') return a.hoursLeft <= b.hoursLeft ? a : b;
  return a.kind === 'timed' ? a : b;
};

/** Each granted trait's sources by `grantKey`: items, then copies (one line per Effect or item), then granting traits. */
export function traitSources(input: TraitGrantInput, lookup: ModifierLookup, traitName: TraitSourceOf): Map<string, TraitSourceView[]> {
  const out = new Map<string, TraitSourceView[]>();
  const add = (key: string, view: TraitSourceView) => { out.set(key, [...out.get(key) ?? [], view]); };
  for (const [key, items] of input.items) {
    for (const { item, hidden, unidentified } of items) {
      add(key, { key: `item:${item.id}`, source: { name: hidden ? HIDDEN_ITEM : faceName(item, unidentified) }, time: HELD });
    }
  }
  for (const [holderId, copies] of Object.entries(input.ledger ?? {})) {
    for (const copy of copies) {
      if (isTraitHeldCopy(copy)) continue;
      const source = copySource(copy, lookup, traitName);
      const time = copyTime(copy, input.now);
      const sourceKey = `copy:${effectIdOf(copy) ?? copy.itemId ?? ''}:${source.hidden ? '' : source.name ?? ''}`;
      for (const traitId of copyTraitIds(copy, lookup)) {
        const key = grantKey(input.traitOwnerOf(holderId, traitId), traitId);
        const lines = out.get(key) ?? [];
        const same = lines.findIndex((line) => line.key === sourceKey);
        if (same >= 0) lines[same] = { ...lines[same], time: sooner(lines[same].time, time) };
        else out.set(key, [...lines, { key: sourceKey, source, time }]);
      }
    }
  }
  for (const [key, traits] of input.traits) {
    for (const { ownerId, trait } of traits) add(key, { key: `trait:${ownerId ?? ''}:${trait.id}`, source: traitName(ownerId, trait.id), time: HELD });
  }
  return out;
}

/** What `grantedTraitSources` reads: the shown turn's play state. */
export interface GrantedTraitPlay {
  traits: TraitRuntimeState;
  instances: readonly ItemInstance[];
  ledger: ModifierLedger | undefined;
  /** The traits First Obtain and Instant rows granted for good, by owner. */
  firstObtainTraits?: Readonly<Record<string, readonly string[]>>;
  now: number;
}

/** Every owner trait's granting sources, as the inventory settle finds its grants, keyed as `grantKey` keys them. */
export function grantedTraitSources(play: GrantedTraitPlay, world: TraitWorld, lookup: ModifierLookup, traitName: TraitSourceOf): Map<string, TraitSourceView[]> {
  const grantWorld = { items: lookup.items, owners: world.owners ?? [], persona: world.persona, entities: world.entities };
  const effectWorld = { effects: [...lookup.effects.values()], items: [...lookup.items.values()] };
  const grants = wantedGrants(play.instances, grantWorld, play.firstObtainTraits, [], effectTraitHolds(withoutTraitHeld(play.ledger), effectWorld));
  const chain = traitChain(play.traits, grants.held, { traits: world, effects: effectWorld.effects, entities: world.entities });
  return traitSources({
    items: grants.granters, traits: chain.granters, ledger: play.ledger, now: play.now,
    traitOwnerOf: (holderId, traitId) => effectTraitOwnerOf(holderId, traitId, grantWorld),
  }, lookup, traitName);
}

/** How the log sees the Item Instances of `itemId` under `owner`, or the one equipped instance: hidden only when every one is. */
function itemSighting(instances: readonly ItemInstance[], itemId: string, owner: string, instanceId?: string): SourceSighting {
  const seen: SourceSighting = { hidden: true, unidentified: true };
  let any = false;
  for (const instance of instances) {
    if (instance.item.kind !== 'item' || instance.item.itemId !== itemId || instance.where.kind === 'location') continue;
    if (instanceId !== undefined ? instance.id !== instanceId : (instance.where.kind === 'you' ? '' : instance.where.id) !== owner) continue;
    if (!any) Object.assign(seen, instanceSighting(instance));
    else foldSighting(seen, instanceSighting(instance));
    any = true;
  }
  return any ? seen : { hidden: false, unidentified: false };
}

/** What the Body lines read. */
export interface BodyBreakdownWorld extends BodyPickLookup {
  bodies: readonly Body[];
  ledger: ModifierLedger | undefined;
  instances: readonly ItemInstance[];
  modifierLookup: ModifierLookup;
  traitName: TraitSourceOf;
  now: number;
}

/** One Body source as its line reads it, or null when it sets no Body the world has. */
function bodySourceView(on: BodySourceOn, pickBody: Body | undefined, world: BodyBreakdownWorld): BodySourceView | null {
  if (!pickBody) return null;
  const bodyName = bodyLabel(pickBody);
  if (on.kind === 'trait') return { bodyName, source: world.traitName(on.ownerId, on.traitId), time: HELD };
  if (on.kind === 'item') {
    const item = world.modifierLookup.items.get(on.source.itemId);
    const seen = itemSighting(world.instances, on.source.itemId, on.owner, on.source.when === 'equipped' ? on.source.instanceId : undefined);
    const name = !item || seen.hidden ? HIDDEN_ITEM : anyCopyName(
      { copyId: '', origin: { kind: 'held', ...on.source }, startedAt: 0, values: {}, itemId: item.id, ...(seen.unidentified && { unidentified: true }) },
      world.modifierLookup,
    );
    return { bodyName, source: { name }, time: HELD };
  }
  const copy = world.ledger?.[on.holderId]?.find((one) => one.copyId === on.copyId);
  if (!copy) return null;
  return { bodyName, source: copySource(copy, world.modifierLookup, world.traitName), time: copyTime(copy, world.now) };
}

/** One owner's Body sources, the one in force first; the empty key is the played Persona. */
export function bodySourceChain(sourcesOn: readonly BodySourceOn[], ownerKey: string, world: BodyBreakdownWorld): BodySourceView[] {
  const owned = sourcesOn.flatMap((on) => {
    const winner = bodyWinners([on], world)[ownerKey];
    return winner ? [{ on, pick: winner.pick }] : [];
  }).reverse();
  // A winner that sets no Body leaves no Body to name.
  if (owned[0]?.pick.kind !== 'body') return [];
  return owned.flatMap(({ on, pick }) => {
    const view = pick.kind === 'body' ? bodySourceView(on, world.bodies.find((body) => body.id === pick.id), world) : null;
    return view ? [view] : [];
  });
}
