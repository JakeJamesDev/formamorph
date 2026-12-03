/**
 * Body sources: the traits, held item rows and Modifier copies that set an owner's Body. Each enters the order when
 * it comes into force; the most recent one an owner holds wins, then the one before it, then the base Body. Look
 * traits share the order, since their pins resolve by switch-on too. Pure.
 */
import type { BodyPicks } from '@/lib/bodies';
import { effectBodyRow } from '@/lib/effects';
import { GLOBAL_STATS_HOLDER } from '@/lib/traitCopies';
import type {
  BodyModifierRow, BodyPick, BodySourceOn, BodyTraitOn, Effect, HeldItemSource, Item, ItemInstance, ModifierCopy, ModifierLedger, Trait, TraitRow,
} from '@/types';

/** The active traits as one settle reads them: global ones in authored order, and each entity owner's in tree order. */
export interface BodyTraitScope {
  global: readonly Trait[];
  owners: Readonly<Record<string, readonly Trait[]>>;
}

/** What the sources are read against. */
export interface BodySourceWorld {
  items?: readonly Item[];
  effects?: readonly Effect[];
}

const isBodyRow = (row: { kind: string }): row is BodyModifierRow => row.kind === 'body';

/** The Body a trait's Body row sets. Undefined = none, or a blank row. */
export const traitBodyPick = (trait: { modifiers?: readonly TraitRow[] } | undefined): BodyPick | undefined =>
  (trait?.modifiers ?? []).find(isBodyRow)?.pick;

/** The Body an Effect's Body row sets. */
export const effectBodyPick = (effect: Pick<Effect, 'modifiers'> | undefined): BodyPick | undefined => effectBodyRow(effect)?.pick;

/** Whether a trait's switch-on order matters: it sets a Body or holds an Avatar slider or color. */
const ordered = (trait: Trait): boolean => !!traitBodyPick(trait) || !!trait.morphPins?.length || !!trait.colorPins?.length;

/** The Body a copy sets: its Effect's Body row, or the timed item row it started from. */
export function copyBodyPick(copy: Pick<ModifierCopy, 'origin'>, world: BodySourceWorld): BodyPick | undefined {
  const { origin } = copy;
  if (origin.kind === 'effect') return effectBodyPick(world.effects?.find((effect) => effect.id === origin.effectId));
  if (origin.kind !== 'row') return undefined;
  const row = world.items?.find((item) => item.id === origin.itemId)?.modifiers.find((one) => one.id === origin.rowId);
  return row && isBodyRow(row) ? row.pick : undefined;
}

/** The key an instance's owner goes by: the empty string for the played Persona, else the entity id. */
const whereKey = (instance: ItemInstance): string | null =>
  (instance.where.kind === 'location' ? null : instance.where.kind === 'you' ? '' : instance.where.id);

/**
 * Every source in force, in a fixed order: traits (global, then each owner's), held item Body rows (While Owned once
 * per owner and item, While Equipped per Item Instance), then Modifier copies with a Body in ledger order.
 */
export function activeBodySources(
  scope: { traits: BodyTraitScope; instances: readonly ItemInstance[]; ledger: ModifierLedger | undefined }, world: BodySourceWorld,
): BodySourceOn[] {
  const out: BodySourceOn[] = [
    ...scope.traits.global.filter(ordered).map((t): BodySourceOn => ({ kind: 'trait', ownerId: null, traitId: t.id })),
    ...Object.entries(scope.traits.owners).flatMap(([ownerId, traits]) => traits.filter(ordered).map((t): BodySourceOn => ({ kind: 'trait', ownerId, traitId: t.id }))),
  ];
  const items = new Map((world.items ?? []).map((item) => [item.id, item]));
  const seen = new Set<string>();
  const push = (owner: string, item: Item, source: HeldItemSource) => {
    for (const row of item.modifiers) {
      if (row.when !== source.when || !isBodyRow(row) || !row.pick) continue;
      const key = [owner, item.id, source.when, source.when === 'equipped' ? source.instanceId : '', row.id].join('\u0000');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ kind: 'item', owner, source, rowId: row.id });
    }
  };
  for (const instance of scope.instances) {
    const owner = whereKey(instance);
    const item = instance.item.kind === 'item' ? items.get(instance.item.itemId) : undefined;
    if (owner === null || !item || !(instance.quantity > 0)) continue;
    push(owner, item, { itemId: item.id, when: 'owned' });
    if (instance.equipped) push(owner, item, { itemId: item.id, when: 'equipped', instanceId: instance.id });
  }
  for (const [holderId, copies] of Object.entries(scope.ledger ?? {})) {
    for (const copy of copies) {
      const pick = copyBodyPick(copy, world);
      if (pick) out.push({ kind: 'copy', holderId, copyId: copy.copyId, pick, ...(copy.renewals && { renewals: copy.renewals }) });
    }
  }
  return out;
}

