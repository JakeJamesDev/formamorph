// Placeholder pins: what holds a placeholder at a fixed value, from any of the four authored sources — a
// trait, the current location, a stat descriptor band, or a placeholder value — plus the Code Pins stat code
// writes at runtime. A pin masks the roll under it and never overwrites it, so every collector here is an
// overlay computed fresh from the current state.
//
// Precedence: Code Pin > descriptor > location > trait > World Option > value pin. An entity's traits and bands pin every text.
// Per-owner values need a Blueprint: `ownerPinPlan` traces a pin on one to the owner's copy, so a plain placeholder's pin is world-wide.
// Inside one kind: global, then the played persona, then the entity later in the list (`ownerPins`).
// Within one source the later row wins.

import { i18n } from '@/i18n/instance';
import type {
  CodePins, Entity, GameLocation, Placeholder, PlaceholderGroup, PlaceholderPin, PlaceholderRolls, PlaceholderValue, Stat, StatDescriptor,
  StatGroup, StatLink, Trait, TraitGroup, TraitLink, WorldOption,
} from '@/types';
import { BOOLEAN_OFF, BOOLEAN_ON, type OptionPins } from './worldOptions';
import { encodePlaceholderToken, pinText, placeholderIsChoice, placeholderValueLine, sameMap, VALUE_JOIN } from './placeholders';
import type { PlaceholderOwners } from './placeholderHomes';
import { labelPlaceholders, placeholderDisplayName, type PlacementLetters } from './placementLetters';
import { activeDescriptor } from './statContext';
import { thresholdUnitOf, type BandedStat } from './statDescriptorGeometry';
import { activeStatEnabled, exclusiveSiblings, inAuthoredOrder, traitOrderIndex } from './traitEffects';
import { resolveOwners, type Owner } from './owners';
import { effectiveCopy, isCopy, lookupCopy, type BlueprintWorld, type CopyReader } from './blueprints';
import { blueprintIds, rootPlaceholder } from './placeholderBlueprints';
import { setLinkField } from './traitLinks';
import { linkedStat, setStatLinkEdits, statBlueprintIds } from './statLinks';

/** A stat as the descriptor source reads it: its bands and the value that picks one, plus its id. A live
 *  `PlayerStat` is one; so is an authored stat given its start value. */
export type PinnableStat = BandedStat & Pick<Stat, 'id'> & { value: number };

/** A structural problem met while settling value pins. */
export interface PinFinding {
  /** Value pins that flip each other without settling; the ids are the placeholders caught in the loop. */
  kind: 'value-pin-cycle';
  placeholderIds: string[];
  /** The states the walk cycles through, in order: each one the value every looping placeholder reads as,
   *  ending on the state that repeated the first. */
  loop: Record<string, string>[];
}

/** One entity's own stats as the descriptor source reads them, Blueprint pins already traced to its copies. */
export interface EntityPinStats {
  ownerId: string;
  stats: readonly PinnableStat[];
  /** Its stats whose Enabled gate fails. */
  statsOff: ReadonlySet<string>;
}

/** Everything a pin collection reads. Only `traits` and `placeholders` are always present. */
export interface PinSources {
  /** The active traits, weakest first. */
  traits: readonly Trait[];
  disabledTraitIds?: readonly string[];
  /** The global stats whose Enabled gate fails, whose bands never pin. Absent, none. */
  statsOff?: ReadonlySet<string>;
  /** The pins the World Options' current values lay, in Options-tab order. They lay under the traits. */
  options?: readonly OptionPins[];
  /** Where the player is; absent or null before a location is picked. */
  location?: Pick<GameLocation, 'id' | 'placeholderPins'> | null;
  /** The global stats with their current values; each one's band is what pins. */
  stats?: readonly PinnableStat[];
  /** Each entity's own stats, weakest first. They lay under the global stats. */
  entityBands?: readonly EntityPinStats[];
  placeholders: readonly Placeholder[];
  /** The playthrough's rolls: what a value-pinning placeholder reads as when nothing pins it. */
  rolls?: PlaceholderRolls;
  /** Outranks every authored source. */
  codePins?: CodePins;
  onFinding?: (finding: PinFinding) => void;
}

/** One Code Pin as text. An Object's pin is stored as a list, and every surface that needs one string
 *  joins it the way the prompt joins an Object's values. */
export const codePinText = (pin: string | readonly string[]): string =>
  (typeof pin === 'string' ? pin : pin.join(VALUE_JOIN));

/** Placeholder id → placeholder, the lookup every pin reader needs. */
export const indexPlaceholders = (placeholders: readonly Placeholder[]): Map<string, Placeholder> =>
  new Map(placeholders.map((p) => [p.id, p]));

/** The placeholders whose values pin something — the only ones a value-pin pass or a loop check reads. */
export const valuePinners = (placeholders: readonly Placeholder[]): Placeholder[] =>
  placeholders.filter((p) => (p.values ?? []).some((v) => v.pins?.length));

/** One pin as a collection laid it: where it came from, what it forced, and whether it is the pin in
 *  force on its placeholder once every source has had its say. */
export interface PinLayer {
  source: PinSourceRef;
  /** The stored pin, so a surface can find its row again. */
  pin: PlaceholderPin;
  placeholderId: string;
  /** The text laid — the named value's current text, else the pin's own. */
  value: string;
  wins: boolean;
}

/** Lay one source's pins over `out`, later rows winning; each lay is also pushed on `trace` when given. */
function layPins(
  out: Record<string, string>,
  pins: readonly PlaceholderPin[] | undefined,
  byId: ReadonlyMap<string, Placeholder>,
  trace?: { layers: PinLayer[]; source: PinSourceRef },
): void {
  for (const pin of pins ?? []) {
    const text = pinText(pin, byId);
    if (!text) continue;
    out[pin.placeholderId] = text;
    trace?.layers.push({ source: trace.source, pin, placeholderId: pin.placeholderId, value: text, wins: false });
  }
}

/** `layers` with `wins` set on the last lay per placeholder among those `pins` actually holds — the one
 *  whose text play reads. Layers under a key another kind claimed stay losers. */
function markWinners(layers: PinLayer[], pins: Record<string, string>, claimed: ReadonlySet<string>): PinLayer[] {
  const last = new Map<string, number>();
  layers.forEach((layer, i) => {
    if (!claimed.has(layer.placeholderId) && pins[layer.placeholderId] === layer.value) last.set(layer.placeholderId, i);
  });
  return layers.map((layer, i) => (last.get(layer.placeholderId) === i ? { ...layer, wins: true } : layer));
}

/**
 * Placeholder id → the value the active traits force it to, later traits winning. The trait-only
 * collector: what a trait's own card and the editor's conflict notes read.
 */
export function activePlaceholderPins(
  activeInOrder: readonly Trait[],
  placeholders: readonly Placeholder[] = [],
): Record<string, string> {
  const byId = indexPlaceholders(placeholders);
  const out: Record<string, string> = {};
  for (const t of activeInOrder) layPins(out, t.placeholderPins, byId);
  return out;
}

/**
 * Placeholder id → the value in force, from every source at once. Traits, then the location, then the
 * active descriptor of each live stat, then the Code Pins lay their pins in that order, later winning.
 * Value pins then settle underneath: each value-pinning placeholder reads its effective world value — the
 * pin on it so far, else its roll — and lays that value's pins wherever nothing above claimed the target. A
 * pin can change which value another placeholder reads as, so this repeats until a pass changes nothing.
 */
export function collectPins(src: PinSources): Record<string, string> {
  return collectPinLayers(src).pins;
}

/**
 * `collectPins` with its working shown: every pin any active source laid, in the order play lays them, and
 * which one each placeholder ends up reading. The lens and the Bench's rules read the layers; play reads
 * the record. One walk produces both, so the two can never disagree about who wins.
 */
