import { buildDictionaryContext } from '../dictionaryUtils';
import { formatStoryTime, type ClockStyle } from '../gameClock';
import {
  buildDestinationsContext, buildLocationContext, buildLocationList, buildParentLocationContext, buildReachableLocationsContext,
  buildSublocationsContext, chipFamilyRuns, chipFamilyValues, chipFormat, emptyRosterRuns, entityRosterRuns, hasOnlyWith, nearbyPlaceList, oneLineSummary, ownedStatLines,
  knownEntityIds, knownEntityRuns, passesOnlyWith, presenceOneLinerRuns, reachableEntityIds, reachableEntityRuns, scopedChipRuns, scopedChipValues, sublocationEntityIds, sublocationEntityRuns,
  type ContextOpts, type PresenceLines,
} from '../locationContext';
import { relatedIds, relationshipCast, relationshipLines } from '../entityRelationships';
import { movementLabels } from '../movementTag';
import { slotsInForce } from '../bodies';
import { balanceOf, type BalanceState } from '../currency';
import { buildInventoryContext, type InventoryScene } from '../inventoryContext';
import { buildEffectsContext, buildPlayerEffectLines, type EffectsScene } from '../effectsContext';
import { joinRuns, mark, runs, textOf, type MarkedText } from '../markedText';
import { personaContextValues } from '../personaContext';
import { PLAYER_NAME, PLAYER_NAME_HEADER_KEY } from '../builtinPlaceholders';
import { NONE_PLACEHOLDER } from '../promptFallbacks';
import { variableForToken, type PromptVariable } from '../promptVariables';
import { fromMarked, mapValues, readMarked, withMarked, type ValueLookup } from '../promptValues';
import { statContextRuns, type StatChipPart, type StatPlacement } from '../statContext';
import { statKeys } from '../statKeys';
import { stripMarkdown } from '../stripMarkdown';
import { buildTraitContext } from '../traitTree';
import type { Entity, PersonaRef, PlayerStat } from '@/types';
import type { ChipScene } from './chipScene';
import { namedRecordIds, type Tier } from '../contextSelection';
import { fixedEnglish } from '../fixedEnglish';
import { weatherLine } from '../weather';

/* eslint-disable no-restricted-syntax -- prompt variable tokens and clock style ids: the prompt's fixed English, not text */
const WORLD = variableForToken('<WORLD DESCRIPTION>')!;
const STATS = variableForToken('<STATS DESCRIPTION>')!;
const TRAITS = variableForToken('<TRAITS DESCRIPTION>')!;
const PERSONA = variableForToken('<PERSONA>')!;
const LOCATION = variableForToken('<LOCATION>')!;
const NOTES = variableForToken('<NOTES>')!;
const TIME = variableForToken('<TIME>')!;
const WEATHER = variableForToken('<WEATHER>')!;
const DICTIONARY = variableForToken('<DICTIONARY>')!;
const ENTITIES = variableForToken('<ENTITIES>')!;
const INVENTORY = variableForToken('<INVENTORY>')!;
const EFFECTS = variableForToken('<EFFECTS>')!;
const TIME_CLOCK_STYLES: Record<string, ClockStyle> = { hours: '24h', ampm: '12h' };
/* eslint-enable no-restricted-syntax */
// A Header is reference text, cased mid-sentence; its title-casing capitalizes the words that lead.
const NO_PLAYER = PLAYER_NAME.resolve({ before: ' ' }, { kind: 'reference' });

/**
 * Every Stats chip token rendered from `stats`, nested as `placement` groups them: the Stats family on its
 * own. This is the module's one narrow export, for a caller that holds stats but no scene; `chipValues`
 * renders its Stats family through it. Placeholder chips are left as they are.
 */
export function statChipValues(stats: PlayerStat[], placement?: StatPlacement): ValueLookup {
  return chipFamilyRuns(STATS.token, (sel) => statContextRuns(
    stats,
    { values: sel.numbers != null, status: sel.descriptions != null, meaning: sel.meaning != null },
    chipFormat(sel.format),
    placement,
  ));
}

