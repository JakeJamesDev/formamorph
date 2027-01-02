// Trait gates: what Requirements unlock, and what a selection settles to. Every owner gates on its
// own active set. A Condition reads the owner it names when that owner holds the target, else global scope
// for a global target (Q10, Q29).

import type {
  Daypart, ItemInstance, ItemCondition, OptionCondition, PersonaRef, ConditionOwner, StatComparison, StatCondition, TimeCondition, Trait, TraitGroup, Condition, Requirement, WeatherKind, WeatherCondition, OpeningCondition,
  SlotRule, ValuedWorldOption, WorldOption, WorldOptionValues,
} from '@/types';
import { DAYPARTS, OPENING_DAYPART } from './gameClock';
import { ALL_WEATHER_KINDS, weatherKindsText } from './weather';
import { clauseWords, shapeParts, type ClauseText, type ClauseWords, type LeadPolar, type OwnedShapes, type Polar } from './conditionClauseWords';
import { isDrawnOpening, openingKeyId, openingLabelMap, openingNames } from './openingCondition';
import type { OpeningKey } from './drawnOpening';
import type { OpeningPickGroup } from './testBench/openingPick';
import { defaultPicks, exclusiveSiblings, isAlwaysOn, isHidden, traitOrderIndex } from './traitEffects';
// The generic tree, not traitTree: that module reads the owner resolver, which reads this one.
import { buildTree, flattenTree } from './groupTree';
import { blueprintsSubtreeIds } from './blueprintGroups';
import { conditionsOf, requirementsHold } from './requirements';
import { optionDefault, optionValue, valuedOptions } from './worldOptions';
import { faceName, isUnidentified, itemHasUnidentifiedFace, stateKey, stateTextKey } from './items';
import { partOf, playedEntityIds, scoped, scopedEntries, scopeKey, withPart, type OwnerId, type Scoped } from './scope';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';

/** The breadcrumb of a world trait or group with no group above it. */
export const worldBreadcrumb = (): readonly string[] => [i18n.t(($) => $.game.traitGates.worldBreadcrumb)];

/** One tree of traits and groups: global scope's, or an entity owner's. */
export interface GateTree {
  traits: readonly Trait[];
  groups: readonly TraitGroup[];
}

/** One entity owner's traits and groups. Its node sits in the world tree under `parentGroupId`. */
export interface GateOwner extends GateTree {
  id: string;
  /** The entity's name, for "Albus: Paladin". */
  name: string;
  /** The world group the owner's node sits in; absent or null = top level. */
  parentGroupId?: string | null;
}

/** A tree with the owner that holds it: an entity owner, or global scope with a null id and no name. */
export type GateScopeTree = GateTree & { id: OwnerId; name: string; parentGroupId?: string | null };

/** The global tree as a scope. */
const globalScopeTree = (tree: GateTree): GateScopeTree => ({ id: null, name: '', traits: tree.traits, groups: tree.groups });

/** Every scope in the input: global scope first, then each entity owner in input order. */
export const gateTrees = (input: Pick<GateInput, 'global' | 'owners'>): GateScopeTree[] => [globalScopeTree(input.global), ...input.owners];

/** `fn` of each scope, scoped by the scope's id. A list without a global scope gets `fn`'s value for none. */
function perScopeOf<T, H extends { id: OwnerId }>(scopes: Iterable<H>, fn: (scope: H) => T, none: T): Scoped<T> {
  let global = none;
  const owners: Record<string, T> = {};
  for (const scope of scopes) {
    if (scope.id === null) global = fn(scope);
    else owners[scope.id] = fn(scope);
  }
  return { global, owners };
}

/** A world entity a "playing as" Condition can name. */
export interface GateEntity {
  id: string;
  name: string;
  persona?: boolean;
  /** Whether a persona stays out of the cast while it isn't played. */
  personaOnly?: boolean;
  /** The Custom Persona mark: the entity's set is the player's under None and a library persona. */
  customPersona?: boolean;
}

/** One stat as a stat Condition reads it: its value on its effective min→max. */
export interface GateStat {
  name: string;
  value: number;
  min: number;
  max: number;
  /** Switched off: a Condition on it is unresolved (Q21). */
  inert?: boolean;
  /** Hidden from the player, so player-facing lines leave a Condition on it out. */
  hidden?: boolean;
}

/** Stat id → one scope's stat. */
export type GateStatSet = Readonly<Record<string, GateStat>>;

/** The global stats and each entity owner's, by stat id. */
export type GateStats = Scoped<GateStatSet>;

/** Each scope's active trait ids. */
export type GateActive = Scoped<readonly string[]>;

/** No trait active anywhere. */
export const NO_ACTIVE: GateActive = scoped([]);

/** An authored item as a Condition reads it. `slotRule` marks an item that can be equipped. */
export interface GateItem {
  id: string;
  name: string;
  slotRule?: SlotRule;
  unidentifiedName?: string;
  unidentifiedDescription?: string;
}

export interface GateInput {
  /** Global scope's tree: the traits and groups no one owns. */
  global: GateTree;
  /** Every present entity owner. */
  owners: readonly GateOwner[];
  active: GateActive;
  /** Absent, every stat Condition is unresolved. */
  stats?: GateStats;
  /** The world's Blueprint stats by id, which a Blueprint's own field reads with no owner. Absent, none. */
  blueprintStats?: GateStatSet;
  /** Setup only: the stats a game starts with under a set of picks (Q26). Present, a trait's gate reads the
   *  stats of the picks around it, its own left out, and the settle grows them from the ground up. */
  statsOf?: (active: GateActive) => GateStats;
  /** Play only: `stats` with one held trait's own contribution taken out, which that trait's gate reads (Q32). */
  statsWithout?: (ownerId: OwnerId, traitId: string) => GateStats;
  /** The story clock's daypart, which a time Condition reads. Absent, the opening hour's: what authoring
   *  lenses read. */
  daypart?: Daypart;
  /** The World Weather, which a weather Condition reads. Absent, Clear: authoring reads the Default Weather it is given. */
  weather?: WeatherKind;
  /** The kinds a weather Condition can pick, Clear first. Present only while the world's weather can change: absent, the editor offers none. */
  weatherKinds?: readonly WeatherKind[];
  /** The Drawn Opening, resolved against the cast, which an Opening Condition reads. Absent or null, none. */
  opening?: OpeningKey | null;
  /** Every Opening an Opening Condition can name, grouped by owner. Present only outside play: absent, the editor
   *  offers none and no listed key reads as missing. */
  openings?: readonly OpeningPickGroup[];
  entities: readonly GateEntity[];
  /** Owners a lock line can name, with their traits and groups, though this input may not hold them. No Condition reads them. */
  knownOwners?: readonly GateOwner[];
  persona: PersonaRef;
  /** Every world trait and group a Condition can name, whether or not a present owner holds it. Absent,
   *  only the owners' items resolve. */
  originals?: { traits: readonly Trait[]; groups: readonly TraitGroup[] };
  /** Every Item Instance in play, hidden ones included (Q63). Absent, no one owns anything. */
  itemInstances?: readonly ItemInstance[];
  /** Every authored item an item Condition can name. Absent, every item Condition is unresolved. */
  worldItems?: readonly GateItem[];
  /** The traits item grants hold (Q52): `only` the active ones no pick holds, which count toward no Pick
   *  Count; `waiting` the ones whose gate fails, which join when it holds. Absent, none. */
  grants?: { only: GateActive; waiting: GateActive };
  /** The world's Options, which an Option Condition reads. Absent, every Option Condition is unresolved. */
  worldOptions?: readonly WorldOption[];
  /** The playthrough's Option values. Absent, or missing an id, the Option's default (Q25). */
  optionValues?: WorldOptionValues;
  /** Who reads the Condition clauses. The player's say "you" for the played persona (Q18). Absent, the author. */
  reader?: 'author' | 'player';
}

/** One Condition's state against the active sets. */
export interface ConditionState {
  /** The Condition as a clause in the reader's view, which the gate line joins (Q18). */
  clause: string;
  holds: boolean;
  unresolved: boolean;
  /** The target is a Hidden trait, a hidden or inert stat, or a hidden Option, so player-facing lines leave
   *  it out (Q14, Q21, Q11). */
  hidden: boolean;
}

/** One Requirement's state: it holds when every Condition in it holds. */
export interface RequirementState {
  holds: boolean;
  conditions: ConditionState[];
}

export interface GateState {
  unlocked: boolean;
  /** Every Requirement in authored order. Empty for an ungated trait. */
  requirements: RequirementState[];
}

/** Every Condition's state across the gate's Requirements, in authored order. */
export const gateConditions = (gate: GateState): ConditionState[] => gate.requirements.flatMap((requirement) => requirement.conditions);

/** Trait id → a scope's gate on the trait, for global scope and each entity owner. */
export type GateStates = Scoped<ReadonlyMap<string, GateState>>;

export const gateOf = (states: GateStates, ownerId: OwnerId, traitId: string): GateState | undefined =>
  partOf(states, ownerId)?.get(traitId);

/** A trait and the owner it belongs to; a null owner is global scope. */
export interface GateTraitRef {
  ownerId: OwnerId;
  traitId: string;
}

/** The active ids `ownerId` holds; none for an owner the input lacks. */
export const activeOf = (active: GateActive, ownerId: OwnerId): readonly string[] =>
  partOf(active, ownerId) ?? [];

/** The first scope whose tree holds `traitId`, global scope first: the world's copy of an original, else
 *  the entity that owns it. */
export const ownerHolding = (input: Pick<GateInput, 'global' | 'owners'>, traitId: string): GateScopeTree | undefined =>
  gateTrees(input).find((o) => o.traits.some((t) => t.id === traitId));

/** The scope `ownerId` names in the input. */
export const gateTreeOf = (input: Pick<GateInput, 'global' | 'owners'>, ownerId: OwnerId): GateScopeTree | undefined =>
  (ownerId === null ? globalScopeTree(input.global) : input.owners.find((o) => o.id === ownerId));

/** The refs the player may see named: every one but a Hidden trait in its owner's tree. */
export const shownRefs = (input: Pick<GateInput, 'global' | 'owners'>, refs: readonly GateTraitRef[]): GateTraitRef[] =>
  refs.filter((ref) => !gateTreeOf(input, ref.ownerId)?.traits.some((t) => t.id === ref.traitId && isHidden(t)));

/** The owner a Condition names; absent for the same owner, "playing as" and an Option. */
export const conditionOwnerOf = (condition: Condition): ConditionOwner | undefined =>
  (condition.kind === 'playingAs' || condition.kind === 'option' ? undefined : condition.owner);

/** One key per owner choice, so two Conditions compare by it. */
export const conditionOwnerKey = (owner?: ConditionOwner): string =>
  // eslint-disable-next-line i18next/no-literal-string -- owner keys
  (owner === undefined ? 'same' : owner.kind === 'you' ? 'you' : `entity:${owner.id}`);

/** The State word an item Condition requires as stacking compares it: trimmed and lower case, empty for none (Q31). */
const itemStateKey = (condition: ItemCondition): string => stateTextKey(condition.state);

/** The dayparts a time Condition holds in, Not folded in. An empty list holds in none, Not or not. */
export const heldDayparts = (condition: TimeCondition): Daypart[] =>
  (condition.dayparts.length ? DAYPARTS.filter((d) => condition.dayparts.includes(d) !== !!condition.not) : []);

/** The kinds a weather Condition holds under, Not folded in over every kind. An empty list holds under none. */
export const heldWeatherKinds = (condition: WeatherCondition): WeatherKind[] =>
  (condition.kinds.length ? ALL_WEATHER_KINDS.filter((k) => condition.kinds.includes(k) !== !!condition.not) : []);

const sameKinds = (a: WeatherCondition, b: WeatherCondition): boolean => heldWeatherKinds(a).join() === heldWeatherKinds(b).join();