export function collectPinLayers(src: PinSources): { pins: Record<string, string>; layers: PinLayer[] } {
  const {
    traits, disabledTraitIds = [], statsOff, options = [], location, stats = [], entityBands = [], placeholders, rolls, codePins = {}, onFinding,
  } = src;
  const byId = indexPlaceholders(placeholders);
  const off = new Set(disabledTraitIds);
  const active = traits.filter((t) => !off.has(t.id));

  const layered: Record<string, string> = {};
  const layers: PinLayer[] = [];
  const laidBy = (source: PinSourceRef) => ({ layers, source });
  for (const o of options) layPins(layered, o.pins, byId, laidBy({ kind: 'option', optionId: o.optionId, valueId: o.valueId }));
  for (const t of active) layPins(layered, t.placeholderPins, byId, laidBy({ kind: 'trait', id: t.id }));
  if (location) layPins(layered, location.placeholderPins, byId, laidBy({ kind: 'location', id: location.id }));
  const layBands = (list: readonly PinnableStat[], statOff: ReadonlySet<string> | undefined, ownerId?: string) => {
    const enabled = activeStatEnabled(list, statOff);
    for (const stat of list) {
      if (enabled[stat.id] === false) continue;
      const band = activeDescriptor(stat, stat.value);
      if (!band) continue;
      const source: PinSourceRef = { kind: 'descriptor', statId: stat.id, descriptorId: band.id, ...(ownerId ? { ownerId } : {}) };
      layPins(layered, band.placeholderPins, byId, laidBy(source));
    }
  };
  for (const owner of entityBands) layBands(owner.stats, owner.statsOff, owner.ownerId);
  layBands(stats, statsOff);
  // Code Pins are runtime state with no authored row to trace, so they lay no layer.
  for (const [id, pin] of Object.entries(codePins)) layered[id] = codePinText(pin);
  const settled = settleValuePins(layered, placeholders, byId, rolls, onFinding);
  const claimed = new Set(Object.keys(layered));
  return {
    pins: settled.pins,
    layers: [
      ...markWinners(layers, layered, new Set(Object.keys(codePins))),
      ...markWinners(settled.layers, settled.pins, claimed),
    ],
  };
}

/** The value a placeholder holds at world scope under `pins`: the pin on it, else its roll, else its sole
 *  value — a Variable reads as that value with or without a roll. */
function effectiveValue(ph: Placeholder, pins: Record<string, string>, rolls?: PlaceholderRolls): string | undefined {
  const values = ph.values ?? [];
  return pins[ph.id] ?? rolls?.world?.[ph.id] ?? (values.length === 1 ? values[0].text : undefined);
}

/**
 * Value pins under the layered ones, to a fixed point: apply one placeholder's pins, re-read, move on. A
 * placeholder reads its effective value from the pins this pass has laid so far, else the last pass's, so
 * a value that pins another placeholder away from its roll has its say before that one is read — two
 * values excluding each other settle on the first listed, and the other, now pinned, pins nothing. Passes
 * repeat until one changes nothing. A pass ending on a state an earlier pass ended on is a cycle: values
 * flipping each other forever. The walk stops on the state it stood on and reports the placeholders that
 * would have flipped.
 */
function settleValuePins(
  layered: Record<string, string>,
  placeholders: readonly Placeholder[],
  byId: ReadonlyMap<string, Placeholder>,
  rolls: PlaceholderRolls | undefined,
  onFinding?: (finding: PinFinding) => void,
): { pins: Record<string, string>; layers: PinLayer[] } {
  const pinners = valuePinners(placeholders);
  if (!pinners.length) return { pins: layered, layers: [] };

  const seen: Record<string, string>[] = [layered];
  let prev = layered;
  let prevLayers: PinLayer[] = [];
  for (;;) {
    const laid: Record<string, string> = {};
    const layers: PinLayer[] = [];
    for (const ph of pinners) {
      const values = ph.values ?? [];
      const pinsOn = { ...prev, ...laid, ...layered };
      // An Object holds every value at once, so each one's pins apply; a choice holds the one it reads as.
      const held = placeholderIsChoice(ph)
        ? values.filter((v) => v.text === effectiveValue(ph, pinsOn, rolls))
        : values;
      for (const v of held) {
        layPins(laid, v.pins, byId, { layers, source: { kind: 'value', placeholderId: ph.id, valueId: v.id } });
      }
    }
    const next = { ...laid, ...layered };
    if (sameMap(next, prev)) return { pins: prev, layers };
    const repeat = seen.findIndex((s) => sameMap(s, next));
    if (repeat >= 0) {
      const states = [...seen.slice(repeat), next];
      const placeholderIds = [...new Set(states.slice(1).flatMap((s, i) => differingKeys(s, states[i])))].sort();
      const readAs = (state: Record<string, string>) => Object.fromEntries(placeholderIds.map((id) => {
        const ph = byId.get(id);
        return [id, (ph ? effectiveValue(ph, state, rolls) : state[id] ?? rolls?.world?.[id]) ?? ''];
      }));
      onFinding?.({ kind: 'value-pin-cycle', placeholderIds, loop: states.slice(0, -1).map(readAs) });
      return { pins: prev, layers: prevLayers };
    }
    seen.push(next);
    prev = next;
    prevLayers = layers;
  }
}

function differingKeys(a: Record<string, string>, b: Record<string, string>): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();
}

/** The world as the priming pass reads pins from: every source it has that can pin. */
export interface PinWorld {
  traits?: readonly Trait[];
  /** Entities whose owned traits and own stat bands pin too. */
  entities?: ReadonlyArray<Pick<Entity, 'traits' | 'stats'>>;
  locations?: ReadonlyArray<Pick<GameLocation, 'placeholderPins'>>;
  stats?: ReadonlyArray<Pick<BandedStat, 'descriptors'>>;
  /** Every Option's pin lists, whichever value is picked. */
  options?: readonly WorldOption[];
  /** Pin lists already traced to an owner's copy. */
  boundPins?: ReadonlyArray<readonly PlaceholderPin[] | undefined>;
  placeholders: readonly Placeholder[];
}

/** Placeholder id → every text some source pins it to, whichever sources end up active — what a priming
 *  pass walks beside the rolls, since a pin's chips are read the moment its source is on. */
export function allPinTexts(world: PinWorld): Record<string, string[]> {
  const byId = indexPlaceholders(world.placeholders);
  const out: Record<string, string[]> = {};
  const add = (pins?: readonly PlaceholderPin[]) => {
    for (const pin of pins ?? []) {
      const text = pinText(pin, byId);
      if (!text) continue;
      const texts = (out[pin.placeholderId] ??= []);
      if (!texts.includes(text)) texts.push(text);
    }
  };
  for (const trait of world.traits ?? []) add(trait.placeholderPins);
  for (const entity of world.entities ?? []) {
    for (const trait of entity.traits ?? []) add(trait.placeholderPins);
    for (const stat of entity.stats ?? []) for (const band of stat.descriptors ?? []) add(band.placeholderPins);
  }
  for (const location of world.locations ?? []) add(location.placeholderPins);
  for (const stat of world.stats ?? []) for (const band of stat.descriptors ?? []) add(band.placeholderPins);
  for (const option of world.options ?? []) {
    if (option.type === 'boolean') {
      add(option.onPins);
      add(option.offPins);
    } else if (option.type === 'choice') for (const value of option.values) add(value.placeholderPins);
  }
  for (const pins of world.boundPins ?? []) add(pins);
  for (const ph of world.placeholders) for (const value of ph.values ?? []) add(value.pins);
  return out;
}

/** A World chip for every placeholder whose values pin something, so priming rolls it even when no world
 *  text places it: its value pins read its world roll, which has to exist before they can fire. */
export function valuePinRollChips(placeholders: readonly Placeholder[]): string[] {
  return placeholders
    .filter((p) => (p.values ?? []).some((v) => v.pins?.length))
    .map((p) => encodePlaceholderToken({ id: p.id, mode: 'world', placementId: VALUE_PIN_PLACEMENT }));
}

/** The placement id on a priming chip. A World roll keys by placeholder id, so the id itself is never read. */
const VALUE_PIN_PLACEMENT = 'value-pins';

/** The pins for a trait's OWN text: its pins over the active ones. A pinning trait's card always reads its
 *  own value — "Sworn to Marrow" stays "Sworn to Marrow" whatever else is ticked — because the card
 *  advertises what picking the trait does, not what the current selection happens to have made true.
 *  Everything outside the card (stat bars, locations, narration) keeps the active pins. Returns `activePins`
 *  itself when the trait pins nothing, so pin-less traits keep resolver identity. */
