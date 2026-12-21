# 03: Desktop Auto Backup

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Judgment: the Settings > Data slider label, hint and status line are new player-facing copy.

**What to build:** on desktop, the app writes an auto backup to `Documents\Formamorph\Backups` at startup when the newest is over 24 hours old, keeps the number the player chose, and shows its state in Settings > Data (spec, Auto backup module, Targets, Settings > Data; Q3, Q4, Q5, Q6, Q8, Q16, Q17). This builds the auto backup module and its target port that tickets 04–08 extend.

- [x] One auto backup module talks to storage only through a backup target port: list (name, time, size), write as a stream, read as a materialized Blob, delete. *(`target.ts` is the port; `autoBackup.ts` reaches storage through nothing else.)*
- [x] A new preload bridge lets the main process create the folder, stream writes and reads in chunks, list, rename and delete. *(`electron/backupFiles.test.mjs` runs the real preload, target and file code in a temp folder; the real Electron shell wrote and read back a 47 MB backup.)*
- [x] File names are `formamorph-auto-<install id>-<UTC timestamp>.json.gz`. The install id is random, created once, and kept in a file in the profile's userData. "Newest" comes from the name, never from mtime. *(Bridge and module tests, one of them with an mtime that disagrees with the name.)*
- [x] The startup trigger runs after the bundled worlds have loaded, when the newest listed backup is over 24 hours old or none exists. *(Component test on `libraryReady`; module tests at 24 hours exactly and past it.)*
- [x] Auto backups leave out bundled worlds the player has not changed. Manual backups keep them. *(`backupWrite.test.ts`; in the real shell a fresh install wrote nothing.)*
- [x] A backup is skipped when the bundle would hold nothing. *(Module and `backupWrite.test.ts` tests; no file and no folder appear.)*
- [x] Rotation: write under a temp name, rename when complete, then delete at most one of this install's oldest backups beyond the setting. Lowering the slider trims at once. A failed write deletes nothing. Another install's files are never deleted. *(Module tests, each guard broken once and caught. Lowering the slider trims when Settings closes, by the spec session's ruling.)*
- [x] Stale temp files of this install are deleted at startup; the listing ignores temp names. *(Bridge test; an unfinished write of another install stays.)*
- [x] A failure shows one toast at the first failure of any streak, including before any success. A missing or denied Documents folder is an ordinary failure. *(Module tests across restarts, and one through the app's own toast and storage.)*
- [x] Settings > Data, Backup section: a slider from Off to 7, default 2, and a status line with the resolved folder path, the last backup time and the last error. *(Component tests and a look at the preview; the section keeps one height as the status changes.)*
- [x] Module tests with a fake target and clock cover the trigger, rotation, the one-delete cap, Off, the skip, a failed write, and another install's files. Node tests cover the bridge against a temp folder. *(25 module tests and 12 bridge tests.)*
- [x] The Settings docs page describes the slider and the backup folder. *(`docs/Settings.md`, with an Auto Backups section in `docs/Saves-and-Backup.md`.)*

For you: start the desktop build, check a backup appears in `Documents\Formamorph\Backups`, and read the Settings > Data copy.

## Landed

**Not verified**

- The packaged desktop build: the real Electron shell ran against the dev server, with its Documents and profile folders in a temp folder.
- macOS and Linux.
- Two windows of one install: the second start deletes the first one's temp file, so a backup under way there fails. Older backups stay.

**For you**

- start the desktop build, check a backup appears in `Documents\Formamorph\Backups`, and read the Settings > Data copy.