/** Whether the Drawn Opening `drawn` is one of the Condition's Openings, Not folded in. An empty list holds never. */
export const openingHolds = (condition: OpeningCondition, drawn: OpeningKey | null | undefined): boolean =>
  condition.openings.length > 0 && condition.openings.some((key) => isDrawnOpening(key, drawn)) !== !!condition.not;

/** Whether two Opening Conditions list the same Openings, in any order. */
const sameOpenings = (a: OpeningCondition, b: OpeningCondition): boolean =>
  a.openings.length === b.openings.length && a.openings.every((key) => b.openings.some((other) => openingKeyId(key) === openingKeyId(other)));

const sameDayparts = (a: TimeCondition, b: TimeCondition): boolean => heldDayparts(a).join() === heldDayparts(b).join();

/** Whether two Conditions add the same gate: the same target under the same owner, both plain or both Not,
 *  for a stat the same comparison, and for a time or weather the same held set, however Not writes it. */
export const sameCondition = (a: Condition, b: Condition): boolean =>
  a.kind === b.kind && a.id === b.id && conditionOwnerKey(conditionOwnerOf(a)) === conditionOwnerKey(conditionOwnerOf(b))
  && (a.kind === 'time' || a.kind === 'weather' || !a.not === !b.not)
  && (a.kind !== 'stat' || (b.kind === 'stat' && a.operator === b.operator && a.value === b.value && a.unit === b.unit))
  && (a.kind !== 'item' || (b.kind === 'item' && a.status === b.status && itemStateKey(a) === itemStateKey(b) && a.identity === b.identity))
  && (a.kind !== 'time' || (b.kind === 'time' && sameDayparts(a, b)))
  && (a.kind !== 'weather' || (b.kind === 'weather' && sameKinds(a, b)))
  && (a.kind !== 'opening' || (b.kind === 'opening' && sameOpenings(a, b)))
  && (a.kind !== 'option' || (b.kind === 'option' && a.valueId === b.valueId && a.operator === b.operator && a.value === b.value));

interface Located<T> { owner: GateScopeTree; item: T }

const key = (ownerId: OwnerId, traitId: string) => `${scopeKey(ownerId)}\u0000${traitId}`;
const keyOf = (t: Located<{ id: string }>) => key(t.owner.id, t.item.id);

/** Whether `id` is active in scope `ownerId`. */
type ActiveIn = (ownerId: OwnerId, id: string) => boolean;

/** The stats `ownerId` holds; none for an owner the input lacks. */
const statsIn = (stats: GateStats | undefined, ownerId: OwnerId): GateStatSet | undefined =>
  (stats && partOf(stats, ownerId));

interface OwnerIndex {
  owner: GateScopeTree;
  traits: Map<string, Located<Trait>>;
  groups: Map<string, Located<TraitGroup>>;
  /** Group id → every trait below it in this owner's tree. */
  below: Map<string, string[]>;
  /** Trait id → its exclusive siblings, which picking it retires, so they never hold it up. */
  rivals: Map<string, Set<string>>;
}

/** Lookups built once per input: each owner's tree, every name a Condition can read, and the player set. */
function index(input: GateInput) {
  const owners = new Map<OwnerId, OwnerIndex>();
  const traitNames = new Map<string, string>();
  const groupNames = new Map<string, string>();
  const hiddenTraits = new Set<string>();
  const nameTrait = (trait: Trait) => {
    if (traitNames.has(trait.id)) return;
    traitNames.set(trait.id, trait.name);
    if (isHidden(trait)) hiddenTraits.add(trait.id);
  };
  for (const trait of input.originals?.traits ?? []) nameTrait(trait);
  for (const group of input.originals?.groups ?? []) groupNames.set(group.id, group.name);
  for (const owner of gateTrees(input)) {
    const traits = new Map(owner.traits.map((item) => [item.id, { owner, item }]));
    const groups = new Map(owner.groups.map((item) => [item.id, { owner, item }]));
    for (const trait of owner.traits) nameTrait(trait);
    for (const group of owner.groups) if (!groupNames.has(group.id)) groupNames.set(group.id, group.name);
    const below = new Map<string, string[]>();
    const collect = (groupId: string): string[] => {
      const cached = below.get(groupId);
      if (cached) return cached;
      below.set(groupId, []);
      const ids = [
        ...owner.traits.filter((t) => (t.groupId ?? null) === groupId).map((t) => t.id),
        ...owner.groups.filter((g) => g.parentId === groupId).flatMap((g) => collect(g.id)),
      ];
      below.set(groupId, ids);
      return ids;
    };
    for (const group of owner.groups) collect(group.id);
    const rivals = new Map(owner.traits.map((t) => [t.id, new Set(exclusiveSiblings(t, owner.traits, owner.groups))]));
    owners.set(owner.id, { owner, traits, groups, below, rivals });
  }
  const known = {
    owner: new Map(input.knownOwners?.map((owner) => [owner.id, owner.name])),
    trait: new Map(input.knownOwners?.flatMap((owner) => owner.traits).map((trait) => [trait.id, trait])),
    group: new Map(input.knownOwners?.flatMap((owner) => owner.groups).map((group) => [group.id, group])),
  };
  const entities = new Map(input.entities.map((entity) => [entity.id, entity]));
  const played = playedEntityIds(input.persona, input.entities);
  // Picks move values, never which stats exist, so any set names them.
  const stats = input.stats ?? input.statsOf?.(NO_ACTIVE);
  const global = globalItems(input);
  const holds = (ownerId: OwnerId, condition: Targeted): boolean => (condition.kind === 'item' ? false
    : condition.kind === 'stat' ? !!statsIn(stats, ownerId)?.[condition.id]
    : !!owners.get(ownerId)?.[condition.kind === 'trait' ? 'traits' : 'groups'].has(condition.id));
  const isGlobal = (condition: Targeted): boolean => (condition.kind === 'item' ? false : condition.kind === 'stat' ? !!stats?.global[condition.id]
    : (condition.kind === 'trait' ? global.traits : global.groups).has(condition.id));
  /** The scopes a Condition on `from` reads: those it names (the host for Same Owner, the played entities
   *  for You) when one holds the target; else global scope for a global target (Q10, Q29); else the named
   *  ones. */
  const ownerSet = (condition: Targeted, from: GateScopeTree): ReadonlySet<OwnerId> => {
    const named: OwnerId[] = condition.owner === undefined ? [from.id] : condition.owner.kind === 'you' ? played : [condition.owner.id];
    if (named.some((id) => holds(id, condition)) || !isGlobal(condition)) return new Set(named);
    return new Set([null]);
  };
  const traitsBelow = (set: ReadonlySet<OwnerId>, groupId: string): string[] =>
    [...set].flatMap((ownerId) => owners.get(ownerId)?.below.get(groupId) ?? []);
  const itemNames = new Map((input.worldItems ?? []).map((item) => [item.id, item.name]));
  /** The instances of the item an item Condition on `from` names, held by its owner. */
  const instancesOf = (condition: ItemCondition, from: GateScopeTree): ItemInstance[] => {
    const owner: ConditionOwner = condition.owner ?? (from.id === null ? { kind: 'you' } : { kind: 'entity', id: from.id });
    const ids = owner.kind === 'you' ? played : [owner.id];
    const you = owner.kind === 'you' || ids.some((id) => played.includes(id));
    return (input.itemInstances ?? []).filter((instance) => instance.item.kind === 'item' && instance.item.itemId === condition.id && instance.quantity > 0
      && (instance.where.kind === 'you' ? you : instance.where.kind === 'entity' && ids.includes(instance.where.id)));
  };
  /** Whether an item Condition on `from` holds before Not: one instance of its owner matches the status, the State
   *  word and the identity together. An owner-less one on global scope reads the persona (Q88); a played entity
   *  reads the instances of `you` (Q54, Q90). */
  const itemHeld = (condition: ItemCondition, from: GateScopeTree, visibleOnly = false): boolean => {
    const state = itemStateKey(condition);
    return instancesOf(condition, from).some((instance) => (!visibleOnly || instance.visibility === 'visible') && (condition.status === 'owned' || !!instance.equipped)
      && (!state || stateKey(instance) === state)
      && (condition.identity === undefined || isUnidentified(instance) === (condition.identity === 'unidentified')));
  };
  const worldItem = new Map((input.worldItems ?? []).map((item) => [item.id, item]));
  /** The name the player's text gives a required item: its unidentified face while its owner holds no visible
   *  identified instance (Q45). `from` absent, the owner is unknown and the true name reads. */
  const itemNameFor = (condition: ItemCondition, from?: GateScopeTree): string | undefined => {
    const item = worldItem.get(condition.id);
    if (!item) return undefined;
    const showUnidentified = input.reader === 'player' && from && itemHasUnidentifiedFace(item)
      && !instancesOf(condition, from).some((instance) => instance.visibility === 'visible' && !isUnidentified(instance));
    return faceName(item, !!showUnidentified);
  };
  const statNames = new Map<string, string>();
  for (const [, set] of [...(stats ? scopedEntries(stats) : []), [null, input.blueprintStats ?? {}] as const]) {
    for (const [id, stat] of Object.entries(set)) if (!statNames.has(id)) statNames.set(id, stat.name);
  }
  // The world's own traits and groups, Blueprints included: the originals, else the global tree.
  const worldTree = input.originals ?? input.global;
  const inWorld = { trait: new Set(worldTree.traits.map((t) => t.id)), group: new Set(worldTree.groups.map((g) => g.id)) };
  /** Whether a Condition's target is a Blueprint trait, group or stat: one only entities that link it hold. */
  const isBlueprint = (condition: Targeted): boolean => {
    if (condition.kind === 'item' || isGlobal(condition)) return false;
    return condition.kind === 'stat' ? !!input.blueprintStats?.[condition.id] : inWorld[condition.kind].has(condition.id);
  };
  /** The stat a stat Condition on `host`'s gate reads in `read`: the first scope of the id in its owner set. Null when
   *  no scope in the set has it. */
  const statOf = (condition: StatCondition, host: Located<{ id: string }>, read: GateStats | undefined = stats): GateStat | null => {
    for (const ownerId of ownerSet(condition, host.owner)) {
      const stat = statsIn(read, ownerId)?.[condition.id];
      if (stat) return stat;
    }
    // A Blueprint trait's own gate reads its stat with no owner, though no scope on it holds one.
    const own = host.owner.id === null && condition.owner === undefined && inWorld.trait.has(host.item.id) && !global.traits.has(host.item.id);
    return (own && isBlueprint(condition) && input.blueprintStats?.[condition.id]) || null;
  };
  /** Whether no scope holds stat `id`: a Blueprint stat no entity links. */
  const unlinkedStat = (id: string): boolean => !!input.blueprintStats?.[id] && !(stats && scopedEntries(stats).some(([, set]) => id in set));
  const options = new Map(valuedOptions(input.worldOptions).map((option) => [option.id, option]));
  return {
    owners, traitNames, groupNames, hiddenTraits, statNames, entities, global, isGlobal, isBlueprint, unlinkedStat, ownerSet, traitsBelow, statOf, itemNames, itemNameFor, itemHeld, persona: input.persona, known, played, reader: input.reader, globalTree: globalScopeTree(input.global),
    daypart: input.daypart ?? OPENING_DAYPART, weather: input.weather ?? 'clear', options, optionValues: input.optionValues,
    opening: input.opening ?? null, openingLabels: input.openings && openingLabelMap(input.openings),
  };
}

/** A Condition that names a trait, a group or a stat. */
type Targeted = Exclude<Condition, { kind: 'playingAs' } | TimeCondition | WeatherCondition | OpeningCondition | OptionCondition>;

/** A Condition whose target is a trait, a group or a persona: one an active set or the persona decides. */
type Switched = Exclude<Condition, StatCondition | TimeCondition | WeatherCondition | OpeningCondition | ItemCondition | OptionCondition>;

/** A Condition whose target an owner holds or lacks. */
export type ReadableCondition = Exclude<Targeted, ItemCondition>;

