/**
 * The entity and dictionary detectors. Each format names the world signals that can sit on that record; the
 * evidence is the spec's entity and dictionary format tables.
 */
import { readShape, worldSignal, type WorldSignal } from './worldFormat';

export interface ComponentFormatEntry {
  format: number;
  /** The first release that reads this format. */
  release: string;
  /** The world signals this format holds, as `[world format, signal name]`. */
  signals: ReadonlyArray<readonly [number, string]>;
}

export interface ComponentFormats {
  formats: readonly ComponentFormatEntry[];
  /** World signals that never mark this kind, as `world format:signal name`, with the reason in a comment. */
  worldOnly: ReadonlySet<string>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/* eslint-disable no-restricted-syntax -- release versions and world signal names: ids that look up worldSignal, never shown */
export const ENTITY_FORMATS: ComponentFormats = {
  formats: [
    { format: 1, release: '2.17.0', signals: [] },
    { format: 2, release: '3.0.0', signals: [[3, 'Openings list'], [3, 'Player Name macro']] },
    { format: 3, release: '3.1.0', signals: [[4, 'Blueprints'], [4, 'Character Name macro']] },
    { format: 4, release: '3.2.3', signals: [[6, 'requirement rows']] },
    { format: 5, release: '3.3.0', signals: [[7, 'entity gallery objects'], [7, 'Condition owner key'], [7, 'stat Condition']] },
    { format: 6, release: '3.3.1', signals: [[8, 'stat scripts'], [8, 'stat link scripts']] },
    { format: 7, release: '3.4.0', signals: [[9, 'script API names']] },
    { format: 8, release: '3.5.0', signals: [[10, 'time Condition'], [10, 'Avatar store']] },
    { format: 9, release: '3.6.0', signals: [[11, 'item Condition']] },
    { format: 10, release: '3.7.0', signals: [[12, 'stat binding objects'], [12, 'entity kinds']] },
    { format: 11, release: '3.8.0', signals: [[13, 'Media List links'], [13, 'Routines'], [13, 'option Condition'], [13, 'script API renames']] },
    { format: 12, release: '3.9.0', signals: [[14, 'weather and opening Conditions'], [14, 'Not on a time Condition'], [14, 'Layered Images and masks']] },
    { format: 13, release: '3.10.0', signals: [[15, 'Trait Modifier Rows'], [15, 'stat Enabled gate']] },
    { format: 14, release: '3.13.0', signals: [[16, 'entity Skills'], [16, 'Grant Skill Rows'], [16, 'script Skill reads']] },
  ],
  // Entity stats (3.3.0) and entity traits (3.1.0) are fields the prior release drops whole, so code and
  // trait-group shapes older than them never mark an entity (Q51). The rest, Effects included, live only in a world.
  worldOnly: new Set([
    '2:stat code on the by-name sandbox', '4:Connection legs', '4:persona setting split', '4:trait pick counts',
    '5:stat code routes', '7:Blueprints stats', '10:location galleries', '15:Effects', '15:Item Modifier Rows', '15:Option Modifier Rows',
    '16:Skills', '16:effects chips', '16:quoted chip affixes',
  ]),
};

export const DICTIONARY_FORMATS: ComponentFormats = {
  formats: [
    { format: 1, release: '2.17.0', signals: [] },
    { format: 2, release: '3.0.0', signals: [[3, 'Player Name macro']] },
    { format: 3, release: '3.1.0', signals: [[4, 'Blueprints'], [4, 'Character Name macro']] },
  ],
  // A book holds entries and placeholders: no code, Conditions, galleries or cast.
  worldOnly: new Set([
    '2:stat code on the by-name sandbox', '3:Openings list', '4:Connection legs', '4:persona setting split',
    '4:trait pick counts', '5:stat code routes', '6:requirement rows', '7:entity gallery objects',
    '7:Condition owner key', '7:stat Condition', '7:Blueprints stats', '8:stat scripts', '8:stat link scripts',
    '9:script API names', '10:time Condition', '10:location galleries', '10:Avatar store', '11:item Condition',
    '12:stat binding objects', '12:entity kinds', '13:Media List links', '13:Routines', '13:option Condition',
    '13:script API renames', '14:weather and opening Conditions', '14:Not on a time Condition',
    '14:Layered Images and masks', '15:Effects', '15:Item Modifier Rows', '15:Trait Modifier Rows', '15:Option Modifier Rows', '15:stat Enabled gate',
    '16:Skills', '16:entity Skills', '16:Grant Skill Rows', '16:script Skill reads', '16:effects chips', '16:quoted chip affixes',
  ]),
};
/* eslint-enable no-restricted-syntax */

/** An entity card's gallery fields read as the record's own, so one set of signals covers both. */
function asEntityRecord(raw: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(raw.extraImages) && !isRecord(raw.primaryLayered)) return raw;
  const primary = isRecord(raw.primaryLayered) ? [{ layered: raw.primaryLayered }] : [];
  const extras = Array.isArray(raw.extraImages) ? raw.extraImages : [];
  return { ...raw, images: [...primary, ...extras] };
}

function detector(formats: ComponentFormats, place: (raw: Record<string, unknown>) => Record<string, unknown>) {
  const entries = formats.formats.map((entry) => ({
    format: entry.format,
    tests: entry.signals.map(([format, name]): WorldSignal['test'] => worldSignal(format, name).test),
  }));
  return (raw: unknown): number => {
    if (!isRecord(raw)) return 1;
    const shape = readShape(place(raw));
    for (let i = entries.length - 1; i > 0; i--) {
      if (entries[i].tests.some((test) => test(shape))) return entries[i].format;
    }
    return 1;
  };
}

/** The lowest entity format whose shape `raw`, a library record or an entity card, uses. */
export const detectEntityFormat = detector(ENTITY_FORMATS, (raw) => ({ entities: [asEntityRecord(raw)] }));

/** The lowest dictionary format whose shape `raw`, a library record or a dictionary file, uses. */
export const detectDictionaryFormat = detector(DICTIONARY_FORMATS, (raw) => ({ dictionaries: [raw] }));

/** The highest entity format this app reads. */
export const ENTITY_FORMAT = ENTITY_FORMATS.formats[ENTITY_FORMATS.formats.length - 1].format;
/** The highest dictionary format this app reads. */
export const DICTIONARY_FORMAT = DICTIONARY_FORMATS.formats[DICTIONARY_FORMATS.formats.length - 1].format;