export function traitScopedPins(
  trait: Trait,
  activePins: Record<string, string>,
  placeholders: readonly Placeholder[] = [],
): Record<string, string> {
  const own = activePlaceholderPins([trait], placeholders);
  return Object.keys(own).length ? { ...activePins, ...own } : activePins;
}

/**
 * The trait with each pin on a blueprint placeholder traced to the placeholder `reader` reads for it (see
 * lib/blueprints): the pin then aims at that copy, valued by the named value as the copy reads it. A pin
 * naming a value the copy removed lays nothing and drops. A pin the reader reads at the blueprint itself,
 * or on any other placeholder, stays as stored. The trait itself when no pin moved.
 */
export function bindBlueprintPins(trait: Trait, world: BlueprintWorld, reader: CopyReader): Trait {
  const pins = trait.placeholderPins;
  const bound = bindPinList(pins, world, reader);
  return bound === pins ? trait : { ...trait, placeholderPins: bound };
}

/** {@link bindBlueprintPins} over one pin list; the list itself when no pin moved. */
export function bindPinList(
  pins: PlaceholderPin[] | undefined, world: BlueprintWorld, reader: CopyReader,
): PlaceholderPin[] | undefined {
  if (!pins?.length) return pins;
  let moved = false;
  const bound = pins.flatMap((pin): PlaceholderPin[] => {
    const target = lookupCopy(world, pin.placeholderId, reader);
    if (!target || target.id === pin.placeholderId) return [pin];
    moved = true;
    if (!pin.valueId) return [{ placeholderId: target.id, value: pin.value }];
    const value = target.values.find((v) => v.id === pin.valueId);
    return value ? [{ placeholderId: target.id, value: value.text, valueId: value.id }] : [];
  });
  return moved ? bound : pins;
}

/**
 * An entity's stat with each band's pins as play lays them for that entity: a Blueprint stat's band keeps only its
 * pins on a Blueprint placeholder (`isBlueprint`), and every Blueprint pin is traced to the owner's copy. The stat
 * itself when nothing changed.
 */
export function bindStatPins<S extends PinnableStat>(
  stat: S, world: BlueprintWorld, reader: CopyReader, blueprintStat: boolean, isBlueprint: (id: string) => boolean,
): S {
  const descriptors = stat.descriptors;
  if (!descriptors?.some((d) => d.placeholderPins?.length)) return stat;
  let changed = false;
  const next = descriptors.map((band) => {
    const pins = band.placeholderPins;
    const kept = blueprintStat && pins?.some((pin) => !isBlueprint(pin.placeholderId))
      ? pins.filter((pin) => isBlueprint(pin.placeholderId))
      : pins;
    const bound = bindPinList(kept, world, reader);
    if (bound === band.placeholderPins) return band;
    changed = true;
    return { ...band, placeholderPins: bound };
  });
  return changed ? { ...stat, descriptors: next } : stat;
}

/** The placeholder an editor reads a pin's values from. A copy reads as the copy reads its blueprint. */
export function pinTarget(pin: PlaceholderPin, placeholders: readonly Placeholder[]): Placeholder | undefined {
  const target = placeholders.find((p) => p.id === pin.placeholderId);
  const blueprint = target?.blueprintId ? placeholders.find((p) => p.id === target.blueprintId) : undefined;
  return target && blueprint ? effectiveCopy(target, blueprint) : target;
}

/**
 * A pin rewritten to hold `value`, naming that value by id when the placeholder carries one spelling it
 * exactly. Every surface that writes a pin's text goes through here, so a pin picked off the list follows a
 * rename and a value typed off the list stays the free text it is.
 */
export function withPinnedValue(
  pin: PlaceholderPin,
  value: string,
  placeholders: readonly Placeholder[],
): PlaceholderPin {
  const valueId = pinTarget(pin, placeholders)?.values?.find((v) => v.text === value)?.id;
  const { valueId: _drop, ...rest } = pin;
  return { ...rest, value, ...(valueId ? { valueId } : {}) };
}

/** Whether `pin` names its value by an id `ph` no longer carries — what deleting the value leaves behind.
 *  Play falls back to the pin's text, so the pin still forces something; it just stopped following the list. */
export function hasDeadValueId(pin: PlaceholderPin, ph: Placeholder | undefined): boolean {
  return !!ph && !!pin.valueId && !(ph.values ?? []).some((v) => v.id === pin.valueId);
}

// ---- The editor's view: every pin aimed at one placeholder, and who wins among them ----

/** A link's own pins list for a trait it brings: the owner and the link that override it. */
export interface LinkPinRef {
  ownerId: string;
  linkId: string;
}

/** Where a pin lives. Enough to find the row again and, for a source with a name, to open it. A trait ref
 *  with `link` is that link's overridden pins list for the trait; a descriptor ref with `ownerId` is a band on
 *  that entity's own stat, or with `linkId` on that link's overridden bands. */
export type PinSourceRef =
  | { kind: 'trait'; id: string; link?: LinkPinRef }
  | { kind: 'option'; optionId: string; valueId: string }
  | { kind: 'location'; id: string }
  | { kind: 'descriptor'; statId: string; descriptorId: string | number; ownerId?: string; linkId?: string }
  | { kind: 'value'; placeholderId: string; valueId: string };

export type PinSourceKind = PinSourceRef['kind'];

/** The ref shape one kind speaks in. */
type SourceOf<K extends PinSourceKind> = Extract<PinSourceRef, { kind: K }>;

/** One pin as the editor lists it. */
export interface PinRow {
  source: PinSourceRef;
  pin: PlaceholderPin;
  /** The source's authored name, chips kept, for a surface that draws them: a trait's or location's own
   *  name, a band's stat, a value's placeholder. */
  name: string;
  /** The row as a plain-text surface reads it: `Trait: Sworn`, `Location: Fen`, `Hunger ≤ 20`,
   *  `Region = Northern`. */
  label: string;
}

/** The world as the pin editors read it. Only `placeholders` is required; a mock or a partial world may
 *  carry any subset of the rest. */
export interface PinEditorWorld {
  traits?: readonly Trait[];
  traitGroups?: readonly TraitGroup[];
  /** The world's entities, whose owned traits pin too, and whose links may override a trait's pins. */
  entities?: readonly Entity[];
  locations?: readonly GameLocation[];
  stats?: readonly Stat[];
  /** The world's stat folders, so a Blueprint stat's band is told apart. */
  statGroups?: readonly StatGroup[];
  placeholders: readonly Placeholder[];
  placeholderOwners?: PlaceholderOwners;
  /** The world's placeholder folders, so a pin picker heads its rows the way every other picker does. */
  placeholderGroups?: readonly PlaceholderGroup[];
  options?: readonly WorldOption[];
  placementLetters?: PlacementLetters;
}

/** A trait with the lists its exclusive siblings live in. */
interface TraitHome {
  trait: Trait;
  traits: readonly Trait[];
  groups: readonly TraitGroup[];
}

/** What the never-together tests look up, indexed once per world object. */
interface PinWorldFacts {
  /** Trait id → its home: the world's lists, else those of the first entity that owns it. */
  homes: ReadonlyMap<string, TraitHome>;
  /** Owned trait id → the first entity that owns it. */
  owners: ReadonlyMap<string, string>;
  /** Entities in a playthrough only while played: the Custom Persona entity and a persona-only Persona. */
  solo: ReadonlySet<string>;
  /** The first placeholder carrying each id. */
  placeholders: ReadonlyMap<string, Placeholder>;
  /** Trait id → its exclusive siblings, filled as rows ask. */
  siblings: Map<string, ReadonlySet<string>>;
}