/** Whether `reader` can read what a Condition names: on the entity it names, else the reader, else the world's own
 *  outside Blueprints (Gate List D7). A trait group counts while it holds a trait. */
export function targetReader(input: GateInput): (condition: ReadableCondition, reader: OwnerId) => boolean {
  const idx = index(input);
  const holds = (ownerId: OwnerId, condition: ReadableCondition): boolean => (condition.kind === 'stat' ? !!statsIn(input.stats, ownerId)?.[condition.id]
    : condition.kind === 'trait' ? !!idx.owners.get(ownerId)?.traits.has(condition.id)
      : !!idx.owners.get(ownerId)?.below.get(condition.id)?.length);
  return (condition, reader) => {
    const named = condition.owner?.kind === 'entity' ? condition.owner.id : reader;
    return (named !== null && holds(named, condition)) || (idx.isGlobal(condition) && holds(null, condition));
  };
}

/** A Condition that reads no active set: its Not evaluates directly, never through a target that resolves. */
const readsNoSet = (condition: Condition): boolean =>
  condition.kind === 'stat' || condition.kind === 'item' || condition.kind === 'option' || condition.kind === 'time' || condition.kind === 'weather' || condition.kind === 'opening';

/** The global traits and groups: the world's own, outside Blueprints. Read from the originals, else from the
 *  global tree. */
export function globalItems(input: Pick<GateInput, 'global' | 'originals'>): { traits: ReadonlySet<string>; groups: ReadonlySet<string> } {
  const world = input.originals ?? input.global;
  const groups = world.groups;
  const blueprints = blueprintsSubtreeIds(groups);
  return {
    traits: new Set(world.traits.filter((t) => t.groupId == null || !blueprints.has(t.groupId)).map((t) => t.id)),
    groups: new Set(groups.filter((g) => !blueprints.has(g.id)).map((g) => g.id)),
  };
}

/** Whether `traitId` is a Blueprint trait: the world holds it, and it is no global trait. */
export function isBlueprintTrait(input: Pick<GateInput, 'global' | 'originals'>, traitId: string): boolean {
  const world = input.originals ?? input.global;
  return world.traits.some((t) => t.id === traitId) && !globalItems(input).traits.has(traitId);
}

type Index = ReturnType<typeof index>;

/** Fields the index never reads: what changes between calls that share one. */
// eslint-disable-next-line no-restricted-syntax -- GateInput field names, not text
const UNINDEXED: ReadonlySet<string> = new Set<keyof GateInput>(['active', 'grants']);

/** Indexes shared by gate calls whose inputs match in every field but the active sets and grants. Matching is by
 *  identity, so an input edited in place after a call reads that call's index. */
export interface GateIndexCache {
  readonly byOwners: WeakMap<readonly GateOwner[], { input: GateInput; idx: Index }[]>;
}

export const gateIndexCache = (): GateIndexCache => ({ byOwners: new WeakMap() });

/** Whether `a` and `b` hold the same object in every field the index reads. */
function sameIndexed(a: GateInput, b: GateInput): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (!UNINDEXED.has(k) && a[k as keyof GateInput] !== b[k as keyof GateInput]) return false;
  }
  return true;
}

/** The index of `input`: from `cache` when an earlier input matches it, else built. */
function indexOf(input: GateInput, cache?: GateIndexCache): Index {
  if (!cache) return index(input);
  const entries = cache.byOwners.get(input.owners) ?? [];
  const hit = entries.find((e) => sameIndexed(e.input, input));
  if (hit) return hit.idx;
  const idx = index(input);
  entries.push({ input, idx });
  cache.byOwners.set(input.owners, entries);
  return idx;
}

/** Each owner's active set, limited to the traits it holds: a pick an owner no longer holds, such as a
 *  Custom Persona pick lying dormant under a world persona, opens nothing. `settle` locates the same way. */
const activeSets = (input: GateInput): ActiveIn => {
  const sets = new Map(gateTrees(input).map((owner) => {
    const held = new Set(owner.traits.map((t) => t.id));
    return [owner.id, new Set(activeOf(input.active, owner.id).filter((id) => held.has(id)))];
  }));
  return (ownerId, id) => sets.get(ownerId)?.has(id) ?? false;
};

/** Whether a Condition's target is on for `trait`. The trait itself and its exclusive siblings in its own tree
 *  never count (Q26); another owner's instance of a sibling does. */
function targetOn(condition: Switched, trait: Located<{ id: string }>, activeIn: ActiveIn, idx: Index): boolean {
  if (condition.kind === 'playingAs') return idx.persona.source === 'world' && idx.persona.entityId === condition.id;
  const set = idx.ownerSet(condition, trait.owner);
  const rivals = idx.owners.get(trait.owner.id)?.rivals.get(trait.item.id);
  const own = (id: string) => id === trait.item.id || !!rivals?.has(id);
  const counts = (id: string) => [...set].some((ownerId) => !(ownerId === trait.owner.id && own(id)) && activeIn(ownerId, id));
  if (condition.kind === 'trait') return counts(condition.id);
  return idx.traitsBelow(set, condition.id).some(counts);
}

/** Where a stat reads on a stat Condition's scale: its value, or its share of min→max with a zero span at 0%
 *  (Q22). */
const statReading = (stat: GateStat, unit: StatCondition['unit']): number => {
  if (unit === 'raw') return stat.value;
  const span = stat.max - stat.min;
  return span === 0 ? 0 : ((stat.value - stat.min) / span) * 100;
};

/** Whether `reading` compares to `value` as `operator` says. Equality reads the rounded number the stat bar
 *  shows. */
function compares(reading: number, operator: StatCondition['operator'], value: number): boolean {
  switch (operator) {
    case '>': return reading > value;
    case '<': return reading < value;
    case '>=': return reading >= value;
    case '<=': return reading <= value;
    case '=': return Math.round(reading) === value;
    case '≠': return Math.round(reading) !== value;
  }
}

/** Whether a stat Condition on `host`'s gate holds: its stat resolves and is not inert, and it compares, or fails to
 *  under Not. */
function statHolds(condition: StatCondition, host: Located<{ id: string }>, idx: Index, read?: GateStats): boolean {
  const stat = idx.statOf(condition, host, read);
  if (!stat || stat.inert) return false;
  return compares(statReading(stat, condition.unit), condition.operator, condition.value) !== !!condition.not;
}

/** The Option an Option Condition names, when its fields fit the Option's type and its value exists. */
function fittedOption(condition: OptionCondition, idx: Index): ValuedWorldOption | null {
  const option = idx.options.get(condition.id);
  if (!option) return null;
  switch (option.type) {
    case 'choice': return condition.operator === undefined && !!condition.valueId && option.values.some((v) => v.id === condition.valueId) ? option : null;
    case 'boolean': return condition.operator === undefined && condition.valueId === undefined ? option : null;
    case 'number': return condition.operator !== undefined && typeof condition.value === 'number' && !condition.not && condition.valueId === undefined ? option : null;
  }
}

/** Whether no value of one Option meets both Conditions: a choice's two plain values, or one value or boolean
 *  both plain and Not. Number comparisons are left alone, as a stat's are. */
const optionsClash = (a: OptionCondition, b: OptionCondition): boolean => {
  if (a.id !== b.id || a.operator !== undefined || b.operator !== undefined) return false;
  if (a.valueId !== b.valueId) return !a.not && !b.not && a.valueId !== undefined && b.valueId !== undefined;
  return !a.not !== !b.not;
};

/** Whether an Option Condition holds: a choice holds its value and a boolean is on, Not flipping either; a
 *  number compares. An unfitted one never holds. */
function optionHolds(condition: OptionCondition, idx: Index): boolean {
  const option = fittedOption(condition, idx);
  if (!option) return false;
  const value = optionValue(option, idx.optionValues);
  if (option.type === 'number') return compares(Number(value), condition.operator!, condition.value!);
  return (option.type === 'choice' ? value === condition.valueId : value === true) !== !!condition.not;
}

/** Whether one Condition holds for `trait` against `activeIn`, a stat one in `read`: its target is on, or off
 *  under Not. */
function conditionHolds(condition: Condition, trait: Located<{ id: string }>, activeIn: ActiveIn, idx: Index, read?: GateStats): boolean {
  if (condition.kind === 'stat') return statHolds(condition, trait, idx, read);
  if (condition.kind === 'option') return optionHolds(condition, idx);
  if (condition.kind === 'time') return heldDayparts(condition).includes(idx.daypart);
  if (condition.kind === 'weather') return heldWeatherKinds(condition).includes(idx.weather);
  if (condition.kind === 'opening') return openingHolds(condition, idx.opening);
  // Like a stat, an item that is gone or an owner that is gone never holds, Not included.
  if (condition.kind === 'item') {
    return idx.itemNames.has(condition.id) && (!condition.owner || !ownerGone(condition.owner, idx))
      && idx.itemHeld(condition, trait.owner) !== !!condition.not;
  }
  return condition.not ? !targetOn(condition, trait, activeIn, idx) : targetOn(condition, trait, activeIn, idx);
}

/** The Condition test for positive growth: every Not Condition on a target that exists holds, so growth stays
 *  monotone and a Condition whose target is gone never holds (Q27). A stat Condition reads no active set, so
 *  it evaluates directly. */
const growthHolds = (trait: Located<Trait>, activeIn: ActiveIn, idx: Index, read?: () => GateStats | undefined) => (condition: Condition): boolean =>
  (condition.not && !readsNoSet(condition) ? resolves(condition as Switched, idx) : conditionHolds(condition, trait, activeIn, idx, condition.kind === 'stat' ? read?.() : undefined));

/** A named owner's name, undefined when the entity is gone. */
const entityName = (id: string, idx: Index): string | undefined => idx.entities.get(id)?.name ?? idx.owners.get(id)?.owner.name;

/** Whether the owner a Condition names is gone. The persona owner never is. */
const ownerGone = (owner: ConditionOwner, idx: Index): boolean => owner.kind !== 'you' && entityName(owner.id, idx) === undefined;

/** Whether a Condition's target, and its named owner, still exist. A global target's owner is inert (Q10). */
function resolves(condition: Switched, idx: Index): boolean {
  if (condition.kind === 'playingAs') return idx.entities.has(condition.id);
  const target = condition.kind === 'trait' ? idx.traitNames.has(condition.id) : idx.groupNames.has(condition.id);
  return target && (!condition.owner || idx.isGlobal(condition) || !ownerGone(condition.owner, idx));
}

/** A time Condition's dayparts joined by "or", starting after a daypart it leaves out, so a stretch across
 *  midnight reads in order: "evening or night". */
function daypartsInOrder(condition: TimeCondition, nameOf: (part: Daypart) => string, locale?: string): string {
  const on = (i: number) => condition.dayparts.includes(DAYPARTS[(i + DAYPARTS.length) % DAYPARTS.length]);
  const start = Math.max(0, DAYPARTS.findIndex((_, i) => on(i) && !on(i - 1)));
  const ordered = [...DAYPARTS.slice(start), ...DAYPARTS.slice(0, start)].filter((d) => condition.dayparts.includes(d));
  return formatList(ordered.map(nameOf), 'disjunction', locale);
}

/** Whether a Condition names something the world lacks, or leaves a part unpicked. */
function isUnresolved(condition: Condition, idx: Index): boolean {
  switch (condition.kind) {
    case 'time': return !condition.dayparts.length;
    case 'weather': return !condition.kinds.length;
    case 'opening': {
      const labels = idx.openingLabels;
      return !condition.openings.length || (!!labels && condition.openings.some((key) => !labels.has(openingKeyId(key))));
    }
    case 'option': return !fittedOption(condition, idx);
    case 'playingAs': return !idx.entities.has(condition.id);
    default: {
      const missing = condition.kind === 'item' ? !idx.itemNames.has(condition.id)
        : condition.kind === 'trait' ? !idx.traitNames.has(condition.id)
          : condition.kind === 'group' ? !idx.groupNames.has(condition.id)
            : !idx.statNames.has(condition.id);
      return missing || (!!condition.owner && ownerGone(condition.owner, idx) && !idx.isGlobal(condition));
    }
  }
}