/** Every Stats chip token over `parts`, each part laid out by its own placement after the earlier parts'. A
 *  part with no stats adds nothing; with none at all, the chip reads as empty. */
export function statChipPartValues(parts: readonly StatChipPart[]): ValueLookup {
  const filled = parts.filter((part) => part.stats.length).map((part) => statChipValues([...part.stats], part.placement));
  if (!filled.length) return statChipValues([]);
  return fromMarked((key) => (
    filled[0](key) === undefined ? undefined : joinRuns(filled.map((values) => readMarked(values, key) ?? []), '\n')
  ));
}

/** Each played entity's part after the world's stats. A played stat whose plain name clashes with an earlier
 *  stat takes the numbered key the stat request gives it; every other name stays as written. */
export function playedStatParts<P extends StatChipPart>(
  world: StatChipPart, played: readonly P[], plainName: (name: string) => string,
): P[] {
  if (!played.some((part) => part.stats.length)) return [];
  const keys = statKeys([world, ...played].flatMap((part) => part.stats.map((stat) => plainName(stat.name))));
  let at = world.stats.length;
  return played.map((part) => ({
    ...part,
    stats: part.stats.map((stat) => {
      const key = keys[at++];
      return key === plainName(stat.name) ? stat : { ...stat, name: key };
    }),
  }));
}

/**
 * A Chip Scene as a lookup over every scene-derived chip token: World Description, Stats, Traits, Persona,
 * Location, Entities, Notes, Time and the lore blocks. A key renders from its decoded axes on first read, so
 * any token the registry's axes can spell has a value. The one other key is the Persona Name, which only a
 * chip Header reads. Placeholder chips are resolved in every value.
 */
export function chipValues(scene: ChipScene): ValueLookup {
  const { location, locations, connections } = scene;
  const traitIds = scene.traits.map((trait) => trait.id);
  const world = { stats: scene.stats, placement: scene.statPlacement };
  const played = playedStatParts(world, scene.playedStats ?? [], (name) => stripMarkdown(scene.resolve(name)).trim());
  // Every played entity's stats render in the persona's block; with no persona, they follow the global stats.
  const personaId = scene.persona?.entity.id;
  const otherIds = [...new Set([...(scene.playedEntities ?? []).map((e) => e.id), ...played.map((part) => part.ownerId)])]
    .filter((id) => id !== personaId);
  const others = otherIds.map((id) => {
    const part = played.find((p) => p.ownerId === id);
    return { stats: part?.stats ?? [], placement: part?.placement, entity: scene.playedEntities?.find((e) => e.id === id) };
  });
  const cast = sceneRelationshipCast(scene);
  const families = new Map<PromptVariable, ValueLookup>([
    [WORLD, chipFamilyValues(WORLD.token, () => scene.overview)],
    [STATS, statChipPartValues(scene.persona ? [world] : [world, ...played])],
    [TRAITS, chipFamilyValues(TRAITS.token, (sel) => (
      buildTraitContext(traitIds, scene.traits, scene.traitGroups, chipFormat(sel.format), sel.content === 'name' ? 'name' : 'description') || NONE_PLACEHOLDER
    ))],
    // The played entities' owned traits and stats render in the persona's block, as a cast member's do.
    // A relationship that touches the played persona prints on its block.
    [PERSONA, personaContextValues(
      scene.persona, scene.ownedTraits, played.find((part) => part.ownerId === personaId)?.stats, others,
      personaId ? relationshipLines(cast, [], personaId) : undefined,
    )],
    [DICTIONARY, chipFamilyValues(DICTIONARY.token, (sel) => {
      // eslint-disable-next-line i18next/no-literal-string -- dictionary position ids, not text
      const position = sel.variant === 'before' ? 'before' : 'after';
      const pool = sel.scope === 'selected' && scene.selection ? scene.selection.lore : scene.lore;
      const entries = pool.filter((entry) => (entry.position ?? 'after') === position);
      return buildDictionaryContext(entries, false) || NONE_PLACEHOLDER;
    })],
    [NOTES, chipFamilyValues(NOTES.token, () => scene.notes || NONE_PLACEHOLDER)],
    // Off or unknown reads as the uniform placeholder, so an affixed placement simply vanishes.
    [TIME, chipFamilyValues(TIME.token, (sel) => (scene.time
      ? formatStoryTime(scene.time.elapsed, scene.time.calendar, TIME_CLOCK_STYLES[sel.clock ?? ''] ?? 'daypart', sel.day !== 'noday')
      : NONE_PLACEHOLDER))],
    [WEATHER, chipFamilyValues(WEATHER.token, () => (scene.weather ? weatherLine(scene.weather, !!location?.sheltered) : NONE_PLACEHOLDER))],
    [LOCATION, scopedChipValues(LOCATION.token, {
      '': (opts) => buildLocationContext(location, opts),
      sublocations: (opts) => buildSublocationsContext(location, locations, opts),
      parent: (opts) => buildParentLocationContext(location, locations, opts),
      reachable: (opts) => buildReachableLocationsContext(location, locations, connections, opts),
      destinations: (opts) => buildDestinationsContext(location, locations, connections, opts, scene.canEnter),
      selected: (opts) => selectedLocationContext(scene, opts),
    })],
    [ENTITIES, scopedChipRuns(ENTITIES.token, entityScopes(scene, cast))],
    [INVENTORY, chipFamilyValues(INVENTORY.token, (sel) => buildInventoryContext(inventoryScene(scene), chipFormat(sel.format)))],
    [EFFECTS, chipFamilyValues(EFFECTS.token, (sel) => buildEffectsContext(effectsScene(scene), chipFormat(sel.format)))],
  ]);
  const familyOf = (key: string) => {
    const variable = variableForToken(key);
    return variable && families.get(variable);
  };
  return mapValues(withMarked((key) => {
    if (key === PLAYER_NAME_HEADER_KEY) return scene.playerName == null ? NO_PLAYER : scene.playerName.trim();
    return familyOf(key)?.(key);
  }, (key) => {
    const family = familyOf(key);
    return family ? readMarked(family, key) : undefined;
  }), (value) => scene.resolve(value));
}

