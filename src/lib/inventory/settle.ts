/**
 * The inventory settle: item trait grants, item stat effects, trait gates, equip requirements and Bodies,
 * brought in line with the Item Instances together. An equipped Item Instance whose Requirements stop holding, or
 * whose owner's Body no longer holds it, unequips and its effects reverse (Q12, Q48); the passes repeat to a
 * fixed point under a cap (Q66). Pure.
 */
import { fixedEnglish } from '@/lib/fixedEnglish';
import { i18n } from '@/i18n/instance';
import { bodyInForce, bodyMisfits, slotOwnerKey, type BodyPicks, type BodyWorld, type SlotOwner } from '@/lib/bodies';
import { activeBodySources, bodyPicksOf, effectBodyPick, holderBodyKey, nextSourcesOn } from '@/lib/bodySources';
import { itemRuleStates } from '@/lib/imageVisibility';
import { instanceSighting, sameWhere, seenItemName, storedSighting, type SourceSighting } from '@/lib/items';
import { inAuthoredOrder, isHidden, traitOrderIndex } from '@/lib/traitEffects';
import { playedEntityIds } from '@/lib/scope';
import {
  entityStatTraitsInForce, setGrantedTraits, settleTraits, traitForceScope, traitGateInput, traitGates, traitNameIn, traitSwitchLog,
  type GatedTraitResult, type TraitRuntimeState, type TraitWorld,
} from '@/lib/traitRuntime';
import type { RequirementState } from '@/lib/traitGates';
import { ruleText } from '@/lib/traitGateLine';
import { FIXED_FORMAT_LOCALE, formatList } from '@/i18n/formatLocale';
import {
  effectLog, effectTraitHolds, plainHours, settleModifiers, type EffectApplication, type EffectCodeWrite, type EffectTraitHold, type EffectWrite, type SettleNames,
  type EffectEvent, type InstantWrite, type RowApplication,
} from '@/lib/modifierSettle';
import type {
  BodyModifierRow, BodyPick, BodyRuntime, BodySourceOn, BodyTraitOn, Effect, ModifierLedger, EntityStatValues, Item, ItemInstance, ItemInstanceWhere, ItemEffectLedger, ItemTiming, PersonaRef, RuntimeItem, Slot,
  StatModifierRow, Trait, TraitModifierRow,
} from '@/types';
import type { StoredSighting } from '@/lib/items';
import { overwrittenBodies, callGroups, type CallGroup, type ScriptCall } from './scriptCalls';
import { heldWants, rowsByHolder, statOwnerOf, statRowOwnerOf, type ItemUse } from './effects';
import type { ItemScriptEvent } from './index';
import { grantKey, wantedGrants } from './grants';
import { grantingTrait, traitChain, withoutTraitHeld } from '@/lib/traitChain';
import type { OwnerId } from '../scope';

/** How many passes a settle runs before it stops (Q66). */
export const SETTLE_CAP = 10;

export interface InventorySettleState {
  instances: readonly ItemInstance[];
  /** The runtime items the instances name. Absent ⇒ none. */
  runtimeItems?: readonly RuntimeItem[];
  /** The Item Instances before the change being settled, which name the items whose grants leave. */
  previous?: readonly ItemInstance[];
  traits: TraitRuntimeState;
  ledger: ItemEffectLedger | undefined;
  /** The Modifier copies held before the change. Absent ⇒ none. */
  modifiers?: ModifierLedger;
  /** The uses this settle starts with its first group, from the validator's result. A Script's come in `calls`. */
  itemUses?: readonly ItemUse[];
  /** The item and Effect calls of the Scripts this settle lands, in call order. */
  calls?: readonly ScriptCall[];
  /** The Effects a Skill Use applies, before any item use's. */
  applications?: readonly EffectApplication[];
  /** A Skill Use's stat rows, which land once the grants hold. */
  instants?: readonly InstantWrite[];
  /** The story clock's `gameTime`, which the Effects this settle applies start from. Absent ⇒ 0. */
  now?: number;
  /** The Body state before the change. Absent ⇒ none. */
  bodies?: BodyRuntime;
  /** Base Bodies a script wrote since `bodies`, by owner key. They replace the owner's base and settle with the rest. */
  baseWrites?: BodyPicks;
  /** The Item Instances a Body took off earlier in a script chain, which this settle's Body line names too. */
  chainOff?: readonly ItemInstance[];
}

export interface InventorySettleWorld {
  items: readonly Item[];
  /** The authored Effects an item use applies. Absent ⇒ none. */
  effects?: readonly Effect[];
  /** The trait world. Its `itemInstances` are replaced by the settle's own. */
  traits: TraitWorld;
  /** Who `you` is. Absent ⇒ the trait world's persona. */
  persona?: PersonaRef;
  /** The world entities, for the Custom Persona entity a `you` owner can resolve to. */
  entities?: readonly { id: string; customPersona?: boolean }[];
  nameOf?: (trait: Trait) => string;
  /** Resolves the placeholders in an item or stat name. */
  resolve?: (text: string) => string;
  /** How the log names a holder and the stat or trait it lacks. Absent ⇒ by id. */
  names?: SettleNames;
  /** The Bodies and slots owners equip into. Absent ⇒ the settle leaves Bodies alone. */
  bodies?: SettleBodies;
  /** Who `you` was before a persona change, for the Body it had. Absent ⇒ `persona`. */
  previousPersona?: PersonaRef;
  cap?: number;
  /** Keeps unequips that Requirements force out of the log, as a new game does (Q50). */
  quietUnequips?: boolean;
  /** Keeps the gates' own trait switches out of the log, as a new game does: its log names the traits it ends with. */
  quietGateSwitches?: boolean;
  /** Unequips for failed Requirements alone: an item that misfits its Body waits for the commit (Script Run Order Q65). */
  keepMisfits?: boolean;
}

