# Spec: Packed Save Files

Status: done
Status note: 2027-01-01. Tickets 01 and 02. Last landing `79890da10`, with the scan fix `78b244367` after it. No blocking gap. 1 gap deferred to the backlog. Gates green on 2027-01-01.
Spec session: packed-save-files — spec

A save file holds the current turn in full, and each older turn only as what differs from the next one. The stored save and the playthrough keep their shape. This changes the export shape of saves and of the saves in a backup.

## Problem Statement

A player with a very long playthrough cannot export it, and cannot back up anything beside it.

**A very long save can't be exported**

- **Setup:** a save with about 1,500 turns and about 4 new log lines per turn.
- **Steps:** 1. Open **Load Game**. 2. Select **Export save** on that save.
- **Result:** the export fails with `RangeError: Invalid string length`.
- **Expected:** the save downloads as a `.json` file.
- **Seen in:** a player's report on the 3.12.0 desktop app. Reproduced in the export code with a synthetic save, not in the app window. The code on main is the same.

**One save that is too large stops the whole backup**

- **Setup:** one small save, and one save whose record is over the limit (about 1,500 turns with 6 log lines per turn).
- **Steps:** 1. Open **Settings**, then **Data**. 2. Select **Back Up**. 3. Keep both saves selected. 4. Select **Save backup**.
- **Result:** the backup fails with the same error, and no file is written.
- **Expected:** a backup file with every item that fits.
- **Seen in:** the backup code, with a synthetic save. An auto backup uses the same writer; that part is from code reading.

The cause is the same for both. Every turn keeps a snapshot of the playthrough, so **Rewind to Here** and Regenerate can put it back. Each snapshot holds the full Logs list, the full cast and every other value as it was then. In memory and in IndexedDB the snapshots share those values, so they cost little. JSON cannot share, so the file writes every copy. The file grows with the square of the turn count, and passes the limit of one JavaScript string (about 537 million characters).

| 1,500 turns | Stored | Export today | Backup record today |
|---|---|---|---|
| No log lines | 5M | 10M | 7M |
| 3 log lines per turn | 15M | 523M | 297M |
| 4 log lines per turn | 19M | 693M, fails | 393M |
| 6 log lines per turn | 26M | 1,035M, fails | 586M, fails |

## Solution

An exported save is a small file, whatever its length. It holds the same playthrough: after an import, every page shows its own Logs, stats, cast and items, and **Rewind to Here** works on every turn.

A backup holds saves in the same small form. When a record still cannot be written, the backup leaves that one out, keeps all the others, and says how many it left out.

Files from older versions import and restore as today. Formamorph 3.10 to 3.12 refuse a new file and ask for an update. 3.9 and older have no format check. 2.2 to 3.9 do not import the file. 2.1 and older import it, but the save does not work there.

## Rulings

- **Q1.** Every exported save uses the packed form, whatever its size. Ruled by the user. Accepted cost: Formamorph 3.12 and older cannot import a save exported from the next release. Only 3.10 to 3.12 name the update as the reason. The user confirmed this ruling with that fact corrected.
- **Q2.** A backup skips a record that it cannot write, and counts it as left out. Ruled by the user.
- **Q3.** Test seams: the Save Codec, the backup writer and restore, and one export and import through the Load Game dialog. No new harness and no browser test. Ruled by the user.
- **Q4.** The file holds a general difference between neighbor turns, newest to oldest, with the current state in full. This replaces the first draft, which wrote a whole value again on any change and had a rule of its own for the Logs. Ruled by the user after an adversarial review and a mediator's check, both on 2027-01-01.

## User Stories

