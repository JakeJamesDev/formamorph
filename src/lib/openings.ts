import { OPENING_SCENE_CUE } from '@/components/game/GamePrompts';
import { i18n } from '@/i18n/instance';
import { daypartAt, daypartStartHour, storyMinute } from '@/lib/gameClock';
import { authoredStartWeather, fallbackWeather, type ResolvedStart } from '@/lib/weather';
import { canStartAt, idsAt, type PlacesOf } from '@/lib/entityPlaces';
import { playsOnlyWhenPicked } from '@/lib/entityRelationships';
import { locationRows } from '@/lib/locationTree';
import { startCandidates } from '@/lib/startingLocation';
import { randomUUID } from '@/lib/uuid';
import type { ResolvedPersona } from '@/lib/persona';
import type { Connection, Daypart, WeatherKind, Entity, GameLocation, Opening, OpeningKind, WorldOverview } from '@/types';

/**
 * Openings: the weighted list a playthrough starts from. Every rule lives here — which rows can be drawn,
 * the draw itself, the chance each row shows, and the patches the editor writes — so the pre-fill, the
 * page-one regenerate, the legacy start message and the Test Bench all read one answer.
 */

/** What a world with nothing to draw opens on. */
export const DEFAULT_OPENING: Opening = { id: 'default', text: OPENING_SCENE_CUE, kind: 'action' };

/** The hour a story drawn from `opening` starts at when the author set one: the row's Time, else the world's
 *  Default Time, stored as that daypart's start hour. Null leaves the opening-time pass to read page one. */
export function authoredStartHour(opening: Opening | null | undefined, overview: Overview): number | null {
  const part = opening?.time ?? overview?.defaultTime;
  return part ? daypartStartHour(part) : null;
}

/** Everything a New Game or a page-one redraw takes from the drawn Opening and the world: the authored start
 *  hour and weather. Each is null when nothing is authored. One function, so both callers resolve alike. */
export function resolveStart(opening: Opening | null | undefined, overview: Overview): ResolvedStart {
  return { startHour: authoredStartHour(opening, overview), weather: authoredStartWeather(opening, overview) };
}

/** The daypart and weather a Condition reads at the start of a story: the drawn Opening's, else the world's
 *  defaults, else the shipped start hour and the world's fallback weather (Q31). */
export function startRead(opening: Opening | null | undefined, overview: Overview): { daypart: Daypart; weather: WeatherKind } {
  const { startHour, weather } = startValues(opening, overview);
  return { daypart: daypartAt(0, startHour === null ? undefined : { startHour }), weather };
}

/** The start as the game holds it. An unauthored hour is null, and an unauthored weather is the world's fallback until
 *  the page-one read plans one from `startWeatherSet`. */
export function startValues(
  opening: Opening | null | undefined, overview: Overview,
): { startHour: number | null; weather: WeatherKind; startWeatherSet: boolean } {
  const { startHour, weather } = resolveStart(opening, overview);
  return { startHour, weather: weather ?? fallbackWeather(overview?.weather), startWeatherSet: weather !== null };
}

/** The story minute a game drawn from `opening` starts at. */
export function startMinute(opening: Opening | null | undefined, overview: Overview): number {
  const { startHour } = startValues(opening, overview);
  return storyMinute(0, startHour === null ? undefined : { startHour });
}

/** Writes the start of `opening` into the game. */
export function applyResolvedStart(
  opening: Opening | null | undefined, overview: Overview,
  set: { setStartHour: (hour: number | null) => void; setWeather: (weather: WeatherKind) => void; setStartWeatherSet: (set: boolean) => void },
): void {
  const { startHour, weather, startWeatherSet } = startValues(opening, overview);
  set.setStartHour(startHour);
  set.setWeather(weather);
  set.setStartWeatherSet(startWeatherSet);
}

/** Anything that carries openings: the world overview or an entity. An opening id is unique within its
 *  owner only, since a library entity added twice keeps its ids. */