/** The scene as the inventory block reads it; played entities own through the `you` owner (Q54). */
function inventoryScene(scene: ChipScene): InventoryScene {
  const { equipment } = scene;
  const played = new Set([scene.persona?.entity.id, ...(scene.playedEntities ?? []).map((e) => e.id)]);
  const owners = scene.presentIds.flatMap((id) => {
    const entity = played.has(id) ? undefined : scene.entities.find((e) => e.id === id);
    return entity ? [{ id, name: entity.name }] : [];
  });
  const balances: BalanceState = {
    instances: scene.itemInstances ?? [],
    placements: scene.placements ?? [],
    globalStats: scene.stats,
    // Played entities own through `you`.
    statsOf: (owner) => (owner.kind === 'you' ? (scene.playedStats ?? []).flatMap((part) => part.stats) : scene.ownedStats?.[owner.id] ?? []),
  };
  return {
    items: scene.items ?? [],
    instances: scene.itemInstances ?? [],
    currencies: scene.currencies,
    balanceOf: (currency, owner) => balanceOf(currency, owner, balances),
    runtimeItems: scene.runtimeItems,
    playerName: scene.playerName == null ? NO_PLAYER : scene.playerName.trim(),
    owners,
    location: scene.location,
    ...(equipment?.world.bodies?.length && {
      equipment: { slots: equipment.world.slots ?? [], slotsOf: (owner) => slotsInForce(equipment.world, owner, equipment.persona) },
    }),
  };
}

/** The player's own Effects lines, worded as the `<EFFECTS>` block words them; empty when they hold none. */
export function playerEffectLines(scene: ChipScene): string {
  return buildPlayerEffectLines(effectsScene(scene));
}