export type SettleBodies = Omit<BodyWorld, 'modifierPicks' | 'basePicks'> & { slots?: readonly Slot[] };

export interface InventorySettleResult {
  instances: readonly ItemInstance[];
  traits: TraitRuntimeState;
  ledger: ItemEffectLedger;
  modifiers: ModifierLedger;
  log: string[];
  /** The `log` lines that say a grant switched a trait, each by its index there. */
  grantLines: GrantLine[];
  /** What the settle did besides `changes`: the traits it switched, and every diagnostic, a Hidden Effect's included. */
  notes: string[];
  /** The Modifier settle's events in order, which the stat callouts read. */
  changes: EffectEvent[];
  /** The traits a gate cascade turned off, and their names as the banner reads them. */
  cascade: Trait[];
  cascadeNames: string[];
  /** One When Unequipped event per Item Instance failed Requirements or a Body change unequipped. */
  events: ItemScriptEvent[];
  bodies: BodyRuntime;
  /** One line per owner whose Body in force changed, naming what that unequipped (Q41). Apart from `log`. */
  bodyLog: string[];
  /** How many Item Instances the owners' Bodies no longer held. */
  bodyUnequipped: number;
  /** The Item Instances the owners' Bodies no longer held. */
  offByBody: readonly ItemInstance[];
  /** The `log` lines that Requirements unequips and the cap wrote. */
  unequipLog: string[];
  /** The state's own `applications` that left their holder no stronger in the Effect. */
  unmoved: EffectApplication[];
}

/** A trait a grant switched, and the log line at `at` that says so. */
export interface GrantLine {
  ownerId: OwnerId;
  traitId: string;
  on: boolean;
  at: number;
}

/** One item's rows of one When acting once on a holder. */
interface Act {
  /** The use or gain that started it; absent for a first gain no call brought. */
  call?: object;
  holderId: string;
  /** The owner key whose base Body an Instant Body row writes. Null = an owner with no Body. */
  bodyOwner: string | null;
  item: Item;
  when: Extract<ItemTiming, 'used' | 'firstObtain'>;
  sighting: StoredSighting;
  /** The entity a stat row of this act moves, by stat id. */
  statHolder: (statId: string) => string;
}

interface Pass {
  /** The base Bodies Instant Body rows wrote, by owner key. */
  bodyWrites: Record<string, BodyPick>;
  /** What the traits' rows held when the pass began, which the next pass compares against. */
  chained: string;
  traits: TraitRuntimeState;
  ledger: ItemEffectLedger;
  modifiers: ModifierLedger;
  log: string[];
  /** Indexed within this pass's `log`. */
  grantLines: GrantLine[];
  notes: string[];
  changes: EffectEvent[];
  unmoved: EffectApplication[];
  cascade: Trait[];
  cascadeNames: string[];
}

const same = (text: string) => text;