export interface OpeningOwner {
  openings?: Opening[];
  openingWeights?: Record<string, number>;
  /** Either mark lets the owner's Self rows show and draw. */
  persona?: boolean;
  customPersona?: boolean;
  /** Reads only with `persona`. */
  personaOnly?: boolean;
}

/** One drawable row, its owner and its weight, always above 0. `ownerId` is the entity's id, or null for
 *  the world's and a location's rows. */
export interface PoolEntry {
  ownerId: string | null;
  /** The owning location's id, on a location's rows only. */
  locationId?: string;
  opening: Opening;
  weight: number;
}

type Overview = WorldOverview | null | undefined;
type MaybeOwner = OpeningOwner | null | undefined;

/** Whether this owner has written an opening that can draw. Weight 0 benches one row, so it still counts
 *  here; a Self row counts only on an owner that can own Self rows, and an Others row not on one whose
 *  Others rows never draw. */
export function hasAuthoredOpenings(owner: MaybeOwner): boolean {
  return (owner?.openings ?? []).some((o) => o.text.trim().length > 0
    && (o.self ? canOwnSelfOpenings(owner) : !othersNeverDraw(owner)));
}

/** Whether an owner's Self rows exist for the editor and the draw: only a Persona or the Custom Persona entity
 *  has any. */
export const canOwnSelfOpenings = (owner: MaybeOwner): boolean => !!owner?.persona || !!owner?.customPersona;

/** A library entity's openings as its editor shows them: its world marks mean nothing, and Self rows need the Persona mark. */
export const libraryOpenings = <T extends OpeningOwner & { customPersona?: boolean; personaOnly?: boolean }>(entity: T) =>
  ({ owner: { ...entity, customPersona: false, personaOnly: false }, showSelf: !!entity.persona });

/** Whether a world entity's Others rows can never come up, picked or not: played, it is the player; unpicked,
 *  it is absent. A library entity's marks mean nothing, so never ask this of one. */
export const othersNeverDraw = (owner: MaybeOwner): boolean => !!owner && playsOnlyWhenPicked(owner);

/** A row's relative weight: 1 unless the author set one. Negatives count as 0. */
export function openingWeight(weights: Record<string, number> | undefined, id: string): number {
  const w = weights?.[id];
  return typeof w === 'number' && Number.isFinite(w) ? Math.max(0, w) : 1;
}

/** The Others rows of one owner that can come up, or its Self rows with `self`, with their weights. A blank
 *  or benched row never draws. */
function drawable(owner: MaybeOwner, ownerId: string | null, self = false): PoolEntry[] {
  if (self && !canOwnSelfOpenings(owner)) return [];
  return (owner?.openings ?? [])
    .filter((o) => o.text.trim() && !!o.self === self)
    .map((opening) => ({ ownerId, opening, weight: openingWeight(owner?.openingWeights, opening.id) }))
    .filter((e) => e.weight > 0);
}

/** A location's rows, keyed as the location's. A location has no Self rows. */
const locationEntries = (location: GameLocation | undefined): PoolEntry[] =>
  (location ? drawable(location, null).map((e) => ({ ...e, locationId: location.id })) : []);

/** What a new playthrough's pool reads: the world, its authored entities and locations, and the chosen
 *  starting location. */
export interface PoolSources {
  overview: Overview;
  entities?: readonly Entity[];
  locations?: readonly GameLocation[];
  startingLocationId?: string | null;
  /** Where each of `entities` stands when the story opens. Absent, `passes` alone judges who is there. */
  placesOf?: PlacesOf;
  /** Whether a row may draw. Each step of the order looks at the rows that pass. Absent, every row may. */
  passes?: (row: PoolEntry) => boolean;
  /** The library entities the player picked at Enter World. */
  picked?: readonly Entity[];
  /** The entity the player plays, whose Self rows replace the pool. */
  persona?: ResolvedPersona | null;
  /** The world's Custom Persona entity, whose Self rows stand in under a library persona that has none. */
  customPersona?: Entity | null;
}

