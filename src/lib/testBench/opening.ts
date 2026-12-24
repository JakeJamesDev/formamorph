/**
 * The Opening instrument's data: what a fresh game as the lens PC actually looks like — every stat settled
 * at its real turn-one value, the traits and pins that apply, the wildcard rolls with their true odds, and the
 * first prompt exactly as the model receives it.
 *
 * Everything is computed by the game's own machinery: stats settle through `traitRuntime` (the same seeding,
 * clamping and bound derivation a new game runs), chips resolve through `resolvePlaceholders` with the
 * active traits' pins, and the first prompt is `buildNarrationPrompt` over the authored scene's chip values — the
 * assembly a real opening turn performs. A second implementation of any of these could disagree with play,
 * which would make the instrument a liar.
 *
 * Prompts and generation settings are global settings the editor cannot read, so the shipped defaults
 * replace them — the AI Context instrument's precedent.
 *
 * Pure and world-shaped: no React, no storage, no world mutation.
 */
import { defaultNarrationUserPrompt, defaultSystemPrompt } from '@/components/game/GamePrompts';
import { copyLookup, readerFor, type CopyLookup } from '@/lib/blueprints';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { activeOwnedTraitIds, ownerPins, ownerPriming } from '@/lib/ownedTraitsInPlay';
import { seedEntityStats } from '@/lib/entityStatSeed';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { playStatWorld, globalStatsOf } from '@/lib/statLinks';
import { DEFAULT_MAX_TOKENS } from '@/contexts/settingsDefaults';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { estimateTokens } from '@/lib/memoryUtils';
import { newGamePool, readsDrawnOpening, rowPasses, startsByRead, switchedOff } from '@/lib/newGameOpening';
import { drawnOpeningKey } from '@/lib/drawnOpening';
import { gatePick } from '@/lib/inPlayGates';
import { samplePlacement, startsInGame } from '@/lib/entityPlaces';
import { i18n } from '@/i18n/instance';
import { startingLocationIds } from '@/lib/locationGraph';
import { inTreeOrder, startCandidates } from '@/lib/startingLocation';
import { requiresLine, ruleText } from '@/lib/traitGateLine';
import type { ClosedStart } from '@/lib/setupGates';
import { placesAtStart, rollable } from '@/lib/positionEngine';
import { openingFold, openingPersonaOf, type OpeningPicks } from '@/lib/openingState';
import type { SandboxState } from '@/lib/statCodeTurn';
import {
  collectPlaceholderPlacements, decodePlaceholderToken, describePlaceholders, lonePlaceholderToken,
  placeholderChances, primeRolls, resolveEntityText, resolvePlaceholders,
  type PlaceholderPick,
} from '@/lib/placeholders';
import { DEFAULT_OPENING, openingOwner, poolChances, poolKey, startMinute } from '@/lib/openings';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { activeDescriptor } from '@/lib/statContext';
import { allPinTexts, valuePinRollChips } from '@/lib/placeholderPins';
import { enabledStats, type StatGatesOff } from '@/lib/traitEffects';
import { activeTraits, seedNewGameStats } from '@/lib/traitRuntime';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import type {
  Entity, GameLocation, Opening, PersonaRef, PlaceholderRolls, PlayerStat, Stat, StatDescriptor, ThresholdUnit, Trait, WorldOptionValues,
} from '@/types';
import { offeredStartLocations, personaStartLocation, startingPersona } from '@/lib/personaPick';
import { lensActiveTraits, lensPersonaRef, lensPicksState, lensPinBlueprints, lensSetup, lensStartingStats, resolveLensText, type BenchLens } from './lens';
import { ownerWorldOf, chipBearingTexts, type RuleWorld } from './rules';
import { scannedEntries } from './triggers';

/** The instrument reads the whole authored world — the first prompt pulls from every slice. */
export type OpeningWorld = RuleWorld;