function worldFacts(world: PinEditorWorld): PinWorldFacts {
  const hit = factsCache.get(world);
  if (hit) return hit;
  const homes = new Map<string, TraitHome>();
  const owners = new Map<string, string>();
  const solo = new Set<string>();
  const placeholders = new Map<string, Placeholder>();
  for (const trait of world.traits ?? []) {
    if (!homes.has(trait.id)) homes.set(trait.id, { trait, traits: world.traits ?? [], groups: world.traitGroups ?? [] });
  }
  for (const entity of world.entities ?? []) {
    if (inPlayOnlyWhenPlayed(entity)) solo.add(entity.id);
    for (const trait of entity.traits ?? []) {
      if (!homes.has(trait.id)) homes.set(trait.id, { trait, traits: entity.traits ?? [], groups: entity.traitGroups ?? [] });
      if (!owners.has(trait.id)) owners.set(trait.id, entity.id);
    }
  }
  for (const ph of world.placeholders) if (!placeholders.has(ph.id)) placeholders.set(ph.id, ph);
  const facts = { homes, owners, solo, placeholders, siblings: new Map() };
  factsCache.set(world, facts);
  return facts;
}
const factsCache = new WeakMap<PinEditorWorld, PinWorldFacts>();

/** The traits that can never be picked beside `id`: its exclusive siblings in its home list. */
function exclusiveOf(world: PinEditorWorld, id: string): ReadonlySet<string> {
  const facts = worldFacts(world);
  let set = facts.siblings.get(id);
  if (!set) {
    const home = facts.homes.get(id);
    set = new Set(home ? exclusiveSiblings(home.trait, home.traits, home.groups) : []);
    facts.siblings.set(id, set);
  }
  return set;
}

type PinList = readonly PlaceholderPin[];
/** What a write does to a source's pin list; null leaves the world untouched. */
type PinListChange = (pins: PinList) => PinList | null;

/** Every entity owner the editor shows, each with its effective tree. Cached per world object, since every
 *  row and note reads it. */
function editorOwners(world: PinEditorWorld): { owner: Owner; entity: Entity }[] {
  const hit = ownersCache.get(world);
  if (hit) return hit;
  const { traits = [], traitGroups = [], entities = [] } = world;
  const { owners: trees } = resolveOwners({ traits, traitGroups, entities }, undefined);
  const result = trees.map((tree) => ({ owner: tree, entity: tree.entity }));
  ownersCache.set(world, result);
  return result;
}
const ownersCache = new WeakMap<PinEditorWorld, { owner: Owner; entity: Entity }[]>();

/** A row's name under the entity that owns it: "Mira's Brave". */
export const ownedName = (owner: string, name: string): string => i18n.t(($) => $.game.placeholderPins.ownedName, { owner, name });

/** One trait as a source row, named with its owner when an entity owns it. */
function traitEntry(name: ReturnType<typeof labeler>, trait: Trait, entity: Entity | null): PinSourceEntry<'trait'> {
  const shown = entity ? ownedName(name.text(entity.name), name.text(trait.name)) : name.text(trait.name);
  return { source: { kind: 'trait', id: trait.id }, name: trait.name, label: i18n.t(($) => $.game.placeholderPins.traitRow, { name: shown }), option: shown, pins: trait.placeholderPins };
}

/** A link's own pins list for `trait`, when the link overrides it: one row holding that list. `trait` is
 *  the trait as the owner reads it, so its pins are the override. */
function linkEntries(name: ReturnType<typeof labeler>, trait: Trait, link: TraitLink, entity: Entity): PinSourceEntry<'trait'>[] {
  if (!link.overrides?.[trait.id]?.placeholderPins) return [];
  const entry = traitEntry(name, trait, entity);
  return [{ ...entry, source: { ...entry.source, link: { ownerId: entity.id, linkId: link.id } } }];
}

/** The text a trait source's pins lay in: the owning entity's, or null for the global slot when no entity owns it. */
function pinContext(world: PinEditorWorld, source: SourceOf<'trait'>): string | null {
  if (source.link) return source.link.ownerId;
  return worldFacts(world).owners.get(source.id) ?? null;
}

/** Whether the entity is in a playthrough only while played, so its pins rank as the played persona's. */
const inPlayOnlyWhenPlayed = (e: Pick<Entity, 'customPersona' | 'persona' | 'personaOnly'>): boolean =>
  !!e.customPersona || (!!e.persona && !!e.personaOnly);

const isSolo = (world: PinEditorWorld, entityId: string | null): boolean => entityId !== null && worldFacts(world).solo.has(entityId);

/** Whether two owners' pins can never be in force at once: two entities each in play only while played. */
const neverBothPresent = (world: PinEditorWorld, a: string | null, b: string | null): boolean => {
  const { solo } = worldFacts(world);
  return a !== b && a !== null && b !== null && solo.has(a) && solo.has(b);
};

/** The world with the link's pins list for `traitId` rewritten through `change`. */
function writeLinkPin<W extends PinEditorWorld>(world: W, traitId: string, ref: LinkPinRef, change: PinListChange): W {
  const owner = world.entities?.find((e) => e.id === ref.ownerId);
  const link = owner?.traitLinks?.find((l) => l.id === ref.linkId);
  const original = world.traits?.find((t) => t.id === traitId);
  if (!owner || !link || !original) return world;
  const next = change(link.overrides?.[traitId]?.placeholderPins?.value ?? original.placeholderPins ?? []);
  if (!next) return world;
  const lists = { traits: world.traits ?? [], traitGroups: world.traitGroups ?? [] };
  const edited = setLinkField(lists, owner, link.id, traitId, 'placeholderPins', [...next]);
  return { ...world, entities: world.entities!.map((e) => (e.id === ref.ownerId ? edited : e)) };
}

/** One source of one kind, with everything the surfaces read off it. */
interface PinSourceEntry<K extends PinSourceKind> {
  source: SourceOf<K>;
  /** The source's own authored name, chips kept. */
  name: string;
  /** The row as a plain-text surface reads it. */
  label: string;
  /** How the Add picker lists it — a band adds its description. */
  option: string;
  pins?: PinList;
}

/**
 * Everything one kind of pin source contributes. A new source is a row here plus its own editor: the
 * collector, the Bench's rules and the Pins section read this rather than switching on the kind.
 * Declaration order in {@link PIN_SOURCE_KINDS} is the precedence between kinds, and a source's position
 * in `sources` is the precedence within one — later lays last, so later wins.
 */
interface PinSourceSpec<K extends PinSourceKind> {
  /** What the Add picker calls this kind. */
  label: string;
  /** What the picker says where the world holds none of them. */
  empty: string;
  /** Every source of this kind, in the order its list is authored. */
  sources(world: PinEditorWorld): PinSourceEntry<K>[];
  /** One source as a string — a Select value, a React key. Distinct for distinct refs. */
  key(source: SourceOf<K>): string;
  same(a: SourceOf<K>, b: SourceOf<K>): boolean;
  /** True when two sources of this kind can never be in force at once, so neither is the other's rival. */
  neverTogether(world: PinEditorWorld, a: SourceOf<K>, b: SourceOf<K>): boolean;
  /** The record the source sits on — what a finding opens, and what a write is handed back on. */
  ownerId(source: SourceOf<K>): string;
  /** The world with this source's pin list rewritten. The same world when the source is not there or the
   *  change declined; otherwise only the record on the path to the list is a new object. */
  write<W extends PinEditorWorld>(world: W, source: SourceOf<K>, change: PinListChange): W;
  /** How a rewritten world hands this kind's record back, or undefined where `writers` has no writer for it. */
  commit(writers: PinWriters): ((next: PinEditorWorld, source: SourceOf<K>) => void) | undefined;
}