/** The Self rows that replace the pool: the played entity's, or the Custom Persona entity's under a library
 *  persona with none, or with no persona (a reference that no longer resolves plays as None). Under None the
 *  played entity is the Custom Persona entity. */
function personaSelfRows(persona: ResolvedPersona | null | undefined, customPersona: Entity | null | undefined): PoolEntry[] {
  const own = persona ? drawable(persona.entity, persona.entity.id, true) : [];
  if (own.length || persona?.source === 'world' || persona?.source === 'custom' || !customPersona) return own;
  return drawable(customPersona, customPersona.id, true);
}

const selfOnly = (owner: Entity | null | undefined): OpeningOwner | null =>
  (owner ? { ...owner, openings: owner.openings?.filter((o) => o.self) } : null);

/**
 * The rows a new playthrough draws from. The persona's Self rows replace everything else; then picked
 * entities with a drawable row do; otherwise the world's own rows, then the starting location's own (never
 * a parent's), then those of the authored entities present there, in cast order. Self rows draw only as the
 * persona's own, or as the Custom Persona entity's in its place.
 */
export function openingPool({
  overview, entities = [], locations = [], startingLocationId, placesOf, passes = () => true, picked = [], persona, customPersona,
}: PoolSources): PoolEntry[] {
  // A world with no authored opening anywhere plays the default, whatever a picked entity brings. The played
  // entity's Others rows never draw, so only its Self rows and the Custom Persona entity's count.
  const sources = [overview, ...entities, ...locations, selfOnly(persona?.entity), selfOnly(customPersona)];
  if (!sources.some(hasAuthoredOpenings)) return [];
  const selfRows = personaSelfRows(persona, customPersona).filter(passes);
  if (selfRows.length) return selfRows;
  const pickedRows = picked.flatMap((e) => drawable(e, e.id)).filter(passes);
  if (pickedRows.length) return pickedRows;
  const present = placesOf && new Set(idsAt(startingLocationId, entities, placesOf));
  return [
    ...drawable(overview, null),
    ...locationEntries(locations.find((l) => l.id === startingLocationId)),
    ...entities.filter((e) => !present || present.has(e.id)).flatMap((e) => drawable(e, e.id)),
  ].filter(passes);
}

const poolWeight = (pool: readonly PoolEntry[]) => pool.reduce((sum, e) => sum + e.weight, 0);

/** Each row's chance of being drawn from the whole pool, as a percentage, in pool order. */
export function poolChances(pool: readonly PoolEntry[]): number[] {
  const total = poolWeight(pool);
  return pool.map((e) => (total > 0 ? (e.weight / total) * 100 : 0));
}

/** A drawn row, without the weight that drew it. */
export type DrawnOpening = Pick<PoolEntry, 'ownerId' | 'opening' | 'locationId'>;

const drawnRow = ({ ownerId, opening, locationId }: PoolEntry): DrawnOpening =>
  ({ ownerId, opening, ...(locationId !== undefined && { locationId }) });

/** One row by weight, or the default when the pool is empty. `random` returns a number in [0, 1). */
export function drawPoolEntry(pool: readonly PoolEntry[], random: () => number): DrawnOpening {
  if (poolWeight(pool) <= 0) return { ownerId: null, opening: DEFAULT_OPENING };
  return drawnRow(drawEntry(pool, random));
}

/** One opening by weight, or the default when the pool is empty. `random` returns a number in [0, 1). */
export function drawOpening(pool: readonly PoolEntry[], random: () => number): Opening {
  return drawPoolEntry(pool, random).opening;
}

/** The entity that owns a drawn row, among `entities`, the played persona and the Custom Persona entity, or
 *  null for the world's own row. */
export function openingOwner(
  ownerId: string | null, entities: readonly Entity[], persona?: ResolvedPersona | null, customPersona?: Entity | null,
): Entity | null {
  if (ownerId == null) return null;
  return [...entities, persona?.entity, customPersona].find((e) => e?.id === ownerId) ?? null;
}