/** The settle's reading of the world. */
function reader(world: InventorySettleWorld, runtimeItems: readonly RuntimeItem[] = []) {
  const items = new Map(world.items.map((item) => [item.id, item]));
  const persona = world.persona ?? world.traits.persona;
  const nameOf = world.nameOf ?? ((trait: Trait) => trait.name);
  const resolve = world.resolve ?? same;
  const traitWorld = (instances: readonly ItemInstance[]): TraitWorld => ({ ...world.traits, itemInstances: instances });
  // A grant that leaves takes its item along, so its switch-off names the item it last read.
  const lastSources = new Map<string, SourceSighting & { item: Item }>();
  const chainWorld = (tw: TraitWorld) => ({ traits: tw, effects: world.effects, entities: world.entities, names: world.names });
  const grantsOf = (
    effectInstances: readonly ItemInstance[], tw: TraitWorld, ledger?: ItemEffectLedger, itemUses?: readonly ItemUse[], modifiers?: ModifierLedger,
    instantTraits?: readonly EffectTraitHold[], firstObtainWaits?: (instance: ItemInstance) => boolean,
  ) =>
    wantedGrants(
      effectInstances, { items, owners: tw.owners ?? [], persona, entities: world.entities, names: world.names }, ledger?.firstObtainTraits,
      itemUses, effectTraitHolds(withoutTraitHeld(modifiers), { effects: world.effects, items: world.items }), instantTraits, firstObtainWaits,
    );
  /** What the traits in force hold through their rows, grants from `effectInstances` and `modifiers` as the roots. */
  const chainOf = (
    traits: TraitRuntimeState, effectInstances: readonly ItemInstance[], tw: TraitWorld, ledger?: ItemEffectLedger, modifiers?: ModifierLedger,
    firstObtainWaits?: (instance: ItemInstance) => boolean,
  ) => traitChain(traits, grantsOf(effectInstances, tw, ledger, undefined, modifiers, undefined, firstObtainWaits).held, chainWorld(tw));
  /** The chain's holds as one comparable text. */
  const chainText = (chain: ReturnType<typeof traitChain>) =>
    JSON.stringify([[...chain.sources.keys()], chain.effects.map((want) => [want.holderId, want.source, want.rowId])]);
  /** Whether another pass over `done` would hold other traits or Effect Copies through the traits' rows. */
  const chainMoved = (done: Omit<InventorySettleState, 'instances'> & { chained: string }, instances: readonly ItemInstance[]) =>
    chainText(chainOf(done.traits, instances, traitWorld(instances), done.ledger, done.modifiers)) !== done.chained;
  const remember = (instances: readonly ItemInstance[], ledger: ItemEffectLedger | undefined) => {
    for (const [key, source] of grantsOf(instances, traitWorld(instances), ledger).sources) lastSources.set(key, source);
  };
  const ownerOf = (where: ItemInstanceWhere, entityStats: EntityStatValues) => statOwnerOf(where, { persona, entities: world.entities }, entityStats);
  const statHolderOf = (where: ItemInstanceWhere, holderId: string, entityStats: EntityStatValues) => (statId: string) =>
    statRowOwnerOf(where, statId, { persona, entities: world.entities }, entityStats) ?? holderId;
  const played = persona ? playedEntityIds(persona, world.entities) : [];
  /** The owner key a `where`'s Body goes by, the played entities' the played Persona's. */
  const bodyOwnerOf = (where: ItemInstanceWhere): string | null =>
    (where.kind === 'location' ? null : where.kind === 'you' || played.includes(where.id) ? '' : where.id);
  /** The rows `itemUses` start, After Use rows on each use's stat owner, then `firsts`' First Obtain rows. */
  const actsOf = (itemUses: readonly ItemUse[], firsts: readonly Act[], entityStats: EntityStatValues): Act[] => [
    ...itemUses.flatMap((use) => {
      const holderId = ownerOf(use.where, entityStats);
      const item = items.get(use.itemId);
      return holderId === null || !item ? [] : [{ holderId, bodyOwner: bodyOwnerOf(use.where), item, when: 'used' as const, sighting: storedSighting(use), statHolder: statHolderOf(use.where, holderId, entityStats), call: use }];
    }),
    ...firsts,
  ];
  /** The Effects `acts` apply, under the face its Item Instance showed (R15). The item's user applies it. */
  const applicationsOf = (acts: readonly Act[]): EffectApplication[] => acts.flatMap(({ holderId, item, when, sighting }) => {
    const source = { itemId: item.id, ...sighting };
    return item.modifiers.flatMap((row) => (row.when !== when || row.kind !== 'effect' || !row.effectId ? [] : [{
      holderId, effectId: row.effectId, source, from: holderId, ...(row.duration && { duration: row.duration }),
      ...(row.power !== undefined && { power: row.power }),
    }]));
  });
  /** The plain stat and trait rows `acts` start, Instant or timed, and their timed Body rows. */
  const rowApplicationsOf = (acts: readonly Act[], timed: boolean): RowApplication[] => acts.flatMap(({ holderId, item, when, sighting, statHolder }) => {
    const rows = item.modifiers.filter((row): row is (StatModifierRow | TraitModifierRow | BodyModifierRow) & { when: ItemTiming } =>
      row.when === when && (row.kind === 'stat' || row.kind === 'trait' || (row.kind === 'body' && !!row.pick && timed)) && (plainHours(row) !== null) === timed);
    // A stat row goes to the entity owning its stat; trait and Body rows stay on the act's holder.
    const byHolder = rowsByHolder(rows, (row) => (row.kind === 'stat' ? statHolder(row.statId) : holderId));
    return [...byHolder].map(([owner, own]) => ({ holderId: owner, itemId: item.id, rows: own, sighting }));
  });
  /** The base Bodies written for good, in order: `acts`' Instant Body rows, then Instant Effects' Body rows. None for an
   *  owner whose Body a later Script overwrote (`overwritten`, by the call that made the act or application). */
  const bodyWritesOf = (
    acts: readonly Act[], applied: readonly (EffectApplication & { call?: object })[], overwritten: ReadonlyMap<object, ReadonlySet<string>>,
  ): Record<string, BodyPick> => {
    const out: Record<string, BodyPick> = {};
    const write = (owner: string, pick: BodyPick, call: object | undefined) => {
      if (!(call && overwritten.get(call)?.has(owner))) out[owner] = pick;
    };
    for (const { bodyOwner, item, when, call } of acts) {
      if (bodyOwner === null) continue;
      for (const row of item.modifiers) if (row.when === when && row.kind === 'body' && row.pick && plainHours(row) === null) write(bodyOwner, row.pick, call);
    }
    for (const application of applied) {
      const effect = world.effects?.find((one) => one.id === application.effectId);
      const pick = effectBodyPick(effect);
      if (effect && pick && (application.duration ?? effect.duration).kind === 'instant') write(holderBodyKey(application.holderId, played), pick, application.call);
    }
    return out;
  };
  /** Each owner's first Item Instance of an item with First Obtain rows, which those rows start once (Q4). An owner with no
   *  stats yet, such as `you` before a persona, keeps its First Obtain for later. */
  const firstObtainsOf = (instances: readonly ItemInstance[], done: Readonly<Record<string, readonly string[]>>, entityStats: EntityStatValues) => {
    const firstObtained: Record<string, string[]> = Object.fromEntries(Object.entries(done).map(([id, ids]) => [id, [...ids]]));
    const firsts: Act[] = [];
    for (const instance of instances) {
      const item = itemOf(instance);
      if (!item || !(instance.quantity > 0) || !item.modifiers.some((row) => row.when === 'firstObtain')) continue;
      const holderId = ownerOf(instance.where, entityStats);
      if (holderId === null || !entityStats[holderId] || firstObtained[holderId]?.includes(item.id)) continue;
      firstObtained[holderId] = [...firstObtained[holderId] ?? [], item.id];
      firsts.push({ holderId, bodyOwner: bodyOwnerOf(instance.where), item, when: 'firstObtain', sighting: storedSighting(instanceSighting(instance)), statHolder: statHolderOf(instance.where, holderId, entityStats) });
    }
    return { firstObtained, firsts };
  };
  const itemOf = (instance: ItemInstance) => (instance.item.kind === 'item' ? items.get(instance.item.itemId) : undefined);
  /** An instance as the log names it: "An item" when it is hidden (Q63), the unidentified face when unidentified (Q17).
   *  `fixed` names a hidden one in fixed English, for the equip refusal a save and a script read. */
  const namedItemOf = (ref: ItemInstance['item']) => (ref.kind === 'item' ? items.get(ref.itemId) : runtimeItems.find((r) => r.id === ref.runtimeItemId));
  const instanceName = (instance: ItemInstance, fixed = false) => {
    const item = namedItemOf(instance.item);
    const name = item && seenItemName(item, instanceSighting(instance));
    if (name) return resolve(name);
    return fixed ? fixedEnglish('An item') : i18n.t(($) => $.game.inventoryLog.anItem);
  };

  /** The settle writes `codeWrites` make, each on the stat owner of its holder. */
  const writesOf = (codeWrites: readonly EffectCodeWrite[], entityStats: EntityStatValues): EffectWrite[] => codeWrites.flatMap((write): EffectWrite[] => {
    const holderId = statOwnerOf(write.holder, { persona, entities: world.entities }, entityStats);
    if (holderId === null) return [];
    if (write.kind === 'removeTag') return [{ kind: 'removeTag', holderId, tag: write.tag }];
    if (write.kind === 'remove') return [{ kind: 'remove', holderId, effectId: write.effectId }];
    const from = write.from && statOwnerOf(write.from, { persona, entities: world.entities }, entityStats);
    return [{
      kind: 'apply', holderId, effectId: write.effectId, ...(write.duration && { duration: write.duration }),
      ...(write.power !== undefined && { power: write.power }), ...(from && { from }),
    }];
  });

  /** One pass: grants and stat effects from `effectInstances`, group by group, then the trait gates, which read `instances`.
   *  `groups` start their uses' After Use rows and land their Effect calls, so only one pass gets them. The rest of what
   *  the pass brings in line lands with the first group. */
  const pass = (
    state: Omit<InventorySettleState, 'instances'>, effectInstances: readonly ItemInstance[], instances: readonly ItemInstance[],
    groups: readonly CallGroup[] = callGroups([]), overwritten: ReadonlyMap<object, ReadonlySet<string>> = new Map(),
  ): Pass => {
    const tw = traitWorld(instances);
    const now = state.now ?? 0;
    const startStats = state.traits.entityStats ?? {};
    const { firstObtained, firsts } = firstObtainsOf(effectInstances, state.ledger?.firstObtained ?? {}, startStats);
    // A first gain lands with the group of the call that first brought the item to its owner, else with the first.
    const gainKey = (holderId: string | null, itemId: string) => `${holderId}:${itemId}`;
    const heldBefore = new Set((state.previous ?? []).flatMap((instance) => (instance.item.kind === 'item' && instance.quantity > 0
      ? [gainKey(ownerOf(instance.where, startStats), instance.item.itemId)] : [])));
    const broughtBy = new Map<string, { group: number; call: object }>();
    groups.forEach((group, i) => {
      for (const gain of group.gains) {
        const key = gainKey(ownerOf(gain.where, startStats), gain.itemId);
        if (!heldBefore.has(key) && !broughtBy.has(key)) broughtBy.set(key, { group: i, call: gain });
      }
    });
    const groupOfGain = (holderId: string | null, itemId: string) => broughtBy.get(gainKey(holderId, itemId))?.group ?? 0;
    /** Whether `instance`'s first gain lands after group `i`. */
    const waitsAt = (i: number) => (instance: ItemInstance) =>
      instance.item.kind === 'item' && groupOfGain(ownerOf(instance.where, startStats), instance.item.itemId) > i;
    const wants = heldWants(effectInstances, { items: world.items, entities: world.entities, ...(persona && { persona }) }, startStats);
    const modifierWorld = { effects: world.effects, items: world.items, names: world.names };
    const before = chainOf(state.traits, effectInstances, tw, state.ledger, state.modifiers, waitsAt(0));
    let traits = state.traits;
    let modifiers = state.modifiers ?? {};
    let firstObtainTraits = state.ledger?.firstObtainTraits ?? {};
    const bodyWrites: Record<string, BodyPick> = {};
    const log: string[] = [];
    const grantLines: GrantLine[] = [];
    const notes: string[] = [];
    const changes: EffectEvent[] = [];
    const unmoved: EffectApplication[] = [];
    // Every group reads the held rows again, so a row's diagnostic shows once.
    const reported = new Set<string>();
    const unreported = (lines: readonly string[]) => lines.filter((line) => !reported.has(line));
    // Between groups the gates hold still, so a brief dip switches nothing. The settle after the last group reads them live.
    const heldGates = groups.length > 1 ? traitGates(state.traits, tw) : undefined;
    groups.forEach((group, i) => {
      const first = i === 0;
      const statsBefore = traits.entityStats ?? {};
      const gained = firsts.filter((act) => groupOfGain(act.holderId, act.item.id) === i)
        .map((act) => ({ ...act, call: broughtBy.get(gainKey(act.holderId, act.item.id))?.call }));
      const acts = actsOf(group.itemUses, gained, statsBefore);
      const applications = [...(first && state.applications) || [], ...applicationsOf(acts)];
      const writes = writesOf(group.writes, statsBefore);
      // The Effects and timed rows start first, so the grants and the bounds read the copies they start.
      const applied = settleModifiers(
        {
          ledger: modifiers, entityStats: statsBefore, now, ...(first && { heldEffects: wants.heldEffects, traitEffects: before.effects }), applications,
          rowApplications: rowApplicationsOf(acts, true), writes,
        },
        modifierWorld, (id) => entityStatTraitsInForce(traits.ownedTraits, tw, id),
      );
      const traitsIn = applied.entityStats === statsBefore ? traits : { ...traits, entityStats: applied.entityStats };
      const grants = grantsOf(effectInstances, tw, { firstObtainTraits }, group.itemUses, applied.ledger, applied.instantTraits, waitsAt(i));
      const chain = traitChain(traitsIn, grants.held, chainWorld(tw), heldGates);
      const granted = setGrantedTraits(traitsIn, chain.held, tw, heldGates);
      const appliedLines = effectLog(applied, resolve);
      log.push(...appliedLines);
      const switchLines: string[] = [];
      for (const { ownerId, trait, on } of granted.switched) {
        if (isHidden(trait)) continue;
        const key = grantKey(ownerId, trait.id);
        const source = grants.sources.get(key) ?? (chain.sources.has(key) ? undefined : lastSources.get(key));
        const name = source && seenItemName(source.item, source);
        const byTrait = source ? undefined : chain.sources.get(key) ?? grantingTrait(ownerId, trait.id, chainWorld(tw));
        const traitBy = byTrait && !isHidden(byTrait.trait) ? traitNameIn(tw, byTrait.trait.id, nameOf, byTrait.ownerId) ?? byTrait.trait.name : undefined;
        const by = source ? (name ? resolve(name) : i18n.t(($) => $.game.inventoryLog.anItem)) : traitBy;
        for (const line of traitSwitchLog(traitNameIn(tw, trait.id, nameOf, ownerId) ?? trait.name, on ? 'on' : 'off', [], by)) {
          grantLines.push({ ownerId, traitId: trait.id, on, at: log.length + switchLines.length });
          switchLines.push(line);
        }
      }
      for (const [key, source] of grants.sources) lastSources.set(key, source);
      // The held sources and Instant rows land once the grants hold, so a bound a granted trait moves is in force.
      const grantedStats = granted.state.entityStats ?? {};
      const held = settleModifiers(
        {
          ledger: applied.ledger, entityStats: grantedStats, now, rowApplications: rowApplicationsOf(acts, false),
          ...(first && { held: wants.held, instants: state.instants }),
        },
        modifierWorld, (id) => entityStatTraitsInForce(granted.state.ownedTraits, tw, id),
      );
      const grantDiagnostics = [...grants.diagnostics, ...chain.diagnostics];
      log.push(...switchLines, ...effectLog(held, resolve), ...unreported(grantDiagnostics));
      notes.push(
        ...applied.diagnostics, ...switchLines, ...held.diagnostics,
        ...unreported([...grants.diagnostics, ...grants.hiddenDiagnostics, ...chain.diagnostics]),
      );
      for (const line of [...grantDiagnostics, ...grants.hiddenDiagnostics]) reported.add(line);
      Object.assign(bodyWrites, bodyWritesOf(acts, [
        ...(first && state.applications) || [],
        ...acts.flatMap((act) => applicationsOf([act]).map((application) => ({ ...application, call: act.call }))),
        ...group.writes.flatMap((call) => writesOf([call], statsBefore).flatMap((made) => (made.kind === 'apply' ? [{ ...made, call }] : []))),
      ], overwritten));
      changes.push(...applied.events, ...held.events);
      unmoved.push(...applied.unmoved.filter((one) => state.applications?.includes(one)));
      traits = held.entityStats === grantedStats ? granted.state : { ...granted.state, entityStats: held.entityStats };
      modifiers = held.ledger;
      firstObtainTraits = grants.firstObtainTraits;
    });
    const settled = settleTraits(traits, tw, nameOf);
    return {
      bodyWrites,
      traits: settled.state,
      ledger: {
        ...(Object.keys(firstObtained).length && { firstObtained }),
        ...(Object.keys(firstObtainTraits).length && { firstObtainTraits }),
      },
      modifiers,
      grantLines,
      log: [...log, ...(world.quietGateSwitches ? [] : settled.log)],
      notes: [...notes, ...settled.log],
      changes,
      unmoved,
      chained: chainText(before),
      cascade: settled.cascade,
      cascadeNames: settled.cascadeNames,
    };
  };

  /** Each Requirement's state of `instance`'s Equip Requirements under `instances`, read without the effects of every Item
   *  Instance of that item at that owner (Q49, Q122); null when it has no Requirements. */
  const requirementStates = (state: Omit<InventorySettleState, 'instances'>, instance: ItemInstance, instances: readonly ItemInstance[]): RequirementState[] | null => {
    const item = itemOf(instance);
    if (!item?.equipRequires.length) return null;
    const own = (c: ItemInstance) => c.item.kind === 'item' && c.item.itemId === item.id && sameWhere(c.where, instance.where);
    const without = pass(state, instances.filter((c) => !own(c)), instances);
    // The stats as they stand without the item, never a commit's snapshot; the model reads the clauses.
    return itemRuleStates(traitGateInput(without.traits, { ...traitWorld(instances), gateStats: undefined }), instance, item.equipRequires, FIXED_FORMAT_LOCALE);
  };

  /** The stats some trait or group requires, so a change to one can switch traits. */
  const gatingStats = () => {
    const { traits, global, owners = [] } = world.traits;
    return new Set([...traits, ...(global?.traits ?? []), ...owners.flatMap((each) => each.traits)]
      .flatMap((each) => (each.requires ?? []).flatMap((requirement) => requirement.all))
      .flatMap((condition) => (condition.kind === 'stat' ? [condition.id] : [])));
  };

  /** Whether `item`'s own rows can hold up a Condition of its Equip Requirements, through a trait or directly. */
  const holdsItselfUp = (item: Item): boolean => {
    const conditions = item.equipRequires.flatMap((requirement) => requirement.all);
    const throughTraits = conditions.some((c) => c.kind === 'trait' || c.kind === 'group' || c.kind === 'stat');
    let gating: Set<string> | undefined;
    return !!item.modifiers?.some((row) => row.kind === 'trait' || row.kind === 'effect' || (row.kind === 'stat'
      && (conditions.some((c) => c.kind === 'stat' && c.id === row.statId)
        || (throughTraits && (gating ??= gatingStats()).has(row.statId)))));
  };

  /** Whether `instance`'s Equip Requirements hold. The read without the item costs a whole trait settle, so only an
   *  item that can hold itself up takes it; any other reads `state` as it stands. */
  const requirementsHold = (state: Omit<InventorySettleState, 'instances'>, instance: ItemInstance, instances: readonly ItemInstance[]) => {
    const item = itemOf(instance);
    if (!item?.equipRequires.length) return true;
    const states = holdsItselfUp(item) ? requirementStates(state, instance, instances)!
      : itemRuleStates(traitGateInput(state.traits, { ...traitWorld(instances), gateStats: undefined }), instance, item.equipRequires, FIXED_FORMAT_LOCALE);
    return states.some((requirement) => requirement.holds);
  };

  return { pass, requirementStates, requirementsHold, remember, instanceName: instanceName, chainMoved };
}

