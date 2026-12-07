/** The year whose midnight show this device last played. Local UI state, never a setting or part of an export. */
export interface ShowRecord {
  read(): number | null;
  write(year: number): void;
}

export const SHOW_RECORD_KEY = 'FORMAMORPH_newYearShow';

/** The device's record, in local storage. A failed read or write (private mode) reads as no record. */
export const storedShowRecord: ShowRecord = {
  read() {
    try {
      const year = Number(localStorage.getItem(SHOW_RECORD_KEY));
      return Number.isInteger(year) && year > 0 ? year : null;
    } catch {
      return null;
    }
  },
  write(year) {
    try {
      localStorage.setItem(SHOW_RECORD_KEY, String(year));
    } catch {
      /* private mode: the show may play again next session */
    }
  },
};

/** A record held in memory, for a forced dev date: the show replays on each load and the device's record stays untouched. */
export function memoryShowRecord(): ShowRecord {
  let year: number | null = null;
  return { read: () => year, write: (next) => { year = next; } };
}
