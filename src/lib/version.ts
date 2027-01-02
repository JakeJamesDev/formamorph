import { randomUUID } from "@/lib/uuid";
import type {
  BodyRuntime, BodySourceOn, BodyTraitOn, World, SaveObject, Stat, StatGroup, GameState, Trait, TraitGroup, Entity, PlayerStat, Connection, ConnectionLeg, GameLocation, Placeholder, PlaceholderValue,
  Opening, Condition, EntityStart, ScheduleRow, Traversable, SavedAppliedValues,
} from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import { holdsStartList } from './customPersona';
import { namedPlacesOf, withoutMembership } from './entityPlaces';
import { isImplicitPair, parentIndex } from './locationGraph';
import { LEGACY_DEFAULT_AVATAR_VALUES, migrateLegacyPlayerAvatar, type LegacyCharacterData } from './legacyVrm';
import { autoBindLegacyBodyStats, migrateMorphBindingList, migrateStatListMorphBindings } from './bodyMorphs';
import { appendCurrentToHistory } from './turnHistory';
import { migrateGlobalFields } from './globalSaveFields';
import { readOpeningRecord } from './openingRecord';
import { DEFAULT_AVATAR_ID } from './defaultAvatar';
import { migrateEntityImages } from './entityImages';
import { migrateLocationImages } from './locationImages';
import { normalizeLinkedItem } from './contentLink';
import { migrateStatLookups } from './statLookupMigration';
import { migrateStatCodeRoutes } from './statCodeRoutes';
import { migrateEntityScriptText, migrateWorldScriptText } from './scriptTextMigration';
import { migrateActionListKeys, migrateItemInstanceKeys, migrateMessageInstanceKeys, migrateSentActionKeys } from './itemInstanceKeys';
import { migrateStatBoxes, migrateStatLinkBoxes, type OriginalOf } from './scripts';
import { allPlaceholders, placeholderOwners, type PlaceholderHomesWorld } from './placeholderHomes';
import { blueprintItemIds, offeredWorldTraits } from './traitTree';
import { mergeDuplicateStatLinks, mergeStatBlueprintsGroups, statBlueprintIds } from './statLinks';
import { firstRoutine } from './entityKind';
import { migrateGalleriesToMediaList } from './mediaGallery';
import { migrateOtherImagesToMediaList } from './mediaImages';
import { migrateSoundsToMediaList } from './mediaSounds';
import { withoutStamp } from './contentStamp';
import { foldMemoryChanges, type TextRewrite } from './turnTextEdits';
import { migrateTimedRows } from './timedRowMigration';
import { migrateItemRows } from './itemRowMigration';
import { migrateOptionRows } from './optionRowMigration';
import { migrateTraitListRows, migrateTraitRows, migrateEntityTraitRows } from './traitRowMigration';
import { migrateEntityStatToggles, migrateStatToggles } from './statToggleMigration';
import { savedRecordCopies } from './traitCopies';
import { APP_VERSION } from './appVersion';

export { APP_VERSION };

/** The era of pre-2.0 files: worlds had no `version`; saves used the numeric `version: 2`. */
export const LEGACY_VERSION = '1.2';

/** Optional self-identifying tag stamped on exported files. `dictionary` (see `dictionaryFile.ts`) is
 *  load-bearing; `world`/`save` are additive labels — import still works without them (structural
 *  detection stays authoritative), they just enable friendlier "wrong file" messages. */
// eslint-disable-next-line no-restricted-syntax -- file kind id
export const WORLD_FILE_KIND = 'world';
// eslint-disable-next-line no-restricted-syntax -- file kind id
export const SAVE_FILE_KIND = 'save';

/** Audience-based description rename: old key → new key (entities and locations). */
const DESCRIPTION_KEY_RENAMES: Record<string, string> = {
  inGameDescription: 'playerDescription',
  detailedDescription: 'aiDescription',
};

/** Rename legacy description keys on one item; idempotent, prefers an already-present new key. */
function renameDescriptionKeys(item: Record<string, unknown>): Record<string, unknown> {
  const next = { ...item };
  for (const [oldKey, newKey] of Object.entries(DESCRIPTION_KEY_RENAMES)) {
    if (oldKey in next) {
      if (next[newKey] === undefined) next[newKey] = next[oldKey];
      delete next[oldKey];
    }
  }
  return next;
}

/** Apply the description rename across an entities/locations array (leaves non-arrays untouched). */
function renameItemDescriptions(items: unknown): unknown {
  if (!Array.isArray(items)) return items;
  return items.map((it) =>
    it && typeof it === 'object' ? renameDescriptionKeys(it as Record<string, unknown>) : it,
  );
}

/** Copy a trait's single legacy `description` — which v1.2 showed to both player and AI — into both
 *  `playerDescription` and `aiDescription` (idempotent, prefers an already-present new key). */
function renameTraitDescriptions(items: unknown): unknown {
  if (!Array.isArray(items)) return items;
  return items.map((it) => {
    if (!it || typeof it !== 'object' || !('description' in it)) return it;
    const { description, ...rest } = it as Record<string, unknown>;
    return {
      ...rest,
      playerDescription: rest.playerDescription ?? description,
      aiDescription: rest.aiDescription ?? description,
    };
  });
}

/**
 * Fold the legacy flat `dictionary` into a single "Default" book (`dictionaries`). Idempotent: if
 * `dictionaries` already exists it is kept (and any stray `dictionary` dropped); otherwise the old
 * entries — positions preserved — become one enabled "Default" book. Always leaves at least one book.
 * This shape change is deliberately NOT version-gated: shipped 2.x worlds carry `version === APP_VERSION`
 * yet predate the book model, so the fold must also run on already-current worlds.
 */
function foldDictionaryIntoBooks(world: Record<string, unknown>): void {
  if (Array.isArray(world.dictionaries)) {
    delete world.dictionary; // drop a stray legacy key if both somehow present
    if ((world.dictionaries as unknown[]).length === 0) {
      // eslint-disable-next-line i18next/no-literal-string -- a migration gives the same result on every thread and in every UI Language
      world.dictionaries = [{ id: randomUUID(), name: 'Default', enabled: true, entries: [] }];
    }
    return;
  }
  const entries = Array.isArray(world.dictionary) ? world.dictionary : [];
  // eslint-disable-next-line i18next/no-literal-string -- a migration gives the same result on every thread and in every UI Language
  world.dictionaries = [{ id: randomUUID(), name: 'Default', enabled: true, entries }];
  delete world.dictionary;
}

/**
 * Fold every entity's legacy single `image` into the `images` gallery and wrap each data string as an image.
 * Deliberately NOT version-gated, for the same reason as `foldDictionaryIntoBooks`: shipped worlds carry
 * `version === APP_VERSION` yet predate the gallery or the image object, so this must also run on
 * already-current worlds.
 */
function migrateEntityGalleries(world: Record<string, unknown>): void {
  if (!Array.isArray(world.entities)) return;
  world.entities = world.entities.map((e) =>
    e && typeof e === 'object' ? migrateEntityImages(e as Record<string, unknown>) : e,
  );
}

/** Move every location's pre-gallery `backgroundImage` into slot 0 of `images` (Q47). Not version-gated, like
 *  the entity fold: worlds stamped with the current version still carry the old field. */
function migrateLocationGalleries(world: Record<string, unknown>): void {
  if (!Array.isArray(world.locations)) return;
  world.locations = world.locations.map((l) =>
    l && typeof l === 'object' ? migrateLocationImages(l as Record<string, unknown>) : l,
  );
}

/**
 * Flip location-owned presence to entity-owned membership (ADR-0003): every id a location listed becomes a
 * location id on that entity, and the location-side list is dropped. Reads both the current `entities` key
 * and the pre-audience-split `entity` alias, which migration never folded. Ids naming no entity are dropped
 * rather than carried — the AI feed already skipped them, and an entity-side list has nowhere to put them.
 *
 * Idempotent: a world whose locations no longer carry a roster contributes nothing, so a second run leaves
 * the memberships exactly as the first left them. Deliberately NOT version-gated, for the same reason as
 * `foldDictionaryIntoBooks`: shipped 2.x worlds carry `version === APP_VERSION` yet predate the flip.
 */
function flipEntityLocationMembership(world: Record<string, unknown>): void {
  // Both arrays are required before anything is stripped: a world with rosters but no entities array has
  // nowhere to move them to, and stripping first would delete the only copy.
  if (!Array.isArray(world.locations) || !Array.isArray(world.entities)) return;
  const membership = new Map<string, string[]>();
  world.locations = world.locations.map((raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    const { entities, entity, ...rest } = raw as Record<string, unknown> & { id?: string };
    const listed = [...(Array.isArray(entities) ? entities : []), ...(Array.isArray(entity) ? entity : [])];
    if (rest.id) {
      for (const id of listed) {
        if (typeof id !== 'string') continue;
        const at = membership.get(id) ?? [];
        at.push(rest.id);
        membership.set(id, at);
      }
    }
    return rest;
  });
  if (membership.size === 0) return;
  world.entities = world.entities.map((raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    const e = raw as Record<string, unknown> & { id?: string; locations?: unknown };
    const added = e.id ? membership.get(e.id) ?? [] : [];
    if (added.length === 0) return raw;
    const existing = Array.isArray(e.locations) ? (e.locations as string[]) : [];
    return { ...e, locations: [...new Set([...existing, ...added])] };
  });
}