const PIN_SOURCE_KINDS: { [K in PinSourceKind]: PinSourceSpec<K> } = {
  descriptor: {
    get label() { return i18n.t(($) => $.game.placeholderPins.kinds.descriptor.label); },
    get empty() { return i18n.t(($) => $.game.placeholderPins.kinds.descriptor.empty); },
    // Cast bands in entity order, then those of entities present only while played, then the world's; later wins.
    sources(world) {
      const name = labeler(world);
      const rows = (stat: Stat, entity: Entity | null, linkId?: string) => (stat.descriptors ?? []).map((band): PinSourceEntry<'descriptor'> => {
        const label = entity ? ownedName(name.text(entity.name), name.band(stat, band)) : name.band(stat, band);
        return {
          source: { kind: 'descriptor', statId: stat.id, descriptorId: band.id, ...(entity ? { ownerId: entity.id } : {}), ...(linkId ? { linkId } : {}) },
          name: stat.name,
          label,
          option: band.description ? i18n.t(($) => $.game.placeholderPins.descriptorOption, { label, description: name.text(band.description) }) : label,
          pins: band.placeholderPins,
        };
      });
      // A link's bands list under its owner only where the link overrides them; else the Blueprint's row covers them.
      const linkRows = (entity: Entity) => (entity.statLinks ?? []).flatMap((link) => Object.keys(link.overrides ?? {})
        .filter((statId) => link.overrides?.[statId]?.descriptors)
        .flatMap((statId) => {
          const original = world.stats?.find((st) => st.id === statId);
          return original ? rows(linkedStat(original, link), entity, link.id) : [];
        }));
      const ofEntity = (entity: Entity) => [...(entity.stats ?? []).flatMap((stat) => rows(stat, entity)), ...linkRows(entity)];
      const entities = world.entities ?? [];
      return [
        ...entities.filter((e) => !inPlayOnlyWhenPlayed(e)).flatMap(ofEntity),
        ...entities.filter(inPlayOnlyWhenPlayed).flatMap(ofEntity),
        ...(world.stats ?? []).flatMap((stat) => rows(stat, null)),
      ];
    },
    key: (s) => `descriptor:${s.ownerId ?? ''}:${s.linkId ?? ''}:${s.statId}:${JSON.stringify(s.descriptorId)}`,
    same: (a, b) => a.statId === b.statId && a.descriptorId === b.descriptorId && a.ownerId === b.ownerId && a.linkId === b.linkId,
    // One stat sits in one band at a time; two owners each in play only while played never meet.
    neverTogether: (world, a, b) => (a.statId === b.statId && a.ownerId === b.ownerId)
      || neverBothPresent(world, a.ownerId ?? null, b.ownerId ?? null),
    ownerId: (s) => s.ownerId ?? s.statId,
    write: (world, source, change) => {
      const rewrite = (list: readonly Stat[] | undefined) => mapOne(list, (s) => s.id === source.statId, (s) => {
        const descriptors = mapOne(s.descriptors, (d) => d.id === source.descriptorId, (d) => rewritten(d, 'placeholderPins', change));
        return descriptors ? { ...s, descriptors } : null;
      });
      const original = source.linkId ? world.stats?.find((s) => s.id === source.statId) : undefined;
      if (source.ownerId) {
        const entities = mapOne(world.entities, (e) => e.id === source.ownerId, (e) => {
          if (!source.linkId) {
            const stats = rewrite(e.stats);
            return stats ? { ...e, stats } : null;
          }
          const links = mapOne(e.statLinks, (l) => l.id === source.linkId, (l) => {
            const [edited] = original ? rewrite([linkedStat(original, l)]) ?? [] : [];
            return edited && original ? setStatLinkEdits(l, original, edited) : null;
          });
          return links ? { ...e, statLinks: links } : null;
        });
        return entities ? { ...world, entities } : world;
      }
      const stats = rewrite(world.stats);
      return stats ? { ...world, stats } : world;
    },
    commit: ({ updateStat, updateEntity }) => (updateStat || updateEntity) && ((next, source) => {
      if (source.ownerId) {
        const entity = next.entities?.find((e) => e.id === source.ownerId);
        if (entity) updateEntity?.(entity);
        return;
      }
      const stat = next.stats?.find((s) => s.id === source.statId);
      if (stat) updateStat?.(stat);
    }),
  },
  location: {
    get label() { return i18n.t(($) => $.game.placeholderPins.kinds.location.label); },
    get empty() { return i18n.t(($) => $.game.placeholderPins.kinds.location.empty); },
    sources(world) {
      const name = labeler(world);
      return (world.locations ?? []).map((location) => ({
        source: { kind: 'location' as const, id: location.id },
        name: location.name,
        label: i18n.t(($) => $.game.placeholderPins.locationRow, { name: name.text(location.name) }),
        option: name.text(location.name),
        pins: location.placeholderPins,
      }));
    },
    key: (s) => `location:${s.id}`,
    same: (a, b) => a.id === b.id,
    // The player stands in one place.
    neverTogether: () => true,
    ownerId: (s) => s.id,
    write: (world, source, change) => {
      const locations = mapOne(world.locations, (l) => l.id === source.id, (l) => rewritten(l, 'placeholderPins', change));
      return locations ? { ...world, locations } : world;
    },
    commit: ({ updateLocation }) => updateLocation && ((next, source) => {
      const location = next.locations?.find((l) => l.id === source.id);
      if (location) updateLocation(location);
    }),
  },
  trait: {
    get label() { return i18n.t(($) => $.game.placeholderPins.kinds.trait.label); },
    get empty() { return i18n.t(($) => $.game.placeholderPins.kinds.trait.empty); },
    // Each entity's traits in its own tree order, owned traits and link rows, then the world's: later lays
    // last and wins.
    sources(world) {
      const name = labeler(world);
      const { traits = [], traitGroups = [] } = world;
      const order = traitOrderIndex(traits, traitGroups);
      const worldRows = inAuthoredOrder(traits, order).map((trait) => traitEntry(name, trait, null));
      const ownerRows = editorOwners(world).flatMap(({ owner, entity }) =>
        inAuthoredOrder(owner.traits, traitOrderIndex(owner.traits, owner.groups)).flatMap((trait) => {
          const link = owner.linkOf.get(trait.id);
          return link ? linkEntries(name, trait, link, entity) : [traitEntry(name, trait, entity)];
        }));
      // The cast's first, then those of entities present only while played, then the global traits.
      const personaRow = (row: PinSourceEntry<'trait'>) => isSolo(world, pinContext(world, row.source));
      return [...ownerRows.filter((row) => !personaRow(row)), ...ownerRows.filter(personaRow), ...worldRows];
    },
    key: (s) => `trait:${s.id}${s.link ? `:link:${s.link.ownerId}:${s.link.linkId}` : ''}`,
    same: (a, b) => a.id === b.id && a.link?.ownerId === b.link?.ownerId && a.link?.linkId === b.link?.linkId,
    // Every trait's pins reach every text, so any two meet, but for exclusive siblings and two owners each in
    // play only while played.
    neverTogether: (world, a, b) => exclusiveOf(world, a.id).has(b.id) || neverBothPresent(world, pinContext(world, a), pinContext(world, b)),
    ownerId: (s) => s.id,
    write: (world, source, change) => {
      if (source.link) return writeLinkPin(world, source.id, source.link, change);
      const traits = mapOne(world.traits, (t) => t.id === source.id, (t) => rewritten(t, 'placeholderPins', change));
      if (traits) return { ...world, traits };
      const entities = mapOne(world.entities, (e) => !!e.traits?.some((t) => t.id === source.id), (e) => {
        const owned = mapOne(e.traits, (t) => t.id === source.id, (t) => rewritten(t, 'placeholderPins', change));
        return owned ? { ...e, traits: owned } : null;
      });
      return entities ? { ...world, entities } : world;
    },
    // An owned trait goes back through its entity, so either writer takes a trait pin; a link's list through
    // its owner.
    commit: ({ updateTrait, updateEntity }) => (updateTrait || updateEntity) && ((next, source) => {
      if (source.link) {
        const owner = next.entities?.find((e) => e.id === source.link!.ownerId);
        if (owner) updateEntity?.(owner);
        return;
      }
      const trait = next.traits?.find((t) => t.id === source.id);
      if (trait) return updateTrait?.(trait);
      const entity = next.entities?.find((e) => e.traits?.some((t) => t.id === source.id));
      if (entity) updateEntity?.(entity);
    }),
  },
  option: {
    get label() { return i18n.t(($) => $.game.placeholderPins.kinds.option.label); },
    get empty() { return i18n.t(($) => $.game.placeholderPins.kinds.option.empty); },
    sources(world) {
      const name = labeler(world);
      return (world.options ?? []).flatMap((option): PinSourceEntry<'option'>[] => {
        const entry = (valueId: string, valueName: string, pins: PinList | undefined): PinSourceEntry<'option'> => {
          const label = i18n.t(($) => $.game.placeholderPins.optionValue, { option: name.text(option.name), value: name.text(valueName) });
          return { source: { kind: 'option', optionId: option.id, valueId }, name: option.name, label: i18n.t(($) => $.game.placeholderPins.optionRow, { name: label }), option: label, pins };
        };
        if (option.type === 'choice') return option.values.map((v) => entry(v.id, v.name, v.placeholderPins));
        if (option.type === 'boolean') {
          return [entry(BOOLEAN_ON, i18n.t(($) => $.game.placeholderPins.on), option.onPins), entry(BOOLEAN_OFF, i18n.t(($) => $.game.placeholderPins.off), option.offPins)];
        }
        return [];
      });
    },
    key: (s) => `option:${s.optionId}:${s.valueId}`,
    same: (a, b) => a.optionId === b.optionId && a.valueId === b.valueId,
    // An Option holds one value at a time.
    neverTogether: (_world, a, b) => a.optionId === b.optionId,
    ownerId: (s) => s.optionId,
    write: (world, source, change) => {
      const options = mapOne(world.options, (o) => o.id === source.optionId, (o) => {
        if (o.type === 'choice') {
          const values = mapOne(o.values, (v) => v.id === source.valueId, (v) => rewritten(v, 'placeholderPins', change));
          return values ? { ...o, values } : null;
        }
        if (o.type !== 'boolean') return null;
        const field = source.valueId === BOOLEAN_ON ? 'onPins' : 'offPins';
        const pins = change(o[field] ?? []);
        return pins ? { ...o, [field]: [...pins] } : null;
      });
      return options ? { ...world, options } : world;
    },
    commit: ({ updateOption }) => updateOption && ((next, source) => {
      const option = next.options?.find((o) => o.id === source.optionId);
      if (option) updateOption(option);
    }),
  },
  value: {
    label: 'Placeholder Value',
    empty: 'No other placeholder values to pin from.',
    sources(world) {
      const name = labeler(world);
      return world.placeholders.flatMap((ph) => (ph.values ?? []).map((value) => {
        const label = name.value(ph, value);
        return {
          source: { kind: 'value' as const, placeholderId: ph.id, valueId: value.id },
          name: ph.name,
          label,
          option: label,
          pins: value.pins,
        };
      }));
    },
    key: (s) => `value:${s.placeholderId}:${s.valueId}`,
    same: (a, b) => a.placeholderId === b.placeholderId && a.valueId === b.valueId,
    // A Wildcard reads as one of its values; an Object holds them all, so those two can both be in force.
    neverTogether: (world, a, b) => {
      if (a.placeholderId !== b.placeholderId) return false;
      const ph = worldFacts(world).placeholders.get(a.placeholderId);
      return !!ph && placeholderIsChoice(ph);
    },
    ownerId: (s) => s.placeholderId,
    write: (world, source, change) => {
      const placeholders = mapOne(world.placeholders, (p) => p.id === source.placeholderId, (p) => {
        const values = mapOne(p.values, (v) => v.id === source.valueId, (v) => rewritten(v, 'pins', change));
        return values ? { ...p, values } : null;
      });
      return placeholders ? { ...world, placeholders } : world;
    },
    commit: ({ updatePlaceholder }) => updatePlaceholder && ((next, source) => {
      const ph = next.placeholders.find((p) => p.id === source.placeholderId);
      if (ph) updatePlaceholder(ph);
    }),
  },
};