/** The Requirements' text, as a refused equip names it: the lock line's joining, "A and B, or C", in the fixed locale. */
const requirementsText = (requirements: readonly RequirementState[]): string => ruleText(requirements.map((requirement) => requirement.conditions.map((c) => c.clause)), FIXED_FORMAT_LOCALE);

/** Every trait an entry can name, active or not: the acquired ones, the world's and each owner's tree. */
function traitLookup(world: TraitWorld, acquired: readonly Trait[]): (on: BodyTraitOn) => Trait | undefined {
  const owners = new Map((world.owners ?? []).map((owner) => [owner.id, owner.traits]));
  return (on) => (on.ownerId === null
    ? acquired.find((t) => t.id === on.traitId) ?? world.traits.find((t) => t.id === on.traitId)
    : owners.get(on.ownerId)?.find((t) => t.id === on.traitId));
}

/** Each owner's winning Body pick under `sourcesOn`. */
const picksOf = (
  sourcesOn: readonly BodySourceOn[], world: TraitWorld, acquired: readonly Trait[], persona: PersonaRef | undefined,
  authored: Pick<InventorySettleWorld, 'items' | 'effects'>,
) => bodyPicksOf(sourcesOn, {
  traitOf: traitLookup(world, acquired), items: authored.items, effects: authored.effects,
  played: persona ? playedEntityIds(persona, world.entities) : [],
});