/** The scene as the Effects block reads it: the played entities' Effects are the player's, then the In Scene others'. */
function effectsScene(scene: ChipScene): EffectsScene {
  const played = [...new Set([scene.persona?.entity.id, ...(scene.playedEntities ?? []).map((e) => e.id)].filter((id): id is string => !!id))];
  const holders = scene.inSceneIds.flatMap((id) => {
    const entity = played.includes(id) ? undefined : scene.entities.find((e) => e.id === id);
    return entity ? [{ id, name: entity.name }] : [];
  });
  return {
    effects: scene.effects ?? [],
    items: scene.items ?? [],
    ledger: scene.modifierLedger,
    now: scene.gameTime ?? 0,
    player: { name: scene.playerName == null ? NO_PLAYER : scene.playerName.trim(), holderIds: played },
    holders,
  };
}

/** The scene's relationship ends, the played persona first. */
const sceneRelationshipCast = (scene: Pick<ChipScene, 'entities' | 'persona' | 'playedEntities'>) =>
  relationshipCast(scene.entities, scene.persona?.entity ?? null, scene.playedEntities);

/** The ids a relationship pulls into the known roster: the other end of each one that touches the played
 *  persona, Here or In Scene. */
export function knownPulledIds(scene: Pick<ChipScene, 'entities' | 'persona' | 'playedEntities' | 'presentIds' | 'inSceneIds'>): string[] {
  return pulledIdsOver(sceneRelationshipCast(scene), scene);
}

/** {@link knownPulledIds} over a cast already built. */
const pulledIdsOver = (cast: readonly Entity[], scene: Pick<ChipScene, 'persona' | 'presentIds' | 'inSceneIds'>) => {
  const personaId = scene.persona?.entity.id;
  return [...relatedIds(cast, [...(personaId ? [personaId] : []), ...scene.presentIds, ...scene.inSceneIds])];
};

/** The Entities chip's scope builders over one scene and its relationship ends. `listedIds` are the people here that
 *  the `involved` scope lists with no tie or mention. */
