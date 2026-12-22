/**
 * The AI Context instrument's data: everything the harness serves the model from one location, as blocks
 * with their rendered text and what each costs.
 *
 * Every block's value is the Chip Values module's, from a Chip Scene the authored adapter builds for the lens,
 * read by the chip token that serves the block. Nothing here re-derives a value, and the rosters' summary flags
 * decode through the expander's own option tables; a second
 * implementation could disagree with play, which would make the whole instrument a liar. The tokens are the
 * shipped default prompts' own: prompts are a global setting the editor cannot read, so the defaults are the
 * only honest stand-in.
 *
 * Pure and world-shaped: no React, no storage, no world mutation.
 */
import { i18n } from '@/i18n/instance';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { chipValues, knownPulledIds } from '@/lib/chipValues/chipValues';
import type { CopyLookup } from '@/lib/blueprints';
import { startTravelGate } from '@/lib/inPlayWorld';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { traitScopedPins } from '@/lib/placeholderPins';
import {
  contextDelivery, knownEntityIds, reachableEntityIds, walkableDestinationEntries, scopedChipOpts, sublocationEntityIds,
  type ContextDelivery,
} from '@/lib/locationContext';
import { estimateTokens } from '@/lib/memoryUtils';
import { NONE_PLACEHOLDER } from '@/lib/promptFallbacks';
import { placedChip } from '@/lib/promptTemplate';
import type { ValueLookup } from '@/lib/promptValues';
import { decodeVariant, splitToken, tokenVariant, variableForToken } from '@/lib/promptVariables';
import { enabledStats } from '@/lib/traitEffects';
import type { Entity, GameLocation, PlayerStat } from '@/types';
import { samplePlacement } from '@/lib/entityPlaces';
import { startSample } from '@/lib/inPlayWorld';
import { inCast } from '@/lib/owners';
import { openingPersonaOf } from '@/lib/openingState';
import { lensActiveTraits, lensOwnerScopes, lensPersonaRef, resolveLensEntityText, resolveLensText, type BenchLens } from './lens';
import { lensStartPicks } from './opening';
import type { RuleWorld } from './rules';

/** The slices of the authored world this instrument reads. */
export type AiContextWorld = Pick<
  RuleWorld,
  'worldOverview' | 'stats' | 'statGroups' | 'locations' | 'connections' | 'entities' | 'traits' | 'traitGroups'
  | 'dictionaries' | 'placeholders' | 'options'
>;

/** The blocks, in the order the prompts lay them out: the world, then who you are, then where you are. */
export type ContextBlockId =
  | 'world' | 'persona' | 'stats' | 'traits'
  | 'location' | 'sublocations' | 'parent' | 'reachable' | 'destinations'
  | 'roster' | 'entities' | 'subEntities' | 'reachableEntities' | 'knownEntities'
  | 'dictionary';

/** One context block as the panel lists it: what it is, what it renders to, and what that costs. */
export interface ContextBlock {
  id: ContextBlockId;
  label: string;
  /** The prompt chip that serves this block, spelled as the default prompts spell it. */
  token: string;
  text: string;
  /** Chars-based estimate — worlds run against arbitrary endpoints, so an exact count is impossible. */
  tokens: number;
  /** True when the block renders the empty placeholder: this location has nothing of that kind to serve. */
  empty: boolean;
  /** Why this block's contents are what they are, where that isn't obvious from the location. */
  note?: string;
}

/** One place the player can move to from here, and how the trip is made. */
export interface DestinationRow {
  id: string;
  name: string;
  /** The Connection's authored travel hint, on a one-move place. */
  hint?: string;
  /** A far place's route: the places passed through, in walk order. Absent for a one-move place. */
  route?: string[];
  via: 'implicit' | 'connection';
}

/** Which roster an entity is listed in — the four scopes the prompts pull separately. */
export type RosterScope = 'here' | 'sublocations' | 'reachable' | 'known';

/** One entity in one scope's roster, and which of its descriptions that scope's block carries. */
export interface RosterEntity {
  id: string;
  name: string;
  delivery: ContextDelivery;
}

/** One scope's roster, paired with the block that renders it. */
export interface RosterGroup {
  scope: RosterScope;
  label: string;
  block: ContextBlockId;
  /** True when this scope's block asks for summaries — what makes a `full` row here a fallback. */
  prefersSummary: boolean;
  entities: RosterEntity[];
}

/** Everything the AI Context instrument shows for one lens. */
export interface AiContextData {
  location: GameLocation | null;
  /** The location's name with the lens PC's chips resolved, as every other name here is. */
  locationName: string;
  blocks: ContextBlock[];
  destinations: DestinationRow[];
  rosters: RosterGroup[];
  /** The sum of the blocks' estimates, less the Roster block: it repeats the four entity blocks. */
  totalTokens: number;
}

