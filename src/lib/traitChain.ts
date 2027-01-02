// The traits and Effect Copies that traits hold through their trait and Apply Effect rows. Pure.

import { i18n } from '@/i18n/instance';
import { effectTraitRows } from '@/lib/effects';
import { effectTraitOwnerOf, grantKey } from '@/lib/inventory/grants';
import { statOwnerOf } from '@/lib/inventory/effects';
import type { HeldEffectWant, SettleNames } from '@/lib/modifierSettle';
import { isTraitHeldCopy } from '@/lib/modifierSettle';
import { playedEntityIds, type OwnerId } from '@/lib/scope';
import { isAlwaysOn, isHidden } from '@/lib/traitEffects';
import type { GateStates } from '@/lib/traitGates';
import { heldGlobalTraits, activeTraits, traitGates, traitUnlocked, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { Effect, EffectModifierRow, EntityStatValues, ModifierLedger, Trait, TraitModifierRow, TraitRow } from '@/types';

/** The trait's trait rows that name a trait. */
export const traitGrantRows = (trait: { modifiers: readonly TraitRow[] }): TraitModifierRow[] =>
  trait.modifiers.filter((row): row is TraitModifierRow => row.kind === 'trait' && !!row.traitId);

/** The trait's Apply Effect rows that name an Effect. */
export const traitEffectRows = (trait: { modifiers: readonly TraitRow[] }): EffectModifierRow[] =>
  trait.modifiers.filter((row): row is EffectModifierRow => row.kind === 'effect' && !!row.effectId);

/** The ledger without the Effect Copies traits hold, whose trait rows the chain grants itself. */
export function withoutTraitHeld(ledger: ModifierLedger | undefined): ModifierLedger | undefined {
  if (!ledger || !Object.values(ledger).some((copies) => copies.some(isTraitHeldCopy))) return ledger;
  return Object.fromEntries(Object.entries(ledger).flatMap(([holderId, copies]) => {
    const kept = copies.filter((copy) => !isTraitHeldCopy(copy));
    return kept.length ? [[holderId, kept]] : [];
  }));
}

export interface TraitChainWorld {
  traits: TraitWorld;
  effects?: readonly Effect[];
  /** The world entities, for the Custom Persona entity a played owner can resolve to. */
  entities?: readonly { id: string; customPersona?: boolean }[];
  /** How a diagnostic names a holder and a trait. Absent ⇒ by id. */
  names?: SettleNames;
}

export interface TraitChain {
  /** Owner id → the trait ids the chain grants, the roots' grants included. */
  held: Record<string, string[]>;
  /** `<owner id>:<trait id>` → the trait in force whose rows granted it, first found. */
  sources: Map<string, { ownerId: OwnerId; trait: Trait }>;
  /** `<owner id>:<trait id>` → every trait in force whose rows grant it, in the order found. */
  granters: Map<string, { ownerId: OwnerId; trait: Trait }[]>;
  /** The Effect Copies the traits in force hold, each on its holder. */
  effects: HeldEffectWant[];
  diagnostics: string[];
}

const UNSEEN_SIGHTING = { hidden: false, unidentified: false } as const;

/** Follows the rows of every trait on for another reason (held global traits, picks, `rootGrants`), each trait once.
 *  `gates` are the live ones unless the caller holds them still. */
export function traitChain(
  state: TraitRuntimeState, rootGrants: Readonly<Record<string, readonly string[]>>, world: TraitChainWorld,
  gates: GateStates = traitGates(state, world.traits),
): TraitChain {
  const chain = follow(state, rootGrants, world, gates);
  // A pick the chain grants back counts as granted only if reached without it, so a ring never locks the pick on.
  for (const [ownerId, ids] of Object.entries(chain.held)) {
    const fromRoots = new Set(rootGrants[ownerId] ?? []);
    for (const traitId of ids.filter((id) => !fromRoots.has(id) && pickedOn(state, ownerId, id))) {
      if (follow(state, rootGrants, world, gates, grantKey(ownerId, traitId)).held[ownerId]?.includes(traitId)) continue;
      chain.held[ownerId] = chain.held[ownerId].filter((id) => id !== traitId);
      chain.sources.delete(grantKey(ownerId, traitId));
      chain.granters.delete(grantKey(ownerId, traitId));
    }
  }
  return chain;
}

/** The chain from every root but the pick `skip` names. */
function follow(
  state: TraitRuntimeState, rootGrants: Readonly<Record<string, readonly string[]>>, world: TraitChainWorld,
  gates: GateStates, skip?: string,
): TraitChain {
  const tw = world.traits;
  const owners = tw.owners ?? [];
  const played = tw.persona ? playedEntityIds(tw.persona, world.entities ?? tw.entities) : [];
  const effects = new Map((world.effects ?? []).map((effect) => [effect.id, effect]));
  const held: Record<string, string[]> = Object.fromEntries(Object.entries(rootGrants).map(([id, ids]) => [id, [...ids]]));
  const sources = new Map<string, { ownerId: OwnerId; trait: Trait }>();
  const granters = new Map<string, { ownerId: OwnerId; trait: Trait }[]>();
  const wants = new Map<string, HeldEffectWant>();
  const diagnostics = new Set<string>();
  const seen = new Set<string>();
  const queue: { ownerId: OwnerId; trait: Trait }[] = [];
  const treeOf = (ownerId: string) => owners.find((o) => o.id === ownerId)?.traits;
  const visit = (ownerId: OwnerId, trait: Trait) => {
    const key = `${ownerId ?? ''}\u0000${trait.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    queue.push({ ownerId, trait });
  };
  const entityStats: EntityStatValues = state.entityStats ?? {};
  const persona = tw.persona;
  /** Reports the trait a row of `source` names and no owner has. A line that would name a Hidden trait stays out of the log. */
  const reportLacks = (source: Trait, traitId: string, report: (trait: string) => void) => {
    const name = world.names ? world.names.trait(traitId) : traitId;
    if (name !== null && !isHidden(source)) report(name);
  };
  /** Grants `traitId` on `ownerId` from `source`, and follows it when its gate holds. */
  const grant = (ownerId: string, traitId: string, source: { ownerId: OwnerId; trait: Trait }, label: string, hidden = false) => {
    const trait = treeOf(ownerId)?.find((t) => t.id === traitId);
    // A Hidden Effect's lines stay out of the log.
    const report = (line: string) => { if (!hidden) diagnostics.add(line); };
    if (!trait) {
      return reportLacks(source.trait, traitId, (name) => report(i18n.t(($) => $.game.traitChain.ownerLacksTrait, { label, owner: world.names?.holder(ownerId) ?? ownerId, trait: name })));
    }
    if (isAlwaysOn(trait)) return report(i18n.t(($) => $.game.traitChain.traitAutomatic, { label, trait: trait.name }));
    if (!(held[ownerId] ??= []).includes(trait.id)) held[ownerId].push(trait.id);
    const key = grantKey(ownerId, trait.id);
    if (!sources.has(key)) sources.set(key, source);
    const list = granters.get(key) ?? [];
    if (!list.some((one) => one.ownerId === source.ownerId && one.trait.id === source.trait.id)) granters.set(key, [...list, source]);
    if (traitUnlocked(gates, ownerId, trait.id)) visit(ownerId, trait);
  };

  for (const trait of heldGlobalTraits(activeTraits(state.traits, state.disabledTraitIds), tw)) visit(null, trait);
  for (const owner of owners) {
    const granted = new Set(rootGrants[owner.id] ?? []);
    for (const trait of owner.traits) {
      const picked = pickedOn(state, owner.id, trait.id) && grantKey(owner.id, trait.id) !== skip;
      if (picked || (granted.has(trait.id) && traitUnlocked(gates, owner.id, trait.id))) visit(owner.id, trait);
    }
  }

  while (queue.length) {
    const source = queue.shift()!;
    const { ownerId, trait } = source;
    const label = i18n.t(($) => $.game.traitChain.traitLabel, { name: trait.name });
    for (const row of traitGrantRows(trait)) {
      const target = ownerId ?? played.find((id) => !!treeOf(id)?.some((t) => t.id === row.traitId));
      if (target === undefined) reportLacks(trait, row.traitId, (name) => { diagnostics.add(i18n.t(($) => $.game.traitChain.noPlayedHolder, { label, trait: name })); });
      else grant(target, row.traitId, source, label);
    }
    const holderId = ownerId ?? statOwnerOf({ kind: 'you' }, { persona, entities: world.entities ?? tw.entities }, entityStats);
    if (holderId === null) continue;
    for (const row of traitEffectRows(trait)) {
      const effect = effects.get(row.effectId);
      if (!effect) {
        diagnostics.add(i18n.t(($) => $.game.traitChain.noEffect, { label, effect: row.effectId }));
        continue;
      }
      const want: HeldEffectWant = {
        holderId, source: { when: 'trait', ownerId, traitId: trait.id }, sighting: UNSEEN_SIGHTING, rowId: row.id, effectId: effect.id,
        ...(row.power !== undefined && { power: row.power }),
      };
      wants.set(`${holderId}\u0000${ownerId ?? ''}\u0000${trait.id}\u0000${row.id}`, want);
      for (const effectRow of effectTraitRows(effect)) {
        const target = effectTraitOwnerOf(holderId, effectRow.traitId, { owners, persona, entities: world.entities ?? tw.entities });
        grant(target, effectRow.traitId, source, i18n.t(($) => $.game.traitChain.effectLabel, { name: effect.name }), !!effect.hidden);
      }
    }
  }
  return { held, sources, granters, effects: [...wants.values()], diagnostics: [...diagnostics] };
}

/** The first trait whose rows grant `traitId` on `ownerId`, which a switch-off names once its source is gone. */
export function grantingTrait(ownerId: string, traitId: string, world: TraitChainWorld): { ownerId: OwnerId; trait: Trait } | undefined {
  const tw = world.traits;
  const effects = new Map((world.effects ?? []).map((effect) => [effect.id, effect]));
  const grantsIt = (trait: Trait) => traitGrantRows(trait).some((row) => row.traitId === traitId)
    || traitEffectRows(trait).some((row) => effectTraitRows(effects.get(row.effectId)).some((effectRow) => effectRow.traitId === traitId));
  const own = tw.owners?.find((o) => o.id === ownerId)?.traits.find(grantsIt);
  if (own) return { ownerId, trait: own };
  const played = tw.persona ? playedEntityIds(tw.persona, world.entities ?? tw.entities) : [];
  const global = played.includes(ownerId) ? (tw.global?.traits ?? tw.traits).find(grantsIt) : undefined;
  return global && { ownerId: null, trait: global };
}

/** Whether the owner picked the trait and it is not switched off. */
const pickedOn = (state: TraitRuntimeState, ownerId: string, traitId: string): boolean => {
  const owned = state.ownedTraits?.[ownerId];
  return !!owned?.chosen.includes(traitId) && !owned.disabled?.includes(traitId);
};