function entityScopes(
  scene: ChipScene, cast = sceneRelationshipCast(scene), listedIds: readonly string[] = scene.presentIds,
): Record<string, (opts: ContextOpts) => MarkedText> {
  const { location, locations, connections, entities, presentIds, placesOf, inSceneIds, inSceneNames = [], ownedTraits, ownedStats, strangerLabels } = scene;
  const outer = scene.outerScopeEntities ?? entities;
  // Roster precedence: here > sub-location > reachable > known. A character shows only in the highest scope
  // it belongs to, so the lower scopes drop the ids the higher ones list.
  const subIds = sublocationEntityIds(location, locations, connections, outer, placesOf);
  const nearbyIds = [...subIds, ...reachableEntityIds(location, locations, connections, outer, placesOf)];
  const reachableExclude = [...presentIds, ...subIds];
  const knownExclude = [...presentIds, ...nearbyIds];
  const pulledIds = pulledIdsOver(cast, scene);
  const personaRef: PersonaRef | undefined = scene.persona?.source === 'world' ? { source: 'world', entityId: scene.persona.entity.id } : undefined;
  // Each relationship prints once over the chain, and once over In Scene, which no default prompt pairs with it.
  // The Persona block heads both, so a line that touches the persona prints there alone.
  const personaId = scene.persona?.entity.id;
  const chainLines = relationshipLines(cast, [...knownExclude, ...knownEntityIds(location, locations, outer, pulledIds, personaRef)], personaId);
  const inSceneLines = relationshipLines(cast, inSceneIds, personaId);
  // Every scope renders each entity with its owned traits in force. The scene's owned stats go to every
  // scope, since Only With counts them; whether a scope lists them is `noStats`.
  // The Movement tags follow where each Unique entity stands, so every scope reads one map.
  const movementLabelsHere = scene.movement && movementLabels(scene.movement, presentIds, nearbyIds);
  const presence = presenceLinesOf(scene, nearbyIds, movementLabelsHere);
  const roster = (opts: ContextOpts, lines = chainLines) => ({
    ...opts, ownedTraits, ownedStats, relationshipLines: lines, strangerLabels, movementLabels: movementLabelsHere,
    presenceLines: opts.presence ? (opts.noMovement ? presence.untagged : presence.tagged) : undefined,
  });
  // Here and In Scene list stats unless the chip switches them off; the lower scopes only when it switches them on.
  const lowerOpts = (opts: ContextOpts) => ({ ...roster(opts), noStats: !opts.statsOn });
  const here = (opts: ContextOpts) => entityRosterRuns(presentIds, entities, roster(opts));
  const sublocations = (opts: ContextOpts) => sublocationEntityRuns(
    location, locations, connections, outer, placesOf, { ...lowerOpts(opts), excludeIds: presentIds },
  );
  const reachable = (opts: ContextOpts) => reachableEntityRuns(
    location, locations, connections, outer, placesOf, { ...lowerOpts(opts), excludeIds: reachableExclude },
  );
  const known = (opts: ContextOpts) => knownEntityRuns(
    location, locations, outer, { ...roster(opts), excludeIds: knownExclude, pulledIds, persona: personaRef },
  );
  // The Roster (Q43, Q48): the player's place in full, Nearby as summaries, the Elsewhere set one line each.
  // The chip's detail axes only lower a tier.
  const tieredScope = (tiers: () => RosterTiers) => (opts: ContextOpts): MarkedText => {
    const { hereIds, nearIds, farIds } = tiers();
    const base = roster(opts, relationshipLines(cast, [...hereIds, ...nearIds], personaId));
    if (opts.nameOnly) {
      const named = [entityRosterRuns(hereIds, entities, base), entityRosterRuns(nearIds, outer, base), entityRosterRuns(farIds, outer, base)];
      return joinScopeRuns(named, opts);
    }
    const listed = [
      entityRosterRuns(hereIds, entities, base),
      entityRosterRuns(nearIds, outer, { ...base, preferSummary: true, noStats: true }),
      presenceOneLinerRuns(farIds.filter((id) => passesOnlyWith(id, base)), outer, base),
    ].filter((part) => !isEmptyScope(textOf(part)));
    // Each entry ends its own line, so the tiers read as one list.
    return listed.length ? joinRuns(listed, '') : emptyRosterRuns(opts);
  };
  const rosterTiers = rosterTierIds(scene, nearbyIds, pulledIds, personaRef);
  const rosterScope = tieredScope(() => rosterTiers);
  const selected = (opts: ContextOpts): MarkedText => {
    const { selection } = scene;
    if (!selection) return rosterScope(opts);
    const picked = selection.records.flatMap((r) => (r.kind === 'entity' ? [r] : []));
    const tierIds = (tier: Tier) => picked.filter((r) => r.tier === tier).map((r) => r.id);
    // Each relationship prints once over the selected blocks, as over the chain.
    const lines = relationshipLines(cast, picked.map((r) => r.id), personaId);
    const base = { ...roster(opts, lines), nameOnly: false, preferSummary: false };
    const blocks = [
      entityRosterRuns(tierIds('full'), entities, base),
      entityRosterRuns(tierIds('summary'), entities, { ...base, preferSummary: true }),
      entityRosterRuns(tierIds('nameOnly'), entities, { ...base, nameOnly: true }),
    ];
    if (selection.oneLiners) {
      const kept = new Set([...presentIds, ...picked.map((r) => r.id)]);
      const broad = [...nearbyIds, ...knownEntityIds(location, locations, outer, pulledIds, personaRef)];
      const leftOut = [...new Set(broad)].filter((id) => !kept.has(id));
      blocks.push(presenceOneLinerRuns(leftOut, outer, base));
    }
    return joinScopeRuns(blocks, { ...opts, nameOnly: false });
  };
  return {
    '': here,
    sublocations,
    reachable,
    known,
    selected,
    roster: rosterScope,
    involved: tieredScope(() => involvedTierIds(scene, rosterTiers, listedIds, pulledIdsOver(cast, { ...scene, presentIds: [...listedIds] }))),
    inscene: (opts) => {
      const block = entityRosterRuns(inSceneIds, entities, roster(opts, inSceneLines));
      // A name with no entity record owns nothing, so a filter drops it.
      if (!opts.nameOnly || !inSceneNames.length || hasOnlyWith(opts)) return block;
      const names = inSceneNames.map((name) => mark(['content'], name));
      return joinRuns([...(textOf(block) === NONE_PLACEHOLDER ? [] : [block]), ...names], ', ');
    },
  };
}