/** What the instrument reads while it has nothing to assemble — a Bench closed, or closed on another tab. */
export const EMPTY_AI_CONTEXT: AiContextData = {
  location: null, locationName: '', blocks: [], destinations: [], rosters: [], totalTokens: 0,
};

// The chips the shipped default prompts use for each block. Two are not in any default prompt: `parent` is
// only ever placed name-only in the now-line, and `destinations` belongs to the location router — both are
// listed in their family's shape so the panel reads as one set. The Dictionary block joins both lore
// positions under one row, Background first, so it shows every entry a turn could inject.
/* eslint-disable no-restricted-syntax -- prompt variable tokens, not text */
const BLOCK_TOKENS: Record<ContextBlockId, { token: string; parts?: string[] }> = {
  world: { token: '<WORLD DESCRIPTION>' },
  persona: { token: '<PERSONA|norange.nodescription.markdown>' },
  stats: { token: '<STATS DESCRIPTION|descriptions.markdown>' },
  traits: { token: '<TRAITS DESCRIPTION|markdown>' },
  location: { token: '<LOCATION|markdown>' },
  sublocations: { token: '<LOCATION|sublocations.summary.markdown>' },
  parent: { token: '<LOCATION|parent.summary.markdown>' },
  reachable: { token: '<LOCATION|reachable.summary.markdown>' },
  destinations: { token: '<LOCATION|destinations.summary.markdown>' },
  roster: { token: '<ENTITIES|roster.presence.norange.nodescription.markdown>' },
  entities: { token: '<ENTITIES|norange.nodescription.markdown>' },
  subEntities: { token: '<ENTITIES|sublocations.markdown>' },
  reachableEntities: { token: '<ENTITIES|reachable.summary.markdown>' },
  knownEntities: { token: '<ENTITIES|known.summary.markdown>' },
  dictionary: { token: '<DICTIONARY>', parts: ['<DICTIONARY|before>', '<DICTIONARY>'] },
};

const STATS_TOKEN = '<STATS DESCRIPTION>';
const ENTITIES_TOKEN = '<ENTITIES>';
/* eslint-enable no-restricted-syntax */

/** A block's name, as the panel's row heads it. */
function blockLabel(id: ContextBlockId): string {
  switch (id) {
    case 'world': return i18n.t(($) => $.editor.bench.aiContext.blocks.world);
    case 'persona': return i18n.t(($) => $.editor.bench.aiContext.blocks.persona);
    case 'stats': return i18n.t(($) => $.editor.bench.aiContext.blocks.stats);
    case 'traits': return i18n.t(($) => $.editor.bench.aiContext.blocks.traits);
    case 'location': return i18n.t(($) => $.editor.bench.aiContext.blocks.location);
    case 'sublocations': return i18n.t(($) => $.editor.bench.aiContext.blocks.sublocations);
    case 'parent': return i18n.t(($) => $.editor.bench.aiContext.blocks.parent);
    case 'reachable': return i18n.t(($) => $.editor.bench.aiContext.blocks.reachable);
    case 'destinations': return i18n.t(($) => $.editor.bench.aiContext.blocks.destinations);
    case 'roster': return i18n.t(($) => $.editor.bench.aiContext.blocks.roster);
    case 'entities': return i18n.t(($) => $.editor.bench.aiContext.blocks.entities);
    case 'subEntities': return i18n.t(($) => $.editor.bench.aiContext.blocks.subEntities);
    case 'reachableEntities': return i18n.t(($) => $.editor.bench.aiContext.blocks.reachableEntities);
    case 'knownEntities': return i18n.t(($) => $.editor.bench.aiContext.blocks.knownEntities);
    case 'dictionary': return i18n.t(($) => $.editor.bench.aiContext.blocks.dictionary);
  }
}

/** Why a block's contents are what they are, for the two whose row does not say it by itself. */
function blockNote(id: ContextBlockId, entries: number): string | undefined {
  switch (id) {
    case 'roster': return i18n.t(($) => $.editor.bench.aiContext.rosterRepeats);
    case 'dictionary': return i18n.t(($) => $.editor.bench.aiContext.dictionaryAllEntries, { entries });
    default: return undefined;
  }
}

/** Whether a scoped chip's token asks for summaries — what decides each roster row's delivery. */
const prefersSummary = (id: ContextBlockId): boolean => scopedChipOpts(BLOCK_TOKENS[id].token).preferSummary === true;

/** A block's value from the module's output: its token's value, or its parts' values joined, placeholders
 *  skipped. A token the module has no value for throws, so the table cannot name a chip no prompt can hold. */
