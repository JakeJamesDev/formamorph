/** The World Editor view values this device keeps. They never reach the world. */

import { boolCodec, type Codec } from './usePersistentState';
import type { MediaGrouping } from './mediaIndex';

/** The list the Scripts tab shows. */
export type ScriptsView = 'turn' | 'each' | 'items' | 'owners';

const groupingCodec: Codec<MediaGrouping> = {
  parse: (raw) => {
    if (raw !== 'parent' && raw !== 'type') throw new Error('unknown grouping');
    return raw;
  },
  serialize: (value) => value,
};

const scriptsViewCodec: Codec<ScriptsView> = {
  parse: (raw) => {
    if (raw !== 'turn' && raw !== 'each' && raw !== 'items' && raw !== 'owners') throw new Error('unknown view');
    return raw;
  },
  serialize: (value) => value,
};

interface Pref<T> {
  key: string;
  /** The value of a device that has saved none. */
  value: T;
  codec: Codec<T>;
}

export const editorPrefs = {
  mediaGrouping: { key: 'fm-media-grouping', value: 'parent', codec: groupingCodec } as Pref<MediaGrouping>,
  mediaLargestFirst: { key: 'fm-media-largest-first', value: false, codec: boolCodec } as Pref<boolean>,
  scriptsView: { key: 'fm-scripts-view', value: 'turn', codec: scriptsViewCodec } as Pref<ScriptsView>,
};

/** The saved value, or the fallback for a missing or unreadable one. */
export function readPref<T>({ key, value, codec }: Pref<T>): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? value : codec.parse(raw);
  } catch {
    return value;
  }
}

export function writePref<T>({ key, codec }: Pref<T>, value: T): void {
  try {
    localStorage.setItem(key, codec.serialize(value));
  } catch {
    // Storage is full or blocked; the value lasts for this editor.
  }
}