1. As a player with a very long playthrough, I want to export my save, so that I can keep a copy outside the app.
2. As a player with a very long playthrough, I want to import that file on another device, so that I can go on there.
3. As a player, I want a backup of a very long save to work, so that I do not lose it.
4. As a player, I want one save that cannot be written to leave my other saves in the backup, so that one bad item does not cost me everything.
5. As a player, I want the backup to tell me how many items it left out, so that I do not trust an incomplete file.
6. As a desktop or Android player, I want auto backups to go on when one record cannot be written, so that I stay protected without doing anything.
7. As a player, I want **Rewind to Here** to work on every turn after an import, so that an exported save is as good as the original.
8. As a player, I want the Logs on an old page to show what they showed then, so that history stays correct.
9. As a player, I want a repeated log line to keep its count for each turn, so that a rewind shows the right number.
10. As a player who rewound or regenerated a turn before the export, I want the shorter Logs kept as they are, so that removed lines do not come back.
11. As a player who edited notes or stats between turns, I want each turn to keep its own value, so that no edit leaks into another turn.
12. As a player with queued or sent actions, I want undo and Regenerate to work after an import, so that the newest turn behaves as before.
13. As a player, I want a page-one re-roll to give the same result after an import, so that the Opening Record survives.
14. As a player, I want a value that a turn did not have to stay absent after an import, so that the save does not gain data.
15. As a player, I want a save file from any older version to import as today, so that my old files stay good.
16. As a player, I want a backup from any older version to restore as today, so that my old backups stay good.
17. As a player on 3.10 to 3.12, I want a clear "requires an update" message for a new save file, so that it does not load broken.
18. As a player on 3.10 to 3.12 who restores a new backup, I want the saves locked until I update, so that they are not damaged.
19. As a player who then updates, I want those locked saves to load, so that the restore was not wasted.
20. As a player, I want exporting a locked save to keep it exactly as it is, so that a newer version can still read it.
21. As a player, I want to share a smaller save file, so that an upload or a message accepts it.
22. As a player, I want the app to stay responsive during an export, so that a long save does not freeze the window.
23. As a player with scene images in a save, I want them in the export as today, so that the packed form loses no picture.
24. As a player, I want saving, autosaving and loading inside the app to behave as today, so that this change touches only files.
25. As a developer, I want a new saved field packed with no extra step, so that no one has to remember this form.
26. As a player, I want one damaged save to leave my other saves listed and restored, so that one bad record does not hide everything.
27. As a player whose only save is too large for a backup, I want no offer to restore my data at startup, so that an old backup does not replace it.
28. As a developer, I want one pack and one unpack in the Save Codec, so that export and backup cannot drift apart.

## Implementation Decisions

- **Only files change.** The stored record, the Playthrough Store and the snapshots keep their shape. Storage already shares the repeated values, so a change there would add a migration and gain little.
- **The Save Codec owns both directions.** It gains a pure pack of a flat-envelope save and a pure unpack of a packed one. Unpack of pack gives a save equal to the original. Unpack returns a save that is not packed unchanged.
- **Pack takes only a flat envelope** whose current state is a record and whose history is a list of records. It returns any other record as it is.
- **The marker is the top-level key `packedHistory`.** Pack always writes it, also for a save with no history. The format signal tests only that top-level key. Unpack acts only when it is present.
- **A packed save has `stateHistory: null`.** Formamorph 3.9 and older have no format check. An empty list would load there and then restore wrong turns. `null` makes 2.2 to 3.9 refuse the file, because their import maps the list. What they show differs: 3.6 to 3.9 call it an invalid save file, 2.4 to 3.5 count it as skipped, and 2.2 and 2.3 show nothing. 2.1 and older check the history only for a numeric `version`, so they store the file as a broken save. No marker can stop them (read in the released sources). A new backup restored there stores the save, which does not load until the player updates.
- **The current state is written in full.** Readers that do not unpack, such as the restore list and the profile merge, can use it.
- **The history is written from newest to oldest.** The newest rollback state is written as its difference from the current state. Each older state is written as its difference from the next newer one. The stored order of the list does not change.
- **One general difference covers every value.** It knows no field names.
  - An equal value is left out.
  - A record lists its changed keys and its removed keys.
  - A list gives its length and its changed entries by index.
  - Any other change writes the whole value.
  - The rule applies at every depth. The Logs need no rule of their own.