/** One stat as a fresh game holds it at the top of turn one. */
export interface OpeningStat {
  id: string;
  name: string;
  type: Stat['type'];
  /** The effective bounds after the active traits — the range the slider scrubs. */
  min: number;
  max: number;
  /** The effective regen after the active traits, per in-world hour. */
  regen: number;
  /** The settled starting value: seeded, trait deltas applied, clamped — the real turn-one number. */
  value: number;
  /** What the active traits moved the start by, clamp included; 0 when they left it alone. */
  traitShift: number;
  /** The band the starting value is in — what the AI is told. Null when no band covers it. */
  descriptor: string | null;
  /** The authored bands; the slider re-bands against them via `activeDescriptor`. */
  descriptors: StatDescriptor[];
  /** Which unit those thresholds are in — carried so the slider bands exactly as play does. */
  thresholdUnit?: ThresholdUnit;
  /** Bands exist but none covers the starting value — the AI is told no status (the contradiction class). */
  uncovered: boolean;
}

/** One authored entity's stats as a fresh game holds them at the top of turn one. */
export interface OpeningEntityStats {
  id: string;
  name: string;
  /** The live stats, settled under the entity's own active traits. */
  stats: OpeningStat[];
  /** The entity's stats its own traits leave switched off, named as the stat list names them. */
  disabledStats: string[];
}

/** One active trait at game start, with what it imposes. */
export interface OpeningTrait {
  id: string;
  name: string;
  pins: { placeholder: string; value: string }[];
}

/** One option in a wildcard's pool, as the row prints it. A value that is exactly one chip of another
 *  placeholder is not drawn until the roll draws it, so it reads as that placeholder's name — marked, so
 *  the row can draw it in that placeholder's color — rather than as text invented for a branch that did
 *  not fire. */
export interface OpeningPoolOption {
  value: string;
  /** Chance of being drawn, as a percentage. */
  chance: number;
  /** The placeholder this option references, when it is one. */
  reference?: string;
}

/** One wildcard a fresh game rolls: its draws, each value's true odds, and the repeat risk. */
export interface OpeningRollGroup {
  placeholderId: string;
  name: string;
  /** Each value's chance of being drawn, in value order. */
  chances: OpeningPoolOption[];
  /** An active trait's pin masking every chip of this placeholder — then the rolls below never show. */
  pinnedValue?: string;
  /** The one shared roll World-mode chips read. */
  worldValue?: string;
  /** The per-placement rolls of Unique-mode chips, in placement order. */
  uniqueValues: string[];
  /** Chance at least two of the unique placements draw the same value — independent draws repeat. */
  collisionChance?: number;
}

/** One row of the opening pool at the chosen start, resolved as the player would meet it. */
export interface OpeningPoolRow {
  /** The Openings module's key for the row: owner plus opening id. */
  key: string;
  /** The entity that owns the row, or null for the world's and a location's own. */
  ownerName: string | null;
  /** The location that owns the row, on a location's rows only. */
  locationName: string | null;
  /** A Self row: the played entity's own opening. */
  self: boolean;
  /** Whether the row opens as a Player Action or as Narration. */
  kind: Opening['kind'];
  /** The row's text with chips and the user macro resolved. */
  text: string;
  /** Chance of being drawn from this pool, as a percentage. */
  chance: number;
}

/** One row of the start list. */
export interface OpeningStartRow {
  id: string;
  name: string;
  /** Why no new game can start here; null on a usable row. */
  closed: string | null;
}

/** Everything the Opening instrument shows for one lens. */
export interface OpeningData {
  location: GameLocation | null;
  locationName: string;
  /** How many of the listed places a new game can start at. */
  startCount: number;
  /** Every place listed as a start, closed ones included. */
  starts: OpeningStartRow[];
  /** The played entity's name. Null when nothing plays. */
  personaName: string | null;
  /** The rows a fresh game at `location` draws from, in pool order. */
  pool: OpeningPoolRow[];
  /** A game can place some Opening's owner where the bench does not, so its chances can differ. */
  chancesCanDiffer: boolean;
  /** The pool row shown, or null when the pool is empty and play opens on the default. */
  selectedKey: string | null;
  /** The opening shown, resolved. */
  opening: Pick<Opening, 'kind' | 'text'>;
  stats: OpeningStat[];
  /** Stats the world holds but this opening switches off, named as the stat list names them. */
  disabledStats: string[];
  /** Each entity that owns stats, in authored order. */
  entityStats: OpeningEntityStats[];
  traits: OpeningTrait[];
  rolls: OpeningRollGroup[];
  /** The narration system prompt of turn one, as the shipped default prompts and settings assemble it.
   *  Empty for an Opening Narration, which sends no narration request. */
  system: string;
  /** The opening user turn — the cue, framed as play frames it. Empty for an Opening Narration. */
  user: string;
  totalTokens: number;
}