/** Each owner's winning Body pick, as play reads it between settles. */
export const bodyPicksInPlay = (
  bodies: BodyRuntime, traits: TraitRuntimeState, world: TraitWorld, authored: Pick<InventorySettleWorld, 'items' | 'effects'>,
): BodyPicks => picksOf(bodies.sourcesOn ?? [], world, traits.traits, world.persona, authored);

const unequipped = (instance: ItemInstance): ItemInstance => {
  const { equipped: _off, ...rest } = instance;
  return rest;
};

/**
 * Brings grants, stat effects, trait gates and equipped items in line with `state.instances`. An equipped Item
 * Instance whose Requirements fail unequips; the passes repeat until none does, or stop at the cap with a
 * diagnostic. Never changes its inputs.
 */
export function settleInventory(state: InventorySettleState, world: InventorySettleWorld): InventorySettleResult {
  const read = reader(world, state.runtimeItems);
  const cap = world.cap ?? SETTLE_CAP;
  if (state.previous) read.remember(state.previous, state.ledger);
  const [firstGroup, ...laterGroups] = callGroups(state.calls ?? []);
  const groups = [{ ...firstGroup, itemUses: [...state.itemUses ?? [], ...firstGroup.itemUses] }, ...laterGroups];
  const overwritten = overwrittenBodies(state.calls ?? []);
  const persona = world.persona ?? world.traits.persona;
  const globalOrder = traitOrderIndex(world.traits.traits, world.traits.groups);
  const before = state.bodies?.sourcesOn ?? [];
  const baseBefore: BodyPicks = state.bodies?.base ?? {};
  let baseAfter: BodyPicks = state.baseWrites ? { ...baseBefore, ...state.baseWrites } : baseBefore;
  let sourcesOn: readonly BodySourceOn[] = before;
  let picks: BodyPicks = {};
  let instances = state.instances;
  let current: Omit<InventorySettleState, 'instances'> = state;
  const log: string[] = [];
  const grantLines: GrantLine[] = [];
  const notes: string[] = [];
  const changes: EffectEvent[] = [];
  const cascade: Trait[] = [];
  const cascadeNames: string[] = [];
  const events: ItemScriptEvent[] = [];
  const offByBody: ItemInstance[] = [];
  const unequipLog: string[] = [];
  const unmoved: EffectApplication[] = [];
  const fireUnequipped = (instance: ItemInstance) => {
    if (instance.item.kind !== 'item') return;
    events.push({ timing: 'unequipped', itemId: instance.item.itemId, instanceId: instance.id, where: instance.where, quantity: instance.quantity, by: 'rule' });
  };
  for (let n = 1; ; n += 1) {
    const done = read.pass(current, instances, instances, n === 1 ? groups : undefined, overwritten);
    const { bodyWrites, chained: _chained, changes: passChanges, unmoved: passUnmoved, ...passed } = done;
    changes.push(...passChanges);
    unmoved.push(...passUnmoved);
    current = { ...passed, ...(state.now !== undefined && { now: state.now }) };
    if (Object.keys(bodyWrites).length) baseAfter = { ...baseAfter, ...bodyWrites };
    grantLines.push(...done.grantLines.map((line) => ({ ...line, at: line.at + log.length })));
    log.push(...done.log);
    notes.push(...done.notes);
    cascade.push(...done.cascade);
    cascadeNames.push(...done.cascadeNames);
    const tw: TraitWorld = { ...world.traits, itemInstances: instances };
    const scope = traitForceScope(current.traits, tw);
    // Global traits are held in acquisition order; a same-commit tie goes by tree order (Q40).
    sourcesOn = nextSourcesOn(sourcesOn, activeBodySources(
      { traits: { ...scope, global: inAuthoredOrder(scope.global, globalOrder) }, instances, ledger: current.modifiers }, world,
    ));
    picks = picksOf(sourcesOn, tw, current.traits.traits, persona, world);
    const misfits = world.bodies && !world.keepMisfits
      ? bodyMisfits(instances, { ...world.bodies, items: world.items, runtimeItems: state.runtimeItems ?? [], modifierPicks: picks, basePicks: baseAfter }, persona)
      : [];
    const failing = instances.filter((instance) => {
      if (!instance.equipped || misfits.includes(instance)) return false;
      const requirements = read.requirementStates(current, instance, instances);
      return !!requirements && !requirements.some((requirement) => requirement.holds);
    });
    // Another pass while a switched trait's rows would hold something else.
    const chainMoves = !failing.length && !misfits.length && read.chainMoved({ ...current, chained: done.chained }, instances);
    if (!failing.length && !misfits.length && !chainMoves) break;
    if (n >= cap) {
      log.push(`Inventory settle stopped after ${cap} passes`);
      unequipLog.push(log[log.length - 1]);
      break;
    }
    instances = instances.map((instance) => (failing.includes(instance) || misfits.includes(instance) ? unequipped(instance) : instance));
    for (const instance of failing) {
      if (!world.quietUnequips) {
        log.push(i18n.t(($) => $.game.inventoryLog.requirementUnequipped, { item: read.instanceName(instance) }));
        unequipLog.push(log[log.length - 1]);
      }
      fireUnequipped(instance);
    }
    for (const instance of misfits) fireUnequipped(instance);
    offByBody.push(...misfits);
  }
  const was = world.previousPersona ?? persona;
  const stillOff = (state.chainOff ?? []).filter((instance) => !instances.some((now) => now.id === instance.id && now.equipped));
  // A chain's instance that went back on is not off, and one that came off twice names once.
  const named = [...new Map([...stillOff, ...offByBody].map((instance) => [instance.id, instance])).values()];
  const bodyLog = world.bodies ? bodyChangeLog({
    world: world.bodies,
    before: { picks: picksOf(before, world.traits, state.traits.traits, was, world), base: baseBefore, persona: was },
    after: { picks, base: baseAfter, persona },
    offByBody: named, stillOff, instanceName: read.instanceName, resolve: world.resolve ?? same,
  }) : [];
  const { sourcesOn: _was, base: _base, ...rest } = state.bodies ?? {};
  const bodies: BodyRuntime = {
    ...rest,
    ...(sourcesOn.length ? { sourcesOn: [...sourcesOn] } : {}),
    ...(Object.keys(baseAfter).length ? { base: baseAfter } : {}),
  };
  return {
    instances, traits: current.traits, ledger: current.ledger ?? {}, modifiers: current.modifiers ?? {}, log, grantLines, notes, changes, cascade, cascadeNames, events,
    bodies, bodyLog, bodyUnequipped: offByBody.length, offByBody, unequipLog, unmoved,
  };
}