/**
 * Convert the legacy per-location `connections` name lists into world-level Connection records (ADR-0002),
 * pair-merged: a pair each side declared becomes one two-way record, a pair only one side declared becomes a
 * one-way record from the declaring end, and a name matching no location is dropped (it reached nowhere
 * before, and a record needs two real endpoints). Names match case-insensitively on the trimmed name, the
 * same way the old destinations builder resolved them, so effective navigation is unchanged by the move —
 * which is also why a one-sided declaration between tree-adjacent locations is recorded two-way (see below).
 *
 * Idempotent: a world whose locations no longer carry name lists produces no records and leaves the existing
 * `connections` array alone. Deliberately NOT version-gated, for the same reason as `foldDictionaryIntoBooks`:
 * shipped 2.x worlds carry `version === APP_VERSION` yet predate the records.
 */
function migrateLocationConnections(world: Record<string, unknown>): void {
  if (!Array.isArray(world.locations)) return;
  const byLowerName = new Map<string, string>();
  for (const raw of world.locations) {
    const loc = raw as { id?: unknown; name?: unknown } | null;
    if (loc && typeof loc.id === 'string' && typeof loc.name === 'string') {
      byLowerName.set(loc.name.trim().toLowerCase(), loc.id);
    }
  }
  // Declared direction pairs, keyed by ordered `from|to`, so the reciprocal lookup is one probe per name.
  const declared = new Set<string>();
  world.locations = world.locations.map((raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    const { connections, ...rest } = raw as Record<string, unknown> & { id?: string };
    if (!Array.isArray(connections)) return raw; // nothing to move — keep the reference
    if (typeof rest.id === 'string') {
      for (const name of connections) {
        if (typeof name !== 'string') continue;
        const to = byLowerName.get(name.trim().toLowerCase());
        if (to && to !== rest.id) declared.add(`${rest.id}|${to}`);
      }
    }
    return rest;
  });
  if (declared.size === 0) return;
  // Pairs the containment tree already linked. A record replaces that link (ADR-0002), so a one-sided
  // declaration between two such locations has to be recorded two-way or the *other* end silently loses a
  // trip it used to have for free — the migration would narrow navigation the author never narrowed.
  const index = parentIndex(world.locations as GameLocation[]);
  const records: Connection[] = [];
  const done = new Set<string>();
  for (const key of declared) {
    if (done.has(key)) continue;
    const [from, to] = key.split('|');
    const reciprocal = `${to}|${from}`;
    done.add(key);
    done.add(reciprocal);
    const twoWay = declared.has(reciprocal) || isImplicitPair(index, from, to);
    records.push({ id: randomUUID(), a: from, b: to, aToB: {}, ...(twoWay ? { bToA: {} } : {}) });
  }
  const existing = Array.isArray(world.connections) ? (world.connections as Connection[]) : [];
  world.connections = [...existing, ...records];
}

/**
 * Convert each `{from, to, twoWay, aiHint}` Connection record to the leg shape: `from` becomes `a`, the old
 * hint goes into `aToB`, and into `bToA` too when the record was two-way, so a shipped world plays the same.
 * A blank hint becomes no hint. A record with no legs, or without two ends, is dropped: it allows no travel
 * and the editor never makes one. Idempotent: a record in the leg shape passes through. Deliberately NOT version-gated, for the
 * same reason as `foldDictionaryIntoBooks`: shipped worlds carry `version === APP_VERSION` in the old shape.
 */
function migrateConnectionLegs(world: Record<string, unknown>): void {
  if (!Array.isArray(world.connections)) return;
  const legWith = (hint: unknown): ConnectionLeg => (typeof hint === 'string' && hint.trim() ? { hint } : {});
  /** A present leg in its one shape; anything that is not an object is no leg. */
  const legOf = (raw: unknown): ConnectionLeg | undefined =>
    raw && typeof raw === 'object' ? legWith((raw as { hint?: unknown }).hint) : undefined;
  world.connections = world.connections.flatMap((raw: unknown): Connection[] => {
    if (!raw || typeof raw !== 'object') return [];
    const record = raw as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id : randomUUID();
    const [a, b, aToB, bToA] = typeof record.a === 'string' || typeof record.b === 'string'
      ? [record.a, record.b, legOf(record.aToB), legOf(record.bToA)]
      : [record.from, record.to, legWith(record.aiHint), record.twoWay ? legWith(record.aiHint) : undefined];
    if (typeof a !== 'string' || typeof b !== 'string' || (!aToB && !bToA)) return [];
    const far = record.distance === 'far';
    return [{ id, a, b, ...(aToB ? { aToB } : {}), ...(bToA ? { bToA } : {}), ...(far ? { distance: 'far' as const } : {}) }];
  });
}

/** Drop a location's `nearbyUsesConnections`: Nearby reach counts Connections for every location. Idempotent. */
function dropNearbyUsesConnections(world: Record<string, unknown>): void {
  if (!Array.isArray(world.locations)) return;
  world.locations = world.locations.map((raw: unknown) => {
    if (!raw || typeof raw !== 'object' || !('nearbyUsesConnections' in raw)) return raw;
    const { nearbyUsesConnections: _dropped, ...rest } = raw as Record<string, unknown>;
    return rest;
  });
}

/**
 * Move the pre-rebuild `isStartLocation` flag onto the live `isStarting` field. The rebuild implemented the
 * feature under a new name without knowing the old one, so worlds authored in 1.x reach us with their start
 * intent in a field nothing reads — a new game then picks any location at random. Every truthy leftover
 * becomes a start candidate (the feature has always allowed several), and the field is dropped either way.
 *
 * A location already flagged `isStarting` means the world has been touched since the rename, so its author's
 * choice stands and the leftovers are only deleted — promoting them would re-add candidates that author
 * didn't pick. Idempotent: nothing carries the field after a run. Deliberately NOT version-gated, for the
 * same reason as `foldDictionaryIntoBooks`: shipped 2.x worlds carry `version === APP_VERSION` yet can still
 * hold the flag, since nothing stripped it before now.
 */
function migrateStartLocationFlag(world: Record<string, unknown>): void {
  if (!Array.isArray(world.locations)) return;
  const locations = world.locations as Array<Record<string, unknown>>;
  if (!locations.some((l) => l && typeof l === 'object' && 'isStartLocation' in l)) return;
  const hasLiveStart = locations.some((l) => l && typeof l === 'object' && l.isStarting);
  world.locations = locations.map((raw) => {
    if (!raw || typeof raw !== 'object' || !('isStartLocation' in raw)) return raw;
    const { isStartLocation: legacy, ...rest } = raw;
    return legacy && !hasLiveStart ? { ...rest, isStarting: true } : rest;
  });
}

/** Split a legacy comma-joined keyword string into the array shape. */
function splitLegacyKeys(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((k) => String(k)).filter(Boolean);
  return typeof raw === 'string' ? raw.split(',').map((k) => k.trim()).filter(Boolean) : [];
}

/**
 * Move one entry's `key`/`secondaryKeys` from the legacy comma-joined strings to arrays, so a keyword may
 * contain any character (regex patterns need commas). Idempotent — an entry already carrying arrays passes
 * through untouched. Returns the same reference when nothing changed. `secondaryKeys` stays optional: an
 * empty result drops the field rather than storing `[]`.
 */
export function migrateEntryKeys<T extends { key?: unknown; secondaryKeys?: unknown }>(entry: T): T {
  const keyIsArray = Array.isArray(entry.key);
  const secIsArray = entry.secondaryKeys === undefined || Array.isArray(entry.secondaryKeys);
  if (keyIsArray && secIsArray) return entry;
  const secondary = splitLegacyKeys(entry.secondaryKeys);
  const next = { ...entry, key: splitLegacyKeys(entry.key) } as T & { secondaryKeys?: string[] };
  if (secondary.length) next.secondaryKeys = secondary;
  else delete next.secondaryKeys;
  return next;
}

/**
 * Migrate every entry of every book to the array-keyword shape. Deliberately NOT version-gated for the same
 * reason as `foldDictionaryIntoBooks`: shipped 2.x worlds carry `version === APP_VERSION` yet predate the
 * change, so this must also run on already-current worlds.
 */
function migrateDictionaryKeys(world: Record<string, unknown>): void {
  if (!Array.isArray(world.dictionaries)) return;
  world.dictionaries = world.dictionaries.map((book) => {
    const b = book as Record<string, unknown>;
    if (!Array.isArray(b.entries)) return book;
    return { ...b, entries: b.entries.map((e) => migrateEntryKeys(e as Record<string, unknown>)) };
  });
}

/**
 * Convert one placeholder's `values` from the legacy list of strings to the list of `{ id, text }` records,
 * rekeying its weight map from value text to the id each text was minted under. Idempotent by element type:
 * a value already carrying a record passes through with its id, so a second run is a no-op and a
 * half-converted list (hand-edited world JSON) converts only the strings in it. A *text* key naming no value
 * is dropped at the conversion — its key space is gone, so nothing could read it again — while an
 * already-id-keyed map is left exactly as written, dead keys and all.
 */
