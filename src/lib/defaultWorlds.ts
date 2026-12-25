// The bundled default worlds, plus the record of which ones the player has deleted.
//
// Deleting a default used to be undone on the next Main Menu mount: the seeder decides purely on presence, so
// an absent default is indistinguishable from a never-seeded one and gets re-created. The tombstone below is
// what tells those two states apart.

import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import type { World } from '@/types';
import { migrateWorld } from '@/lib/version';
import { holdsPlayerContent } from '@/lib/worldLibrary';

/** A built-in world to seed on first run; `bundledWorlds` reads its JSON by `id`. */
export interface DefaultWorldSeed {
  id: string;
  defaultName: string;
  /** First seeded once the entity library holds an entity; stays seeded after that. */
  needsLibraryEntity?: true;
}

/** The bundled worlds' text and hashes, by world id. */
export interface BundledWorlds {
  /** The `contentHash` of what `read` returns, without loading the world. */
  hashOf(id: string): Promise<string>;
  read(id: string): Promise<string>;
}

/** The bundled defaults; their names are the bundled worlds' own titles (Q15). Shared so the seeder, the delete path, and the UI all agree on what "default" means. */
export const DEFAULT_WORLDS: DefaultWorldSeed[] = [
  { id: 'rampage', defaultName: fixedEnglish('City Rampage') },
  { id: 'valentines', defaultName: fixedEnglish('Valentines Survival') },
  { id: 'drone', defaultName: fixedEnglish('Reincarnated Drone') },
  { id: 'veilwood', defaultName: fixedEnglish('Veilwood') },
  { id: 'sugarscape', defaultName: fixedEnglish('Sugarscape Survival') },
  { id: 'slime', defaultName: fixedEnglish('Slime Outbreak') },
  { id: 'emberwatch', defaultName: fixedEnglish('Emberwatch') },
  { id: 'open-chat', defaultName: fixedEnglish('Open Chat'), needsLibraryEntity: true },
];

export const isDefaultWorldId = (id: string): boolean => DEFAULT_WORLDS.some((w) => w.id === id);

/** Whether a library list row is a bundled default still holding the bundled content. Rows carry no bundle hash,
 *  which the stored-record check (`isUneditedDefault`) reads. */
export const isUnchangedDefaultWorld = (world: { id?: string; dirty?: boolean; downloadedAt?: string }): boolean =>
  isDefaultWorldId(world.id ?? '') && !holdsPlayerContent(world);

/**
 * The world data the seeder stores for a bundled file. `migrateWorld` spreads the parsed world, so every
 * authored section survives. It also folds a legacy flat `dictionary` into books. This function sets only
 * `id` and a fallback `worldOverview`.
 *
 * @param worldData - The parsed bundled JSON
 * @param seed - The bundled world it seeds
 */
export function seedWorldData(worldData: Record<string, unknown>, seed: DefaultWorldSeed): World {
  return migrateWorld({
    ...worldData,
    id: seed.id,
    worldOverview: worldData.worldOverview || {
      name: seed.defaultName,
      description: i18n.t(($) => $.game.defaultWorlds.overview, { name: seed.defaultName }),
      author: '',
      thumbnail: '',
      bgm: null,
      systemPrompt: '',
    },
  });
}

/** Local-only; never exported with a world or save. */
const DELETED_DEFAULTS_KEY = 'FORMAMORPH_deletedDefaultWorlds';

/** Ids of default worlds the player deleted. A malformed/absent value reads as "none deleted". */
export function readDeletedDefaultWorlds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_DEFAULTS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

/**
 * Record that the player deleted a default world, so the seeder leaves it alone from now on — including when
 * the bundled copy later changes. Undone only by `clearDeletedDefaultWorlds` (Settings → Data → Reset).
 */
export function tombstoneDefaultWorld(id: string): void {
  if (!isDefaultWorldId(id)) return;
  const deleted = readDeletedDefaultWorlds();
  if (deleted.has(id)) return;
  deleted.add(id);
  try {
    localStorage.setItem(DELETED_DEFAULTS_KEY, JSON.stringify([...deleted]));
  } catch {
    // A full/blocked localStorage only costs us the tombstone — the delete itself already happened.
  }
}

/** Forget one default's deletion: it is stored again, so it no longer counts as deleted. */
export function forgetDeletedDefaultWorld(id: string): void {
  const deleted = readDeletedDefaultWorlds();
  if (!deleted.delete(id)) return;
  try {
    localStorage.setItem(DELETED_DEFAULTS_KEY, JSON.stringify([...deleted]));
  } catch {
    // A storage that won't write leaves the count one high; the world itself is stored.
  }
}

/** Forget every deletion, so the next seed pass re-creates the missing defaults. The escape hatch behind
 *  Settings → Data → Reset → Restore Default Worlds. */
export function clearDeletedDefaultWorlds(): void {
  try {
    localStorage.removeItem(DELETED_DEFAULTS_KEY);
  } catch {
    // Nothing to do — a storage that won't delete will also have refused to write the tombstone.
  }
}
