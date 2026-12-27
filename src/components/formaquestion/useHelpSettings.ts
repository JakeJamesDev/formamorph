import { useSyncExternalStore } from 'react';
import { DEFAULT_HELP_SETTINGS, helpSettingsCodec, helpSettingsOf, type HelpSettings, type HelpSettingsChange } from '@/lib/formaquestion/helpSettings';
import { customMascots, putMascotPreset, type MascotPreset } from '@/lib/formaquestion/mascotPresets';
import { raiseLibraryWrite } from '@/lib/libraryWriteSignal';
import { PLAYER_STORES } from '../../../electron/playerStores.cjs';

const STORAGE_KEY = PLAYER_STORES.mascots.key;

/** The settings last read, with the stored text they came from. */
let held: { raw: string | null; value: HelpSettings } = { raw: null, value: DEFAULT_HELP_SETTINGS };
const listeners = new Set<() => void>();

/** True while a change that storage refused is the only copy of the settings. */
let unstored = false;

/** The stored text, or undefined when storage is blocked. */
function readRaw(): string | null | undefined {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return undefined;
  }
}

/** The settings on this device; the defaults when none are stored or the value is bad. Parsed again only when the stored text changes. */
function snapshot(): HelpSettings {
  const raw = readRaw();
  // Blocked storage reads the defaults until a change is made, which then holds for the session.
  if (raw === undefined) return unstored ? held.value : DEFAULT_HELP_SETTINGS;
  if (raw === held.raw) return held.value;
  unstored = false;
  let value = DEFAULT_HELP_SETTINGS;
  try {
    if (raw !== null) value = helpSettingsCodec.parse(raw);
  } catch {
    // A bad value reads as the defaults.
  }
  held = { raw, value };
  return value;
}

/** Writes the settings to storage. Throws when storage refuses them, and `held` stays as it was. */
function store(value: HelpSettings) {
  const raw = helpSettingsCodec.serialize(value);
  localStorage.setItem(STORAGE_KEY, raw);
  held = { raw, value };
  unstored = false;
}

/** Tells every user of the hook of the change from `before`, and the auto backup when it changed a custom Mascot. */
function announce(before: HelpSettings) {
  for (const listener of listeners) listener();
  const [was, now] = [before, held.value].map((settings) => customMascots(settings.mascotPresets));
  if (was.length !== now.length || was.some((mascot, at) => mascot !== now[at])) raiseLibraryWrite();
}

/** Applies a change for every user of the hook. Only a change writes to storage. */
function change(next: HelpSettingsChange) {
  const before = snapshot();
  const value = helpSettingsOf(next, before);
  try {
    store(value);
  } catch {
    // Blocked storage: the change holds while a user of the hook is mounted.
    held = { raw: held.raw, value };
    unstored = true;
  }
  announce(before);
}

/**
 * Puts Mascots into the Mascot list by id, over the ones it holds. The active Mascot and every other setting
 * stay. Throws, with nothing changed, when storage refuses the list.
 */
export function storeMascots(mascots: readonly MascotPreset[]): void {
  if (!mascots.length) return;
  const before = snapshot();
  store(helpSettingsOf({ mascotPresets: mascots.reduce(putMascotPreset, before.mascotPresets) }, before));
  announce(before);
}

/** The player's own Mascots as they are now. */
export const currentCustomMascots = (): readonly MascotPreset[] => customMascots(snapshot().mascotPresets);

/** Tells `listener` of each change, also one that another tab made. */
export function subscribeHelpSettings(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
    // With no user left, a refused change has nowhere to live.
    if (listeners.size === 0) {
      held = { raw: null, value: DEFAULT_HELP_SETTINGS };
      unstored = false;
    }
  };
}

/** The settings as they are now, for a handler that must not read a stale render. */
export const currentHelpSettings = snapshot;

/** A change from outside React, as the hook's own change makes it. */
export const changeHelpSettings = change;

/** The Formaquestion settings on this device, shared by every user of the hook, and a change to them. */
export function useHelpSettings() {
  return [useSyncExternalStore(subscribeHelpSettings, snapshot), change] as const;
}
