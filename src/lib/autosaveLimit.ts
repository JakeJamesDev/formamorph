/** Which autosaves Autosaves Kept has room for. Free of the DOM, storage and text, so a worker can read the marks. */
import type { SaveRecord } from '@/types';

/** What the limit needs to know of an autosave: its world and when it was taken (0 when unknown). */
export interface AutosaveMark {
  worldId?: string;
  worldName: string | null;
  time: number;
}

/** A save by its id; only an autosave has a mark. */
export interface MarkedSave {
  id: string;
  autosave?: AutosaveMark;
}

/** A save's timestamp as a time, or 0 when it is missing or unreadable. */
export const timestampTime = (timestamp: string | undefined): number => Date.parse(timestamp ?? '') || 0;

/** When a save was taken, or 0 when it has no readable time. */
export const savedTime = (record: Pick<SaveRecord, 'currentState'>): number => timestampTime(record.currentState?.timestamp);

/** The mark of an autosave; undefined for any other save. */
export const autosaveMark = (record: SaveRecord): AutosaveMark | undefined => (record.isAutosave
  ? { worldId: record.worldId, worldName: record.currentState?.worldName ?? null, time: savedTime(record) }
  : undefined);

/** How many autosaves a setting of `slots` keeps: at least one. */
export const slotsKept = (slots: number): number => Math.max(1, Math.floor(slots));

/** One world's autosaves share a key: its id, or its name when a save has no world id. */
const worldKey = ({ worldId, worldName }: AutosaveMark): string => JSON.stringify(worldId ? { worldId } : { worldName });

/**
 * The incoming autosaves past the newest `slots` of their world, counted together with the stored ones.
 * An id on both sides counts once, as the stored save, and is never past the limit. On equal times the
 * stored autosave counts as newer.
 */
export function autosavesOverLimit(stored: MarkedSave[], incoming: MarkedSave[], slots: number): Set<string> {
  const storedIds = new Set(stored.map((save) => save.id));
  const worlds = new Map<string, { id: string; time: number }[]>();
  // Stored first: the sort is stable, so they stay ahead on equal times.
  for (const { id, autosave } of [...stored, ...incoming.filter((save) => !storedIds.has(save.id))]) {
    if (!autosave) continue;
    const key = worldKey(autosave);
    worlds.set(key, [...worlds.get(key) ?? [], { id, time: autosave.time }]);
  }
  const over = [...worlds.values()].flatMap((saves) => saves.sort((a, b) => b.time - a.time).slice(slotsKept(slots)));
  return new Set(over.map((save) => save.id).filter((id) => !storedIds.has(id)));
}