interface BodyChange {
  world: SettleBodies;
  before: { picks: BodyPicks; base: BodyPicks; persona: PersonaRef | undefined };
  after: { picks: BodyPicks; base: BodyPicks; persona: PersonaRef | undefined };
  offByBody: readonly ItemInstance[];
  /** The `offByBody` instances a script chain took off between its Scripts. */
  stillOff: readonly ItemInstance[];
  instanceName: (instance: ItemInstance, fixed?: boolean) => string;
  resolve: (text: string) => string;
}

/** "Body: Wolf" for the played Persona, "Rex's Body: Wolf" for an entity, with ". Unequipped A, B" when the
 *  change took items off (Q41). One line per owner whose Body in force changed, or ends unchanged over an item a
 *  script chain took off. */
function bodyChangeLog(change: BodyChange): string[] {
  const { world, before, after } = change;
  const entityIds = new Set([
    ...Object.keys(before.picks), ...Object.keys(after.picks), ...Object.keys(before.base), ...Object.keys(after.base),
    ...change.offByBody.flatMap((instance) => (instance.where.kind === 'entity' ? [instance.where.id] : [])),
  ]);
  const owners: SlotOwner[] = [{ kind: 'you' }, ...[...entityIds].filter(Boolean).map((id) => ({ kind: 'entity' as const, id }))];
  return owners.flatMap((owner) => {
    const was = bodyInForce({ ...world, modifierPicks: before.picks, basePicks: before.base }, owner, before.persona);
    const is = bodyInForce({ ...world, modifierPicks: after.picks, basePicks: after.base }, owner, after.persona);
    const key = slotOwnerKey(owner);
    const same = was?.id === is?.id;
    const off = (same ? change.stillOff : change.offByBody).filter((instance) => instance.where.kind !== 'location' && slotOwnerKey(instance.where) === key)
      .map((instance) => change.instanceName(instance));
    if (same && !off.length) return [];
    const entity = owner.kind === 'entity' ? world.entities?.find((e) => e.id === owner.id) : undefined;
    const body = is ? change.resolve(is.name) : null;
    const items = formatList(off, 'unit');
    if (owner.kind !== 'entity') {
      if (body === null) return [off.length ? i18n.t(($) => $.game.inventoryLog.body.noneUnequipped, { items }) : i18n.t(($) => $.game.inventoryLog.body.none)];
      return [off.length ? i18n.t(($) => $.game.inventoryLog.body.isUnequipped, { body, items }) : i18n.t(($) => $.game.inventoryLog.body.is, { body })];
    }
    const name = change.resolve(entity?.name ?? owner.id);
    if (body === null) return [off.length ? i18n.t(($) => $.game.inventoryLog.body.entityNoneUnequipped, { name, items }) : i18n.t(($) => $.game.inventoryLog.body.entityNone, { name })];
    return [off.length ? i18n.t(($) => $.game.inventoryLog.body.entityIsUnequipped, { name, body, items }) : i18n.t(($) => $.game.inventoryLog.body.entityIs, { name, body })];
  });
}