/** One row by weight from a pool that has weight to draw. */
function drawEntry(pool: readonly PoolEntry[], random: () => number): PoolEntry {
  let r = random() * poolWeight(pool);
  for (const e of pool) {
    r -= e.weight;
    if (r < 0) return e;
  }
  return pool[pool.length - 1];
}

/** What the shown list records a row under: owner plus opening id, since ids repeat across owners. A
 *  location's key is its own kind, so an entity and a location that share an id never collide. */
const openingKey = (ownerId: string | null, openingId: string, locationId?: string) =>
  JSON.stringify(locationId === undefined ? [ownerId, openingId] : ['location', locationId, openingId]);

export const poolKey = (entry: PoolEntry): string => openingKey(entry.ownerId, entry.opening.id, entry.locationId);

/** One draw and the shown list after it: row keys in the order the session showed them, newest last. */
export interface UnseenDraw extends DrawnOpening {
  shown: string[];
}

/**
 * One opening by weight from the rows the session has not shown. When every row has been shown the set
 * starts over, keeping only the one on screen so the next draw still differs from it. A pool of one has
 * nothing else to give and returns its row again.
 */
export function drawUnseenOpening(pool: readonly PoolEntry[], shown: readonly string[], random: () => number): UnseenDraw {
  if (poolWeight(pool) <= 0) return { ownerId: null, opening: DEFAULT_OPENING, shown: [...shown] };
  let seen = shown.filter((key) => pool.some((e) => poolKey(e) === key));
  let unseen = pool.filter((e) => !seen.includes(poolKey(e)));
  if (unseen.length === 0) {
    seen = seen.slice(-1);
    unseen = pool.filter((e) => !seen.includes(poolKey(e)));
    if (unseen.length === 0) return { ...drawnRow(pool[0]), shown: seen };
  }
  const entry = drawEntry(unseen, random);
  return { ...drawnRow(entry), shown: [...seen, poolKey(entry)] };
}

/** The world's own row an editor run opens on: its heaviest Opening Action, the first on a tie. Null when the
 *  world's drawable rows are all narrations; the default when it has no drawable row. */
export function heaviestWorldOpening(overview: Overview): Opening | null {
  const rows = drawable(overview, null);
  if (!rows.length) return DEFAULT_OPENING;
  const actions = rows.filter((e) => e.opening.kind === 'action');
  return actions.reduce<PoolEntry | null>((best, e) => (best && best.weight >= e.weight ? best : e), null)?.opening ?? null;
}

/** The opening a new playthrough of this world starts on. */
export function resolveOpening(overview: Overview, random: () => number = Math.random): Opening {
  return drawOpening(openingPool({ overview, placesOf: () => [] }), random);
}

/** Each of one owner's rows' chance of being drawn from that owner's list, as a percentage keyed by id. Self
 *  rows share among the owner's Self rows, Others rows among its Others rows. */
export function openingChances(owner: MaybeOwner): Record<string, number> {
  const out: Record<string, number> = {};
  for (const o of owner?.openings ?? []) out[o.id] = 0;
  for (const self of [false, true]) {
    const pool = drawable(owner, null, self);
    const chances = poolChances(pool);
    pool.forEach((e, i) => { out[e.opening.id] = chances[i]; });
  }
  return out;
}

// ── Editor view ───────────────────────────────────────────────────────────────

/** One row as an editor shows it. A null chance marks a row outside the pool the chances describe. */
export interface EditorOpeningRow {
  opening: Opening;
  /** The row's place in its owner's list, which a filtered list keeps. */
  index: number;
  weight: number;
  chance: number | null;
  /** An Others row on an owner whose Others rows no pool ever holds. Its chance is null. */
  neverDraws: boolean;
}

/** One owner's rows in the world panel. The world's own group has neither an entity nor a location. */
export interface EditorOpeningGroup {
  entity: Entity | null;
  location?: GameLocation;
  name: string;
  rows: EditorOpeningRow[];
  /** The rows include Self rows, and each card sets Others or Self. */
  showSelf: boolean;
  /** Shows Others rows that never come up: an entity at no starting location at any such row's start hour, or a
   *  location that is no starting location. */
  atNoStart: boolean;
}

