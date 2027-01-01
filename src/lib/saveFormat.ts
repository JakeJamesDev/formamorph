/**
 * The save detector: the lowest save format whose shape a raw save uses. One entry per release that broke the
 * save reader of the release before it; the evidence for each is the spec's save format table. A save's
 * embedded cast, stats, traits and dictionaries are world shapes, so the world signals read them (Q49).
 */
import { WORLD_FORMATS, detectWorldFormat } from './worldFormat';

/** What one walk of a raw save collects for the signals. */
interface SaveShape {
  save: Record<string, unknown>;
  /** Every key the save's own fields use, at any depth, outside the world records it embeds. */
  keys: Set<string>;
}

interface SaveSignal {
  /** What the release wrote, in a few words. */
  name: string;
  test: (shape: SaveShape) => boolean;
}

export interface SaveFormatEntry {
  format: number;
  /** The first release that reads this format. */
  release: string;
  /** Signals only a save carries. The world signals of the same release count too. */
  signals: SaveSignal[];
}

/** The top-level key of a packed save. Its presence alone marks the packed form. */
export const PACKED_HISTORY_FIELD = 'packedHistory';

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const someKey = (...keys: string[]) => (shape: SaveShape) => keys.some((key) => shape.keys.has(key));
/** Whether a saved state holds `key` as a record with something in it. */
const someStateHolds = (key: string) => ({ save }: SaveShape): boolean =>
  [save.currentState, ...(Array.isArray(save.stateHistory) ? save.stateHistory : [])].some((state) => {
    const held = isRecord(state) ? state[key] : undefined;
    return isRecord(held) && Object.keys(held).length > 0;
  });

/** A release whose save shape broke nothing beyond the world records a save embeds. */
const worldOnly = (format: number, release: string): SaveFormatEntry => ({ format, release, signals: [] });

/* eslint-disable no-restricted-syntax -- release versions, save keys and the signals' developer names; none is shown */
/** Every save format, oldest first. Format 1 is the shape v2.17.0 reads. Every world release has a save format. */
export const SAVE_FORMATS: readonly SaveFormatEntry[] = [
  worldOnly(1, '2.17.0'),
  worldOnly(2, '2.19.0'),
  worldOnly(3, '3.0.0'),
  worldOnly(4, '3.1.0'),
  worldOnly(5, '3.2.0'),
  worldOnly(6, '3.2.3'),
  { format: 7, release: '3.3.0', signals: [{ name: 'global stat and trait fields', test: someKey('globalStats', 'globalTraits') }] },
  worldOnly(8, '3.3.1'),
  worldOnly(9, '3.4.0'),
  { format: 10, release: '3.5.0', signals: [{ name: 'chosen Avatar', test: someKey('chosenVrm') }] },
  worldOnly(11, '3.6.0'),
  { format: 12, release: '3.7.0', signals: [{ name: 'entity engine states', test: someKey('uniqueStates', 'genericStates') }] },
  {
    format: 13,
    release: '3.8.0',
    signals: [
      { name: 'Item Instance keys', test: someKey('itemInstances', 'instanceId', 'targetInstanceId') },
      { name: 'named memory revisions', test: ({ save }) => Array.isArray(save.memoryNotes) && save.memoryNotes.some((note) => isRecord(note) && Array.isArray(note.revisions)) },
    ],
  },
  { format: 14, release: '3.9.0', signals: [{ name: 'turn text edits', test: ({ save }) => isRecord(save.turnTextEdits) }] },
  { format: 15, release: '3.10.0', signals: [{ name: 'Modifier ledger', test: someStateHolds('modifiers') }] },
  {
    format: 16,
    release: '3.13.0',
    signals: [
      { name: 'Skill cooldowns', test: someStateHolds('skillCooldowns') },
      { name: 'packed history', test: ({ save }) => Object.hasOwn(save, PACKED_HISTORY_FIELD) },
    ],
  },
];

/** The highest save format this app reads. */
export const SAVE_FORMAT = SAVE_FORMATS[SAVE_FORMATS.length - 1].format;

/** Keys whose values are world records the world signals read, never the save's own fields. */
const STAT_KEYS = ['globalStats', 'playerStats'];
const TRAIT_KEYS = ['globalTraits', 'playerTraits'];
const EMBEDDED_KEYS = new Set(['discoveredEntities', 'dictionaries', 'entityStats', ...STAT_KEYS, ...TRAIT_KEYS]);
/* eslint-enable no-restricted-syntax */

/** The save's own keys, and the world records it embeds in every snapshot, as one raw world. */
function readSave(save: Record<string, unknown>): { shape: SaveShape; world: Record<string, unknown> } {
  const keys = new Set<string>();
  const entities: unknown[] = [];
  const stats: unknown[] = [];
  const traits: unknown[] = [];
  const stack: unknown[] = [save];
  // The turns of a long save share most of their values, so each is read once.
  const seen = new Set<unknown>(stack);
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    stack.push(value);
  };
  while (stack.length) {
    const value = stack.pop();
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
    } else if (isRecord(value)) {
      if (Array.isArray(value.discoveredEntities)) {
        for (const found of value.discoveredEntities) if (isRecord(found) && isRecord(found.entity)) entities.push(found.entity);
      }
      for (const key of STAT_KEYS) if (Array.isArray(value[key])) stats.push(...value[key] as unknown[]);
      if (isRecord(value.entityStats)) for (const list of Object.values(value.entityStats)) if (Array.isArray(list)) stats.push(...list);
      for (const key of TRAIT_KEYS) if (Array.isArray(value[key])) traits.push(...value[key] as unknown[]);
      for (const [key, child] of Object.entries(value)) {
        keys.add(key);
        if (!EMBEDDED_KEYS.has(key)) visit(child);
      }
    }
  }
  const dictionaries = Array.isArray(save.dictionaries) ? save.dictionaries : [];
  return { shape: { save, keys }, world: { entities, stats, traits, dictionaries } };
}

/** The save format of a world format's release. */
const saveFormatOfWorld = (worldFormat: number): number => {
  const release = WORLD_FORMATS.find((entry) => entry.format === worldFormat)!.release;
  return SAVE_FORMATS.find((entry) => entry.release === release)!.format;
};

/** The lowest save format whose shape `raw` uses. Content with no signal is format 1. */
export function detectSaveFormat(raw: unknown): number {
  if (!isRecord(raw)) return 1;
  const { shape, world } = readSave(raw);
  const format = saveFormatOfWorld(detectWorldFormat(world));
  for (let i = SAVE_FORMATS.length - 1; i > 0 && SAVE_FORMATS[i].format > format; i--) {
    if (SAVE_FORMATS[i].signals.some((signal) => signal.test(shape))) return SAVE_FORMATS[i].format;
  }
  return format;
}