/** What a clause part is. `subject` is an owner; `word` is fixed text, such as "It" or "is active". */
export type ClauseRole = 'subject' | 'verb' | 'target' | 'comparison' | 'value' | 'checks' | 'set' | 'word';

/** One part of a clause. `broken` marks what an unresolved Condition lacks, and `why` says what when the part
 *  still exists; `attach` joins with no space ("'s"). */
export interface ClausePart {
  role: ClauseRole;
  text: string;
  broken?: true;
  why?: 'owner' | 'unlinked';
  attach?: true;
}

/** The record a Condition with no owner sits on. An entity's id lets a Condition on global scope drop its subject (Q25).
 *  An item's image rule reads the owner of its Item Instance, and a Skill's Condition reads the user. */
export type ClauseHost = { kind: 'entity'; id?: string; name?: string } | { kind: 'world' } | { kind: 'blueprint' } | { kind: 'persona' } | { kind: 'item' } | { kind: 'skill' };

export interface ClauseView {
  /** Default: an entity with no name. */
  host?: ClauseHost;
  /** The clause opens a sentence: a shape that starts with a fixed word reads its lead form, names keep their case. */
  sentenceStart?: boolean;
  /** The locale its lists join in. Default: the format locale. */
  locale?: string;
}

/** Who a clause is about: a subject kind with words of its own shape, or a named owner's part. */
type ClauseSubject = { kind: 'you' | 'player' | 'thisEntity' | 'itemOwner' | 'skillUser' | 'none' } | { kind: 'named'; part: ClausePart };

const YOU: ClauseSubject = { kind: 'you' };
const PLAYER: ClauseSubject = { kind: 'player' };
const THIS_ENTITY: ClauseSubject = { kind: 'thisEntity' };
const ITEM_OWNER: ClauseSubject = { kind: 'itemOwner' };
const SKILL_USER: ClauseSubject = { kind: 'skillUser' };
const NO_SUBJECT: ClauseSubject = { kind: 'none' };

const part = (role: ClauseRole, text: string, broken = false): ClausePart => (broken ? { role, text, broken: true } : { role, text });

/** A shape's form: its Not or not, the sentence-opening form when it has one and `lead` asks for it. */
const formOf = (shape: Polar | LeadPolar, not: boolean | undefined, lead: boolean): string => {
  if (lead && 'plainLead' in shape) return not ? shape.notLead : shape.plainLead;
  return not ? shape.not : shape.plain;
};

/** An owned family's shape for a subject; a family with no subjectless shape never meets one. */
const shapeFor = (family: OwnedShapes & { none?: Polar }, subject: ClauseSubject): Polar => {
  if (subject.kind === 'none') return family.none ?? family.named;
  return family[subject.kind];
};

/**
 * A reader for any Condition's clause as ordered parts, in the input's reader's view (Q18, Q20), in the words of
 * `text`; default: fixed. Joined by {@link clauseText}, the parts are the plain clause.
 */
export function conditionClauses(input: Omit<GateInput, 'active' | 'persona'> & { persona?: PersonaRef }, text?: ClauseText): ClauseReader {
  return clausesOf(index({ ...input, active: NO_ACTIVE, persona: input.persona ?? { source: 'none' } }), text);
}

type ClauseReader = (condition: Condition, view?: ClauseView) => ClausePart[];

const fixedReaders = new WeakMap<Index, ClauseReader>();
const uiReaders = new WeakMap<Index, ClauseReader>();

/** The clause reader for an index in one text mode (absent: fixed), built once. */
function clausesOf(idx: Index, text?: ClauseText): ClauseReader {
  const readers = text === 'ui' ? uiReaders : fixedReaders;
  let reader = readers.get(idx);
  if (!reader) readers.set(idx, reader = buildClauseReader(idx, clauseWords(text)));
  return reader;
}

/** The host a Condition on `owner`'s scope sits on. */
const hostOf = (owner: GateScopeTree): ClauseHost => (owner.id === null ? { kind: 'world' } : { kind: 'entity', id: owner.id, name: owner.name });

function buildClauseReader(idx: Index, words: ClauseWords): ClauseReader {
  const { shapes } = words;
  const player = idx.reader === 'player';
  /** Whether the player's view reads `id` as "you". */
  const isPlayed = (id: string): boolean => player && idx.played.includes(id);
  /** The persona as the reader names it. */
  const persona = (): ClauseSubject => (player ? YOU : PLAYER);

  /** The scope a Condition on `host` reads from; null for an entity with no id. */
  const fromOf = (host: ClauseHost): GateScopeTree | null => {
    if (host.kind === 'world' || host.kind === 'blueprint' || host.kind === 'persona') return idx.globalTree;
    if (host.kind === 'item' || host.kind === 'skill' || host.id === undefined) return null;
    return idx.owners.get(host.id)?.owner ?? { id: host.id, name: host.name ?? '', traits: [], groups: [] };
  };

  const subjectOf = (condition: Targeted, host: ClauseHost, from: GateScopeTree | null): ClauseSubject => {
    // An owner-less item Condition on global scope reads the persona; a trait, group or stat reads the world (Q25).
    const owner = condition.owner ?? ((host.kind === 'persona' || host.kind === 'world') && condition.kind === 'item' ? { kind: 'you' as const } : undefined);
    if (owner?.kind === 'you') return persona();
    // The player's view says "you" for any owner that is the played entity (Q18).
    if (owner && isPlayed(owner.id)) return YOU;
    if (owner) {
      const name = entityName(owner.id, idx) ?? idx.known.owner.get(owner.id);
      return { kind: 'named', part: name !== undefined ? part('subject', name) : part('subject', owner.name || words.missing.entity, !idx.isGlobal(condition)) };
    }
    // A target the world does not hold reads the persona on a persona host.
    if (host.kind === 'persona' && !idx.isGlobal(condition)) return persona();
    // On a Blueprint's own field, a Blueprint target and an item read the entity that links it (Q37).
    if (host.kind === 'blueprint' && (condition.kind === 'item' || idx.isBlueprint(condition))) return THIS_ENTITY;
    if (condition.kind !== 'item' && from && idx.ownerSet(condition, from).has(null)) {
      // A Condition on a world trait, group or stat has no subject in either view (Q25).
      return NO_SUBJECT;
    }
    if (host.kind === 'entity' && host.id !== undefined && isPlayed(host.id)) return YOU;
    if (host.kind === 'item') return ITEM_OWNER;
    if (host.kind === 'skill') return SKILL_USER;
    const name = host.kind === 'entity' ? host.name : undefined;
    return name ? { kind: 'named', part: part('subject', name) } : THIS_ENTITY;
  };

  const build = (condition: Condition, host: ClauseHost, lead: boolean, locale?: string): ClausePart[] => {
    switch (condition.kind) {
      case 'time': {
        const set = condition.dayparts.length ? part('set', daypartsInOrder(condition, words.daypart, locale)) : part('set', words.pick.time, true);
        return shapeParts(formOf(shapes.time, condition.not, lead), { set });
      }
      case 'weather': {
        const set = condition.kinds.length ? part('set', weatherKindsText(condition.kinds, locale, words.weather)) : part('set', words.pick.weather, true);
        return shapeParts(formOf(shapes.weather, condition.not, lead), { set });
      }
      case 'opening': {
        const labels = idx.openingLabels;
        const set = !condition.openings.length ? part('set', words.pick.opening, true)
          : labels ? part('set', openingNames(condition, labels, words.missing.opening, locale), condition.openings.some((key) => !labels.has(openingKeyId(key))))
            : part('set', words.openingCount(condition.openings.length));
        return shapeParts(formOf(shapes.opening, condition.not, lead), { set });
      }
      case 'option': return optionClause(condition);
      case 'playingAs': {
        const name = idx.entities.get(condition.id)?.name ?? idx.known.owner.get(condition.id);
        const target = part('target', name ?? condition.name ?? words.missing.persona, name === undefined);
        return shapeParts(formOf(player ? shapes.playingAs.you : shapes.playingAs.player, condition.not, lead), { target });
      }
      default: return ownedClause(condition, host, lead, locale);
    }
  };

  const ownedClause = (condition: Targeted, host: ClauseHost, lead: boolean, locale?: string): ClausePart[] => {
    const from = fromOf(host);
    const subject = subjectOf(condition, host, from);
    const named = subject.kind === 'named' ? { subject: subject.part } : {};
    // A Blueprint target with no subject reads global scope, where no one holds it (Q37).
    const ownerless = subject.kind === 'none' && idx.isBlueprint(condition);
    const flawed = (target: ClausePart, why: ClausePart['why'] | false): ClausePart => (why && !target.broken ? { ...target, broken: true, why } : target);
    if (condition.kind === 'stat') {
      const unlinked = idx.unlinkedStat(condition.id) && !(host.kind === 'blueprint' && !condition.owner);
      const target = flawed(part('target', idx.statNames.get(condition.id) ?? condition.name ?? words.missing.stat, !idx.statNames.has(condition.id)), ownerless ? 'owner' : unlinked && 'unlinked');
      return shapeParts(formOf(shapeFor(shapes.stat, subject), condition.not, lead), {
        ...named, target, comparison: part('comparison', words.comparison(condition.operator)), value: part('value', words.value(condition.value, condition.unit === 'percent')),
      });
    }
    if (condition.kind === 'item') {
      const known = idx.itemNames.has(condition.id);
      const target = part('target', known ? idx.itemNameFor(condition, from ?? undefined)! : condition.name ?? words.missing.item, !known);
      const clause = shapeParts(formOf(shapeFor(condition.status === 'owned' ? shapes.owned : shapes.equipped, subject), condition.not, lead), { ...named, target });
      const checks = [condition.state?.trim(), condition.identity].filter((check): check is string => !!check);
      return checks.length ? shapeParts(words.withChecks, { clause, checks: part('checks', words.checks(checks, locale)) }) : clause;
    }
    const known = (condition.kind === 'trait' ? idx.traitNames : idx.groupNames).get(condition.id) ?? idx.known[condition.kind].get(condition.id)?.name;
    const target = flawed(part('target', known ?? condition.name ?? words.missing[condition.kind], known === undefined), ownerless && 'owner');
    // A no-owner Condition on global scope names no one: "Paladin is active", "No trait in Combat is active" (Q25).
    return shapeParts(formOf(shapeFor(shapes[condition.kind], subject), condition.not, lead), { ...named, target });
  };

  const optionClause = (condition: OptionCondition): ClausePart[] => {
    const option = idx.options.get(condition.id);
    const target = part('target', option?.name ?? condition.name ?? words.missing.option, !option);
    const value = (text: string) => part('value', text, !!option && !fittedOption(condition, idx));
    const type = option?.type ?? (condition.operator !== undefined ? 'number' : condition.valueId !== undefined ? 'choice' : 'boolean');
    if (type === 'number') {
      return shapeParts(shapes.option.number, { target, comparison: part('comparison', words.comparison(condition.operator ?? '=')), value: value(words.value(condition.value ?? 0, false)) });
    }
    // The tag holds the word; the slot gives its marks.
    if (type === 'boolean') return shapeParts(condition.not ? shapes.option.off : shapes.option.on, { target, value: value('') });
    const valueName = (option?.type === 'choice' ? option.values.find((v) => v.id === condition.valueId)?.name : undefined) ?? condition.valueName ?? words.missing.value;
    return shapeParts(formOf(shapes.option.choice, condition.not, false), { target, value: value(valueName) });
  };

  return (condition, view = {}) => build(condition, view.host ?? { kind: 'entity' }, !!view.sentenceStart, view.locale);
}

/** A clause's parts as plain text. */
export const clauseText = (parts: readonly ClausePart[]): string =>
  parts.map((part, i) => (i === 0 || part.attach ? part.text : ` ${part.text}`)).join('');

