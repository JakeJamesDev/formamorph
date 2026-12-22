// What a new game leaves, and how a run compares with the stored recording. Nothing here mounts anything.
import type { GameViewState } from '@/lib/gameViewState';
import type { PlaythroughState } from '@/lib/playthroughState';
import { decode, encode } from '@/test/saveFixtures/stored';

/** The Game View Store values the start sets. */
export const viewValuesOf = (view: Readonly<GameViewState>) => ({
  playerInput: view.playerInput,
  selectedEntityId: view.selectedEntityId,
  entityImageIndex: view.entityImageIndex,
  locationImageIndex: view.locationImageIndex,
});

export interface NewGameRecording {
  store: Readonly<PlaythroughState>;
  view: ReturnType<typeof viewValuesOf>;
  /** The Opening Narration handed over to be sent; null for an Opening Action. */
  send: { action: string; writtenNarration?: string } | null;
}

/**
 * The provider writes two things after a start. Both modes compare `runtimeCharacterIds`, so an unmounted run
 * attaches the follower book. A library persona's late stats are backfilled: `unmounted` ignores those rows.
 */
export type CompareMode = 'mounted' | 'unmounted';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** `value` with each minted id renamed `id-1`, `id-2`, … by first appearance. Plain keys are walked in sorted
 *  order, so the order a slice was built in does not number the ids. */
export function renumberIds<T>(value: T): T {
  const names = new Map<string, string>();
  const rename = (text: string) => text.replace(UUID, (id) => {
    const known = names.get(id) ?? `id-${names.size + 1}`;
    names.set(id, known);
    return known;
  });
  const walk = (node: unknown): unknown => {
    if (typeof node === 'string') return rename(node);
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== 'object') return node;
    const isId = (key: string) => key.search(UUID) >= 0;
    const keys = Object.keys(node);
    const ordered = [...keys.filter((k) => !isId(k)).sort(), ...keys.filter(isId)];
    return Object.fromEntries(ordered.map((key) => [rename(key), walk((node as Record<string, unknown>)[key])]));
  };
  return walk(value) as T;
}

/** The recording as it is stored and compared. */
export const recordingText = (recording: NewGameRecording): string => encode(renumberIds(recording));

/** `stored` without the library persona rows that only the backfill adds: those the start gave no baseline. */
function withoutLateStats(stored: NewGameRecording): NewGameRecording {
  const { personaRef } = stored.store;
  if (personaRef?.source !== 'library') return stored;
  const rows = stored.store.entityStats[personaRef.entityId] ?? [];
  const seeded = new Set((stored.store.entityStatBaseline[personaRef.entityId] ?? []).map((s) => s.id));
  const entityStats = { ...stored.store.entityStats, [personaRef.entityId]: rows.filter((s) => seeded.has(s.id)) };
  return { ...stored, store: { ...stored.store, entityStats } };
}

/** The two sides of the compare: assert `actual` equals `expected`. */
export function compareSides(actual: NewGameRecording, storedText: string, mode: CompareMode) {
  const run = decode<NewGameRecording>(recordingText(actual));
  const stored = decode<NewGameRecording>(storedText);
  return { actual: run, expected: mode === 'unmounted' ? withoutLateStats(stored) : stored };
}

const stored = import.meta.glob<string>('./expected/*.json', { query: '?raw', import: 'default', eager: true });

/** Whether this run writes the recordings instead of comparing against them. */
export const CAPTURING = process.env.CAPTURE_NEW_GAME === '1';

const fileName = (setup: string, random: number) => `./expected/${setup}@${random}.json`;

export function storedRecording(setup: string, random: number): string {
  const text = stored[fileName(setup, random)];
  if (text === undefined) throw new Error(`No recording of ${setup} at ${random}: run once with CAPTURE_NEW_GAME=1`);
  return text;
}

export async function writeRecording(setup: string, random: number, recording: NewGameRecording): Promise<void> {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { dirname, join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  // Not `new URL(path, import.meta.url)`: Vite rewrites that form into an asset lookup.
  const file = join(dirname(fileURLToPath(import.meta.url)), fileName(setup, random));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, recordingText(recording));
}