/** Kinds strongest first — the order {@link PIN_SOURCE_KINDS} declares them in. */
const KINDS_BY_RANK = Object.keys(PIN_SOURCE_KINDS) as PinSourceKind[];

/** Lower is stronger: a descriptor, then a location, then a trait, then a World Option, then a value pin. */
const KIND_RANK = Object.fromEntries(KINDS_BY_RANK.map((kind, i) => [kind, i])) as Record<PinSourceKind, number>;

/** The row for a ref's kind. The kind is a union at every call site, so the widening the switches used to
 *  spell out happens here, once; each spec's own methods are written against its own ref shape. */
const specOf = (source: PinSourceRef): PinSourceSpec<PinSourceKind> =>
  PIN_SOURCE_KINDS[source.kind] as PinSourceSpec<PinSourceKind>;

const specFor = (kind: PinSourceKind): PinSourceSpec<PinSourceKind> =>
  PIN_SOURCE_KINDS[kind] as PinSourceSpec<PinSourceKind>;

/** The kinds a pin can be written on, strongest first — what the Add picker lists. */
export const PIN_KINDS: ReadonlyArray<{ kind: PinSourceKind; label: string; empty: string }> =
  // Getters: a chunk can evaluate this before the catalog starts, and the UI Language can change later.
  KINDS_BY_RANK.map((kind) => ({ kind, get label() { return specFor(kind).label; }, get empty() { return specFor(kind).empty; } }));

// ---- Pins on blueprints ----

/** The world's blueprint ids and its placeholders by id. Cached per world object, since every picker row
 *  reads them. */
function blueprintIndex(world: PinEditorWorld): {
  blueprints: ReadonlySet<string>; blueprintStats: ReadonlySet<string>; byId: ReadonlyMap<string, Placeholder>;
} {
  const hit = blueprintCache.get(world);
  if (hit) return hit;
  const index = {
    blueprints: blueprintIds({ placeholders: [...world.placeholders], placeholderGroups: [...(world.placeholderGroups ?? [])] }),
    blueprintStats: statBlueprintIds({ stats: world.stats ?? [], statGroups: world.statGroups ?? [] }),
    byId: indexPlaceholders(world.placeholders),
  };
  blueprintCache.set(world, index);
  return index;
}
const blueprintCache = new WeakMap<PinEditorWorld, ReturnType<typeof blueprintIndex>>();

/**
 * Which placeholders a pin on `source` may name. Never a copy: a trait or band pins the blueprint, and each
 * owner reads its own copy. A blueprint only from a blueprint-side source: a world trait (a link's pins list
 * names its original), a Blueprint stat's band, or a value under a blueprint or a copy. A Blueprint stat's band
 * names only blueprints, and an entity's band only world placeholders and its own. Without a world no
 * blueprint is known, so only copies are left out.
 */
export function pinTargetFilter(world: PinEditorWorld | null, source: PinSourceRef): (target: Placeholder) => boolean {
  if (!world) return (target) => !isCopy(target);
  const { blueprints, blueprintStats } = blueprintIndex(world);
  if (source.kind === 'descriptor' && blueprintStats.has(source.statId)) return (target) => blueprints.has(target.id);
  const { side, root } = sourceSide(world, source);
  const owners = world.placeholderOwners;
  const ownerOk = source.kind === 'descriptor' && source.ownerId
    ? (target: Placeholder) => { const home = owners?.get(target.id); return !home || home.id === source.ownerId; }
    : () => true;
  // A copy's value on its own blueprint would land on that copy: a value pinning its own placeholder.
  return (target) => !isCopy(target) && target.id !== root?.blueprintId && (side || !blueprints.has(target.id)) && ownerOk(target);
}

/** Whether `source` is blueprint-side, and the top-level placeholder a value source belongs to. */
function sourceSide(world: PinEditorWorld, source: PinSourceRef): { side: boolean; root?: Placeholder } {
  const { blueprints, byId } = blueprintIndex(world);
  const owner = source.kind === 'value' ? byId.get(source.placeholderId) : undefined;
  const root = owner && rootPlaceholder(owner, byId);
  const side = source.kind === 'trait'
    ? !!world.traits?.some((t) => t.id === source.id)
    : source.kind === 'descriptor'
      ? blueprintIndex(world).blueprintStats.has(source.statId)
      : !!root && (blueprints.has(root.id) || isCopy(root));
  return { side, root };
}

/** Whether a pin on `source` may name a blueprint: a world trait, a Blueprint stat's band, or a value under a
 *  blueprint or a copy. */
export const isBlueprintSideSource = (world: PinEditorWorld, source: PinSourceRef): boolean => sourceSide(world, source).side;

/** The kinds that can pin `placeholderId`: every kind, or for a blueprint those with a blueprint side; bands
 *  only where the world has a Blueprint stat. */
export function pinKindsFor(world: PinEditorWorld, placeholderId: string): typeof PIN_KINDS {
  const { blueprints, blueprintStats } = blueprintIndex(world);
  if (!blueprints.has(placeholderId)) return PIN_KINDS;
  return PIN_KINDS.filter((k) => k.kind === 'trait' || k.kind === 'value' || (k.kind === 'descriptor' && blueprintStats.size > 0));
}