let storedReader: ClauseReader | undefined;

/** A Condition's plain clause against no world: names come from what the Condition stores. For a copy compared
 *  with another copy, such as an update note. */
export function storedConditionText(condition: Condition): string {
  storedReader ??= conditionClauses({ global: { traits: [], groups: [] }, owners: [], entities: [] });
  return clauseText(storedReader(condition));
}

/** `condition` with its Not flag flipped. */
export const flipped = (condition: Condition): Condition => {
  // A number Option Condition has no Not: its complement is the opposite comparison.
  if (condition.kind === 'option' && condition.operator !== undefined) return { ...condition, operator: COMPLEMENT[condition.operator] };
  const { not, ...plain } = condition;
  // The rest of a union loses its discriminant link; `plain` keeps every field of `condition`'s own kind.
  return (not ? plain : { ...plain, not: true }) as Condition;
};

const COMPLEMENT: Record<StatComparison, StatComparison> = { '>': '<=', '<=': '>', '<': '>=', '>=': '<', '=': '≠', '≠': '=' };

/** The operator a stat Condition holds under once its Not is folded in. */
const effectiveOperator = (condition: StatCondition): StatComparison => (condition.not ? COMPLEMENT[condition.operator] : condition.operator);

/** Whether `a` and `b` share nothing and together cover `all`. */
function splits<T>(a: readonly T[], b: readonly T[], all: readonly T[]): boolean {
  return !a.some((x) => b.includes(x)) && all.every((x) => a.includes(x) || b.includes(x));
}

/** Whether exactly one of the two Conditions holds in every state: a Condition and its Not, two time
 *  Conditions that split the day between them, or two stat Conditions on one reading whose operators split the
 *  number line (`> n` and `<= n`, `= n` and `≠ n`). */
export const complementary = (a: Condition, b: Condition): boolean => {
  // Two time or two weather Conditions split their whole range between them, however Not writes either.
  if (a.kind === 'time' && b.kind === 'time') return splits(heldDayparts(a), heldDayparts(b), DAYPARTS);
  if (a.kind === 'weather' && b.kind === 'weather') return splits(heldWeatherKinds(a), heldWeatherKinds(b), ALL_WEATHER_KINDS);
  if (sameCondition(a, flipped(b))) return true;
  if (a.kind !== 'stat' || b.kind !== 'stat') return false;
  return a.id === b.id && conditionOwnerKey(conditionOwnerOf(a)) === conditionOwnerKey(conditionOwnerOf(b)) && a.value === b.value && a.unit === b.unit
    && effectiveOperator(a) === COMPLEMENT[effectiveOperator(b)];
};

/** Each owner's gate on each of its traits, against the input's active sets. */
export function gateStates(input: GateInput, text?: ClauseText, cache?: GateIndexCache): GateStates {
  const idx = indexOf(input, cache);
  const activeIn = activeSets(input);
  const reader = ownRowsReader(input, idx);
  const active = new Set(locate(idx, input.active).filter((t) => activeIn(t.owner.id, t.item.id)).map(keyOf));
  return perScopeOf([...idx.owners.values()].map((o) => o.owner), (owner) => {
    const states = new Map<string, GateState>();
    for (const trait of idx.owners.get(owner.id)!.traits.values()) {
      const read = reader && conditionsOf(trait.item.requires).some((condition) => condition.kind === 'stat') ? reader(active, trait) : undefined;
      const requirements = requirementStatesOf(trait.item.requires ?? [], trait, activeIn, idx, read, undefined, text);
      states.set(trait.item.id, { unlocked: requirements.length === 0 || requirements.some((r) => r.holds), requirements });
    }
    return states;
  }, new Map());
}

/** Each Requirement's state for `requirements` read from `host`: a stat resolves against the owner set of `host`, which the
 *  text alone does not read. */
function requirementStatesOf(
  requirements: readonly Requirement[], host: Located<{ id: string }>, activeIn: ActiveIn, idx: Index, read?: GateStats, locale?: string,
  text?: ClauseText,
): RequirementState[] {
  return requirements.map((requirement): RequirementState => {
    const conditions = requirement.all.map((condition): ConditionState => {
      const stat = condition.kind === 'stat' ? idx.statOf(condition, host, read) : null;
      const unresolved = isUnresolved(condition, idx) || (condition.kind === 'stat' && (!stat || !!stat.inert));
      // An item held only as a hidden Item Instance stays out of the player's line (Q63, Q115).
      const hidden = condition.kind === 'trait' ? idx.hiddenTraits.has(condition.id) || (!idx.traitNames.has(condition.id) && isHidden(idx.known.trait.get(condition.id) ?? {}))
        : condition.kind === 'item' ? !condition.not && idx.itemHeld(condition, host.owner) && !idx.itemHeld(condition, host.owner, true)
          : condition.kind === 'option' ? idx.options.get(condition.id)?.shownToPlayer === false
            // An Opening names a story route, so the player's line never shows it (Q23).
            : condition.kind === 'opening' ? true
            : !!stat && (!!stat.hidden || !!stat.inert);
      const clause = clauseText(clausesOf(idx, text)(condition, { host: hostOf(host.owner), locale }));
      return { clause, unresolved, hidden, holds: !unresolved && conditionHolds(condition, host, activeIn, idx, read) };
    });
    return { holds: conditions.every((c) => c.holds), conditions };
  });
}

/**
 * The state of loose Requirements, such as an image's Visibility rule, read from `ownerId`: that owner when
 * the input holds it, else an owner with no traits (an entity that only has stats and images). `locale` joins the
 * clauses' lists; default: the format locale. `text` picks the clauses' words.
 */
export function ruleStates(
  input: GateInput, ownerId: OwnerId, requirements: readonly Requirement[], locale?: string, text?: ClauseText,
): RequirementState[] {
  const held = heldInputs.get(input);
  const idx = held ? (held.idx ??= index(input)) : index(input);
  const activeIn = held ? (held.activeIn ??= activeSets(input)) : activeSets(input);
  const owner = idx.owners.get(ownerId)?.owner
    ?? { id: ownerId, name: (ownerId !== null && idx.entities.get(ownerId)?.name) || '', traits: [], groups: [] };
  return requirementStatesOf(requirements, { owner, item: { id: `rule:${scopeKey(ownerId)}` } }, activeIn, idx, undefined, locale, text);
}

/** Inputs their caller never edits, with the lookups every `ruleStates` call on one shares. */
const heldInputs = new WeakMap<GateInput, { idx?: Index; activeIn?: ActiveIn }>();

/** Marks `input` as never edited again, so `ruleStates` builds its lookups once instead of on every call. */
export function holdGateInput<T extends GateInput>(input: T): T {
  if (!heldInputs.has(input)) heldInputs.set(input, {});
  return input;
}

/** Each scope's trait id lists. */
export type ScopedIds = Scoped<string[]>;

export interface SettleResult {
  /** Each scope's settled active trait ids: the proposed order, then returned traits as they joined. */
  active: ScopedIds;
  /** Proposed traits whose gate did not hold, dependents before their prerequisites. */
  turnedOff: GateTraitRef[];
  /** Cascade-off traits whose gate holds again, prerequisites first. */
  returned: GateTraitRef[];
  /** Each scope's traits a cascade has turned off and that may still return. */
  cascadeOff: ScopedIds;
}

/** Every trait's position across scopes: the global tree first, then each owner's in input order. */
function authoredRank(input: GateInput): Map<string, number> {
  const rank = new Map<string, number>();
  for (const owner of gateTrees(input)) {
    const base = rank.size;
    for (const [id, i] of traitOrderIndex(owner.traits, owner.groups)) rank.set(key(owner.id, id), base + i);
  }
  return rank;
}

const byRank = <T extends Located<Trait>>(items: readonly T[], rank: ReadonlyMap<string, number>): T[] =>
  [...items].sort((a, b) => (rank.get(keyOf(a)) ?? 0) - (rank.get(keyOf(b)) ?? 0));

/** The traits a Condition on `from` names, in the owners it reads, either polarity. */
function targetsOf(condition: Condition, from: GateScopeTree, idx: Index): Located<Trait>[] {
  if (condition.kind === 'playingAs' || condition.kind === 'stat' || condition.kind === 'time' || condition.kind === 'weather' || condition.kind === 'opening' || condition.kind === 'item' || condition.kind === 'option') return [];
  const set = idx.ownerSet(condition, from);
  const ids = condition.kind === 'trait' ? [condition.id] : [...new Set(idx.traitsBelow(set, condition.id))];
  return [...set].flatMap((ownerId) => ids.flatMap((id) => idx.owners.get(ownerId)?.traits.get(id) ?? []));
}

/** The traits whose being active could meet `condition` on `from`. A Not Condition is never met by a trait. */
const meetersOf = (condition: Condition, from: GateScopeTree, idx: Index): Located<Trait>[] =>
  condition.not ? [] : targetsOf(condition, from, idx);

/** Whether `condition` on `from` could be met by `p` being active. */
const metBy = (condition: Condition, from: GateScopeTree, p: Located<Trait>, idx: Index): boolean =>
  meetersOf(condition, from, idx).includes(p);

/** Order turned-off traits so each comes before every trait it required; ties and loops go by authored rank. */
function cascadeOrder(off: Located<Trait>[], idx: Index, rank: ReadonlyMap<string, number>): Located<Trait>[] {
  const ordered = byRank([...new Set(off)], rank);
  const position = new Map(ordered.map((t, i) => [t, i]));
  // Each trait's prerequisites: the other turned-off traits that could meet one of its Conditions.
  const prerequisites = ordered.map((d) => {
    const found = new Set<number>();
    for (const condition of conditionsOf(d.item.requires)) {
      for (const p of meetersOf(condition, d.owner, idx)) {
        const i = position.get(p);
        if (i !== undefined && p !== d) found.add(i);
      }
    }
    return [...found];
  });
  const dependents = new Array<number>(ordered.length).fill(0);
  for (const list of prerequisites) for (const i of list) dependents[i]++;
  // Heap on list position, not rank: ranks can tie.
  const ready = new MinHeap();
  dependents.forEach((n, i) => { if (n === 0) ready.push(i); });
  const done = new Array<boolean>(ordered.length).fill(false);
  const out: Located<Trait>[] = [];
  let earliestLeft = 0;
  while (out.length < ordered.length) {
    let next = -1;
    while (ready.size) {
      const i = ready.pop();
      if (!done[i]) { next = i; break; }
    }
    // A loop: take the earliest trait left.
    if (next < 0) {
      while (done[earliestLeft]) earliestLeft++;
      next = earliestLeft;
    }
    done[next] = true;
    out.push(ordered[next]);
    for (const i of prerequisites[next]) if (--dependents[i] === 0 && !done[i]) ready.push(i);
  }
  return out;
}

/** A binary min-heap of numbers. */
class MinHeap {
  private readonly items: number[] = [];

  get size(): number { return this.items.length; }