function migratePlaceholderValues(ph: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(ph.values)) return ph;
  const isRecord = (v: unknown): v is PlaceholderValue =>
    !!v && typeof v === 'object' && typeof (v as PlaceholderValue).id === 'string'
    && typeof (v as PlaceholderValue).text === 'string';
  // A list that is already all records has an already-id-keyed map, so there is nothing to convert — and
  // rekeying it anyway would drop the weights naming no value, quietly repairing the exact condition the
  // Bench's `placeholder-weight-unknown-value` rule exists to report.
  if (ph.values.every(isRecord)) return ph;
  const values: PlaceholderValue[] = ph.values.map((v) =>
    (isRecord(v) ? v : { id: randomUUID(), text: typeof v === 'string' ? v : String(v ?? '') }));
  const next: Record<string, unknown> = { ...ph, values };
  const weights = ph.weights;
  if (!weights || typeof weights !== 'object') return next;
  // Keyed by text before, by id now. A text naming two values cannot exist — the editors collapse repeats —
  // so the first match is the only match.
  const byText = new Map(values.map((v) => [v.text, v.id]));
  const live = new Set(values.map((v) => v.id));
  const rekeyed: Record<string, number> = {};
  for (const [key, w] of Object.entries(weights as Record<string, unknown>)) {
    if (typeof w !== 'number') continue;
    const id = live.has(key) ? key : byText.get(key);
    if (id) rekeyed[id] = w;
  }
  if (Object.keys(rekeyed).length) next.weights = rekeyed;
  else delete next.weights;
  return next;
}

/**
 * Guard the link record every entity and dictionary may carry (see `ContentLink`), dropping one that is not
 * a record so nothing downstream reads a state it cannot understand.
 *
 * Purely additive otherwise: a copy with no record, or one whose record holds fields this version does not
 * know, passes through exactly as written, so a world saved by a later version keeps what it wrote.
 * Idempotent, and it leaves the arrays' references alone when there is nothing to drop. Deliberately NOT
 * version-gated, for the same reason as `foldDictionaryIntoBooks`.
 */
function normalizeContentLinks(world: Record<string, unknown>): void {
  // eslint-disable-next-line i18next/no-literal-string -- field names
  for (const key of ['entities', 'dictionaries'] as const) {
    const items = world[key];
    if (!Array.isArray(items)) continue;
    let changed = false;
    const next = items.map((raw) => {
      if (!raw || typeof raw !== 'object') return raw;
      const item = normalizeLinkedItem(raw as Record<string, unknown>);
      if (item !== raw) changed = true;
      return item;
    });
    if (changed) world[key] = next;
  }
}

/**
 * Move the single `openingCue` into the openings list as one Opening Action, and drop the old fields. The
 * old switches (`openingCueEnabled`, `openingsEnabled`) are dropped too: a world with any opening uses it.
 * A blank cue adds no row.
 * Idempotent: a world without the old fields passes through untouched.
 */
function migrateOpeningCue(world: Record<string, unknown>): void {
  const ov = world.worldOverview as Record<string, unknown> | undefined;
  if (!ov || typeof ov !== 'object' || !('openingCue' in ov || 'openingCueEnabled' in ov || 'openingsEnabled' in ov)) return;
  const { openingCue: cue, openingCueEnabled: _cueSwitch, openingsEnabled: _listSwitch, ...rest } = ov;
  const next: Record<string, unknown> = { ...rest };
  if (typeof cue === 'string' && cue.trim()) {
    const row: Opening = { id: randomUUID(), text: cue, kind: 'action' };
    next.openings = [...(Array.isArray(rest.openings) ? rest.openings : []), row];
  }
  world.worldOverview = next;
}

/**
 * Split the 3.0 `playerSetting` into `allowedPersonas` and `startPersona`. Fixed starts on None; Cast allows
 * only the world's personas, and starts on None when no entity is playable, as Cast did then.
 * Idempotent: a world without the old field passes through untouched.
 */
function migratePlayerSetting(world: Record<string, unknown>): void {
  const ov = world.worldOverview as Record<string, unknown> | undefined;
  if (!ov || typeof ov !== 'object' || !('playerSetting' in ov)) return;
  const { playerSetting, ...next } = ov;
  const playable = Array.isArray(world.entities) && world.entities.some((e) => (e as Record<string, unknown>)?.persona === true);
  // eslint-disable-next-line i18next/no-literal-string -- persona setting ids
  if (playerSetting === 'cast') next.allowedPersonas = 'world';
  // eslint-disable-next-line i18next/no-literal-string -- persona setting ids
  if (playerSetting === 'fixed' || (playerSetting === 'cast' && !playable)) next.startPersona = { source: 'none' };
  world.worldOverview = next;
}

/**
 * Drop the 3.7 `allowedPersonas`. A World Only world whose start it did not offer started on its first
 * persona, so that persona becomes its `startPersona`. Idempotent: the field never comes back.
 */
function migrateAllowedPersonas(world: Record<string, unknown>): void {
  const ov = world.worldOverview as Record<string, unknown> | undefined;
  if (!ov || typeof ov !== 'object' || !('allowedPersonas' in ov)) return;
  const { allowedPersonas, ...next } = ov;
  const entities = (Array.isArray(world.entities) ? world.entities : []) as Record<string, unknown>[];
  const personas = entities.filter((e) => e?.persona === true && !e.customPersona).map((e) => e.id);
  const hasCustom = entities.some((e) => !!e?.customPersona);
  const start = next.startPersona as { source?: unknown; entityId?: unknown } | undefined;
  const offered = start?.source === 'none' ? hasCustom : start?.source === 'world' && personas.includes(start.entityId);
  // eslint-disable-next-line i18next/no-literal-string -- persona setting ids
  if (allowedPersonas === 'world' && !offered && personas.length) next.startPersona = { source: 'world', entityId: personas[0] };
  world.worldOverview = next;
}

/**
 * Turn the shipped `exclusive: true` into `maxPicks: 1` on world trait groups, and drop the old key. Not
 * version-gated: 3.x worlds carry `version === APP_VERSION`. Idempotent.
 */
function migrateExclusiveGroups(world: Record<string, unknown>): void {
  if (!Array.isArray(world.traitGroups)) return;
  world.traitGroups = world.traitGroups.map((raw) => {
    if (!raw || typeof raw !== 'object' || !('exclusive' in raw)) return raw;
    const { exclusive, ...group } = raw as Record<string, unknown>;
    return exclusive === true ? { ...group, maxPicks: 1 } : group;
  });
}

/** One Condition with its legacy `bearer` key stored as `owner`. An `owner` already there wins. Idempotent. */
function conditionWithOwnerKey(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || !('bearer' in raw)) return raw;
  const { bearer, ...rest } = raw as Record<string, unknown>;
  return 'owner' in rest || bearer === undefined ? rest : { ...rest, owner: bearer };
}

/** One flat Condition wrapped in its own Requirement, with every Condition's owner under `owner`. A Requirement
 *  passes through, and an empty Requirement is dropped, since a Requirement with no Condition cannot exist (Q6). */
const wrapFlatCondition = (entry: unknown): unknown[] => {
  if (entry && typeof entry === 'object' && 'kind' in entry) return [{ all: [conditionWithOwnerKey(entry)] }];
  const all = entry && typeof entry === 'object' ? (entry as Record<string, unknown>).all : undefined;
  if (!Array.isArray(all)) return [entry];
  if (all.length === 0) return [];
  const owned = all.map(conditionWithOwnerKey);
  return owned.every((condition, i) => condition === all[i]) ? [entry] : [{ ...(entry as object), all: owned }];
};

/** A `requires` list in Requirements; the same list when it already is. */
const conditionsAsRequirements = (value: unknown): unknown => {
  if (!Array.isArray(value)) return value;
  const requirements = value.flatMap(wrapFlatCondition);
  return requirements.length === value.length && requirements.every((requirement, i) => requirement === value[i]) ? value : requirements;
};

// ---- Global scope: Condition owners ----

const isRecordLike = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** `raw` with `key` replaced by `next` of its value; the same object when `next` returns the value itself. */
function withField(raw: unknown, key: string, next: (value: unknown) => unknown): unknown {
  if (!isRecordLike(raw) || !(key in raw)) return raw;
  const after = next(raw[key]);
  return after === raw[key] ? raw : { ...raw, [key]: after };
}

/** `fn` over each item of a list; the same list when no item changes, and anything else as it is. */
const mapList = (fn: (item: unknown) => unknown) => (value: unknown): unknown => {
  if (!Array.isArray(value)) return value;
  const out = value.map(fn);
  return out.every((item, i) => item === value[i]) ? value : out;
};

/** One link with `fn` over both sides of `field` on each of its overrides. */
const linkWithOverrideSides = (field: string, fn: (side: unknown) => unknown) => (raw: unknown): unknown =>
  // eslint-disable-next-line i18next/no-literal-string -- field name
  withField(raw, 'overrides', (overrides) => {
    if (!isRecordLike(overrides)) return overrides;
    let changed = false;
    const out = Object.fromEntries(Object.entries(overrides).map(([id, fields]) => {
      // eslint-disable-next-line i18next/no-literal-string -- field names
      const next = withField(fields, field, (override) => withField(withField(override, 'value', fn), 'blueprint', fn));
      if (next !== fields) changed = true;
      return [id, next];
    }));
    return changed ? out : overrides;
  });

const linkWithMorphBindings = linkWithOverrideSides('morphBindings', migrateMorphBindingList);

// eslint-disable-next-line i18next/no-literal-string -- field name
const traitWithRequirements = (raw: unknown): unknown => withField(raw, 'requires', conditionsAsRequirements);

// eslint-disable-next-line i18next/no-literal-string -- field name
const linkWithRequirements = linkWithOverrideSides('requires', conditionsAsRequirements);

/** One entity with its owned traits and both sides of each link's `requires` override in Requirements.
 *  Idempotent; the same entity when nothing changes. */
export function migrateEntityRequirements<T>(entity: T): T {
  // eslint-disable-next-line i18next/no-literal-string -- field names
  return withField(withField(entity, 'traits', mapList(traitWithRequirements)), 'traitLinks', mapList(linkWithRequirements)) as T;
}

/**
 * Turn the shipped flat `requires` list into Requirements, one Requirement per entry, on world traits and every
 * entity, and store each Condition's `bearer` as `owner`. Not version-gated: 3.2.x worlds carry both under the
 * current version. Idempotent.
 */