const sameHeld = (a: HeldItemSource, b: HeldItemSource): boolean =>
  a.itemId === b.itemId && a.when === b.when && (a.when !== 'equipped' || (b.when === 'equipped' && a.instanceId === b.instanceId));

/** Whether two entries name the same source in the same application. A renewed copy is a new entry. */
export function sameSource(a: BodySourceOn, b: BodySourceOn): boolean {
  if (a.kind === 'trait') return b.kind === 'trait' && a.ownerId === b.ownerId && a.traitId === b.traitId;
  if (a.kind === 'item') return b.kind === 'item' && a.owner === b.owner && a.rowId === b.rowId && sameHeld(a.source, b.source);
  return b.kind === 'copy' && a.holderId === b.holderId && a.copyId === b.copyId && (a.renewals ?? 0) === (b.renewals ?? 0);
}

/** `previous` without the sources no longer in force, then the newly active ones in `active`'s order, so the latest
 *  to come into force is last. The same array when nothing moved. */
export function nextSourcesOn(previous: readonly BodySourceOn[], active: readonly BodySourceOn[]): readonly BodySourceOn[] {
  const kept = previous.filter((on) => active.some((a) => sameSource(a, on)));
  const added = active.filter((a) => !kept.some((on) => sameSource(on, a)));
  return kept.length === previous.length && !added.length ? previous : [...kept, ...added];
}

/** The trait entries of the order, as the look reads them. */
export const traitSourcesOn = (sourcesOn: readonly BodySourceOn[]): BodyTraitOn[] =>
  sourcesOn.flatMap((on) => (on.kind === 'trait' ? [{ ownerId: on.ownerId, traitId: on.traitId }] : []));

/** What a winning source is read against. */
export interface BodyPickLookup extends BodySourceWorld {
  traitOf: (on: BodyTraitOn) => Trait | undefined;
  /** The played Persona's entity ids, whose own sources set the played Persona's Body. */
  played: readonly string[];
}

/** One owner's winning source and the Body it sets. */
export interface BodyWinner {
  source: BodySourceOn;
  pick: BodyPick;
}

/** The owner key a stat holder's Body goes by: the played Persona's for `you`, the global stats and the played
 *  entities, else the entity id. */
export const holderBodyKey = (holderId: string, played: readonly string[]): string =>
  (holderId === 'you' || holderId === GLOBAL_STATS_HOLDER || played.includes(holderId) ? '' : holderId);

/** Each owner's winning source: the last of `sourcesOn` it holds that sets a Body. Global traits, the played entities'
 *  own sources and the stat holders of `you` set the played Persona's. */
export function bodyWinners(sourcesOn: readonly BodySourceOn[], lookup: BodyPickLookup): Readonly<Record<string, BodyWinner>> {
  const personaKey = (id: string | null) => (id === null || id === '' || lookup.played.includes(id) ? '' : id);
  const out: Record<string, BodyWinner> = {};
  for (const source of sourcesOn) {
    if (source.kind === 'trait') {
      const pick = traitBodyPick(lookup.traitOf(source));
      if (pick) out[personaKey(source.ownerId)] = { source, pick };
    } else if (source.kind === 'item') {
      const row = lookup.items?.find((item) => item.id === source.source.itemId)?.modifiers.find((one) => one.id === source.rowId);
      if (row && isBodyRow(row) && row.pick) out[personaKey(source.owner)] = { source, pick: row.pick };
    } else {
      out[holderBodyKey(source.holderId, lookup.played)] = { source, pick: source.pick };
    }
  }
  return out;
}

/** Each owner's winning Body pick. */
export const bodyPicksOf = (sourcesOn: readonly BodySourceOn[], lookup: BodyPickLookup): BodyPicks =>
  Object.fromEntries(Object.entries(bodyWinners(sourcesOn, lookup)).map(([key, winner]) => [key, winner.pick]));