  push(value: number): void {
    const a = this.items;
    a.push(value);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (a[parent] <= a[i]) break;
      [a[parent], a[i]] = [a[i], a[parent]];
      i = parent;
    }
  }

  pop(): number {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l] < a[m]) m = l;
        if (r < a.length && a[r] < a[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/** The traits `lists` names, each located in its own owner; an id the owner lacks is skipped. */
function locate(idx: Index, lists: GateActive): Located<Trait>[] {
  const out: Located<Trait>[] = [];
  for (const owner of idx.owners.values()) {
    for (const id of activeOf(lists, owner.owner.id)) {
      const found = owner.traits.get(id);
      if (found) out.push(found);
    }
  }
  return out;
}

/** The stats a trait's gate reads, its own rows left out: at setup, the stats of the other picks among `on`
 *  (Q26b); in play, the live stats (Q32). Null when the input carries neither. Every trait keys the setup cache:
 *  one with stat rows moves a stat, and any one can switch a stat through its Enabled gate. */
function ownRowsReader(input: GateInput, idx: Index): ((on: ReadonlySet<string>, without: Located<Trait>) => GateStats) | null {
  const { statsOf, statsWithout } = input;
  if (!statsOf) return statsWithout ? (_on, without) => statsWithout(without.owner.id, without.item.id) : null;
  const every = [...idx.owners.values()].flatMap((o) => [...o.traits.values()]);
  const cache = new Map<string, GateStats>();
  return (on, without) => {
    const picks = every.filter((t) => t !== without && on.has(keyOf(t)));
    const sig = picks.map(keyOf).join('\u0001');
    const hit = cache.get(sig);
    if (hit) return hit;
    const scopes = [...idx.owners.values()].map((o) => o.owner);
    const stats = statsOf(perScopeOf(scopes, (owner) => picks.filter((t) => t.owner === owner).map((t) => t.item.id), []));
    cache.set(sig, stats);
    return stats;
  };
}

/**
 * Settle the proposed active sets against every gate. The settled set grows from the ground up: a proposed
 * trait joins once its gate holds against what has joined so far, until nothing joins. Traits that only
 * require each other never join, because neither is in the set when the other is checked.
 *
 * A trait in `cascadeOff` joins the same way, so it returns once its gate holds again. One whose exclusive
 * sibling is proposed stays off and leaves the list: the player picked the sibling since.
 *
 * Every Always On trait is proposed too, so it joins whenever its gate holds and is reported as returned
 * when no pick named it. It never waits on the cascade-off list: its mode alone brings it back.
 *
 * A Not Condition holds during growth. Once nothing joins, each kept trait is checked against the final set;
 * the latest-proposed one that a Not now fails is left out, and growth reruns without it. A returner never
 * turns off a pick or an Always On trait: it stays waiting instead. A left-out trait comes back once the set
 * checks clean with it. A pick that turns off this way goes to the cascade-off list like any other.
 */
export function settle(input: GateInput, cascadeOff: GateActive = NO_ACTIVE): SettleResult {
  return settleOn(index(input), authoredRank(input), input, cascadeOff);
}

/** {@link settle} on an index and rank built from `input` or from one that differs only in its active sets. */
function settleOn(idx: Index, rank: ReadonlyMap<string, number>, input: GateInput, cascadeOff: GateActive): SettleResult {
  const proposed = locate(idx, input.active);
  const proposedKeys = new Set(proposed.map(keyOf));
  // A granted trait waits on its gate like an Always On one, and never on the cascade-off list (Q119).
  const grantKeys = new Set(input.grants ? locate(idx, input.grants.only).map(keyOf) : []);
  const grantWaiting = new Set(input.grants ? locate(idx, input.grants.waiting).map(keyOf) : []);
  const automatic = byRank([...idx.owners.values()].flatMap((o) => [...o.traits.values()])
    .filter((t) => (isAlwaysOn(t.item) || grantWaiting.has(keyOf(t))) && !proposedKeys.has(keyOf(t))), rank);
  const rivalIn = (t: Located<Trait>, keys: ReadonlySet<string>) =>
    [...(idx.owners.get(t.owner.id)?.rivals.get(t.item.id) ?? [])].some((id) => keys.has(key(t.owner.id, id)) && !grantKeys.has(key(t.owner.id, id)));
  const waiting = locate(idx, cascadeOff).filter((t) => !proposedKeys.has(keyOf(t)) && !isAlwaysOn(t.item) && !grantKeys.has(keyOf(t)));
  const candidates = byRank(waiting.filter((t) => !rivalIn(t, proposedKeys)), rank);

  // Proposal order: picks, then Automatic traits, then cascade-off returners. A later one loses a tie (Q8).
  const pool = [...proposed, ...automatic, ...candidates];
  const excluded = new Set<string>();
  let kept = new Set<string>();
  let returned: Located<Trait>[] = [];
  const activeIn: ActiveIn = (ownerId, id) => kept.has(key(ownerId, id));
  // At setup a stat reads what has joined so far, so a pick never props up the gate it needs (Q26c). In play it
  // reads the live stats less the trait's own rows (Q32).
  const reader = ownRowsReader(input, idx);
  const read = (t: Located<Trait>) => (reader ? () => reader(kept, t) : undefined);
  const grows = (t: Located<Trait>) => requirementsHold(t.item.requires, growthHolds(t, activeIn, idx, read(t)));
  const opens = (t: Located<Trait>) => requirementsHold(t.item.requires, (condition) =>
    conditionHolds(condition, t, activeIn, idx, condition.kind === 'stat' ? read(t)?.() : undefined));
  const grow = () => {
    kept = new Set();
    returned = [];
    const join = (t: Located<Trait>, from: 'pick' | 'automatic' | 'cascadeOff') => {
      if (kept.has(keyOf(t)) || excluded.has(keyOf(t)) || (from === 'cascadeOff' && rivalIn(t, kept)) || !grows(t)) return false;
      kept.add(keyOf(t));
      if (from !== 'pick') returned.push(t);
      return true;
    };
    for (let joined = true; joined;) {
      joined = false;
      for (const t of proposed) joined = join(t, 'pick') || joined;
      for (const t of automatic) joined = join(t, 'automatic') || joined;
      for (const t of candidates) joined = join(t, 'cascadeOff') || joined;
    }
  };
  const returners = new Set(candidates.map(keyOf));
  const failing = () => pool.filter((t) => kept.has(keyOf(t)) && !opens(t));
  // Least fixpoint with every Not holding, then the latest kept trait a Not now fails turns off, until none
  // does (Q7, Q28). While only picks and Automatic traits fail, a kept returner goes first (Q30). Each pass
  // excludes one more trait, so the loop ends.
  for (;;) {
    grow();
    const failed = failing();
    if (!failed.length) break;
    const blamed = failed.some((t) => returners.has(keyOf(t))) ? failed
      : pool.filter((t) => returners.has(keyOf(t)) && kept.has(keyOf(t)));
    const off = blamed.length ? blamed : failed;
    excluded.add(keyOf(off[off.length - 1]));
  }
  // Each excluded trait, in proposal order, comes back unless it breaks a trait already on, so settling again
  // changes nothing (Q29). A newcomer that fails, the trait itself included, was off anyway and stays out; one
  // that can't join yet leaves the list and joins once a later return opens it. Each newcomer pass excludes
  // one more trait, so the inner loop ends.
  for (const t of pool) {
    if (!excluded.has(keyOf(t))) continue;
    const before = new Set(kept);
    const saved = [...excluded];
    excluded.delete(keyOf(t));
    for (;;) {
      grow();
      const newcomers = failing().filter((x) => !before.has(keyOf(x)));
      if (!newcomers.length) break;
      for (const x of newcomers) excluded.add(keyOf(x));
    }
    if (failing().length) {
      excluded.clear();
      for (const k of saved) excluded.add(k);
      grow();
    }
  }

  // An id the owner does not hold has no gate to check, so it stays: a save keeps a trait the world has
  // since deleted.
  const off = cascadeOrder(proposed.filter((t) => !kept.has(keyOf(t))), idx, rank);
  const stillWaiting = candidates.filter((t) => !kept.has(keyOf(t)));
  const scopes = [...idx.owners.values()].map((o) => o.owner);
  const active = perScopeOf(scopes, (owner) => [
    ...activeOf(input.active, owner.id).filter((id) => kept.has(key(owner.id, id)) || !idx.owners.get(owner.id)!.traits.has(id)),
    ...returned.filter((t) => t.owner === owner).map((t) => t.item.id),
  ], []);
  const nextCascadeOff = perScopeOf(scopes, (owner) =>
    [...off, ...stillWaiting].filter((t) => t.owner === owner && !isAlwaysOn(t.item) && !grantKeys.has(keyOf(t))).map((t) => t.item.id), []);
  const ref = (t: Located<Trait>): GateTraitRef => ({ ownerId: t.owner.id, traitId: t.item.id });
  return { active, turnedOff: off.map(ref), returned: returned.map(ref), cascadeOff: nextCascadeOff };
}

/** A group's picks against one owner's active set. Only traits placed directly in the group count. */
export interface GroupPickState {
  count: number;
  min: number;
  /** null = no limit. */
  max: number | null;
  /** Fewer picks than the minimum. */
  short: boolean;
  /** At the maximum: no further pick fits. */
  full: boolean;
}

/** `group`'s pick state against `active`, counting the traits in `traits` placed directly in it. */
export function groupPickState(group: TraitGroup, traits: readonly Trait[], active: readonly string[]): GroupPickState {
  const on = new Set(active);
  const count = traits.filter((t) => (t.groupId ?? null) === group.id && on.has(t.id)).length;
  const min = group.minPicks ?? 0;
  const max = group.maxPicks ?? null;
  return { count, min, max, short: count < min, full: max !== null && count >= max };
}

/** One owner's active traits that count as picks: those only a grant holds count toward no Pick Count (Q52). */
const picksOf = (input: SwitchInput, ownerId: OwnerId): readonly string[] => {
  const active = activeOf(input.active, ownerId);
  const only = input.grants ? activeOf(input.grants.only, ownerId) : [];
  return only.length ? active.filter((id) => !only.includes(id)) : active;
};

/** Group id → each scope's pick state, for every group in every scope's tree. */
export function groupPickStates(input: Pick<GateInput, 'global' | 'owners' | 'active' | 'grants'>): Scoped<Map<string, GroupPickState>> {
  const of = (tree: GateTree, ownerId: OwnerId) => {
    const active = picksOf(input, ownerId);
    return new Map(tree.groups.map((g) => [g.id, groupPickState(g, tree.traits, active)]));
  };
  return scoped(of(input.global, null), Object.fromEntries(input.owners.map((owner) => [owner.id, of(owner, owner.id)])));
}

/** The input the switch checks read: the trees, the active sets and the grants. */
type SwitchInput = Pick<GateInput, 'global' | 'owners' | 'active' | 'grants'>;

/** Whether switching `traitId` on would overfill its group in `ownerId`: the group is full at a max above
 *  one. A max-one group swaps its pick instead. */
export function overfills(input: SwitchInput, ownerId: OwnerId, traitId: string): boolean {
  const owner = gateTreeOf(input, ownerId);
  const groupId = owner?.traits.find((t) => t.id === traitId)?.groupId ?? null;
  const group = owner?.groups.find((g) => g.id === groupId);
  const active = picksOf(input, ownerId);
  return !!owner && !!group && group.maxPicks !== 1 && !activeOf(input.active, ownerId).includes(traitId)
    && groupPickState(group, owner.traits, active).full;
}

/** Whether dropping one pick from a group in `picks` leaves it below its minimum. */
export const leavesShort = (picks: GroupPickState): boolean => picks.count - 1 < picks.min;

/** Whether switching `traitId` off would leave its group in `ownerId` below the minimum, including a group
 *  a cascade has already left short. */
export function underfills(input: SwitchInput, ownerId: OwnerId, traitId: string): boolean {
  const owner = gateTreeOf(input, ownerId);
  const groupId = owner?.traits.find((t) => t.id === traitId)?.groupId ?? null;
  const group = owner?.groups.find((g) => g.id === groupId);
  const active = picksOf(input, ownerId);
  return !!owner && !!group && active.includes(traitId) && leavesShort(groupPickState(group, owner.traits, active));
}

/** Whether a trait's mode refuses the switch in `ownerId`: the trait is Always On, or switching it on would
 *  retire an active Always On sibling in a max-one group. */
export function modeRefuses(input: SwitchInput, ownerId: OwnerId, traitId: string): boolean {
  const owner = gateTreeOf(input, ownerId);
  const trait = owner?.traits.find((t) => t.id === traitId);
  if (!owner || !trait) return false;
  if (isAlwaysOn(trait)) return true;
  const active = activeOf(input.active, ownerId);
  const groupId = trait.groupId ?? null;
  return !active.includes(traitId) && owner.groups.find((g) => g.id === groupId)?.maxPicks === 1
    && owner.traits.some((t) => (t.groupId ?? null) === groupId && isAlwaysOn(t) && active.includes(t.id));
}

/**
 * Switch one owner's trait on or off, then settle. Switching on retires its exclusive siblings first, so the
 * cascade sees the retirement. A locked trait, or one whose group is full at a max above one, cannot switch
 * on, and the mode refuses what `modeRefuses` names: the result is null.
 */
export function switchTrait(
  input: GateInput, ownerId: OwnerId, traitId: string, cascadeOff: GateActive = NO_ACTIVE,
): SettleResult | null {
  if (modeRefuses(input, ownerId, traitId)) return null;
  const current = activeOf(input.active, ownerId);
  let next: string[];
  if (current.includes(traitId)) {
    next = current.filter((id) => id !== traitId);
  } else {
    if (gateOf(gateStates(input), ownerId, traitId)?.unlocked === false || overfills(input, ownerId, traitId)) return null;
    const owner = gateTreeOf(input, ownerId);
    const trait = owner?.traits.find((t) => t.id === traitId);
    const retire = new Set(owner && trait ? exclusiveSiblings(trait, owner.traits, owner.groups) : []);
    next = [...current.filter((id) => !retire.has(id)), traitId];
  }
  return settle({ ...input, active: withPart(input.active, ownerId, next) }, cascadeOff);
}

/** Every scope's default traits, capped at each group's max in authored order after the Always On traits
 *  active with no pick, settled so a gated default whose chain has no open root starts unselected. */
export function settleDefaults(input: Omit<GateInput, 'active'>): SettleResult {
  const scopes = gateTrees(input);
  const alwaysOnIn = (active: GateActive): GateActive => perScopeOf(scopes, (owner) =>
    activeOf(active, owner.id).filter((id) => owner.traits.some((t) => t.id === id && isAlwaysOn(t))), []);
  // Every settle here reads one index: the inputs differ only in their active sets.
  const idx = index({ ...input, active: NO_ACTIVE });
  const rank = authoredRank({ ...input, active: NO_ACTIVE });
  const settled = new Map<string, SettleResult>();
  const settleActive = (active: GateActive): SettleResult => {
    // Keyed by each scope's ids; an empty list reads like a missing one.
    const sig = JSON.stringify(scopes.map((o) => activeOf(active, o.id)));
    let result = settled.get(sig);
    if (!result) settled.set(sig, result = settleOn(idx, rank, { ...input, active }, NO_ACTIVE));
    return result;
  };
  const withDefaults = (alwaysOn: GateActive) =>
    settleActive(perScopeOf(scopes, (o) => defaultPicks(o.traits, o.groups, [...activeOf(alwaysOn, o.id)]), []));
  // A default can open an Always On trait that then takes its group's room, so the cap reruns with it counted.
  // No Always On trait: the empty-set settle can only find none, so it is skipped.
  const anyAlwaysOn = scopes.some((o) => o.traits.some((t) => isAlwaysOn(t)));
  let alwaysOn = alwaysOnIn(anyAlwaysOn ? settleActive(NO_ACTIVE).active : NO_ACTIVE);
  let result = withDefaults(alwaysOn);
  for (let pass = 0; pass < 3; pass++) {
    const next = alwaysOnIn(result.active);
    if (JSON.stringify(next) === JSON.stringify(alwaysOn)) break;
    alwaysOn = next;
    result = withDefaults(alwaysOn);
  }
  return result;
}

/**
 * The traits no selection can ever unlock for their owner, grouped into sets of traits that require one
 * another. A trait is unlockable when some Requirement's every Condition chains to a trait with no Requirements in a set it
 * reads, a world persona, or a group holding such a trait. So "A requires B or C, B requires A" passes,
 * because C opens A. The player set follows the input's persona; a "playing as" opens for any persona. Every
 * Not Condition counts as holding, so the check may under-report (Q15).
 */
export function neverUnlockable(input: Omit<GateInput, 'active'>, cache?: GateIndexCache): GateTraitRef[][] {
  const idx = indexOf({ ...input, active: NO_ACTIVE }, cache);
  const personas = new Set(input.entities.filter((e) => e.persona).map((e) => e.id));
  const open = new Set<string>();
  const activeIn: ActiveIn = (ownerId, id) => open.has(key(ownerId, id));
  // A stat can move either way in play, so its Condition counts as holding (Q20); the clock reaches any daypart;
  // a script can write any Option (Q17).
  const canHold = (trait: Located<Trait>) => (condition: Condition) => (condition.kind === 'time' ? heldDayparts(condition).length > 0
    : condition.kind === 'weather' ? heldWeatherKinds(condition).length > 0
    : condition.kind === 'opening' ? condition.openings.length > 0
    : readsNoSet(condition) ? true
    : condition.kind === 'playingAs' && !condition.not ? personas.has(condition.id)
      : growthHolds(trait, activeIn, idx)(condition));
  const all = [...idx.owners.values()].flatMap((o) => [...o.traits.values()]);
  for (let grew = true; grew;) {
    grew = false;
    for (const t of all) {
      if (open.has(keyOf(t))) continue;
      if (!requirementsHold(t.item.requires, canHold(t))) continue;
      open.add(keyOf(t));
      grew = true;
    }
  }

  const rank = authoredRank({ ...input, active: NO_ACTIVE });
  const stuck = byRank(all.filter((t) => !open.has(keyOf(t))), rank);
  const root = new Map(stuck.map((t) => [keyOf(t), keyOf(t)]));
  const find = (k: string): string => (root.get(k) === k ? k : find(root.get(k)!));
  for (const d of stuck) {
    for (const p of stuck) {
      if (p !== d && conditionsOf(d.item.requires).some((condition) => metBy(condition, d.owner, p, idx))) root.set(find(keyOf(d)), find(keyOf(p)));
    }
  }
  const sets = new Map<string, GateTraitRef[]>();
  for (const t of stuck) {
    const k = find(keyOf(t));
    sets.set(k, [...(sets.get(k) ?? []), { ownerId: t.owner.id, traitId: t.item.id }]);
  }
  return [...sets.values()];
}

/**
 * The sets of traits whose requirements loop through an odd number of Not Conditions, so no state of the
 * loop holds still (Q13, Q32). An even loop, such as two traits that exclude each other, settles by pick
 * order and passes. Each set is a strongly connected part of the requirement graph, in authored order.
 */
export function unstableCycles(input: Omit<GateInput, 'active'>, cache?: GateIndexCache): GateTraitRef[][] {
  const idx = indexOf({ ...input, active: NO_ACTIVE }, cache);
  const rank = authoredRank({ ...input, active: NO_ACTIVE });
  const all = byRank([...idx.owners.values()].flatMap((o) => [...o.traits.values()]), rank);
  // The trait itself and its exclusive siblings in its own tree never count (Q26), so they add no edge.
  const own = (d: Located<Trait>, p: Located<Trait>) => p.owner.id === d.owner.id
    && (p.item.id === d.item.id || !!idx.owners.get(d.owner.id)?.rivals.get(d.item.id)?.has(p.item.id));
  const edges = new Map(all.map((d) => [keyOf(d), conditionsOf(d.item.requires).flatMap((condition) =>
    targetsOf(condition, d.owner, idx).filter((p) => !own(d, p)).map((p) => ({ to: keyOf(p), not: !!condition.not })))]));

  // Tarjan's strongly connected components.
  const order = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const parts: string[][] = [];
  const visit = (k: string) => {
    order.set(k, order.size);
    low.set(k, order.get(k)!);
    stack.push(k);
    onStack.add(k);
    for (const { to } of edges.get(k)!) {
      if (!order.has(to)) {
        visit(to);
        low.set(k, Math.min(low.get(k)!, low.get(to)!));
      } else if (onStack.has(to)) {
        low.set(k, Math.min(low.get(k)!, order.get(to)!));
      }
    }
    if (low.get(k) !== order.get(k)) return;
    const part: string[] = [];
    for (let top = ''; top !== k;) {
      top = stack.pop()!;
      onStack.delete(top);
      part.push(top);
    }
    parts.push(part);
  };
  for (const t of all) if (!order.has(keyOf(t))) visit(keyOf(t));

  // A part holds an odd loop exactly when no Not parity can be given to its traits that every edge keeps.
  const odd = (part: string[]): boolean => {
    const inPart = new Set(part);
    const parity = new Map([[part[0], false]]);
    const queue = [part[0]];
    while (queue.length) {
      const k = queue.shift()!;
      for (const { to, not } of edges.get(k)!) {
        if (!inPart.has(to)) continue;
        const want = parity.get(k)! !== not;
        if (!parity.has(to)) {
          parity.set(to, want);
          queue.push(to);
        } else if (parity.get(to) !== want) {
          return true;
        }
      }
    }
    return false;
  };
  const byKey = new Map(all.map((t) => [keyOf(t), t]));
  return parts.filter(odd)
    .map((part) => byRank(part.map((k) => byKey.get(k)!), rank).map((t) => ({ ownerId: t.owner.id, traitId: t.item.id })))
    .sort((a, b) => (rank.get(key(a[0].ownerId, a[0].traitId)) ?? 0) - (rank.get(key(b[0].ownerId, b[0].traitId)) ?? 0));
}

/** A Requirement by its position in its trait's gate. */
export interface RequirementRef extends GateTraitRef {
  requirement: number;
}

/**
 * Every Requirement that can never hold: it names one target both plain and Not, or a trait plain and a group above it
 * Not, under the same owner (Q14, Q34), or two time Conditions with no daypart in common. The group reads the
 * owner's own tree, as the gate does.
 */
export function deadRequirements(input: Omit<GateInput, 'active'>, cache?: GateIndexCache): RequirementRef[] {
  const idx = indexOf({ ...input, active: NO_ACTIVE }, cache);
  // Two Conditions share an owner set when they read the same owners, however each names them.
  const sameOwners = (a: ReadonlySet<OwnerId>, b: ReadonlySet<OwnerId>) => a.size === b.size && [...a].every((id) => b.has(id));
  // A stat Condition is satisfiable both ways, so it clashes with nothing (Q20). Two time Conditions clash
  // when they share no daypart; two Option Conditions when no value of the Option meets both.
  const clash = (owner: GateScopeTree) => (plain: Condition, not: Condition): boolean => {
    if (plain.kind === 'time' && not.kind === 'time') return !heldDayparts(plain).some((d) => heldDayparts(not).includes(d));
    if (plain.kind === 'weather' && not.kind === 'weather') return !heldWeatherKinds(plain).some((k) => heldWeatherKinds(not).includes(k));
    if (plain.kind === 'option' || not.kind === 'option') return plain.kind === 'option' && not.kind === 'option' && optionsClash(plain, not);
    if (plain.not || !not.not || plain.kind === 'stat' || not.kind === 'stat') return false;
    if (plain.kind === 'time' || plain.kind === 'weather' || plain.kind === 'opening' || not.kind === 'time' || not.kind === 'weather' || not.kind === 'opening') return false;
    if (plain.kind === 'playingAs' || not.kind === 'playingAs') return plain.kind === not.kind && plain.id === not.id;
    const set = idx.ownerSet(plain, owner);
    if (!sameOwners(set, idx.ownerSet(not, owner))) return false;
    if (plain.kind === not.kind && plain.id === not.id) return true;
    return plain.kind === 'trait' && not.kind === 'group' && idx.traitsBelow(set, not.id).includes(plain.id);
  };
  return gateTrees(input).flatMap((owner) => owner.traits.flatMap((trait) => (trait.requires ?? []).flatMap((requirement, i) =>
    (requirement.all.some((a) => requirement.all.some((b) => clash(owner)(a, b))) ? [{ ownerId: owner.id, traitId: trait.id, requirement: i }] : []))));
}

/** A group whose Always On traits can be on together past its max, on one scope. */
export interface AlwaysOnOverflow {
  ownerId: OwnerId;
  groupId: string;
  max: number;
  /** The largest set one selection opens together, in authored order. */
  traitIds: string[];
}

// Search steps per group before the query gives up and reports every unlockable Always On trait.
const OVERFLOW_SEARCH_BUDGET = 20_000;

/**
 * Every group whose Always On traits placed directly in it can be on together past its max, under the
 * input's persona. A set counts when one selection opens every trait in it: each gate's chain reaches an
 * open root with no two max-one rivals picked. The search is brute force over the group's Always On traits.
 */
export function alwaysOnOverMax(input: Omit<GateInput, 'active'>): AlwaysOnOverflow[] {
  const idx = index({ ...input, active: NO_ACTIVE });
  const rank = authoredRank({ ...input, active: NO_ACTIVE });
  const stuck = new Set(neverUnlockable(input).flat().map((r) => key(r.ownerId, r.traitId)));
  const out: AlwaysOnOverflow[] = [];
  for (const { owner, traits } of idx.owners.values()) {
    for (const group of owner.groups) {
      const max = group.maxPicks;
      if (max === undefined) continue;
      const fixed = byRank([...traits.values()].filter((t) =>
        (t.item.groupId ?? null) === group.id && isAlwaysOn(t.item) && !stuck.has(keyOf(t))), rank);
      if (fixed.length <= max) continue;
      const together = largestTogether(fixed, max + 1, idx, stuck);
      if (together) out.push({ ownerId: owner.id, groupId: group.id, max, traitIds: together.map((t) => t.item.id) });
    }
  }
  return out;
}

/** The largest subset of `traits`, at least `atLeast` strong, that one selection opens together; null when
 *  none is. Past the search budget, every trait counts. */
function largestTogether(traits: Located<Trait>[], atLeast: number, idx: Index, stuck: ReadonlySet<string>): Located<Trait>[] | null {
  const budget = { left: OVERFLOW_SEARCH_BUDGET };
  for (let size = traits.length; size >= atLeast; size--) {
    for (const subset of combinations(traits, size)) {
      if (opensTogether(subset, idx, stuck, budget)) return subset;
      if (budget.left <= 0) return traits;
    }
  }
  return null;
}

function* combinations<T>(items: readonly T[], size: number, from = 0): Generator<T[]> {
  if (size === 0) { yield []; return; }
  for (let i = from; i <= items.length - size; i++) {
    for (const rest of combinations(items, size - 1, i + 1)) yield [items[i], ...rest];
  }
}

/** Whether one selection opens every trait in `targets`: a backtracking search that opens each gate through
 *  every Condition of some Requirement, prerequisites first, and never picks two max-one rivals. */
function opensTogether(targets: Located<Trait>[], idx: Index, stuck: ReadonlySet<string>, budget: { left: number }): boolean {
  const picked = new Set<string>();
  const pending = new Set<string>();
  const clashes = (t: Located<Trait>) =>
    [...(idx.owners.get(t.owner.id)?.rivals.get(t.item.id) ?? [])].some((id) => picked.has(key(t.owner.id, id)));
  const satisfiers = (condition: Targeted, t: Located<Trait>): Located<Trait>[] => {
    const set = idx.ownerSet(condition, t.owner);
    const rivals = idx.owners.get(t.owner.id)?.rivals.get(t.item.id);
    const ids = condition.kind === 'trait' ? [condition.id] : [...new Set(idx.traitsBelow(set, condition.id))];
    return ids.filter((id) => !rivals?.has(id)).flatMap((id) => [...set].flatMap((ownerId) => {
      const found = idx.owners.get(ownerId)?.traits.get(id);
      return found ? [found] : [];
    }));
  };
  const open = (t: Located<Trait>, then: () => boolean): boolean => {
    const k = keyOf(t);
    if (picked.has(k)) return then();
    if (pending.has(k) || stuck.has(k) || --budget.left < 0) return false;
    pending.add(k);
    const finish = () => {
      if (clashes(t)) return false;
      picked.add(k);
      if (then()) return true;
      picked.delete(k);
      return false;
    };
    // Each Condition of a Requirement opens in turn before the next; the trait itself joins after the last. A Not
    // Condition, a stat Condition and a time Condition count as met, as in `neverUnlockable`.
    const meet = (condition: Condition, then: () => boolean) => (condition.not || condition.kind === 'stat' || condition.kind === 'time' || condition.kind === 'weather' || condition.kind === 'opening' || condition.kind === 'option' ? then() : condition.kind === 'playingAs'
      ? idx.persona.source === 'world' && idx.persona.entityId === condition.id && then()
      : satisfiers(condition, t).some((s) => open(s, then)));
    const requirements = t.item.requires ?? [];
    const ok = requirements.length === 0
      ? finish()
      : requirements.some((requirement) => requirement.all.reduceRight<() => boolean>((then, condition) => () => meet(condition, then), finish)());
    pending.delete(k);
    return ok;
  };
  return targets.reduceRight<() => boolean>((then, t) => () => open(t, then), () => true)();
}

/** One row of the Condition picker: what it adds, how the chip reads, and where the target lives. */
export interface ConditionOption {
  condition: Condition;
  label: string;
  /** The owner, when not the world, then the group path. `Global` for a top-level world item. */
  breadcrumb: string[];
  /** The World Option a World Option row names, whose values the chip's controls offer. */
  worldOption?: WorldOption;
}

/** A trait or group one scope's tree holds, as the add menu lists it. `scope` null is the world's tree. */
export interface HeldTarget {
  condition: { kind: 'trait' | 'group'; id: string };
  label: string;
  breadcrumb: string[];
  scope: OwnerId;
}

/** The add menu's rows besides traits, groups and stats, which `conditionTargets` builds. */
export interface ConditionOptions {
  personas: ConditionOption[];
  /** Each item once as owned, and once as equipped when it fits a slot. */
  items?: ConditionOption[];
  /** Each World Option once, starting on its default value. */
  worldOptions?: ConditionOption[];
  /** The one Weather row, while the world's weather can change. */
  weather?: ConditionOption[];
  /** The kinds the Weather row's chip offers, Clear first. */
  weatherKinds?: readonly WeatherKind[];
  /** The one Opening row, while the world has an Opening. */
  opening?: ConditionOption[];
  /** The Openings the Opening row's chip offers, grouped by owner. */
  openings?: readonly OpeningPickGroup[];
}

/** A new Condition on `option`: a choice on its default value, a boolean on, a number at least its default. */
export function optionCondition(option: ValuedWorldOption): OptionCondition {
  const base = { kind: 'option' as const, id: option.id, name: option.name };
  switch (option.type) {
    case 'choice': {
      const value = option.values.find((v) => v.id === optionDefault(option)) ?? option.values[0];
      return value ? { ...base, valueId: value.id, valueName: value.name } : base;
    }
    case 'boolean': return base;
    case 'number': return { ...base, operator: '>=', value: Number(optionDefault(option)) };
  }
}

/** The picker's World Option rows, in Options-tab order. A Preset holds nothing to gate on. */
export const worldOptionConditions = (options: readonly WorldOption[] | undefined): ConditionOption[] =>
  valuedOptions(options).map((option) => ({ condition: optionCondition(option), label: option.name, breadcrumb: [], worldOption: option }));

/** `condition` scoped to `owner`; the same owner when `owner` is absent. */
export const withConditionOwner = (condition: Condition, owner?: ConditionOwner): Condition =>
  (condition.kind === 'playingAs' || condition.kind === 'time' || condition.kind === 'weather' || condition.kind === 'opening' || condition.kind === 'option' || !owner ? condition : { ...condition, owner });

/** The breadcrumb root of a world trait or group with no group above it, in the add menu. */
const globalBreadcrumb = (): string => i18n.t(($) => $.game.traitGates.globalBreadcrumb);

/**
 * Every trait and group each scope holds that `traitId` can require, in tree order per scope. The trait itself,
 * its exclusive siblings, and a group holding only those are left out, because none of them can ever hold it
 * up. An entity lists a target the world's tree holds too only when it links that Blueprint target.
 */
export function heldTargets(input: Omit<GateInput, 'active' | 'persona'>, traitId: string): HeldTarget[] {
  const idx = index({ ...input, active: NO_ACTIVE, persona: { source: 'none' } });
  const fromId = ownerHolding(input, traitId)?.id ?? null;
  const skip = new Set([traitId, ...(idx.owners.get(fromId)?.rivals.get(traitId) ?? [])]);
  const everyOwner = new Set(idx.owners.keys());
  // A group whose every trait is skipped can never hold; an empty one still can, once it gains a trait.
  const deadGroup = (groupId: string) => {
    const ids = idx.traitsBelow(everyOwner, groupId);
    return ids.length > 0 && ids.every((id) => skip.has(id));
  };
  const breadcrumbOf = (owner: GateScopeTree, groupId: string | null | undefined): string[] => {
    const path: string[] = [];
    for (let id = groupId ?? null, seen = 0; id && seen < owner.groups.length; seen++) {
      const group = owner.groups.find((g) => g.id === id);
      if (!group) break;
      path.unshift(group.name);
      id = group.parentId;
    }
    if (owner.id !== null) path.unshift(owner.name);
    return path.length > 0 ? path : [globalBreadcrumb()];
  };
  const seen = new Set<string>();
  const held: HeldTarget[] = [];
  for (const owner of gateTrees(input)) {
    for (const node of flattenTree(buildTree(owner.groups, owner.traits))) {
      const id = node.leaf?.id ?? node.group?.id;
      if (!id) continue;
      // An entity's Link keeps its Blueprint's id; any other repeat is left out.
      const repeat = seen.has(id);
      seen.add(id);
      const add = (kind: 'trait' | 'group', parentId: string | null | undefined) => {
        if (repeat && (owner.id === null || !idx.isBlueprint({ kind, id }))) return;
        const label = (kind === 'trait' ? idx.traitNames : idx.groupNames).get(id) ?? '';
        held.push({ condition: { kind, id }, label, breadcrumb: breadcrumbOf(owner, parentId), scope: owner.id });
      };
      if (node.leaf && !skip.has(id)) add('trait', node.leaf.groupId);
      if (node.group && !deadGroup(id)) add('group', node.group.parentId);
    }
  }
  return held;
}

/** The add menu's personas, items, World Options, weather and Opening rows. */
export function conditionOptions(input: Omit<GateInput, 'active' | 'persona'>): ConditionOptions {
  const option = (condition: Condition, label: string, breadcrumb: string[] = []): ConditionOption => ({ condition, label, breadcrumb });
  const personas = input.entities.filter((e) => e.persona).map((e) => option({ kind: 'playingAs', id: e.id }, e.name, [i18n.t(($) => $.game.traitGates.personaBreadcrumb)]));
  const items = (input.worldItems ?? []).flatMap((item) => [
    option({ kind: 'item', id: item.id, status: 'owned' }, item.name),
    ...(item.slotRule ? [option({ kind: 'item', id: item.id, status: 'equipped' }, item.name)] : []),
  ]);
  const weatherKinds = input.weatherKinds;
  // A new weather Condition starts with no kind, unresolved until the author turns one on.
  const weather = weatherKinds?.length ? [option({ kind: 'weather', kinds: [] }, i18n.t(($) => $.game.traitGates.weatherRow))] : undefined;
  // A new Opening Condition starts with none picked, unresolved until the author checks one.
  const opening = input.openings?.length ? [option({ kind: 'opening', openings: [] }, i18n.t(($) => $.game.traitGates.openingRow))] : undefined;
  return {
    personas, items, worldOptions: worldOptionConditions(input.worldOptions), ...(weather && { weather, weatherKinds }),
    ...(opening && { opening, openings: input.openings }),
  };
}

/** The gate input for a world with only its own traits. */
export const worldGateInput = (
  world: { traits: readonly Trait[]; groups: readonly TraitGroup[]; entities: readonly GateEntity[] },
  persona: PersonaRef,
  active: readonly string[] = [],
): GateInput => ({
  global: { traits: world.traits, groups: world.groups },
  owners: [],
  active: scoped(active),
  entities: world.entities,
  persona,
  originals: { traits: world.traits, groups: world.groups },
});
