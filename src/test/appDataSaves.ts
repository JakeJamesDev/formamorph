import type { ProfileMergeBridge } from '@/lib/profileMerge/bridge';
import type { SaveRecord } from '@/types';

/** A save of `world` taken on `day` of December. Cast: the merge reads no other field of a save. */
export const saveOf = (id: string, day: number, extra: Partial<SaveRecord> = {}, world = 'w1'): SaveRecord => ({
  id,
  name: id,
  worldId: world,
  currentState: { worldName: world, timestamp: new Date(Date.UTC(2026, 11, day)).toISOString() },
  messageHistory: [],
  ...extra,
}) as unknown as SaveRecord;

export const autosaveOf = (id: string, day: number, world?: string): SaveRecord => saveOf(id, day, { isAutosave: true }, world);

/** An AppData profile that holds only `saves`, with summaries as the desktop reader sends them. */
export function appDataSaves(saves: SaveRecord[], over: Partial<ProfileMergeBridge> = {}): ProfileMergeBridge {
  return {
    offer: async () => ({ merged: [] }),
    summaries: async (keys) => Object.fromEntries(keys.map((key) => [key, key !== 'saves' ? [] : saves.map((save) => ({
      id: save.id,
      size: 1,
      name: save.name,
      timestamp: save.currentState?.timestamp,
      worldId: save.worldId,
      worldName: save.currentState?.worldName ?? undefined,
      autosave: save.isAutosave ? true : undefined,
    }))])),
    record: async (key, id) => (key === 'saves' ? saves.find((save) => save.id === id) ?? null : null),
    settings: async () => ({}),
    modelFolder: async () => ({ source: {}, target: {} }),
    fillModelFolder: async () => {},
    models: async () => ({ source: [], target: [] }),
    moveModel: async () => {},
    restart: async () => {},
    later: async () => {},
    mark: async () => true,
    ...over,
  };
}