/** Who a tiered scope lists, by detail: at the player's place, nearby, and farther away. */
interface RosterTiers {
  hereIds: string[];
  nearIds: string[];
  farIds: string[];
}

/** The ids of `records` that the scene's action or narration names. */
const mentionedIds = ({ mention }: ChipScene, records: readonly Entity[]): string[] => {
  if (!mention) return [];
  const ids = new Set(records.map((e) => e.id));
  const rows = [...records, ...(mention.former ?? []).filter((e) => ids.has(e.id))];
  return [...namedRecordIds(mention.action, rows), ...namedRecordIds(mention.narration, rows)];
};

/** The Roster's tiers cut to `listedIds`, whoever a relationship pulls in, and whoever the turn names. */
function involvedTierIds(scene: ChipScene, roster: RosterTiers, listedIds: readonly string[], pulledIds: readonly string[]): RosterTiers {
  const kept = new Set([...listedIds, ...pulledIds, ...mentionedIds(scene, scene.entities)]);
  const keep = (ids: string[]) => ids.filter((id) => kept.has(id));
  return { hereIds: keep(roster.hereIds), nearIds: keep(roster.nearIds), farIds: keep(roster.farIds) };
}

/** The Roster's tiers: the player's place (taking part first), Nearby, then the Elsewhere set in cast order. */
function rosterTierIds(
  scene: ChipScene, nearbyIds: readonly string[], pulledIds: readonly string[], personaRef: PersonaRef | undefined,
): RosterTiers {
  const { location, locations, presentIds, inSceneIds } = scene;
  const played = new Set([scene.persona?.entity.id, ...(scene.playedEntities ?? []).map((e) => e.id)]);
  const listable = (e: Entity) => !played.has(e.id) && !e.customPersona;
  const outer = (scene.outerScopeEntities ?? scene.entities).filter(listable);
  const hereSet = new Set(scene.entities.filter(listable).map((e) => e.id));
  const inScene = new Set(inSceneIds);
  const here = presentIds.filter((id) => hereSet.has(id));
  const hereIds = [...here.filter((id) => inScene.has(id)), ...here.filter((id) => !inScene.has(id))];
  const outerIds = new Set(outer.map((e) => e.id));
  const nearIds = [...new Set(nearbyIds)].filter((id) => outerIds.has(id) && !hereIds.includes(id));
  const taken = new Set([...hereIds, ...nearIds]);
  const elsewhere = new Set([
    ...knownEntityIds(location, locations, outer, [], personaRef),
    ...pulledIds,
    ...mentionedIds(scene, outer),
  ]);
  return { hereIds, nearIds, farIds: outer.filter((e) => elsewhere.has(e.id) && !taken.has(e.id)).map((e) => e.id) };
}

/** Every listed entity's Presence line, with and without its Movement tag: Here at the player's place, Nearby
 *  and Elsewhere with the place, Away with no Position. */
function presenceLinesOf(
  scene: ChipScene, nearbyIds: readonly string[], tags: Readonly<Record<string, string>> | undefined,
): { tagged: PresenceLines; untagged: PresenceLines } {
  const { locations, placesOf, presentIds } = scene;
  const here = new Set(presentIds);
  const nearby = new Set(nearbyIds);
  const placeName = (e: Entity) => {
    const id = placesOf(e)[0];
    return id ? locations.find((l) => l.id === id)?.name : undefined;
  };
  const tagged: Record<string, string> = {};
  const untagged: Record<string, string> = {};
  for (const e of [...scene.entities, ...(scene.outerScopeEntities ?? [])]) {
    if (e.id in untagged) continue;
    const place = placeName(e);
    const line = here.has(e.id) ? fixedEnglish('Here')
      : place && nearby.has(e.id) ? `${fixedEnglish('Nearby')} (${place})`
      : place ? `${fixedEnglish('Elsewhere')} (${place})`
      : fixedEnglish('Away, cannot appear');
    untagged[e.id] = line;
    tagged[e.id] = tags?.[e.id] ? `${line}, ${tags[e.id]}` : line;
  }
  return { tagged, untagged };
}