function migrateRequirements(world: Record<string, unknown>): void {
  if (Array.isArray(world.traits)) world.traits = world.traits.map(traitWithRequirements);
  if (Array.isArray(world.entities)) world.entities = world.entities.map(migrateEntityRequirements);
}

/** One entity with its own stats' and its stat links' `morphBindings` as objects. The Library entity entry
 *  calls this too. Idempotent. */
export function migrateEntityMorphBindings<T>(entity: T): T {
  // eslint-disable-next-line i18next/no-literal-string -- field names
  return withField(withField(entity, 'stats', migrateStatListMorphBindings), 'statLinks', mapList(linkWithMorphBindings)) as T;
}

/** Every stat binding stored as `{ name }` rather than a bare name: world stats, entity stats and stat links. Not
 *  version-gated, since a world stamped with the current version can predate the change. */
function migrateWorldMorphBindings(world: Record<string, unknown>): void {
  if (Array.isArray(world.stats)) world.stats = migrateStatListMorphBindings(world.stats);
  if (Array.isArray(world.entities)) world.entities = mapList(migrateEntityMorphBindings)(world.entities);
}

/** The ids a Condition can name that no one owns (Q10). */
interface GlobalItems {
  traits: ReadonlySet<string>;
  groups: ReadonlySet<string>;
  stats: ReadonlySet<string>;
  /** Entity id → the ids of its own stats, which can share an id with a global stat. */
  ownStats: ReadonlyMap<string, ReadonlySet<string>>;
  /** The ids of every entity that can be played, the Custom Persona entity included: a `you` owner can name their own stats. */
  personas: readonly string[];
}

/** The slices of a world that say which items are global. */
interface GlobalScopeWorld {
  traits?: unknown; traitGroups?: unknown; stats?: unknown; statGroups?: unknown; entities?: unknown;
}

function globalItemsOf(world: GlobalScopeWorld): GlobalItems {
  const list = (v: unknown) => (Array.isArray(v) ? v.filter(isRecordLike) : []);
  const entities = list(world.entities);
  const offered = offeredWorldTraits(list(world.traits) as unknown as Trait[], list(world.traitGroups) as unknown as TraitGroup[]);
  const blueprintStats = statBlueprintIds(statLinkWorldOf(world as Record<string, unknown>));
  const ids = (items: readonly { id: string }[]) => new Set(items.map((i) => i.id));
  const idsOf = (v: unknown) => new Set(list(v).flatMap((s) => (typeof s.id === 'string' ? [s.id] : [])));
  return {
    traits: ids(offered.traits),
    groups: ids(offered.groups),
    stats: new Set([...idsOf(world.stats)].filter((id) => !blueprintStats.has(id))),
    ownStats: new Map(entities.flatMap((e) => (typeof e.id === 'string' ? [[e.id, idsOf(e.stats)] as const] : []))),
    personas: entities.flatMap((e) => ((e.persona === true || e.customPersona === true) && typeof e.id === 'string' ? [e.id] : [])),
  };
}

/** Whether the Condition names a global item, so its stored owner has no meaning. A stat shared with the
 *  named owner's own stat is that owner's, so the owner stays. */
function namesGlobalItem(condition: Record<string, unknown>, global: GlobalItems): boolean {
  const owner = condition.owner;
  if (!owner || typeof condition.id !== 'string') return false;
  const id = condition.id;
  if (condition.kind === 'trait') return global.traits.has(id);
  if (condition.kind === 'group') return global.groups.has(id);
  if (condition.kind !== 'stat' || !global.stats.has(id) || !isRecordLike(owner)) return false;
  const named = owner.kind === 'entity' && typeof owner.id === 'string' ? [owner.id] : owner.kind === 'you' ? global.personas : [];
  return !named.some((entityId) => global.ownStats.get(entityId)?.has(id));
}

/** One Condition with the owner it names a global item through removed (Q19). */
const conditionWithoutGlobalOwner = (global: GlobalItems) => (raw: unknown): unknown => {
  if (!isRecordLike(raw) || !namesGlobalItem(raw, global)) return raw;
  const { owner: _owner, ...rest } = raw;
  return rest;
};

/** A Condition with its stored owner removed when it names a global item of `world`, read once for a whole
 *  entity binding into it. */
export function withoutGlobalOwner<R extends Condition>(world: GlobalScopeWorld): (condition: R) => R {
  const strip = conditionWithoutGlobalOwner(globalItemsOf(world));
  return (condition) => strip(condition) as R;
}

/** One Requirement with each of its Conditions read through {@link conditionWithoutGlobalOwner}. */
const rowWithoutGlobalOwners = (global: GlobalItems) => (raw: unknown): unknown =>
  // eslint-disable-next-line i18next/no-literal-string -- field name
  withField(raw, 'all', mapList(conditionWithoutGlobalOwner(global)));

/** One trait or image with the owner stripped from its `requires` Requirements. */
const ruledItemWithoutGlobalOwners = (global: GlobalItems) => (raw: unknown): unknown =>
  // eslint-disable-next-line i18next/no-literal-string -- field name
  withField(raw, 'requires', mapList(rowWithoutGlobalOwners(global)));

/** One link with the owner stripped from both sides of each override's `requires`. */
const linkWithoutGlobalOwners = (global: GlobalItems) =>
  // eslint-disable-next-line i18next/no-literal-string -- field name
  linkWithOverrideSides('requires', mapList(rowWithoutGlobalOwners(global)));

/**
 * Remove the stored owner from every Condition that names a global item (Q19), on traits, links and
 * entity gallery rules. Not version-gated: 3.2.x worlds carry owners under the current version. Idempotent.
 */
function migrateGlobalScope(world: Record<string, unknown>): void {
  const global = globalItemsOf(world);
  const strip = ruledItemWithoutGlobalOwners(global);
  if (Array.isArray(world.traits)) world.traits = world.traits.map(strip);
  if (!Array.isArray(world.entities)) return;
  world.entities = world.entities.map((raw) => {
    // eslint-disable-next-line i18next/no-literal-string -- field name
    const traits = withField(raw, 'traits', mapList(strip));
    const links = withField(traits, 'traitLinks', mapList(linkWithoutGlobalOwners(global)));
    // eslint-disable-next-line i18next/no-literal-string -- field name
    return withField(links, 'images', mapList(strip));
  });
}

/** Remove every entity link whose original sits outside Blueprints, overrides and all: only Blueprints items
 *  are linked. Not version-gated, since 3.1.0 worlds carry such links under the current version. */
function dropRootTraitLinks(world: Record<string, unknown>): void {
  if (!Array.isArray(world.entities)) return;
  const linkable = blueprintItemIds({
    traits: Array.isArray(world.traits) ? world.traits as Trait[] : [],
    traitGroups: Array.isArray(world.traitGroups) ? world.traitGroups as TraitGroup[] : [],
  });
  world.entities = world.entities.map((raw) => {
    const links = raw && typeof raw === 'object' ? (raw as Entity).traitLinks : undefined;
    if (!Array.isArray(links)) return raw;
    const kept = links.filter((l) => linkable.has(l.originalId));
    if (kept.length === links.length) return raw;
    const { traitLinks: _l, ...rest } = raw as Entity;
    return kept.length ? { ...rest, traitLinks: kept } : rest;
  });
}

/** One entity without the retired `startingLocationId`: a persona's `locations` are its starts (Persona Q28).
 *  The same entity when it has none. */
export function dropEntityStartLocation<T>(raw: T): T {
  if (!raw || typeof raw !== 'object' || !('startingLocationId' in raw)) return raw;
  const { startingLocationId: _s, ...rest } = raw as Record<string, unknown>;
  return rest as T;
}

/** {@link dropEntityStartLocation} on every entity. Not version-gated, since 3.3.3 worlds carry the key under the
 *  current version. */
function dropEntityStartLocations(world: Record<string, unknown>): void {
  if (Array.isArray(world.entities)) world.entities = world.entities.map(dropEntityStartLocation);
}

/** A daypart's length for a migrated Wander's idle: the day split six ways. */
export const MIGRATED_IDLE_MINUTES = 240;

/** What the routine migration reads from the world around an entity. */
export interface RoutineMigrationWorld {
  /** Every location id of the world. */
  locationIds: string[];
  /** Some entity of the world has pronouns or a persona mark (Q151). */
  usesPeopleFields: boolean;
}

const hasPronouns = (entity: Partial<Entity>): boolean => typeof entity.pronouns === 'string' && entity.pronouns.trim() !== '';

/** Pronouns or the persona mark name one person; "it" pronouns name a creature or a thing (Q146). */
const isPerson = (entity: Entity): boolean => entity.persona === true || (hasPronouns(entity) && !/^it\b/i.test(entity.pronouns!.trim()));

/** The world facts the routine migration reads, from a raw world's entities and locations. */
function routineMigrationWorld(world: Record<string, unknown>): RoutineMigrationWorld {
  const entities = (Array.isArray(world.entities) ? world.entities : []).filter(isRecordLike) as Partial<Entity>[];
  const locations = Array.isArray(world.locations) ? world.locations.filter(hasStringId) : [];
  return {
    locationIds: locations.map((l) => l.id),
    usesPeopleFields: entities.some((e) => hasPronouns(e) || e.persona === true || e.customPersona === true),
  };
}

const allDayWander = (id: string, places: string[]): ScheduleRow => ({
  id, time: 'allDay', action: { kind: 'wander', places: places.map((place) => ({ place, weight: 1 })), idle: MIGRATED_IDLE_MINUTES },
});