export interface OpeningsEditorView {
  /** Where a new game may begin, resolved as the start of play resolves it. */
  starts: GameLocation[];
  /** The world has several starts, so only Self rows carry a chance. */
  allLocations: boolean;
  /** The lone start the chances describe. Null with several starts and in a world with no locations. */
  startId: string | null;
  groups: EditorOpeningGroup[];
  /** A game starts on the default opening somewhere the view covers: a start whose pool is empty. */
  defaultOpening: boolean;
  /** Those starts, in start order. Empty in a world with no locations. */
  defaultStarts: GameLocation[];
}

export interface OpeningsEditorSources {
  overview: Overview;
  entities: readonly Entity[];
  locations: readonly GameLocation[];
  connections: readonly Connection[];
}

/** The owner's shown rows (Self rows only with `showSelf`), each numbered by its place among every row. */
const editorRows = (
  owner: OpeningOwner, chanceOf: (opening: Opening) => number | null, showSelf = false,
): EditorOpeningRow[] =>
  (owner.openings ?? []).flatMap((opening, index) => {
    if (opening.self && !showSelf) return [];
    const neverDraws = othersNeverDraw(owner) && !opening.self;
    return [{
      opening,
      index,
      weight: openingWeight(owner.openingWeights, opening.id),
      chance: neverDraws ? null : chanceOf(opening),
      neverDraws,
    }];
  });

/** One owner's rows with chances within its own list, for an entity's Openings tab. Self rows show only
 *  with `showSelf`. */
export function ownerOpeningRows(owner: OpeningOwner, showSelf = canOwnSelfOpenings(owner)): EditorOpeningRow[] {
  const chances = openingChances(owner);
  return editorRows(owner, (o) => chances[o.id] ?? 0, showSelf);
}

/**
 * Every opening in the world grouped by owner: the world's rows first, then each location with openings, in
 * the location tree's order, then each authored entity that has openings to show, in cast order.
 *
 * Every group shows, with the badge on rows no start reaches. With several starts an Others row has no chance,
 * since no one pool describes it. With a lone start it is the row's share of that start's pool. An entity's Others
 * row is in a start's pool only where the schedules can put the entity at the row's hour. A Self row's
 * chance is its share of its owner's Self rows either way.
 */
export function openingsEditorView({ overview, entities, locations, connections }: OpeningsEditorSources): OpeningsEditorView {
  const starts = startCandidates(locations);
  const allLocations = starts.length > 1;
  const startId = allLocations ? null : starts[0]?.id ?? null;
  // The cast as play resolves it: never an entity that plays only when picked.
  const cast = entities.filter((e) => !othersNeverDraw(e));
  const byId = new Map(cast.map((e) => [e.id, e]));
  const drawsAt = (e: Entity, opening: Opening, place: string | null) =>
    place !== null && canStartAt(e, { locations, connections }, place, startMinute(opening, overview));
  const poolAt = (startingLocationId: string | null) => openingPool({
    overview,
    entities: cast,
    locations,
    startingLocationId,
    passes: ({ ownerId, opening }) => {
      const owner = ownerId === null ? null : byId.get(ownerId);
      return !owner || drawsAt(owner, opening, startingLocationId);
    },
  });
  const pool = poolAt(startId);
  const chances = poolChances(pool);
  const shares = new Map(pool.map((e, i) => [poolKey(e), chances[i]]));
  const othersChance = (key: string, drawsHere: boolean) => (allLocations || !drawsHere ? null : shares.get(key) ?? 0);

  const entityGroup = (e: Entity): EditorOpeningGroup => {
    const showSelf = canOwnSelfOpenings(e);
    const own = openingChances(e);
    const rows = editorRows(
      e, (o) => (o.self ? own[o.id] ?? 0 : othersChance(openingKey(e.id, o.id), drawsAt(e, o, startId))), showSelf,
    );
    const others = rows.filter((r) => !r.opening.self);
    return {
      entity: e,
      name: e.name,
      rows,
      showSelf,
      atNoStart: !othersNeverDraw(e) && others.length > 0
        && !others.some((r) => starts.some((l) => drawsAt(e, r.opening, l.id))),
    };
  };

  const locationGroup = (l: GameLocation): EditorOpeningGroup => {
    const rows = editorRows(l, (o) => othersChance(openingKey(null, o.id, l.id), l.id === startId));
    return {
      entity: null, location: l, name: l.name, rows, showSelf: false,
      atNoStart: rows.length > 0 && !starts.some((s) => s.id === l.id),
    };
  };

  const defaultStarts = starts.filter((l) => poolAt(l.id).length === 0);
  return {
    starts,
    allLocations,
    startId,
    groups: [
      {
        entity: null, name: overview?.name ?? '',
        rows: editorRows(overview ?? {}, (o) => othersChance(openingKey(null, o.id), true)),
        showSelf: false, atNoStart: false,
      },
      ...locationRows([...locations]).map(({ location }) => location).map(locationGroup).filter((g) => g.rows.length > 0),
      ...entities.map(entityGroup).filter((g) => g.rows.length > 0),
    ],
    defaultOpening: starts.length === 0 ? pool.length === 0 : defaultStarts.length > 0,
    defaultStarts,
  };
}

