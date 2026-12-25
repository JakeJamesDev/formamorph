import { useEffect, useState } from 'react';
import ModelStorageService from '@/services/ModelStorageService';
import { seededCharacterData } from '@/lib/legacyVrm';
import { playedVrmPick, playVrmContext, resolvePlayedVrm } from '@/lib/vrmResolver';
import type { ResolvedPersona } from '@/lib/persona';
import type { PlaythroughStore } from '@/lib/playthroughState';
import type { Entity, WorldOverview } from '@/types';

/** The library's Avatar names by id, in library order. An unreadable library reads as empty. */
export async function readLibraryNames(): Promise<ReadonlyMap<string, string>> {
  const models = await ModelStorageService.getModelMetadata().catch(() => []);
  return new Map(models.map((m) => [m.id, m.name]));
}

/** The ids in the Avatar library, read once per mount. `undefined` until the read settles. */
export function useLibraryIds(): ReadonlySet<string> | undefined {
  const [ids, setIds] = useState<ReadonlySet<string>>();
  useEffect(() => {
    let cancelled = false;
    void readLibraryNames().then((names) => {
      if (!cancelled) setIds(new Set(names.keys()));
    });
    return () => { cancelled = true; };
  }, []);
  return ids;
}

/** An empty library, for a resolve that must not wait on the library read. */
const NO_LIBRARY: ReadonlySet<string> = new Set();

/**
 * Seeds default customization for a loaded save that holds none while its played side has an Avatar pick.
 */
export function seedAvatarOnLoad(
  store: PlaythroughStore, persona: ResolvedPersona | null, world: { entities: readonly Entity[]; worldOverview: WorldOverview },
): void {
  const characterData = store.get('characterData');
  const ctx = playVrmContext({
    persona, entities: world.entities, overview: world.worldOverview, characterData, libraryIds: NO_LIBRARY, deviceDefault: undefined,
  });
  // The pick counts on its own: an empty library list resolves User's Default to no Avatar.
  const seeded = seededCharacterData(characterData, !!resolvePlayedVrm(ctx) || !!playedVrmPick(ctx));
  if (seeded !== characterData) store.setters.characterData(seeded);
}