/** An entity in the 3.7.0 shape: Starts and Traversable on the entity, before Routines. */
type FlatRoutineEntity = Entity & { starts?: EntityStart[]; traversable?: Traversable };

/** `entity` with one ungated Routine holding its flat Starts and Traversable (Routines Q10). An entity with a kind and
 *  no Routines gets one, empty when it has no Starts (Q28). Idempotent; an entity with no kind passes through. */
function withFlatRoutine(entity: FlatRoutineEntity): Entity {
  if (!entity.kind) return entity;
  const { starts, traversable, ...rest } = entity;
  if (rest.routines?.length) return 'starts' in entity || 'traversable' in entity ? rest : entity;
  return { ...rest, routines: [firstRoutine(Array.isArray(starts) ? starts : [], traversable)] };
}

/** The kind, Starts and Traversable of a released entity with several locations and no presence (Q143, Q144, Q146). */
function migrateSeveralLocations(entity: Entity, places: string[], movement: unknown, world: RoutineMigrationWorld): FlatRoutineEntity {
  const listed = new Set(places);
  if (world.locationIds.length > 1 && world.locationIds.every((id) => listed.has(id))) {
    const starts: EntityStart[] = [{ id: 'start-1', place: PLAYER_START, weight: 1, schedule: [], beginsFollowing: true }];
    return { ...entity, kind: 'unique', starts, traversable: 'anywhere' };
  }
  if (world.usesPeopleFields && !isPerson(entity)) {
    // One Start per place with no rows, so each Generic Entity Instance stays where it was (Q133).
    const starts: EntityStart[] = places.map((place, i) => ({ id: `start-${i + 1}`, place, weight: 1, schedule: [] }));
    return { ...entity, kind: 'generic', starts };
  }
  const starts: EntityStart[] = [{ id: 'start-1', place: places[0], weight: 1, schedule: [allDayWander('row-1', places)] }];
  return { ...entity, kind: 'unique', starts, traversable: movement === 'follow' ? 'anywhere' : [...places] };
}

/**
 * One entity's shipped `presence` and `movement` mapped to a kind, Starts and Traversable (NPC Schedules
 * migration table), read from its membership, then its Starts and Traversable moved into one ungated Routine. An
 * entity with a kind leaves without a stored list, whether it just got its kind or already had one (Q32). Idempotent:
 * an entity without the old fields keeps its kind. Without `world`, as for a library entity, several locations always
 * give the Wander.
 */
export function migrateEntityRoutine<T>(raw: T, world?: RoutineMigrationWorld): T {
  if (!raw || typeof raw !== 'object') return raw;
  const { presence, movement, ...rest } = raw as Record<string, unknown> & Partial<Entity>;
  const entity = rest as Entity;
  const legacy = presence !== undefined || movement !== undefined;
  // `raw` is any record a file holds; only its entity fields are read here.
  const kept = legacy ? entity : raw as unknown as Entity;
  if (entity.kind) return withFlatRoutine(withoutMembership(kept)) as T;
  const places = namedPlacesOf(entity);
  // A Persona-Only and a Custom Persona entity keep their list: they hold no kind or Starts.
  if (holdsStartList(entity) || !places.length) return kept as T;
  if (presence !== 'random' && places.length > 1) {
    return withFlatRoutine(withoutMembership(migrateSeveralLocations(entity, places, movement, world ?? { locationIds: [], usesPeopleFields: false }))) as T;
  }
  const startPlaces = presence === 'random' ? places : places.slice(0, 1);
  const schedule = (n: number): ScheduleRow[] => (movement === 'between' ? [allDayWander(`row-${n}`, places)] : []);
  const starts: EntityStart[] = startPlaces.map((place, i) => ({ id: `start-${i + 1}`, place, weight: 1, schedule: schedule(i + 1) }));
  return withFlatRoutine(withoutMembership<FlatRoutineEntity>({
    ...entity, kind: 'unique', starts, ...(movement === 'follow' && { traversable: 'anywhere' as const }),
  })) as T;
}

function migrateEntityRoutines(world: Record<string, unknown>): void {
  if (!Array.isArray(world.entities)) return;
  const around = routineMigrationWorld(world);
  world.entities = world.entities.map((raw) => migrateEntityRoutine(raw, around));
}

const hasStringId = (v: unknown): v is { id: string } => !!v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string';

const groupRecords = (groups: unknown): StatGroup[] => (Array.isArray(groups) ? groups.filter(hasStringId) : []) as StatGroup[];

/** The records each of an entity's stat lists can hold: an id, and for a link an original's id too. */
const ENTITY_STAT_LISTS: Record<'stats' | 'statGroups' | 'statLinks', (item: unknown) => boolean> = {
  stats: hasStringId,
  statGroups: hasStringId,
  statLinks: (item) => hasStringId(item) && typeof (item as { originalId?: unknown }).originalId === 'string',
};

/** One entity with its owned stats, stat groups and stat links kept to the records each list can hold. Any other
 *  shape, and an empty list, is stored as absent; an entity with no such list passes through. The Library entity
 *  entry calls this too. Idempotent. */
export function migrateEntityStatFields<T>(entity: T): T {
  if (!entity || typeof entity !== 'object') return entity;
  let out: Record<string, unknown> = entity as Record<string, unknown>;
  for (const [key, holds] of Object.entries(ENTITY_STAT_LISTS)) {
    if (!(key in out)) continue;
    const list = out[key];
    const kept = Array.isArray(list) ? list.filter(holds) : [];
    if (Array.isArray(list) && kept.length === list.length && kept.length) continue;
    const { [key]: _old, ...rest } = out;
    out = kept.length ? { ...rest, [key]: kept } : rest;
  }
  return out as T;
}

/** The world's stats and stat groups that stat links read, malformed records left out. */
const statLinkWorldOf = (world: Record<string, unknown>) => ({
  stats: (Array.isArray(world.stats) ? world.stats.filter((s) => s && typeof s === 'object') : []) as Stat[],
  statGroups: groupRecords(world.statGroups),
});

/** Keep every entity's stat lists to the records a list can hold ({@link migrateEntityStatFields}) with one link
 *  per original, and the world's stat groups with one Blueprints group. A world with no groups keeps none, which
 *  the editor's load reads as an empty list. Not version-gated, since an import can carry any shape. */
function migrateStatLists(world: Record<string, unknown>): void {
  if ('statGroups' in world) world.statGroups = mergeStatBlueprintsGroups(statLinkWorldOf(world));
  if (!Array.isArray(world.entities)) return;
  const linkWorld = statLinkWorldOf(world);
  world.entities = world.entities.map((raw) => {
    const entity = migrateEntityStatFields(raw) as Entity | null;
    const links = entity?.statLinks;
    if (!links) return entity;
    const kept = mergeDuplicateStatLinks(linkWorld, links);
    return kept.length === links.length ? entity : { ...entity, statLinks: kept };
  });
}

/**
 * Give every placeholder's values their stable ids. Deliberately NOT version-gated, for the same reason as
 * `foldDictionaryIntoBooks`: shipped 2.x worlds carry `version === APP_VERSION` yet predate the records.
 */
function migrateWorldPlaceholders(world: Record<string, unknown>): void {
  if (!Array.isArray(world.placeholders)) return;
  world.placeholders = world.placeholders.map((ph) =>
    (ph && typeof ph === 'object' ? migratePlaceholderValues(ph as Record<string, unknown>) : ph));
}

/** {@link migratePlaceholderValues} over a carried def list: the defs a Library entity or dictionary holds. */
export function migrateCarriedPlaceholders(raw: unknown): Placeholder[] {
  return (Array.isArray(raw) ? carriedValueRecords(raw) : []) as Placeholder[];
}

/** Each carried def with its values as records; the same list when every def already has them. */
const carriedValueRecords = mapList((ph) => (ph && typeof ph === 'object' ? migratePlaceholderValues(ph as Record<string, unknown>) : ph));

/** A Library entity's carried or shared def list as its read stores it: a list converts, any other set value
 *  reads as no defs. */
const defListWithValueRecords = (value: unknown): unknown => (value ? migrateCarriedPlaceholders(value) : value);

/**
 * Retype a stat carrying the removed `list` type as a plain number. Upstream v1.1 defined the type but no
 * runtime path ever consumed it — its array `value` reached gameplay as `NaN` — so the items are dropped
 * and the stat starts at its floor. Idempotent; returns the same reference for anything already numeric.
 */
function coerceLegacyListStats(stats: readonly Stat[]): Stat[] {
  return stats.map((stat) => {
    const isList = (stat.type as string) === 'list' || Array.isArray(stat.value);
    if (!isList) return stat;
    return { ...stat, type: 'number', value: stat.min ?? 0 };
  });
}

/** Rewrite the retired routes in every global stat's scripts: the `stats.find` lookups to the map form, then
 *  the rest against the world's placeholder tree (`migrateStatCodeRoutes`). The lookups go first, since they
 *  match `currentStatId`. Idempotent; a stat whose code needs nothing keeps its reference. */
function migrateStatCode(world: Record<string, unknown>): void {
  if (!Array.isArray(world.stats)) return;
  const slices = world as PlaceholderHomesWorld;
  const source = { list: allPlaceholders(slices), owners: placeholderOwners(slices) };
  world.stats = (world.stats as Stat[]).map((stat) => {
    if (!Array.isArray(stat?.scripts)) return stat;
    let changed = false;
    const scripts = stat.scripts.map((script) => {
      if (typeof script?.code !== 'string') return script;
      const code = migrateStatCodeRoutes(migrateStatLookups(script.code), source);
      if (code === script.code) return script;
      changed = true;
      return { ...script, code };
    });
    return changed ? { ...stat, scripts } : stat;
  });
}