/** Every row's text, drawable or not — what chip priming, placement letters and the World Doctor scan. */
export function openingTexts(owner: MaybeOwner): string[] {
  return (owner?.openings ?? []).map((o) => o.text).filter(Boolean);
}

/** The owner's rows under fresh ids, with the weights re-keyed to follow them. Empty for an owner with none. */
export const remintOpenings = (owner: OpeningOwner): OpeningOwner => remintOpeningIds(owner).carried;

/** {@link remintOpenings}, with each old Opening id's new one, so an Opening Condition on them can follow. */
export function remintOpeningIds(owner: OpeningOwner): { carried: OpeningOwner; ids: ReadonlyMap<string, string> } {
  if (!owner.openings?.length) return { carried: {}, ids: new Map() };
  const idMap = new Map(owner.openings.map((o) => [o.id, randomUUID()] as const));
  const weights = Object.fromEntries(Object.entries(owner.openingWeights ?? {})
    .flatMap(([id, w]) => (idMap.has(id) ? [[idMap.get(id) as string, w]] : [])));
  return {
    carried: { openings: owner.openings.map((o) => ({ ...o, id: idMap.get(o.id) as string })), openingWeights: weightsOrAbsent(weights) },
    ids: idMap,
  };
}

/** An absent map already means every weight is 1, so an empty one is stored as absent. */
const weightsOrAbsent = (weights: Record<string, number>) => (Object.keys(weights).length ? weights : undefined);

// eslint-disable-next-line no-restricted-syntax -- a find-bar key prefix
const FIELD_KEY_PREFIX = 'openings:';

/** The find bar's target key for one row. */
export const openingFieldKey = (id: string): string => `${FIELD_KEY_PREFIX}${id}`;

/** True for a find-bar key naming an opening row. */
export const isOpeningFieldKey = (key: string | undefined): boolean => !!key?.startsWith(FIELD_KEY_PREFIX);

// ── Editor patches ────────────────────────────────────────────────────────────

/** Appends an empty Opening Action under a fresh id. */
export function addOpening(owner: OpeningOwner): OpeningOwner {
  return { openings: [...(owner.openings ?? []), { id: randomUUID(), text: '', kind: 'action' }] };
}

/** Removes the row and its weight. */
export function removeOpening(owner: OpeningOwner, id: string): OpeningOwner {
  const { [id]: _drop, ...weights } = owner.openingWeights ?? {};
  return {
    openings: (owner.openings ?? []).filter((o) => o.id !== id),
    openingWeights: weightsOrAbsent(weights),
  };
}