/** What the instrument reads while it has nothing to assemble — a Bench closed, or closed on another tab. */
export const EMPTY_OPENING: OpeningData = {
  location: null, locationName: '', startCount: 0, starts: [], personaName: null, pool: [], chancesCanDiffer: false, selectedKey: null,
  opening: { kind: DEFAULT_OPENING.kind, text: '' },
  stats: [], disabledStats: [], entityStats: [], traits: [], rolls: [], system: '', user: '', totalTokens: 0,
};

/** What a fresh game under the lens has at turn one: the traits that apply, the stats they settle, and
 *  the starting location — the three sources the opening pins come from. */
interface OpeningStart {
  active: Trait[];
  /** Each owner's picks in force, the played entity's among them. */
  owned: Record<string, string[]>;
  /** The turn-one state the opening fold builds under the persona. */
  state: SandboxState;
  /** Each holder's stats whose Enabled gate fails at turn one. */
  statsOff: StatGatesOff;
  settled: PlayerStat[];
  /** The listed starts, and the gate that closes each one no new game can use. */
  starts: { location: GameLocation; closed: ClosedStart | null }[];
  /** The author's chosen usable start, else the persona's own, else the first usable one. */
  location: GameLocation | null;
  /** The world persona played. Null under None. */
  personaId: string | null;
  /** The lens's World Option values. Absent ⇒ each Option's default. */
  optionValues?: WorldOptionValues;
}

/**
 * The starts the Bench lists under the lens, in world order: what Enter World offers, or every location when it offers
 * none. With none of them open, it follows `startingLocationIn`.
 */
function listedStarts(world: OpeningWorld, lens: BenchLens, persona: PersonaRef): OpeningStart['starts'] {
  const locations = world.locations ?? [];
  const offered = offeredStartLocations(persona, { worldEntities: world.entities ?? [], locations });
  const listed = new Set((offered.length > 0 ? offered : locations).map((l) => l.id));
  const { setup, picks } = lensSetup(world, lens);
  const open = setup.openStartIds(picks);
  let usable = new Set([...listed].filter((id) => open.has(id)));
  if (usable.size === 0) {
    // With a location flagged the first open one stands for the draw; with none, the game draws from every open one.
    const openOnes = inTreeOrder(locations).filter((l) => open.has(l.id));
    const drawn = locations.some((l) => l.isStarting) ? openOnes.slice(0, 1) : openOnes;
    usable = new Set((drawn.length > 0 ? drawn : startCandidates(locations)).map((l) => l.id));
  }
  return locations
    .filter((l) => listed.has(l.id) || usable.has(l.id))
    .map((location) => ({ location, closed: usable.has(location.id) ? null : setup.closedStart(location.id, picks) }));
}

function openingStart(
  world: OpeningWorld, lens: BenchLens, startLocationId?: string | null, authored: OpeningWorld = world,
): OpeningStart {
  const active = lensActiveTraits(world, lens);
  const persona = lensPersonaRef(lens.persona?.id ?? null);
  const starts = listedStarts(authored, lens, persona);
  const usable = starts.filter((s) => !s.closed).map((s) => s.location);
  const startPersona = startingPersona(persona, authored.entities ?? []);
  const own = startPersona ? personaStartLocation(startPersona, usable) : null;
  const location = usable.find((l) => l.id === startLocationId) ?? usable.find((l) => l.id === own) ?? usable[0] ?? null;
  const picks = lensOpeningPicks(world, lens);
  const { state, statsOff } = openingFold(world, picks, openingPersonaOf(persona));
  return {
    active, owned: picks.owned, state, statsOff, settled: [...state.stats], starts, location, personaId: lens.persona?.id ?? null,
    ...(lens.state.optionValues && { optionValues: lens.state.optionValues }),
  };
}

