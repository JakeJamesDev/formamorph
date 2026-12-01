import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "FORMAMORPH_readmeHiddenWorlds";

const listeners = new Set<() => void>();
let readRaw: string | null = null;
let readList: string[] = [];

/** The stored hidden ids, the same array for as long as the stored text is the same. */
function hiddenIds(): string[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch { /* storage refused: nothing is hidden */ }
  if (raw === readRaw) return readList;
  readRaw = raw;
  try {
    const parsed = JSON.parse(raw || "[]");
    readList = Array.isArray(parsed) ? parsed : [];
  } catch {
    readList = [];
  }
  return readList;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * Per-world "show README on entry" flag, defaulting to true. Backs both checkboxes that control it —
 * the main-menu "Show Readme" (writes the flag directly) and the in-game "Don't Show This Again" (writes
 * its inverse) — off a single stored value, which every user of the hook reads, so they stay in sync.
 * Only the hidden world ids are persisted (absent ⇒ shown).
 */
export function useReadmeVisibility() {
  const hidden = useSyncExternalStore(subscribe, hiddenIds);

  const showReadme = useCallback((id: string | null | undefined) => !id || !hidden.includes(id), [hidden]);
  const setShowReadme = useCallback((id: string | null | undefined, show: boolean) => {
    if (!id) return;
    const prev = hiddenIds();
    const next = show ? prev.filter((x) => x !== id) : prev.includes(id) ? prev : [...prev, id];
    if (next === prev) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* not persisted this run */ }
    listeners.forEach((listener) => listener());
  }, []);

  return { showReadme, setShowReadme };
}