export function sameSource(a: PinSourceRef, b: PinSourceRef): boolean {
  return a.kind === b.kind && specOf(a).same(a, b);
}

/** A source ref as one string — a Select value, a React key. Distinct for distinct refs, band ids of
 *  either type included. */
export function pinSourceKey(source: PinSourceRef): string {
  return specOf(source).key(source);
}

/** The record a pin sits on: the trait, the location, the stat, the placeholder. What a finding opens and
 *  what a write hands back. */
export function pinSourceOwnerId(source: PinSourceRef): string {
  return specOf(source).ownerId(source);
}

/**
 * Every pin any source aims at `placeholderId`, strongest kind first and in authored order within a kind.
 * The rows are read-only views; the pin itself still lives on its source.
 */
export function pinsTargeting(world: PinEditorWorld, placeholderId: string): PinRow[] {
  return [...(pinIndex(world).byTarget.get(placeholderId) ?? [])];
}

/** A Pin a Link still stores while the trait or stat it overrides is gone. */
export interface StrandedPin {
  entity: Entity;
  link: TraitLink | StatLink;
  pin: PlaceholderPin;
}

/** The Pins on Links that no row in `listed` holds: the stored work returns with the original. */
export function strandedLinkPins(world: PinEditorWorld, listed: ReadonlySet<PlaceholderPin>): StrandedPin[] {
  return (world.entities ?? []).flatMap((entity) => [
    ...(entity.traitLinks ?? []).map((link) => ({
      link, pins: Object.values(link.overrides ?? {}).flatMap((o) => o.placeholderPins?.value ?? []),
    })),
    ...(entity.statLinks ?? []).map((link) => ({
      link, pins: Object.values(link.overrides ?? {}).flatMap((o) => o.descriptors?.value ?? []).flatMap((band) => band.placeholderPins ?? []),
    })),
  ].flatMap(({ link, pins }) => pins.filter((pin) => !listed.has(pin)).map((pin) => ({ entity, link, pin }))));
}

/** Every pin every source carries, strongest kind first and in authored order within a kind — what a pass
 *  over the whole world reads, empty and broken rows included. */
export function allPinRows(world: PinEditorWorld): PinRow[] {
  return KINDS_BY_RANK.flatMap((kind) => specFor(kind).sources(world).flatMap(entryRows));
}

const entryRows = (entry: PinSourceEntry<PinSourceKind>): PinRow[] =>
  (entry.pins ?? []).map((pin): PinRow => ({ source: entry.source, pin, name: entry.name, label: entry.label }));

/** Every pin row by its target, in {@link allPinRows} order, and each source's place in its kind's list. */
interface PinIndex {
  byTarget: ReadonlyMap<string, readonly PinRow[]>;
  /** `pinSourceKey` → index in its kind's list. Later lays last, so later wins. */
  order: ReadonlyMap<string, number>;
}

function pinIndex(world: PinEditorWorld): PinIndex {
  const hit = indexCache.get(world);
  if (hit) return hit;
  const byTarget = new Map<string, PinRow[]>();
  const order = new Map<string, number>();
  for (const kind of KINDS_BY_RANK) {
    specFor(kind).sources(world).forEach((entry, i) => {
      order.set(pinSourceKey(entry.source), i);
      for (const row of entryRows(entry)) {
        const rows = byTarget.get(row.pin.placeholderId);
        if (rows) rows.push(row);
        else byTarget.set(row.pin.placeholderId, [row]);
      }
    });
  }
  const index = { byTarget, order };
  indexCache.set(world, index);
  return index;
}
const indexCache = new WeakMap<PinEditorWorld, PinIndex>();

/** Each placeholder's display name, read once per placeholder list: every value row of a placeholder shares
 *  one entry, and a world object that only moved a trait keeps the list. */
interface NameBook {
  owners: PinEditorWorld['placeholderOwners'];
  letters: PinEditorWorld['placementLetters'];
  names: Map<string, string>;
}
const nameBooks = new WeakMap<readonly Placeholder[], NameBook>();

function nameBook({ placeholders, placeholderOwners: owners, placementLetters: letters }: PinEditorWorld): NameBook {
  const hit = nameBooks.get(placeholders);
  if (hit && hit.owners === owners && hit.letters === letters) return hit;
  const book = { owners, letters, names: new Map<string, string>() };
  nameBooks.set(placeholders, book);
  return book;
}

/** The spellings every pin surface shares: chips labeled, a band as `Hunger ≤ 20`, a value as
 *  `Region = Northern`. */
function labeler(world: PinEditorWorld) {
  const { placeholders, placeholderOwners: owners, placementLetters: letters } = world;
  const { names } = nameBook(world);
  const text = (s: string) => labelPlaceholders(s, placeholders, { letters, owners });
  const nameOf = (id: string) => {
    let name = names.get(id);
    if (name === undefined) names.set(id, (name = placeholderDisplayName(id, placeholders, { letters, owners })));
    return name;
  };
  return {
    text,
    band: (stat: Stat, band: StatDescriptor) =>
      `${text(stat.name)} ≤ ${band.threshold}${thresholdUnitOf(stat) === 'percent' ? '%' : ''}`,
    value: (ph: Placeholder, value: PlaceholderValue) => `${nameOf(ph.id)} = ${placeholderValueLine(text(value.text))}`,
  };
}

/** What a pin editor says under a row: the other pins that can be in force beside this source, and the one
 *  the precedence rules pick. */
export interface PinConflict {
  /** Strongest kind first. */
  rivals: readonly PinRow[];
  /** The rival that wins, or null when the source being edited does. */
  winner: PinRow | null;
  /** How it was decided: by kind (a band outranks a location, a location a trait, a trait a value pin), or
   *  by order within one kind (the lowest in its list wins). */
  rule: 'kind' | 'order';
}

/**
 * The competition for `placeholderId` as seen from `source`. Pins that can never be in force together are
 * no competition and are left out: two locations, two bands of one stat, two values of one Wildcard,
 * exclusive trait siblings. Null when nothing else can claim the placeholder.
 */
export function pinConflict(world: PinEditorWorld, placeholderId: string, source: PinSourceRef): PinConflict | null {
  const competition = pinCompetition(world, placeholderId);
  const key = pinSourceKey(source);
  let conflict = competition.conflicts.get(key);
  if (conflict === undefined) {
    conflict = conflictFrom(world, competition, source);
    competition.conflicts.set(key, conflict);
  }
  return conflict;
}

/** Every pin on one placeholder with its strength, once per world object; each source's conflict is kept. */
interface PinCompetition {
  rows: readonly PinRow[];
  strength: readonly PinStrength[];
  conflicts: Map<string, PinConflict | null>;
}

/** A pin's kind rank (lower is stronger) and its place in its kind's list (later is stronger). */
interface PinStrength {
  rank: number;
  place: number;
}

function pinCompetition(world: PinEditorWorld, placeholderId: string): PinCompetition {
  let byTarget = competitionCache.get(world);
  if (!byTarget) competitionCache.set(world, (byTarget = new Map()));
  let competition = byTarget.get(placeholderId);
  if (!competition) {
    const { byTarget: rowsByTarget, order } = pinIndex(world);
    const rows = rowsByTarget.get(placeholderId) ?? [];
    competition = { rows, strength: rows.map((r) => strengthOf(order, r.source)), conflicts: new Map() };
    byTarget.set(placeholderId, competition);
  }
  return competition;
}
const competitionCache = new WeakMap<PinEditorWorld, Map<string, PinCompetition>>();

const strengthOf = (order: PinIndex['order'], source: PinSourceRef): PinStrength =>
  ({ rank: KIND_RANK[source.kind], place: order.get(pinSourceKey(source)) ?? -1 });

/** A stronger kind wins; within a kind, the later in its list lays its pin last and so wins — the same
 *  order `collectPins` walks. */
const beats = (a: PinStrength, b: PinStrength): boolean => (a.rank !== b.rank ? a.rank < b.rank : a.place > b.place);