/** The picks Enter World starts from under `lens`, with its World Option values. */
export function lensOpeningPicks(world: OpeningWorld, lens: BenchLens): OpeningPicks {
  const { global, owners } = lensSetup(world, lens).picks;
  return {
    traits: [...global], owned: Object.fromEntries(Object.entries(owners).map(([id, ids]) => [id, [...ids]])),
    ...(lens.state.optionValues && { options: lens.state.optionValues }),
  };
}

/** The pins the fresh game opens under, from every source — the active traits (a default trait's pin binds
 *  every playthrough) and the cast's owned defaults, the starting location, the band each settled stat is in,
 *  and the value pins those and `rolls` settle — through the same collector Enter World runs. */
const openingPins = (world: OpeningWorld, start: Omit<OpeningStart, 'starts'>, rolls: PlaceholderRolls): Record<string, string> => {
  return ownerPins({
    world: ownerWorldOf(world),
    persona: lensPersonaRef(start.personaId),
    globalTraits: start.active,
    owned: start.owned,
    sharedPlaceholders: world.placeholders ?? [],
    entityStats: Object.fromEntries((start.state.owners ?? []).map((owner) => [owner.id, owner.stats])),
    blueprints: lensPinBlueprints(world),
    optionStats: { options: world.options, optionValues: start.optionValues },
    statGatesOff: start.statsOff,
  }, {
    location: start.location, stats: globalStatsOf(start.settled, world.statGroups ?? []), placeholders: allPlaceholders(world), rolls,
  }).world;
};

/** Every text any source pins a placeholder to — walked beside the rolls, exactly as Enter World walks them. */
const openingPinTexts = (world: OpeningWorld): Record<string, string[]> =>
  allPinTexts({
    traits: world.traits, entities: world.entities, locations: world.locations, stats: world.stats, placeholders: allPlaceholders(world),
  });

/**
 * Roll every wildcard placement a fresh game would prime, keeping whatever `existing` already holds — the
 * exact pass Enter World runs, over the same field list and the same pins.
 */
export function primeOpeningRolls(
  world: OpeningWorld,
  existing: PlaceholderRolls = {},
  pick?: PlaceholderPick,
): PlaceholderRolls {
  const placeholders = allPlaceholders(world);
  const pinTexts = openingPinTexts(world);
  const rolled = primeRolls(placeholders, [...chipBearingTexts(world), ...valuePinRollChips(placeholders)], existing, pick, pinTexts);
  // Each owner's trait text again through its copies, as Enter World primes it.
  return ownerPriming(ownerWorldOf(world), [], world.placeholders ?? []).copyTexts
    .reduce((rolls, { texts, copies }) => primeRolls(placeholders, texts, rolls, pick, pinTexts, copies), rolled);
}

/**
 * Draw fresh values for every unpinned placeholder, leaving pinned ones' frozen rolls alone — a pin masks
 * its roll for as long as the trait is active, so rerolling underneath it would change nothing visible and
 * silently lose the value the pin is hiding.
 */