- **Key order is kept.** If a difference cannot rebuild the key order of a record, pack writes the whole record.
- **Absent is not unchanged.** A removed key is named. A key that holds `undefined` counts as absent, as in JSON today.
- **Equality is by value, with identity as the shortcut.** A save that came in from an older file shares nothing, and must still pack. Any doubt writes the value.
- **Unpack defines keys safely.** A map key can be a name that a player typed, `__proto__` included.
- **The shape,** from the prototype:

  ```ts
  type Delta =
    | [value: unknown]                                // the whole value
    | { n: number; at?: Record<string, Delta> }       // a list: its length, its changed entries
    | { at?: Record<string, Delta>; gone?: string[] } // a record: changed keys, removed keys

  // in the file
  { currentState: GameState, stateHistory: null, packedHistory: Delta[] }
  ```

  A state equal to its neighbor is `{}`.
- **Other states are written whole:** the snapshots of the Action List, the snapshots and the `before` and `after` states of the sent actions, and the Opening Record. Only the newest turn keeps the action snapshots, and a save has one Opening Record, so none grows with the turn count.
- **Unpack shares.** States that held the same value get the same object, so an imported save is stored as small as the original.
- **Packing runs in the JSON file worker,** with the serialization. The prototype packed 1,500 turns in under 0.1 s when the states share their objects. 300 turns that share nothing took 0.23 s.
- **Save format.** The packed form is a break for older readers, so it gets a signal in the save format table. Format 16 belongs to 3.13.0, which is not released on the day of this spec: the signal joins that entry. If 3.13.0 ships first, add a new entry.
- **Pack sets `format`.** The value is the higher of the format that the unpacked content needs and the format of the packed form. Export and backup both use this stamp. The page does not stamp a save before the worker packs it.
- **Unpack removes the marker and sets `format` from the unpacked content.** A record that is readable after unpack is then not locked in an older version.
- **Import order:** the newer-content gate, then unpack, then the import steps of today. Migrators never see a packed save.
- **What is not packed.** A nested legacy record and a raw legacy record are written as they are. So is a locked save, with the format it already carries.
- **Backup.** Each save record is packed before it is serialized. The bundle's own format number stays, because older readers go on past a newer number. The gate is the `format` on each save record, so a packed record with an old stamp, or with none, would load damaged in 3.10 to 3.12.
- **Restore unpacks before it stores.**
- **A stored record can still be packed.** An older version that restores a new backup stores the packed record as it is and locks it by its stamp (read in the 3.12.0 source). After the update, that record is in the store. Every read of a save record from the store therefore unpacks it, and no caller outside that read knows the form.
- **Locked records pass through.** Pack and unpack return a record as it is when its stamp is above this app's highest format. This holds in the store read, the backup writer, restore and export.
- **Pack returns a packed record as it is.** The backup writer reads the store directly, so it can meet one.
- **One damaged packed record never affects another.** If a stored record cannot be unpacked, the store read returns it as it is, and only loading that save fails. If a record in a backup cannot be unpacked, restore stores it as it is and goes on. An import file that cannot be unpacked is reported as an invalid save file.
- **A record that cannot be serialized counts as left out,** for every category. The backup goes on with the next record.
- **Such a record proves that the library is not wiped.** The startup probe then reports `wiped: false`, so the app does not offer a restore.
- **Four texts change,** because the app can read such an item: `backupRestore.savedWithout`, `backup.nothingRead` and `autoBackup.failedSkipped` in the game catalog, and `autoBackup.failedSkipped` in the settings catalog. Each must be true for an item that the app cannot read and for one that is too large. Change them in every language. `backupRestore.unreadable` stays.
- **No change on the server.** Saves are not community listings.
- **Export-shape reminder:** this changes the save `.json` and the saves in a backup. No released build writes the form, so it needs no compatibility code of its own.

## Testing Decisions

A good test here gives the module a save and checks the save that comes back. It does not assert the packed bytes, except for the one size claim. This is a data-loss path, so each guard is proven by putting its fault back (`test-bar`, "Depth follows risk").

- **Save Codec,** with plain objects. Prior art: the codec's own round-trip tests and the long-save dev fixture.
  - Round trip equals the original for: a grown log, a repeated last line, a log that got shorter, a list that lost an entry in the middle, an absent value after a present one and the reverse, a value that changes and changes back, a save with no rollback state, Action List and sent-action snapshots, the Opening Record.
  - Key order survives the round trip.
  - Round trip equals the original when the snapshots share no object.
  - A locked record, an already packed record and a malformed record pass through pack unchanged.
  - A packed save with no history carries the marker and the format.
  - A state field that the test invents is packed and restored, so a new field needs no step.
  - A save that is not packed passes through unpack unchanged.
  - Unpacked states share equal values.
  - The packed size grows in line with the turn count. Compare two lengths as a ratio, not a time or an absolute size. Use three saves: growing Logs, a cast list in which one entry changes every few turns beside entries with large values, and a list of many stats in which one changes per turn. The long-save dev fixture needs growing Logs and changing values for this.