/** One entity with its own stats' two code boxes rewritten as scripts, and its stat links' box overrides folded
 *  into one `scripts` override where `originalOf` reaches the original. The Library entity entry
 *  calls this too, with no original in reach. */
export function migrateEntityStatScripts<T>(entity: T, originalOf: OriginalOf = () => undefined): T {
  if (!entity || typeof entity !== 'object') return entity;
  const raw = entity as Record<string, unknown>;
  const lists = {
    stats: Array.isArray(raw.stats) ? raw.stats.map(migrateStatBoxes) : undefined,
    statLinks: Array.isArray(raw.statLinks) ? raw.statLinks.map((link) => migrateStatLinkBoxes(link, originalOf)) : undefined,
  };
  const changed = Object.entries(lists).filter(([key, next]) => next?.some((item, i) => item !== (raw[key] as unknown[])[i]));
  return changed.length ? { ...raw, ...Object.fromEntries(changed) } as T : entity;
}

/** Rewrite every stat's two code boxes as scripts (Q19): the global and Blueprint stats', their retired routes
 *  (`migrateStatCode`), then each entity's own stats' and links'. The routes go first, so a link folds the
 *  rewritten code of the side it left live. Not version-gated, since shipped worlds carry the boxes under the
 *  current version. */
function migrateStatScripts(world: Record<string, unknown>): void {
  if (Array.isArray(world.stats)) world.stats = world.stats.map(migrateStatBoxes);
  migrateStatCode(world);
  if (!Array.isArray(world.entities)) return;
  const originals = new Map((Array.isArray(world.stats) ? world.stats as Stat[] : []).map((stat) => [stat?.id, stat]));
  world.entities = world.entities.map((entity) => migrateEntityStatScripts(entity, (id) => originals.get(id)));
}

/** What a world step does to entity or dictionary data, and how a lone Library record gets the same change. */
export type WorldStepEntityClass =
  | {
    kind: 'lone';
    /** The record the counterpart takes. */
    record: 'entity' | 'dictionaryEntry';
    /** Does this step's change to one entity or dictionary entry, with no world. */
    counterpart: WorldStepCounterpart;
    /** The part of the step that needs the world, which a lone record goes without. */
    worldPart?: string;
  }
  | { kind: 'worldOnly'; reason: string }
  | { kind: 'none' };

/** A lone step's change to one entity or dictionary entry. */
type WorldStepCounterpart = (record: Record<string, unknown>) => unknown;

/** One step of {@link migrateWorld}: it reshapes the raw world in place. */
export interface WorldStep {
  run: (world: Record<string, unknown>) => void;
  entity: WorldStepEntityClass;
}

const NOT_ENTITY: WorldStepEntityClass = { kind: 'none' };

// ---- Modifier lists ----

/** One raw trait, Item or Effect with `modifiers` present as an array: the runtime reads the list as always
 *  there, and a record with none would crash the stat maths. The empty list is what "changes nothing" reads
 *  as. Idempotent; the same record when it already carries an array. */
const withModifierArray = (raw: unknown): unknown =>
  isRecordLike(raw) && !Array.isArray(raw.modifiers) ? { ...raw, modifiers: [] } : raw;

/** One entity with every owned trait carrying its modifier list. The Library entity entry runs this too.
 *  Idempotent; the same entity when every trait already carries one. */
export const entityWithTraitModifierArrays = (raw: unknown): unknown =>
  // eslint-disable-next-line i18next/no-literal-string -- field name
  withField(raw, 'traits', mapList(withModifierArray));

/** Every world trait, entity trait, Item and Effect carries its modifier list: a hand-authored world or a
 *  malformed import can carry a listless record, and the runtime's stat reads would crash on it with a type
 *  error instead of loading. In place, as the other `migrateWorld` steps run. Not version-gated: every world
 *  already ships the empty list where a trait changes nothing, so filling it in alters no authored content. */
export function ensureModifierArrays(world: Record<string, unknown>): void {
  if (Array.isArray(world.traits)) world.traits = mapList(withModifierArray)(world.traits);
  if (Array.isArray(world.entities)) world.entities = mapList(entityWithTraitModifierArrays)(world.entities);
  if (Array.isArray(world.items)) world.items = mapList(withModifierArray)(world.items);
  if (Array.isArray(world.effects)) world.effects = mapList(withModifierArray)(world.effects);
}

/** The steps every world takes, in order. None is version-gated: shipped worlds carry old shapes under the current version. */
/* eslint-disable no-restricted-syntax -- developer notes on why a step reads the whole world, never shown */
export const WORLD_STEPS: readonly WorldStep[] = [
  { run: foldDictionaryIntoBooks, entity: NOT_ENTITY },
  { run: migrateDictionaryKeys, entity: { kind: 'lone', record: 'dictionaryEntry', counterpart: migrateEntryKeys } },
  { run: migrateEntityGalleries, entity: { kind: 'lone', record: 'entity', counterpart: migrateEntityImages } },
  { run: migrateLocationGalleries, entity: NOT_ENTITY },
  { run: flipEntityLocationMembership, entity: { kind: 'worldOnly', reason: 'reads the location rosters' } },
  { run: migrateLocationConnections, entity: NOT_ENTITY },
  { run: migrateConnectionLegs, entity: NOT_ENTITY },
  { run: dropNearbyUsesConnections, entity: NOT_ENTITY },
  { run: migrateStartLocationFlag, entity: NOT_ENTITY },
  { run: migrateWorldPlaceholders, entity: NOT_ENTITY },
  { run: migrateOpeningCue, entity: NOT_ENTITY },
  { run: migratePlayerSetting, entity: NOT_ENTITY },
  { run: migrateAllowedPersonas, entity: NOT_ENTITY },
  { run: migrateExclusiveGroups, entity: NOT_ENTITY },
  { run: migrateRequirements, entity: { kind: 'lone', record: 'entity', counterpart: migrateEntityRequirements } },
  { run: dropRootTraitLinks, entity: { kind: 'worldOnly', reason: 'reads the world Blueprints' } },
  { run: dropEntityStartLocations, entity: { kind: 'lone', record: 'entity', counterpart: dropEntityStartLocation } },
  { run: migrateEntityRoutines, entity: { kind: 'lone', record: 'entity', counterpart: migrateEntityRoutine, worldPart: 'reads the world locations and people fields' } },
  { run: migrateStatLists, entity: { kind: 'lone', record: 'entity', counterpart: migrateEntityStatFields, worldPart: 'merges duplicate stat links against world stats' } },
  { run: migrateGlobalScope, entity: { kind: 'worldOnly', reason: 'reads the world global items' } },
  { run: normalizeContentLinks, entity: { kind: 'worldOnly', reason: 'a Library item has no link field' } },
  { run: migrateStatScripts, entity: { kind: 'lone', record: 'entity', counterpart: migrateEntityStatScripts, worldPart: 'folds link overrides with the original' } },
  { run: migrateWorldScriptText, entity: { kind: 'lone', record: 'entity', counterpart: migrateEntityScriptText, worldPart: 'names other entities by id' } },
  { run: migrateLegacyPlayerAvatar, entity: NOT_ENTITY },
  { run: migrateWorldMorphBindings, entity: { kind: 'lone', record: 'entity', counterpart: migrateEntityMorphBindings } },
  { run: migrateGalleriesToMediaList, entity: { kind: 'worldOnly', reason: 'moves images into the world Media List' } },
  { run: migrateOtherImagesToMediaList, entity: NOT_ENTITY },
  { run: migrateSoundsToMediaList, entity: { kind: 'worldOnly', reason: 'moves sounds into the world Media List' } },
  { run: migrateTimedRows, entity: NOT_ENTITY },
  { run: migrateItemRows, entity: NOT_ENTITY },
  { run: migrateTraitRows, entity: { kind: 'lone', record: 'entity', counterpart: migrateEntityTraitRows, worldPart: 'reads Body rows from world traits' } },
  { run: ensureModifierArrays, entity: { kind: 'lone', record: 'entity', counterpart: entityWithTraitModifierArrays, worldPart: 'reaches the world trait list, Items and Effects' } },
  { run: migrateOptionRows, entity: NOT_ENTITY },
  { run: migrateStatToggles, entity: { kind: 'lone', record: 'entity', counterpart: migrateEntityStatToggles, worldPart: 'pulls world trait and Option toggles' } },
];
/* eslint-enable no-restricted-syntax */

/** The counterparts of {@link WORLD_STEPS} that take `record`, in the world's order, as one function. `skip` leaves
 *  those counterparts out. */
function loneSteps(record: 'entity' | 'dictionaryEntry', skip: readonly WorldStepCounterpart[] = []): (raw: unknown) => unknown {
  const steps = WORLD_STEPS.flatMap((step) =>
    (step.entity.kind === 'lone' && step.entity.record === record && !skip.includes(step.entity.counterpart) ? [step.entity.counterpart] : []));
  return (raw) => steps.reduce((out, step) => step(out as Record<string, unknown>), raw);
}

/** A Library record with its carried and shared defs' values as records. */
const withDefValueRecords = (raw: unknown): unknown =>
  // eslint-disable-next-line i18next/no-literal-string -- field names
  withField(withField(raw, 'placeholders', defListWithValueRecords), 'sharedPlaceholders', defListWithValueRecords);

/** An entity entry: `steps`, then the carried and shared defs' values as records; anything not a record as it is. */
const entityEntry = (steps: (raw: unknown) => unknown) => <T>(record: T): T =>
  (isRecordLike(record) ? withDefValueRecords(steps(record)) as T : record);