export function rerollOpeningRolls(
  world: OpeningWorld,
  lens: BenchLens,
  previous: PlaceholderRolls,
  pick?: PlaceholderPick,
  startLocationId?: string | null,
): PlaceholderRolls {
  // Rolls are what is being redrawn, so a pin that only holds because of a roll is no reason to keep one;
  // value pins count here only where a source above them, or a sole value, fixes the pinner.
  const pins = openingPins(world, openingStart(world, lens, startLocationId), {});
  const placeholders = allPlaceholders(world);
  const texts = [...chipBearingTexts(world), ...valuePinRollChips(placeholders)];
  const pinTexts = openingPinTexts(world);
  // A pin's own chips are placements too, so a pinned one keeps its roll like any other.
  const { unique } = collectPlaceholderPlacements([...texts, ...Object.values(pinTexts).flat()]);
  const placementOwner = new Map(unique.map((u) => [u.placementId, u.id]));
  const keep = (entries: Record<string, string> | undefined, ownerOf: (key: string) => string | undefined) =>
    Object.fromEntries(Object.entries(entries ?? {}).filter(([key]) => {
      const owner = ownerOf(key);
      return owner != null && pins[owner] != null;
    }));
  // A Unique roll under a nested chip is keyed by its placement chain, whose last step is the placeholder's
  // own id; only a chain root is keyed by the bare placement id.
  const uniqueOwner = (key: string) => {
    const tail = key.slice(key.lastIndexOf('/') + 1);
    return tail === key ? placementOwner.get(key) : tail;
  };
  return primeRolls(placeholders, texts, {
    world: keep(previous.world, (id) => id),
    unique: keep(previous.unique, uniqueOwner),
  }, pick, pinTexts);
}

/** Chance that `draws` independent picks over `chances` (fractions summing to 1) repeat a value:
 *  1 − draws!·e₍draws₎(p), the elementary symmetric polynomial giving P(all distinct). */
function collisionChance(chances: number[], draws: number): number {
  const distinct = Array<number>(draws + 1).fill(0);
  distinct[0] = 1;
  for (const p of chances) {
    for (let k = draws; k >= 1; k--) distinct[k] += distinct[k - 1] * p;
  }
  let factorial = 1;
  for (let i = 2; i <= draws; i++) factorial *= i;
  return Math.min(1, Math.max(0, 1 - factorial * distinct[draws]));
}

/** Every stat a fresh game as the lens PC starts with, settled, including any the PC switches off. */
export function settledOpeningStats(world: OpeningWorld, lens: BenchLens): PlayerStat[] {
  return lensStartingStats(
    world, globalStatsOf(world.stats ?? [], world.statGroups ?? []), lensPicksState(lens),
  );
}

/** What the author picked to look at: a start from the start pool and a row from its opening pool. */
export interface OpeningChoice {
  startLocationId?: string | null;
  openingKey?: string | null;
}

/** The start under each row of the pool, as a new game judges it: the fold's gates and the pins its text reads. */
function benchRowStarts(world: OpeningWorld, lens: BenchLens, location: GameLocation | null, rolls: PlaceholderRolls) {
  const personaRef = lensPersonaRef(lens.persona?.id ?? null);
  const picks = lensOpeningPicks(world, lens);
  const persona = openingPersonaOf(personaRef);
  const entities = world.entities ?? [];
  const locations = world.locations ?? [];
  const connections = world.connections ?? [];
  return startsByRead(world.worldOverview, readsDrawnOpening(world), (row) => {
    const fold = openingFold(world, picks, persona, undefined, row?.opening, row && drawnOpeningKey(row));
    const off = switchedOff({ entities, locations, connections }, personaRef, fold.gate);
    const pins = openingPins({ ...world, entities: entities.filter((e) => !off.offEntityIds.has(e.id)) }, {
      active: activeTraits(fold.traitState.traits, fold.traitState.disabledTraitIds),
      owned: activeOwnedTraitIds(fold.traitState.ownedTraits ?? {}),
      state: fold.state, statsOff: fold.statsOff, settled: [...fold.state.stats], location, personaId: lens.persona?.id ?? null,
      ...(lens.state.optionValues && { optionValues: lens.state.optionValues }),
    }, rolls);
    return {
      pins,
      ...off,
      placesOf: samplePlacement(entities, { locations, connections }, location?.id, gatePick(fold.gate), {
        now: startMinute(row?.opening, world.worldOverview), offLocationIds: off.offLocationIds,
      }),
    };
  });
}

/** Whether a game can place the owner of an Others Opening somewhere the bench does not: the bench keeps each first
 *  Start and first Wander place (Q14). A Generic entity's several Starts are all placed, so they differ in nothing. */