function conflictFrom(world: PinEditorWorld, { rows, strength }: PinCompetition, source: PinSourceRef): PinConflict | null {
  const spec = specOf(source);
  let selfAt = -1;
  const rivalsAt: number[] = [];
  rows.forEach((r, i) => {
    if (sameSource(r.source, source)) {
      if (selfAt < 0) selfAt = i;
    } else if (!(r.source.kind === source.kind && spec.neverTogether(world, source, r.source))) rivalsAt.push(i);
  });
  if (!rivalsAt.length) return null;

  let strongest = rivalsAt[0];
  for (const i of rivalsAt) if (beats(strength[i], strength[strongest])) strongest = i;
  const own = selfAt >= 0 ? strength[selfAt] : strengthOf(pinIndex(world).order, source);
  const winner = beats(strength[strongest], own) ? rows[strongest] : null;
  // The rule is read from the source's side: what decided between the winner and the source, or, when the
  // source wins, between it and the strongest rival.
  const loser = winner ? source : rows[strongest].source;
  // eslint-disable-next-line i18next/no-literal-string -- rule ids
  const rule = (winner?.source ?? source).kind === loser.kind ? 'order' : 'kind';
  return { rivals: rivalsAt.map((i) => rows[i]), winner, rule };
}

/** The entity a pin source belongs to: an owned trait's entity, a band's owner; null for a global source. */
export function pinEntity(world: PinEditorWorld, source: PinSourceRef): string | null {
  if (source.kind === 'trait') return pinContext(world, source);
  return source.kind === 'descriptor' ? source.ownerId ?? null : null;
}

/** Two or more entities' pins of one kind that can hold one placeholder at once at different values. */
export interface EntityPinTie {
  rows: readonly PinRow[];
  /** The row the order inside its kind picks when no tied Persona is played. */
  winner: PinRow;
  /** The tied Personas, besides the winner's, that win instead while the player plays them. */
  unlessPlayed: readonly Entity[];
}

/** The ties between entities on `placeholderId`, one per kind. A row ties when another entity's row of its
 *  kind can apply beside it and pins other text. */
export function entityPinTies(world: PinEditorWorld, placeholderId: string): EntityPinTie[] {
  const { byTarget, order } = pinIndex(world);
  const byId = worldFacts(world).placeholders;
  const rows = byTarget.get(placeholderId) ?? [];
  // eslint-disable-next-line i18next/no-literal-string -- pin source kind ids
  return (['descriptor', 'trait'] as const).flatMap((kind) => {
    const spec = specFor(kind);
    const chars = rows.filter((r) => r.source.kind === kind && pinEntity(world, r.source) !== null);
    const tied = chars.filter((r) => chars.some((o) => pinEntity(world, o.source) !== pinEntity(world, r.source)
      && pinText(o.pin, byId) !== pinText(r.pin, byId) && !spec.neverTogether(world, r.source, o.source)));
    if (tied.length < 2) return [];
    const winner = tied.reduce((best, r) => (beats(strengthOf(order, r.source), strengthOf(order, best.source)) ? r : best));
    const winnerId = pinEntity(world, winner.source);
    const ids = new Set(tied.map((r) => pinEntity(world, r.source)).filter((id) => id !== winnerId));
    const unlessPlayed = (world.entities ?? []).filter((e) => ids.has(e.id) && e.persona && !inPlayOnlyWhenPlayed(e));
    return [{ rows: tied, winner, unlessPlayed }];
  });
}

// ---- Writing a pin back to its source ----

/** Two pins are the same row when they aim one placeholder at one value, id and all. */
export function samePin(a: PlaceholderPin, b: PlaceholderPin): boolean {
  return a.placeholderId === b.placeholderId && a.value === b.value && a.valueId === b.valueId;
}

/** Where `pin` sits in `pins`: the object itself when the list holds it — a `PinRow` hands back the stored
 *  pin, so two fresh empty pins on one source stay two rows — else the first reading the same. */
function indexOfPin(pins: PinList, pin: PlaceholderPin): number {
  const byRef = pins.indexOf(pin);
  return byRef >= 0 ? byRef : pins.findIndex((p) => samePin(p, pin));
}

/** `record` with its pin list under `field` rewritten; an emptied list is dropped, so a source that pins
 *  nothing stores nothing. Null when the change declined. */
function rewritten<T extends { [P in K]?: PlaceholderPin[] }, K extends 'placeholderPins' | 'pins'>(
  record: T, field: K, change: PinListChange,
): T | null {
  const next = change(record[field] ?? []);
  if (!next) return null;
  const { [field]: _drop, ...rest } = record;
  return { ...rest, ...(next.length ? { [field]: [...next] } : {}) } as T;
}

/** `list` with the one item `match` picks replaced by `change`'s result; null when nothing matched or the
 *  change declined, so the caller can hand back the record it was given. */
function mapOne<T>(list: readonly T[] | undefined, match: (item: T) => boolean, change: (item: T) => T | null): T[] | null {
  const i = list?.findIndex(match) ?? -1;
  if (!list || i < 0) return null;
  const next = change(list[i]);
  return next ? list.map((item, j) => (j === i ? next : item)) : null;
}

/** The world with `pin` appended to `source`'s list. */
export function addPinAt<W extends PinEditorWorld>(world: W, source: PinSourceRef, pin: PlaceholderPin): W {
  return specOf(source).write(world, source, (pins) => [...pins, pin]);
}

/** The world with the row on `source` that reads as `pin` replaced by `next`. A source may carry several
 *  pins on one placeholder, so the pin itself picks the row. */
export function updatePinAt<W extends PinEditorWorld>(world: W, source: PinSourceRef, pin: PlaceholderPin, next: PlaceholderPin): W {
  return specOf(source).write(world, source, (pins) => {
    const i = indexOfPin(pins, pin);
    return i < 0 ? null : pins.map((p, j) => (j === i ? next : p));
  });
}

/** Where each kind of rewritten source goes back to. A writer left out declines that kind. */
export interface PinWriters {
  updateTrait?: (trait: Trait) => void;
  /** Takes an entity whose owned trait's pins, or whose link's pins list, changed. */
  updateEntity?: (entity: Entity) => void;
  updateLocation?: (location: GameLocation) => void;
  updateStat?: (stat: Stat) => void;
  updatePlaceholder?: (placeholder: Placeholder) => void;
  updateOption?: (option: WorldOption) => void;
}

/** Whether `writers` can hand a source of this kind back at all. */
export function canCommitPinSource(source: PinSourceRef, writers: PinWriters): boolean {
  return !!specOf(source).commit(writers);
}

/** Hands the record `next` holds for `source` — the trait, location, stat or placeholder — to its writer. */
export function commitPinSource(next: PinEditorWorld, source: PinSourceRef, writers: PinWriters): void {
  specOf(source).commit(writers)?.(next, source);
}

/** The world with the row on `source` that reads as `pin` removed. */
export function removePinAt<W extends PinEditorWorld>(world: W, source: PinSourceRef, pin: PlaceholderPin): W {
  return specOf(source).write(world, source, (pins) => {
    const i = indexOfPin(pins, pin);
    return i < 0 ? null : pins.filter((_, j) => j !== i);
  });
}

/** One source a pin can be written on, as the add and re-aim pickers list it. */
export interface PinSourceOption {
  source: PinSourceRef;
  label: string;
}

/**
 * Every source of `kind` a pin on `placeholderId` may live on, in the order its list is authored: a trait or
 * location by name, a band as `Hunger ≤ 20: Starving`, a value as `Region = Northern`. The placeholder's own
 * values are left out — a value cannot pin its own placeholder — and so are link rows, whose list is edited
 * on the link, and every source {@link pinTargetFilter} keeps from the placeholder.
 */
export function pinSourcesOfKind(world: PinEditorWorld, kind: PinSourceKind, placeholderId: string): PinSourceOption[] {
  const target = world.placeholders.find((p) => p.id === placeholderId);
  return specFor(kind).sources(world)
    .filter((entry) => !(entry.source.kind === 'value' && entry.source.placeholderId === placeholderId))
    .filter((entry) => !(entry.source.kind === 'trait' && entry.source.link))
    .filter((entry) => !(entry.source.kind === 'descriptor' && entry.source.linkId))
    .filter((entry) => !target || pinTargetFilter(world, entry.source)(target))
    .map((entry) => ({ source: entry.source, label: entry.option }));
}