const libraryEntityEntry = entityEntry(loneSteps('entity'));

/**
 * One Library entity in its current shape: the entity counterpart of each {@link WORLD_STEPS} step, in the
 * world's order, then its carried and shared defs' values as records. Blueprints pass through. These run
 * without the world: the routine (several locations always give the Wander), stat lists (no merge of duplicate
 * links), stat scripts (no link override folded with its original), script
 * text (no other entity named by id), trait rows (no Body rows from world traits) and stat toggles (no world
 * toggles pulled). Idempotent, and the same record when nothing changes. It never writes, so a def's values
 * converted on read get new ids on every read until something stores the result.
 */
export function migrateLibraryEntity<T>(record: T): T {
  return libraryEntityEntry(record);
}

/** A save's entity copy in its current shape: the Library entry without the routine, which would invent a kind for a
 *  copy bound to its world. */
const migrateSaveEntity = entityEntry(loneSteps('entity', [migrateEntityRoutine]));

/** Each entry of a book through the dictionary-entry steps; the same list when no entry changes. */
const entriesInCurrentShape = mapList(loneSteps('dictionaryEntry'));

/**
 * One Library dictionary in its current shape: the dictionary-entry counterpart of each {@link WORLD_STEPS}
 * step on every entry, in the world's order, then its carried and shared defs' values as records. Idempotent,
 * and the same book when nothing changes. It never writes, so a def's values converted on read get new ids on
 * every read until something stores the result.
 */
export function migrateLibraryDictionary<T>(book: T): T {
  if (!isRecordLike(book)) return book;
  // eslint-disable-next-line i18next/no-literal-string -- field name
  return withDefValueRecords(withField(book, 'entries', entriesInCurrentShape)) as T;
}

/**
 * Bring an imported world up to the current format and stamp it with `APP_VERSION`. Every world runs
 * {@link WORLD_STEPS}, where a new shape change adds its step. A world below `APP_VERSION` then auto-binds legacy
 * body stats to morphs and takes the audience-based description keys. Remaining field defaults are left to
 * `loadWorldData`. Shipped worlds are only reshaped through this load-time path, never autonomously re-persisted.
 */
export function migrateWorld(raw: unknown): World {
  const world = withoutStamp(raw);
  for (const step of WORLD_STEPS) step.run(world);
  if (world.version === APP_VERSION) return world as unknown as World;

  if (Array.isArray(world.stats)) {
    world.stats = autoBindLegacyBodyStats(coerceLegacyListStats(world.stats as Stat[]));
  }

  // v1.2 used `inGameDescription`/`detailedDescription`; rename to the audience-based keys.
  if (Array.isArray(world.entities)) world.entities = renameItemDescriptions(world.entities);
  if (Array.isArray(world.locations)) world.locations = renameItemDescriptions(world.locations);

  // v1.2 traits had a single `description` read by both player and AI; copy it to both new keys.
  if (Array.isArray(world.traits)) world.traits = renameTraitDescriptions(world.traits);

  world.version = APP_VERSION;
  return world as unknown as World;
}

/**
 * True when a save is in our flat envelope shape (`{ currentState, stateHistory }`) — covers both
 * the legacy numeric `version: 2` and current `APP_VERSION` saves. Deep-nested legacy saves lack
 * `currentState` and still need the conversion worker.
 */
export function isSaveEnvelope(raw: unknown): raw is SaveObject {
  return !!raw && typeof raw === 'object' && 'currentState' in raw && 'stateHistory' in raw;
}

/**
 * Bring one v1.2 save snapshot's frozen field copies up to the current shape. A save stores its own copies
 * of the player's traits and stats: traits still keyed by the single legacy `description` (the trait
 * context builder reads `aiDescription`, so without this they reach the AI as bare names), and body stats
 * (Stomach/Fatness/Breastsize) with no `morphBindings` (so they don't drive the VRM). Mirrors the matching
 * `migrateWorld` steps, applied to the save copies. Also stamps an empty `discoveredEntities` (a v2-only
 * field absent in v1.2) so every persisted snapshot carries it, not just the one `loadGameState` defaults
 * on read. Idempotent — the rename prefers an existing new key, the bind skips a stat that already carries
 * `morphBindings`, and the stamp leaves an existing array untouched. Each saved stat's code boxes become
 * scripts. (`game_text` narration is normalized separately on read by parseTurnContent.)
 */
export function migrateLegacySaveState(state: GameState): GameState {
  // The global fields first: the steps below read them under their current names.
  const next = { ...migrateGlobalFields(state) };
  if (Array.isArray(next.globalTraits)) {
    // renameTraitDescriptions returns loosened records; the shape matches Trait (new keys added, legacy
    // `description` dropped), so cast back.
    next.globalTraits = renameTraitDescriptions(next.globalTraits) as unknown as Trait[];
  }
  if (Array.isArray(next.globalStats)) {
    // autoBindLegacyBodyStats preserves each stat's value, so the (narrower) PlayerStat shape is intact.
    next.globalStats = autoBindLegacyBodyStats(next.globalStats) as unknown as PlayerStat[];
  }
  if (!Array.isArray(next.discoveredEntities)) next.discoveredEntities = [];
  return migrateSnapshotAiMax(migrateSnapshotTraitRows(migrateSnapshotScripts(next)));
}

/** A snapshot's Body state as a save before Body Modifiers stores it. */
type PreModifierBodies = Omit<BodyRuntime, 'sourcesOn'> & { traitsOn?: BodyTraitOn[]; sourcesOn?: BodySourceOn[] };

/** A snapshot's `bodies.traitsOn` as trait entries of `bodies.sourcesOn`, in the same order. Idempotent. */
function migrateSnapshotBodySources(state: GameState): GameState {
  const bodies = state.bodies as PreModifierBodies | undefined;
  if (!bodies || !('traitsOn' in bodies)) return state;
  const { traitsOn, ...rest } = bodies;
  const traits = (traitsOn ?? []).map((on): BodySourceOn => ({ kind: 'trait', ownerId: on.ownerId, traitId: on.traitId }));
  const sourcesOn = [...traits, ...(rest.sourcesOn ?? [])];
  return { ...state, bodies: { ...rest, ...(sourcesOn.length && { sourcesOn }) } };
}

/** Drop a snapshot's own `fullMessageHistory` copy — the canonical history lives once at
 *  `SaveObject.messageHistory`. Returns the same reference when there's nothing to strip (idempotent). */
export function stripSnapshotHistory(state: GameState): GameState {
  if (state.fullMessageHistory === undefined) return state;
  const { fullMessageHistory: _drop, ...rest } = state;
  return rest as GameState;
}

/** Point a snapshot's `playerModelId` at the seeded library record when it holds either older id of the
 *  bundled Avatar. Every other value passes through. */
function migrateDefaultAvatarId(state: GameState): GameState {
  const character = state?.characterData as LegacyCharacterData | null;
  const current = character?.playerModelId;
  if (!character || !current || !LEGACY_DEFAULT_AVATAR_VALUES.includes(current)) return state;
  const migrated: LegacyCharacterData = { ...character, playerModelId: DEFAULT_AVATAR_ID };
  return { ...state, characterData: migrated };
}

/** The legacy fixed body fields, before they were folded into the generic `bodyMorphs` map. */
type LegacyCharacterBody = {
  bodyShape?: { pear?: number; apple?: number; hourglass?: number };
  bellySize?: number;
  breastsSize?: number;
  bodyWeight?: number;
};

/** Legacy fixed body field → the morph name it drove. */
const LEGACY_BODY_MORPHS: Array<[keyof Omit<LegacyCharacterBody, 'bodyShape'>, string]> = [
  /* eslint-disable no-restricted-syntax -- legacy field and model morph names */
  ['bellySize', 'Belly'],
  ['bodyWeight', 'Fat'],
  ['breastsSize', 'Breasts'],
];
const LEGACY_SHAPE_MORPHS: Array<[keyof NonNullable<LegacyCharacterBody['bodyShape']>, string]> = [
  ['pear', 'B_Pear'],
  ['hourglass', 'B_HourGlass'],
  ['apple', 'B_Apple'],
];
/* eslint-enable no-restricted-syntax */

/**
 * Fold a legacy character's fixed body fields (`bellySize`/`bodyWeight`/`breastsSize` and the `bodyShape`
 * trio) into the generic `bodyMorphs` map, keyed by the morph each drove. Presence-based and idempotent: a
 * character already carrying `bodyMorphs` is returned untouched. Only nonzero values are carried (0 = off =
 * absent), and the old fields are dropped from the result. The stored numbers are unchanged — they were
 * already raw morph influences — so the map renders identically to the old fixed fields.
 */
function migrateBodyMorphs(state: GameState): GameState {
  const character = state?.characterData as (typeof state.characterData & LegacyCharacterBody) | null;
  if (!character || character.bodyMorphs) return state;
  const bodyMorphs: Record<string, number> = {};
  for (const [field, morph] of LEGACY_BODY_MORPHS) {
    const v = character[field];
    if (typeof v === 'number' && v !== 0) bodyMorphs[morph] = v;
  }
  for (const [field, morph] of LEGACY_SHAPE_MORPHS) {
    const v = character.bodyShape?.[field];
    if (typeof v === 'number' && v !== 0) bodyMorphs[morph] = v;
  }
  const { bodyShape: _s, bellySize: _b, breastsSize: _br, bodyWeight: _w, ...rest } = character;
  return { ...state, characterData: { ...rest, bodyMorphs } };
}