function gameCanPlaceElsewhere(world: OpeningWorld): boolean {
  const locations = world.locations ?? [];
  const graph = { locations, connections: world.connections ?? [] };
  const playerStarts = startingLocationIds(locations);
  return (world.entities ?? []).some((entity) => {
    const others = entity.openings?.filter((opening) => !opening.self) ?? [];
    if (!others.length || !entity.kind) return false;
    const routines = entity.routines ?? [];
    if (entity.kind === 'unique' && routines.some((routine) => rollable(routine.starts).some((start) => start.id !== routine.starts[0].id))) return true;
    const minutes = [...new Set(others.map((opening) => startMinute(opening, world.worldOverview)))];
    const starts = routines.flatMap((routine) => startsInGame(entity, routine));
    return starts.some((start) => minutes.some((now) => playerStarts.some((at) => placesAtStart(start, now, at, graph).length > 1)));
  });
}

/**
 * Everything the Opening instrument shows for `lens` and the frozen `rolls`. Only the lens persona matters here —
 * a fresh game begins at a starting location, wherever the lens is standing. `choice` picks the start and
 * the opening; each falls back to the first. `authored` is the whole world the pool judges, since `world` has
 * what the world's defaults switch off left out.
 */
export function buildOpening(
  world: OpeningWorld,
  lens: BenchLens,
  rolls: PlaceholderRolls,
  choice: OpeningChoice = {},
  authored: OpeningWorld = world,
): OpeningData {
  const placeholders = allPlaceholders(world);
  const worldEntities = world.entities ?? [];
  const personaRef = lensPersonaRef(lens.persona?.id ?? null);
  const start = openingStart(world, lens, choice.startLocationId, authored);
  const { active, settled, location } = start;
  const pins = openingPins(world, start, rolls);
  const resolve = (text: string, copies?: CopyLookup) => resolvePlaceholders(text, { placeholders, rolls, pins, copies });
  // Each cast entity's trait text reads its own copies.
  const blueprints = { placeholders: world.placeholders ?? [], entities: world.entities ?? [] };
  const resolveEntity = (entity: Entity, text: string) => resolveEntityText(entity, text, {
    placeholders, rolls, pins, copies: copyLookup(blueprints, readerFor(undefined, entity, false)),
  });

  const globalStats = globalStatsOf(world.stats ?? [], world.statGroups ?? []);
  const { enabled } = start.state;
  const liveStats = enabledStats(settled, enabled);
  const openingStats = (live: readonly PlayerStat[], from: readonly PlayerStat[]): OpeningStat[] => {
    const seededValue = new Map(from.map((stat) => [stat.id, stat.value]));
    return live.map((stat): OpeningStat => {
      const descriptor = activeDescriptor(stat, stat.value);
      const descriptors = stat.descriptors ?? [];
      return {
        id: stat.id,
        name: resolve(stat.name),
        type: stat.type,
        min: stat.min,
        max: stat.max,
        regen: stat.regen ?? 0,
        value: stat.value,
        traitShift: stat.value - (seededValue.get(stat.id) ?? stat.value),
        descriptor: descriptor?.description ?? null,
        descriptors,
        thresholdUnit: stat.thresholdUnit,
        uncovered: descriptors.length > 0 && !descriptor,
      };
    });
  };
  // The trait shift reads against the stats as a new game seeds them, before any trait applies.
  const stats = openingStats(liveStats, seedNewGameStats(globalStats));
  const seededEntities = seedEntityStats(
    playStatWorld({ stats: world.stats ?? [], statGroups: world.statGroups ?? [], entities: worldEntities }).entities,
  );

  const entityNames = new Map(worldEntities.map((e) => [e.id, e.name]));
  const entityStats = (start.state.owners ?? []).map((owner): OpeningEntityStats => ({
    id: owner.id,
    name: resolve(entityNames.get(owner.id) ?? owner.id),
    stats: openingStats(enabledStats([...owner.stats], owner.enabled), seededEntities[owner.id]),
    disabledStats: owner.stats.filter((stat) => !owner.enabled[stat.id]).map((stat) => resolve(stat.name || stat.id)),
  }));

  const placeholderName = new Map(placeholders.map((p) => [p.id, p.name || p.id]));
  const traits = active.map((trait): OpeningTrait => ({
    id: trait.id,
    name: resolveLensText(trait.name, placeholders, pins, lens.copies),
    // A pin's text is chip-capable, so it reads through the same rolls as everything else here.
    pins: (trait.placeholderPins ?? [])
      .filter((pin) => pin.placeholderId && pin.value)
      .map((pin) => ({ placeholder: placeholderName.get(pin.placeholderId) ?? pin.placeholderId, value: resolve(pin.value) })),
  }));

  // A pool option as the row prints it. Only the drawn value resolves; an option the roll passed over reads
  // as the placeholder it references, or as its own text described, so no branch shows invented text.
  const poolOption = (text: string, chance: number): OpeningPoolOption => {
    const lone = lonePlaceholderToken(text);
    const ref = lone ? decodePlaceholderToken(lone)?.id : undefined;
    const target = ref ? placeholderName.get(ref) : undefined;
    if (ref && target) return { value: target, chance, reference: ref };
    return { value: describePlaceholders(text, placeholders), chance };
  };

  // The wildcards a fresh game rolls, in placeholder order: every placement the priming pass covers.
  const { worldIds, unique } = collectPlaceholderPlacements(chipBearingTexts(world));
  const rollGroups = placeholders.flatMap((ph): OpeningRollGroup[] => {
    if (ph.values.length < 2) return [];
    const uniquePlacements = unique.filter((u) => u.id === ph.id);
    if (!worldIds.has(ph.id) && uniquePlacements.length === 0) return [];
    const chances = placeholderChances(ph);
    const pinned = pins[ph.id];
    const worldValue = rolls.world?.[ph.id];
    // A stored roll is the value's own text, chips and all; what the row shows is what play would show.
    return [{
      placeholderId: ph.id,
      name: ph.name || ph.id,
      chances: ph.values.map((value) => poolOption(value.text, chances[value.id])),
      ...(pinned != null ? { pinnedValue: resolve(pinned) } : {}),
      ...(worldIds.has(ph.id) ? { worldValue: worldValue != null ? resolve(worldValue) : undefined } : {}),
      uniqueValues: uniquePlacements.flatMap((u) => {
        const value = rolls.unique?.[u.placementId];
        return value != null ? [resolve(value)] : [];
      }),
      ...(uniquePlacements.length >= 2 && pinned == null
        ? { collisionChance: collisionChance(ph.values.map((v) => chances[v.id] / 100), uniquePlacements.length) * 100 }
        : {}),
    }];
  });

  // Why a closed start is closed, as its author reads it: the Conditions that fail, hidden ones included, never the Locked text.
  const closedLine = (id: string, { locationId, rows }: ClosedStart): string => {
    const failed = rows.map((row) => ({ ...row, conditions: row.conditions.filter((c) => !c.holds) }));
    if (locationId === id) return resolve(requiresLine(failed, { revealHidden: true }) ?? '');
    const parent = (authored.locations ?? []).find((l) => l.id === locationId)?.name ?? locationId;
    const rule = ruleText(failed.map((row) => row.conditions.map((c) => c.clause)));
    return resolve(i18n.t(($) => $.editor.openingInstrument.parentRequires, { location: parent, rule }));
  };

  // The turn-one assembly, through the game's own builders: the chip values of this opening's scene, the
  // narration prompt over them with the real lore scan, and the cue framed as the opening user turn.
  // The scene has no notes and no clock yet, so both chips read as the uniform "none".
  const { setup, picks: setupPicks } = lensSetup(world, lens);
  const { canEnter } = setup.inPlay(setupPicks);
  const ctx = chipValues({
    ...authoredChipScene(world, {
      location,
      activeTraitIds: active.map((t) => t.id),
      ownedPicks: setupPicks.owners,
      stats: liveStats,
      ...(lens.state.optionValues && { optionValues: lens.state.optionValues }),
      resolve,
      resolveEntity,
      persona: openingPersonaOf(personaRef),
      sample: setup.sample(setupPicks),
    }),
    canEnter: (id) => canEnter(location?.id, id),
  });
  // The opening pool for this persona at this start, as new-game play reads it. The Bench has no library, so
  // the persona is a world entity or None; picked library entities are a player choice.
  const startUnder = benchRowStarts(authored, lens, location, rolls);
  const authoredEntities = authored.entities ?? [];
  const { persona, cast, customPersona, pool: entries } = newGamePool({
    pick: { ref: personaRef },
    worldEntities: authoredEntities, overview: authored.worldOverview, locations: authored.locations ?? [], startingLocationId: location?.id,
    picked: [],
    passes: rowPasses({ worldEntities: authoredEntities, picked: [], startingLocationId: location?.id }, startUnder),
  });
  const chances = poolChances(entries);
  const entityName = new Map([...cast, persona?.entity, customPersona].flatMap((e) => (e ? [[e.id, e.name] as const] : [])));
  const locationName = new Map((authored.locations ?? []).map((l) => [l.id, l.name]));
  // The Persona Name chip names the played entity: the persona, or the Custom Persona entity under None. A
  // world with neither reads "you".
  const player = { name: persona ? resolve(persona.entity.name) : undefined, kind: 'opening' as const };
  const openingText = (text: string, owner: Entity | null = null, textPins = pins) =>
    resolveEntityText(owner, text, { placeholders, rolls, pins: textPins, player });
  const pool = entries.map((entry, i): OpeningPoolRow => ({
    key: poolKey(entry),
    ownerName: entry.ownerId == null ? null : resolve(entityName.get(entry.ownerId) ?? entry.ownerId),
    locationName: entry.locationId == null ? null : resolve(locationName.get(entry.locationId) ?? entry.locationId),
    self: !!entry.opening.self,
    kind: entry.opening.kind,
    text: openingText(entry.opening.text, openingOwner(entry.ownerId, cast, persona, customPersona), startUnder(entry).pins),
    chance: chances[i],
  }));
  const chosen = pool.find((row) => row.key === choice.openingKey) ?? pool[0] ?? null;
  const opening = chosen
    ? { kind: chosen.kind, text: chosen.text }
    : { kind: DEFAULT_OPENING.kind, text: openingText(DEFAULT_OPENING.text) };

  // An Opening Narration is page one: play shows it and sends no narration request.
  const narrated = opening.kind === 'narration';
  const cue = opening.text;
  const system = narrated ? '' : buildNarrationPrompt({
    template: defaultSystemPrompt,
    ctx,
    action: cue,
    history: [],
    dictionary: scannedEntries(world),
    actionVec: null,
    semanticLore: false,
    embedVectors: new Map(),
    language: fixedEnglish('English'),
    paragraphLimit: 'auto',
    maxTokens: DEFAULT_MAX_TOKENS,
    markdownOutput: true,
    sectionStyle: 'markdown',
    resolvePH: resolve,
  }).prompt;
  const user = narrated ? '' : renderPromptTemplate(defaultNarrationUserPrompt, { '<PLAYER ACTION>': cue });

  return {
    location,
    locationName: location ? resolve(location.name) : '',
    startCount: start.starts.filter((s) => !s.closed).length,
    starts: start.starts.map(({ location: at, closed }) => ({
      id: at.id, name: resolve(at.name), closed: closed && closedLine(at.id, closed),
    })),
    personaName: persona ? resolve(persona.entity.name) : null,
    pool,
    chancesCanDiffer: gameCanPlaceElsewhere(authored),
    selectedKey: chosen?.key ?? null,
    opening,
    stats,
    disabledStats: globalStats
      .filter((stat) => !enabled[stat.id])
      .map((stat) => resolve(stat.name || stat.id)),
    entityStats,
    traits,
    rolls: rollGroups,
    system,
    user,
    totalTokens: estimateTokens(system.length + user.length),
  };
}