function blockValue(id: ContextBlockId, values: ValueLookup): string {
  const valueOf = (token: string): string => {
    const value = values(token);
    if (value === undefined) throw new Error(`Chip Values has no value for ${token}`);
    return value;
  };
  const { token, parts } = BLOCK_TOKENS[id];
  if (!parts) return valueOf(token);
  const served = parts.map(valueOf).filter((value) => value.trim() !== NONE_PLACEHOLDER);
  return served.length ? served.join('\n') : NONE_PLACEHOLDER;
}

/** The Stats chip `template` places, with its affixes and Header kept. */
export function statsChipPlacedIn(template: string): string | undefined {
  return placedChip(template, (key) => variableForToken(key)?.token === STATS_TOKEN);
}

/** The Stats chip `template` places, as its affix-free token. */
export function statsChipIn(template: string): string | undefined {
  const chip = statsChipPlacedIn(template);
  return chip === undefined ? undefined : splitToken(chip)?.key ?? chip;
}

/** The chip `template` places for block `id`, with its affixes and Header kept. `position` picks the Dictionary part. */
// eslint-disable-next-line no-restricted-syntax -- lore position id, not text
export function blockChipPlacedIn(template: string, id: ContextBlockId, position: 'before' | 'after' = 'after'): string | undefined {
  const { token, parts } = BLOCK_TOKENS[id];
  const want = splitToken(parts ? parts[position === 'before' ? 0 : 1] : token)?.key;
  return placedChip(template, (key) => key === want);
}

/** The chip `template` lists the people here with, affixes and Header kept: the block's own chip, else a Roster chip. */
export function entitiesChipPlacedIn(template: string): string | undefined {
  return blockChipPlacedIn(template, 'entities') ?? placedChip(template, (key) => {
    const variable = variableForToken(key);
    return variable?.token === ENTITIES_TOKEN && decodeVariant(variable, tokenVariant(key)).scope === 'roster';
  });
}

/** The block any chip renders for the lens PC, with the PC's chips resolved. An unregistered token throws, as
 *  `blockValue` does. */
export function buildChipBlock(world: AiContextWorld, lens: BenchLens, token: string): string {
  const value = chipValues(lensScene(world, lens))(token);
  if (value === undefined) throw new Error(`Chip Values has no value for ${token}`);
  return value;
}

/** The scopes' rosters, each paired with the entity block that renders it. */
const rosterScopes: { scope: RosterScope; block: ContextBlockId }[] = [
  { scope: 'here', block: 'entities' },
  { scope: 'sublocations', block: 'subEntities' },
  { scope: 'reachable', block: 'reachableEntities' },
  { scope: 'known', block: 'knownEntities' },
];

/** A roster's name, as its group heads it. */
function rosterLabel(scope: RosterScope): string {
  switch (scope) {
    case 'here': return i18n.t(($) => $.editor.bench.aiContext.rosters.here);
    case 'sublocations': return i18n.t(($) => $.editor.bench.aiContext.rosters.sublocations);
    case 'reachable': return i18n.t(($) => $.editor.bench.aiContext.rosters.reachable);
    case 'known': return i18n.t(($) => $.editor.bench.aiContext.rosters.known);
  }
}

/** The traits active under this lens, as the shared fresh-game substitution computes them. */
const activeTraitIds = (world: AiContextWorld, lens: BenchLens): string[] =>
  lensActiveTraits(world, lens).map((t) => t.id);

/** The world's stats at their authored starting values, minus the ones this lens switches off. */
function lensStats(world: AiContextWorld, lens: BenchLens): PlayerStat[] {
  const stats = (world.stats ?? []).map((stat) => ({
    ...stat,
    value: typeof stat.value === 'number' ? stat.value : stat.min,
  }));
  return enabledStats(stats, lens.statEnabled);
}

/** The world's opening under the lens: its location, traits and stats, every chip read through its pins. */
/** What the lens's picks place the cast with. */
const lensSample = (world: AiContextWorld, lens: BenchLens) => startSample(
  { ...world, entities: world.entities ?? [], locations: world.locations ?? [] }, lens.persona?.id ?? null, lens.state.optionValues, lensStartPicks(world, lens),
);

function lensScene(world: AiContextWorld, lens: BenchLens, sample = lensSample(world, lens)) {
  const placeholders = allPlaceholders(world);
  const scopeOf = lensOwnerScopes(world, lens);
  const scene = authoredChipScene(world, {
    sampleStart: sample.at,
    location: lens.location,
    activeTraitIds: activeTraitIds(world, lens),
    stats: lensStats(world, lens),
    ...(lens.state.optionValues && { optionValues: lens.state.optionValues }),
    persona: lens.persona ? openingPersonaOf(lensPersonaRef(lens.persona.id)) : undefined,
    resolve: (text: string, copies?: CopyLookup) => resolveLensText(text, placeholders, lens.pins, copies),
    // Each entity's text reads its own scope, and its trait's text that trait's pins over it, as play reads them.
    resolveEntity: (entity, text) => resolveLensEntityText(entity, text, placeholders, scopeOf(entity.id)),
    resolveOwned: (trait, text, owner) => {
      const scope = scopeOf(owner.id);
      return resolveLensEntityText(owner, text, placeholders, {
        pins: traitScopedPins(scope.bind(trait), scope.pins, placeholders), copies: scope.copies,
      });
    },
  });
  return { ...scene, canEnter: lensTravelGate(world, lens) };
}