/** Why `instance` cannot be equipped under `instances` (Q49), or null when its Requirements hold. For the validator's
 *  equip check. */
export function equipRequirement(state: Omit<InventorySettleState, 'instances'>, world: InventorySettleWorld) {
  const read = reader(world, state.runtimeItems);
  return (instance: ItemInstance, instances: readonly ItemInstance[]): string | null => {
    const requirements = read.requirementStates(state, instance, instances);
    if (!requirements || requirements.some((requirement) => requirement.holds)) return null;
    return fixedEnglish(`${read.instanceName(instance, true)} requires that ${requirementsText(requirements)}`);
  };
}

/** Whether an equipped Item Instance's Requirements fail over `state`, checked without running the settle. */
export function hasBrokenEquip(state: InventorySettleState, world: InventorySettleWorld): boolean {
  const read = reader(world, state.runtimeItems);
  return state.instances.some((instance) => !!instance.equipped && !read.requirementsHold(state, instance, state.instances));
}

/**
 * Item grants, item effects, trait gates and equip requirements settled together over `state` (Q48, Q123).
 * The same state, and no `items`, when nothing moves. It applies no Effect, but brings the held copies in line.
 */
export function settleTraitsWithItems(
  state: TraitRuntimeState, held: Pick<InventorySettleState, 'instances' | 'runtimeItems' | 'ledger' | 'now' | 'bodies' | 'modifiers'>,
  world: InventorySettleWorld,
): GatedTraitResult {
  const settled = settleInventory({ ...held, traits: state }, world);
  const itemsMoved = settled.instances !== held.instances || JSON.stringify(settled.ledger) !== JSON.stringify(held.ledger ?? {})
    || JSON.stringify(settled.modifiers) !== JSON.stringify(held.modifiers ?? {})
    || JSON.stringify(settled.bodies) !== JSON.stringify(held.bodies) || settled.bodyLog.length > 0;
  if (settled.traits === state && !itemsMoved) return { state, log: settled.log, cascade: [], cascadeNames: [] };
  return {
    state: settled.traits === state ? { ...state } : settled.traits, log: settled.log, cascade: settled.cascade, cascadeNames: settled.cascadeNames,
    items: {
      instances: settled.instances, ledger: settled.ledger, modifiers: settled.modifiers, bodies: settled.bodies, bodyLog: settled.bodyLog,
      bodyUnequipped: settled.bodyUnequipped, events: settled.events, changes: settled.changes,
    },
  };
}