/** Each entity's Presence line in the scene, as the Entities chip prints it, and who stands nearby. */
export function scenePresence(scene: ChipScene): { lines: PresenceLines; nearbyIds: string[] } {
  const { location, locations, connections, placesOf } = scene;
  const outer = scene.outerScopeEntities ?? scene.entities;
  const nearbyIds = [
    ...sublocationEntityIds(location, locations, connections, outer, placesOf), ...reachableEntityIds(location, locations, connections, outer, placesOf),
  ];
  const tags = scene.movement && movementLabels(scene.movement, scene.presentIds, nearbyIds);
  return { lines: presenceLinesOf(scene, nearbyIds, tags).tagged, nearbyIds };
}

/** The parts of a `selected` scope that list something, as one block; names join as one list. */
function joinScopeRuns(parts: readonly MarkedText[], opts: ContextOpts): MarkedText {
  const filled = parts.filter((part) => !isEmptyScope(textOf(part)));
  return filled.length ? joinRuns(filled, opts.nameOnly ? ', ' : '\n') : emptyRosterRuns(opts);
}

const isEmptyScope = (text: string) => !text || text === NONE_PLACEHOLDER;

/** The Location chip's `selected` scope: the current location in full and each other selected place as a
 *  summary marked not here. With no selection, Current at the token's options, then Sub and Reachable as
 *  summaries (names under Name content) marked not here. */
function selectedLocationContext(scene: ChipScene, opts: ContextOpts): string {
  const { location, locations, connections, selection } = scene;
  if (selection) {
    const others = selection.records.flatMap((r) => {
      const place = r.kind === 'location' && r.id !== location?.id ? locations.find((l) => l.id === r.id) : undefined;
      return place ? [place] : [];
    });
    const selectedIds = new Set(selection.records.map((r) => r.id));
    const leftOut = selection.oneLiners
      ? nearbyPlaceList(location, locations, connections).filter((l) => l.id !== location?.id && !selectedIds.has(l.id)).map((l) => ({ ...l, aiSummary: oneLineSummary(l) }))
      : [];
    const parts = [
      buildLocationContext(location, { format: opts.format }),
      buildLocationList(others, { preferSummary: true, format: opts.format, notHere: true }),
      buildLocationList(leftOut, { preferSummary: true, format: opts.format, notHere: true }),
    ];
    return textOf(joinScopeRuns(parts.map((part) => runs(part)), {}));
  }
  const outerOpts = { ...opts, preferSummary: true, notHere: true };
  return textOf(joinScopeRuns([
    buildLocationContext(location, opts),
    buildSublocationsContext(location, locations, outerOpts),
    buildReachableLocationsContext(location, locations, connections, outerOpts),
  ].map((part) => runs(part)), opts));
}

/**
 * The scene-roster override for the Choices and re-roll prompts: every unscoped and `involved` Entities token,
 * built from who is in the scene in place of the location's roster. The same builder as `chipValues`, so the
 * override cannot spell a token the base values do not.
 */
export function sceneEntityChipValues(scene: ChipScene, sceneIds: string[]): ValueLookup {
  const { '': here } = entityScopes({ ...scene, presentIds: sceneIds });
  // Someone here but out of the scene still stands here, so `involved` keeps the true place roster for presence.
  const { involved } = entityScopes({ ...scene, inSceneIds: sceneIds }, undefined, sceneIds);
  return mapValues(scopedChipRuns(ENTITIES.token, { '': here, involved }), (value) => scene.resolve(value));
}

/** An entity's stats field in the scene, as the Entities chip's markdown form renders it, or '' when it holds
 *  none. An ad-hoc character, with no entity, holds none. */
export function entityStatsField(scene: ChipScene, entity: Entity | undefined): string {
  const stats = (entity && scene.ownedStats?.[entity.id]) ?? [];
  return entity && stats.length ? scene.resolve(ownedStatLines(entity, stats, 'markdown')) : '';
}
