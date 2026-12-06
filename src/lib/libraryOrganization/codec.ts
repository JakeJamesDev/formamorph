import { i18n } from '@/i18n/instance';
import type { MainMenuCardTab } from '@/views/mainMenuTabs';
import {
  emptyTabOrganization,
  type LibraryGroup,
  type LibraryGroupSettings,
  type LibraryTabOrganization,
  type LibraryTileSize,
  type PlacementMap,
} from './types';

/** Where each tab's tile arrangement lives, one key per tab so the grids can never bleed into each other. */
export const TILE_STORAGE_KEYS: Record<MainMenuCardTab, string> = {
  worlds: 'FORMAMORPH_worldTiles',
  entities: 'FORMAMORPH_entityTiles',
  dictionaries: 'FORMAMORPH_dictionaryTiles',
  models: 'FORMAMORPH_modelTiles',
};

/**
 * The flat card-order lists the library kept before tiles. Read once, as the seed for a tab that has
 * never been arranged, so an existing library comes through the update in the order the player left it.
 */
export const LEGACY_ORDER_KEYS: Record<MainMenuCardTab, string> = {
  worlds: 'FORMAMORPH_worldOrder',
  entities: 'FORMAMORPH_entityOrder',
  dictionaries: 'FORMAMORPH_dictionaryOrder',
  models: 'FORMAMORPH_modelOrder',
};

const tileSizes: LibraryTileSize[] = ['small', 'medium', 'large'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];

const readJson = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
};

/** A cell index the grid can actually use: a whole number, at or past the board's first row or column. */
const isCell = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/**
 * The per-width arrangement maps. A width that is not a positive whole number of columns, or a home
 * that is not a real cell, is dropped rather than trusted — an unreadable home resolves to a free spot,
 * which is the same thing the board does for a tile it has never seen.
 */
function readPlacements(raw: unknown): Record<number, PlacementMap> {
  if (!isRecord(raw)) return {};

  const placements: Record<number, PlacementMap> = {};
  for (const [key, value] of Object.entries(raw)) {
    const width = Number(key);
    if (!Number.isInteger(width) || width <= 0 || !isRecord(value)) continue;

    const places: PlacementMap = {};
    for (const [id, spot] of Object.entries(value)) {
      if (isRecord(spot) && isCell(spot.row) && isCell(spot.col)) {
        places[id] = { row: spot.row, col: spot.col };
      }
    }
    placements[width] = places;
  }
  return placements;
}

/** A stored group, or null when the entry is not one — an empty folder included, since it shows nothing. */
const readGroup = (id: string, value: unknown, taken: Set<string>): LibraryGroup | null => {
  if (!isRecord(value)) return null;
  // A member listed in two folders belongs to the first that claimed it; one item, one folder.
  const members = stringList(value.members).filter((member) => !taken.has(member));
  if (members.length === 0) return null;
  members.forEach((member) => taken.add(member));

  return {
    id,
    // A stored group that lost its name gets one at repair (Q8).
    name: typeof value.name === 'string' && value.name.trim() ? value.name : i18n.t(($) => $.game.libraryOrganization.groupFallback),
    members,
    settings: isRecord(value.settings) ? (value.settings as LibraryGroupSettings) : {},
  };
};

/**
 * Read one tab's tile arrangement. Anything unreadable — corrupt JSON, a shape from somewhere else, a
 * half-written record — falls back to the pre-tiles flat order rather than to nothing, so the worst a
 * bad write costs is the grouping, never the library's order.
 */
export function loadTabOrganization(tab: MainMenuCardTab): LibraryTabOrganization {
  const legacy = (): LibraryTabOrganization => ({
    ...emptyTabOrganization(),
    order: stringList(readJson(LEGACY_ORDER_KEYS[tab])),
  });

  const raw = readJson(TILE_STORAGE_KEYS[tab]);
  if (!isRecord(raw)) return legacy();

  const taken = new Set<string>();
  const groups: Record<string, LibraryGroup> = {};
  if (isRecord(raw.groups)) {
    for (const [id, value] of Object.entries(raw.groups)) {
      const group = readGroup(id, value, taken);
      if (group) groups[id] = group;
    }
  }

  const order = stringList(raw.order).filter((id) => (id in groups ? true : !taken.has(id)));
  // A folder the order lost would be unreachable, so it is appended rather than dropped.
  const listed = new Set(order);
  order.push(...Object.keys(groups).filter((id) => !listed.has(id)));

  const sizes: Record<string, LibraryTileSize> = {};
  if (isRecord(raw.sizes)) {
    for (const [id, value] of Object.entries(raw.sizes)) {
      if (tileSizes.includes(value as LibraryTileSize)) sizes[id] = value as LibraryTileSize;
    }
  }

  return { order, groups, sizes, placements: readPlacements(raw.placements) };
}

/** Where each tab keeps the ids the player has already seen a tile for, so a newcomer can be pointed out once. */
export const SEEN_STORAGE_KEYS: Record<MainMenuCardTab, string> = {
  worlds: 'FORMAMORPH_worldTilesSeen',
  entities: 'FORMAMORPH_entityTilesSeen',
  dictionaries: 'FORMAMORPH_dictionaryTilesSeen',
  models: 'FORMAMORPH_modelTilesSeen',
};

/** The ids one tab has shown, or null when the tab has never recorded any. */
export function loadSeenTiles(tab: MainMenuCardTab): string[] | null {
  const raw = readJson(SEEN_STORAGE_KEYS[tab]);
  return Array.isArray(raw) ? stringList(raw) : null;
}

/** Write the ids one tab has shown. A full or blocked storage only means a tile may be pointed out again. */
export function saveSeenTiles(tab: MainMenuCardTab, ids: string[]): void {
  try {
    localStorage.setItem(SEEN_STORAGE_KEYS[tab], JSON.stringify(ids));
  } catch {
    // The in-memory set still stops a repeat for as long as the page lives.
  }
}

/** Write one tab's arrangement. A full or blocked storage costs the arrangement, never the session. */
export function saveTabOrganization(tab: MainMenuCardTab, org: LibraryTabOrganization): void {
  try {
    localStorage.setItem(TILE_STORAGE_KEYS[tab], JSON.stringify(org));
  } catch {
    // Nothing to recover: the in-memory arrangement stands for as long as the page lives.
  }
}