/** The travel gate from the lens location at the world's start, under the lens persona and Options (Q54). */
function lensTravelGate(world: AiContextWorld, lens: BenchLens): (id: string) => boolean {
  const start = { ...world, entities: world.entities ?? [], locations: world.locations ?? [] };
  const canEnter = startTravelGate(start, lens.persona?.id ?? null, lens.state.optionValues, lensStartPicks(world, lens));
  return (id) => canEnter(lens.location?.id, id);
}

/**
 * Everything the AI Context instrument shows for `lens`. The location is the lens's, and every chip resolves
 * through the lens's pins, so a world whose text is placeholder-driven reads as that persona sees it.
 *
 * The dictionary block is the ceiling rather than a turn's actual pull: no scene text exists here to fire
 * keywords, so it renders every enabled entry — the most lore a turn from this place could inject.
 */
export function buildAiContext(world: AiContextWorld, lens: BenchLens): AiContextData {
  const locations = world.locations ?? [];
  const connections = world.connections ?? [];
  // The played persona is no one's neighbor, so it stays off every roster.
  const location = lens.location;
  const cast = (world.entities ?? []).filter((e) => !lens.persona || inCast(e, lensPersonaRef(lens.persona.id)));
  const sample = lensSample(world, lens);
  const scene = lensScene(world, lens, sample);
  const values = chipValues(scene);
  const resolve = scene.resolve;

  // Each scope drops whoever a higher-precedence one already listed, exactly as the entity blocks do — a
  // roster that listed someone twice would disagree with the text beside it.
  const hereIds = scene.presentIds;
  const here = new Set(hereIds);
  const placesOf = samplePlacement(cast, { locations, connections }, location?.id, sample.pick, sample.at);
  const subIds = sublocationEntityIds(location, locations, connections, cast, placesOf).filter((id) => !here.has(id));
  const shown = new Set([...hereIds, ...subIds]);
  const reachIds = reachableEntityIds(location, locations, connections, cast, placesOf).filter((id) => !shown.has(id));
  const listed = new Set([...shown, ...reachIds]);
  const knownIds = knownEntityIds(location, locations, cast, knownPulledIds(scene), lens.persona ? lensPersonaRef(lens.persona.id) : undefined).filter((id) => !listed.has(id));

  // Text stays exactly as the module produced it, trailing newline included — what an author reads here is
  // byte-for-byte what the model receives; the Dictionary block is its two lore chips, one after the other.
  const blocks = (Object.keys(BLOCK_TOKENS) as ContextBlockId[]).map((id): ContextBlock => {
    const text = blockValue(id, values);
    const empty = text.trim() === '' || text.trim() === NONE_PLACEHOLDER;
    return {
      id,
      label: blockLabel(id),
      token: BLOCK_TOKENS[id].token,
      text,
      tokens: empty ? 0 : estimateTokens(text.length),
      empty,
      note: empty ? undefined : blockNote(id, scene.lore.length),
    };
  });

  const byId = new Map(cast.map((e) => [e.id, e]));
  const roster = (ids: string[], summary: boolean): RosterEntity[] => ids.flatMap((id) => {
    const entity: Entity | undefined = byId.get(id);
    return entity
      ? [{ id, name: resolve(entity.name), delivery: contextDelivery(entity, summary) }]
      : [];
  });
  const scopeIds: Record<RosterScope, string[]> = {
    here: hereIds, sublocations: subIds, reachable: reachIds, known: knownIds,
  };

  return {
    location,
    locationName: location ? resolve(location.name) : '',
    blocks,
    destinations: walkableDestinationEntries(location, locations, connections, scene.canEnter).map((entry) => ({
      id: entry.location.id,
      name: resolve(entry.location.name),
      hint: entry.hint ? resolve(entry.hint) : undefined,
      route: entry.route.length ? entry.route.map((place) => resolve(place.name)) : undefined,
      via: entry.via,
    })),
    rosters: rosterScopes.map((scope) => ({
      ...scope,
      label: rosterLabel(scope.scope),
      prefersSummary: prefersSummary(scope.block),
      entities: roster(scopeIds[scope.scope], prefersSummary(scope.block)),
    })),
    totalTokens: blocks.reduce((sum, block) => (block.id === 'roster' ? sum : sum + block.tokens), 0),
  };
}