/**
 * Migrate a save envelope to the current shape — the single path both the file-import boundary and the load
 * path run, so they can't drift. Three concerns, each idempotent:
 *   1. Legacy field migration (numeric `version: 2` ≙ v1.2): migrate trait/stat/discovered copies on every
 *      snapshot, realign the one-slot-short state history (append current), and re-stamp `APP_VERSION`.
 *   2. Storage cleanup (presence-based, every envelope): hoist the one canonical flat history to top-level
 *      `messageHistory` and strip the per-snapshot `fullMessageHistory` copies. Old saves (any version) carry
 *      the history on `currentState`; already-migrated saves already have `messageHistory` and stripped
 *      snapshots, so this is a no-op for them.
 *   3. Player model (presence-based, every envelope): rewrite the `'default'` sentinel to the seeded model's
 *      library id. A save that never used it is untouched, and a rewritten one no longer matches.
 *   4. Body morphs (presence-based, every snapshot): fold the legacy fixed body fields into the generic
 *      `bodyMorphs` map. A character already carrying the map is untouched.
 *   5. Global fields (presence-based, every snapshot): `playerStats` and `playerTraits` become `globalStats` and
 *      `globalTraits`, and the cascade-off and applied-value maps split into global and owners parts.
 *   6. Scripts (presence-based, every snapshot): each saved stat's two code boxes become scripts.
 *   7. Stat bindings (presence-based, every snapshot): each saved stat's bare binding names become `{ name }`.
 *   8. Item Instance keys (presence-based, every snapshot and message): `itemCopies`, `copyId` and `targetCopyId`
 *      become `itemInstances`, `instanceId` and `targetInstanceId`, in the Action List and saved Tool writes too.
 * The appended current page stays `=== currentState`, so `gameStates[page - 1]` resolves the current page
 * identically. Pure — callers decide whether to persist the result (import) or just load it (load).
 */
/** A snapshot with every saved stat's two code boxes rewritten as scripts. The same snapshot when none has one. */
function migrateSnapshotScripts(state: GameState): GameState {
  const migrate = (stats: PlayerStat[]) => {
    const next = stats.map(migrateStatBoxes);
    return next.some((stat, i) => stat !== stats[i]) ? next : stats;
  };
  const globalStats = Array.isArray(state.globalStats) ? migrate(state.globalStats) : state.globalStats;
  const entityStats = state.entityStats && Object.fromEntries(
    Object.entries(state.entityStats).map(([id, stats]) => [id, Array.isArray(stats) ? migrate(stats) : stats]),
  );
  const entitiesSame = !state.entityStats || Object.entries(state.entityStats).every(([id, stats]) => entityStats?.[id] === stats);
  if (globalStats === state.globalStats && entitiesSame) return state;
  return { ...state, globalStats, ...(entityStats ? { entityStats } : {}) };
}

/** A snapshot with every saved stat's bindings as objects, global and each entity's. The same snapshot when none
 *  holds a bare name. */
function migrateSnapshotMorphBindings(state: GameState): GameState {
  const globalStats = migrateStatListMorphBindings(state.globalStats);
  const entityStats = state.entityStats && Object.fromEntries(
    Object.entries(state.entityStats).map(([id, stats]) => [id, migrateStatListMorphBindings(stats)]),
  );
  const entitiesSame = !state.entityStats || Object.entries(state.entityStats).every(([id, stats]) => entityStats?.[id] === stats);
  if (globalStats === state.globalStats && entitiesSame) return state;
  return { ...state, globalStats, ...(entityStats ? { entityStats } : {}) };
}

/** A saved stat with the AI's cap moves kept apart from its base. */
type PreInstantAiStat = PlayerStat & { aiMaxDelta?: number };

/** `stats` with each AI cap move folded into the max's base, where an Instant write keeps it; the same array when
 *  none carries one. */
function foldAiMaxDelta(stats: PreInstantAiStat[]): PlayerStat[] {
  if (!stats.some((stat) => 'aiMaxDelta' in stat)) return stats;
  return stats.map((stat) => {
    if (!('aiMaxDelta' in stat)) return stat;
    const { aiMaxDelta = 0, ...rest } = stat;
    return rest.baseMax === undefined ? rest : { ...rest, baseMax: rest.baseMax + aiMaxDelta };
  });
}

/** A snapshot whose global and entity stats keep no AI cap move apart from the base. The same snapshot when none
 *  does. Idempotent. */
export function migrateSnapshotAiMax(state: GameState): GameState {
  const globalStats = Array.isArray(state.globalStats) ? foldAiMaxDelta(state.globalStats) : state.globalStats;
  let entityStats = state.entityStats;
  for (const [id, stats] of Object.entries(state.entityStats ?? {})) {
    const folded = foldAiMaxDelta(stats);
    if (folded !== stats) entityStats = { ...entityStats, [id]: folded };
  }
  if (globalStats === state.globalStats && entityStats === state.entityStats) return state;
  return { ...state, globalStats, ...(entityStats && { entityStats }) };
}

/** A snapshot that keeps its trait records in `appliedTraitValues`. */
type PreModifierTraitSnapshot = GameState & { appliedTraitValues?: SavedAppliedValues };

/** A snapshot with its saved traits' Stat Changes as Modifier rows, its discovered entities in the save form, and its
 *  trait records as trait copies in the Modifier ledger, and its Body trait order as Body sources. The same snapshot when
 *  none needs it. Idempotent. */
export const migrateSnapshotTraitRows = (state: GameState): GameState => migrateSnapshotBodySources(migrateSnapshotModifierRows(state));

function migrateSnapshotModifierRows(state: GameState): GameState {
  const { appliedTraitValues: saved, ...rest }: PreModifierTraitSnapshot = state;
  const globalTraits = migrateTraitListRows(state.globalTraits);
  // eslint-disable-next-line i18next/no-literal-string -- field name
  const discoveredEntities = state.discoveredEntities && mapList((d) => withField(d, 'entity', migrateSaveEntity))(state.discoveredEntities) as GameState['discoveredEntities'];
  if (saved === undefined && globalTraits === state.globalTraits && discoveredEntities === state.discoveredEntities) return state;
  const copies = savedRecordCopies(saved);
  const modifiers = { ...rest.modifiers };
  for (const [holderId, held] of Object.entries(copies)) modifiers[holderId] = [...(modifiers[holderId] ?? []), ...held];
  return {
    ...rest, globalTraits, ...(discoveredEntities && { discoveredEntities }), ...(Object.keys(modifiers).length && { modifiers }),
  };
}

/** The memory-editing fields saves wrote before the shared text edit layer. */
interface ReleasedMemoryFields {
  memoryEdits?: Record<string, TextRewrite>;
  memoryDeleted?: string[];
}

/** `save` with its released `memoryEdits` and `memoryDeleted` folded into `turnTextEdits` and dropped. */
function migrateMemoryChanges(save: SaveObject): SaveObject {
  const { memoryEdits, memoryDeleted, ...rest }: SaveObject & ReleasedMemoryFields = save;
  if (memoryEdits === undefined && memoryDeleted === undefined) return save;
  const turnTextEdits = foldMemoryChanges(rest.turnTextEdits, memoryEdits, memoryDeleted);
  const { turnTextEdits: _was, ...others } = rest;
  return Object.keys(turnTextEdits).length ? { ...others, turnTextEdits } : others;
}

/** A save's copy of one book through the Library dictionary entry, with a missing entry list read as empty. */
const bookInSaveShape = (book: unknown): unknown =>
  migrateLibraryDictionary(isRecordLike(book) && book.entries == null ? { ...book, entries: [] } : book);

export function migrateSave(input: SaveObject): SaveObject {
  const save = migrateMemoryChanges(input);
  const isLegacy = typeof save.version === 'number';
  const migratedCurrent = isLegacy ? migrateLegacySaveState(save.currentState) : save.currentState;
  const migratedHistory = isLegacy ? save.stateHistory.map(migrateLegacySaveState) : save.stateHistory;
  // Canonical flat history: an already-hoisted top-level copy, else the current snapshot's own copy.
  const messageHistory = (save.messageHistory ?? migratedCurrent.fullMessageHistory ?? []).map(migrateMessageInstanceKeys);
  const normalizeSnapshot = (s: GameState) =>
    migrateSnapshotAiMax(migrateSnapshotTraitRows(migrateItemInstanceKeys(migrateSnapshotMorphBindings(migrateSnapshotScripts(migrateBodyMorphs(migrateDefaultAvatarId(migrateGlobalFields(s))))))));
  const currentState = normalizeSnapshot(stripSnapshotHistory(migratedCurrent));
  const history = isLegacy
    ? appendCurrentToHistory(migratedHistory.map(stripSnapshotHistory), currentState)
    : migratedHistory.map(stripSnapshotHistory);
  const stateHistory = history.map(normalizeSnapshot);
  // The save's own copies of the playthrough's books take the Library dictionary entry, ungated like the world's.
  const dictionaries = mapList(bookInSaveShape)(save.dictionaries) as SaveObject['dictionaries'];
  const actionList = migrateActionListKeys(save.actionList);
  const sentActions = migrateSentActionKeys(save.sentActions);
  const { before, ...opening } = readOpeningRecord(save.openingRecord);
  return {
    ...save,
    currentState,
    stateHistory,
    messageHistory,
    ...(actionList ? { actionList } : {}),
    ...(sentActions ? { sentActions } : {}),
    ...(before ? { openingRecord: { ...opening, before: { ...before, state: normalizeSnapshot(before.state as GameState) } } } : {}),
    ...(dictionaries ? { dictionaries } : {}),
    version: isLegacy ? APP_VERSION : save.version,
  };
}