/** The name of a row, or null where it has none: absent and blank read alike. */
export const openingName = (opening: Pick<Opening, 'name'>): string | null => opening.name?.trim() || null;

/** A row's label in the editor: its name, else "Owner · Opening N", N being its place in the owner's list from 1.
 *  `ownerName` is the entity's or location's name, "World" for the world's own. Code never sees the fallback. */
export const openingLabel = (opening: Pick<Opening, 'name'>, ownerName: string, index: number): string => {
  const named = openingName(opening);
  if (named) return named;
  const owner = ownerName.trim();
  return owner
    ? i18n.t(($) => $.game.openings.ownerRow, { owner, number: index + 1 })
    : i18n.t(($) => $.game.openings.unnamedOwnerRow, { number: index + 1 });
};

/** Whether another row of this owner, Self rows included, already has `name`. Case-sensitive; blank never clashes. */
export function openingNameTaken(owner: OpeningOwner, id: string, name: string): boolean {
  const wanted = name.trim();
  return wanted !== '' && (owner.openings ?? []).some((o) => o.id !== id && openingName(o) === wanted);
}

/** Sets one row's name, trimmed; blank is stored as absent. A name another row of the owner has changes nothing. */
export function setOpeningName(owner: OpeningOwner, id: string, name: string): OpeningOwner {
  const next = name.trim();
  if (openingNameTaken(owner, id, next)) return { openings: owner.openings ?? [] };
  return {
    openings: (owner.openings ?? []).map((o) => {
      if (o.id !== id) return o;
      const { name: _drop, ...rest } = o;
      return next ? { ...rest, name: next } : rest;
    }),
  };
}

/** Replaces one row's text. */
export function setOpeningText(owner: OpeningOwner, id: string, text: string): OpeningOwner {
  return { openings: (owner.openings ?? []).map((o) => (o.id === id ? { ...o, text } : o)) };
}

/** Sets whether one row opens as a Player Action or as Narration. */
export function setOpeningKind(owner: OpeningOwner, id: string, kind: OpeningKind): OpeningOwner {
  return { openings: (owner.openings ?? []).map((o) => (o.id === id ? { ...o, kind } : o)) };
}

/** Sets one row's Time; absent is stored as absent, which reads the world's Default Time. */
export function setOpeningTime(owner: OpeningOwner, id: string, time: Daypart | null): OpeningOwner {
  return {
    openings: (owner.openings ?? []).map((o) => {
      if (o.id !== id) return o;
      const { time: _drop, ...rest } = o;
      return time ? { ...rest, time } : rest;
    }),
  };
}

/** Sets one row's Weather; absent is stored as absent, which reads the world's Default Weather. */
export function setOpeningWeather(owner: OpeningOwner, id: string, weather: WeatherKind | null): OpeningOwner {
  return {
    openings: (owner.openings ?? []).map((o) => {
      if (o.id !== id) return o;
      const { weather: _drop, ...rest } = o;
      return weather ? { ...rest, weather } : rest;
    }),
  };
}

/** Marks one row Self or Others; Others is stored as absent. */
export function setOpeningSelf(owner: OpeningOwner, id: string, self: boolean): OpeningOwner {
  return {
    openings: (owner.openings ?? []).map((o) => {
      if (o.id !== id) return o;
      const { self: _drop, ...others } = o;
      return self ? { ...others, self: true } : others;
    }),
  };
}

/** Stores a weight only when it differs from the default of 1. */
export function setOpeningWeight(owner: OpeningOwner, id: string, weight: number): OpeningOwner {
  const weights = { ...(owner.openingWeights ?? {}) };
  if (weight === 1) delete weights[id];
  else weights[id] = weight;
  return { openingWeights: weightsOrAbsent(weights) };
}

/** Moves the row at `from` to `to`; weights key by id, so they follow. */
export function moveOpening(owner: OpeningOwner, from: number, to: number): OpeningOwner {
  const next = [...(owner.openings ?? [])];
  const [row] = next.splice(from, 1);
  if (row) next.splice(to, 0, row);
  return { openings: next };
}