- **Save format.** A packed save is detected at its format, and a stamp above an older reader's highest format is refused. Prior art: the save format tests.
- **Backup.** Write, wipe, restore and load gives an equal playthrough. A store that already holds a packed record loads it. A record that fails to serialize is left out and counted, and the record after it is in the file. A bundle from before this change restores. Prior art: the backup writer and backup save tests.
  - A packed record made from a row with no `format` carries the new format.
  - A locked record is backed up and restored unchanged.
  - One damaged packed record leaves the other saves listed and restored.
  - The probe does not report a wipe when the only record cannot be serialized. A record that holds a BigInt fails to serialize without a large string.
- **Load Game dialog.** One test exports a save, imports the file, and finds an equal playthrough. It runs the real serialize operation and a real store on `fake-indexeddb`. The current dialog test file mocks both, so this test needs its own file. Prior art: the inline JSON worker test helper, which needs the export operation.
- **The string limit is not reached in a test.** A 537-million-character save is too slow for the suite. The size ratio covers it. Before landing, run the synthetic 1,500-turn save with 6 log lines per turn once by hand (`.scratch/report-331/repro.ts`, on the spec author's machine), and record the size and the time in the ticket.

## Out of Scope

- The stored save, and a limit on the Logs.
- World, entity and dictionary files.
- Reading a file over the string limit. Import reads a file as one string, as today. A save that failed to export never became such a file.
- A save whose scene images alone pass the limit. The backup leaves it out by Q2; the export still fails with its error.
- An export option for older versions (Q1).
- Shrinking a stored save that an older file import made large. An export and import does it.
- Any reply or status change on the player's report.

## Further Notes

- The counts of log lines per turn are assumptions. The reporter's save was never seen, so another value may repeat in it too. Packing every value covers that.
- The prototype measured synthetic saves of 1,500 turns with 4 log lines per turn. 4,000 random histories came back equal as text. An imported save was stored at the size of the original.

  | Save | First draft, whole values | General difference |
  |---|---|---|
  | Long notes, 60 people, 3 stats | 9.1M | 0.8M |
  | 5 characters with 150 KB images that move every 3 turns | 433.6M | 1.7M |
  | 40 stats, one changes per turn | 79.4M | 0.9M |

- Streaming the JSON was considered and rejected. The files stay at hundreds of megabytes, and import still reads a file as one string.
- User docs to update: the Save Game and Load Game sections, and Backup & Restore, in `docs/Saves-and-Backup.md`. State that 3.10 to 3.12 ask for an update, that 2.2 to 3.9 don't import the file, and that 2.1 and older import it but the save doesn't work there. Update the paragraph about items that a backup leaves out.
- The changelog gets a Fixed entry for the export and the backup.
- Workaround for players until the release: a backup with only that save selected. It works while the save's backup record is under the limit.
- **Checked in a browser on 2027-01-01,** with a made-up save of 1,500 turns and 10 log lines per turn, headless Chromium on the dev server. Plain JSON of that save fails with `RangeError: Invalid string length`. Export took 1.6 s for a 7.0 MB file, and import took 1.4 s. After an import and after a restore, 0 of 1,500 turns differ. A rewind to turn 3 keeps its log, stats and notes. A backup with one record over the real string limit keeps the good save and counts one item as left out.
- **The backup scan was slow, and packing did not cause it.** Restore read that backup in 14 s, because the scan searched for the next backslash again at each string. 3.12.0 has the same scan. Commit `78b244367` fixed it: the scan went from 11.2 s to 0.04 s. Import of a single save file does not use the scan.
- **The save format detector reads a shared value once.** Ticket 01 added this outside its text. Without it, an import and each autosave of the 1,500-turn save spent 1.4 s in one detector run.
