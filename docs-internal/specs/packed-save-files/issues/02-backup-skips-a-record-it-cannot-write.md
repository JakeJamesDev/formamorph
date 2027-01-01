# 02: Let a Backup Skip a Record It Can't Write

Status: ready-for-human
Blocked by: 01 — Pack Saves in Exports and Backups
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy: four texts that players read get new wording in four languages.
Spec: `docs-internal/specs/packed-save-files/spec.md` (Q2, and the last three backup rules in Implementation Decisions)

## What to build

**One record that can't be written stops the whole backup**

- **Setup:** one normal save, and one save too large to write even when packed, such as one with very many scene images.
- **Steps:** 1. Open **Settings**, then **Data**. 2. Select **Back Up**. 3. Keep both saves selected. 4. Select **Save backup**.
- **Result:** the backup fails, and no file is written.
- **Expected:** the file holds the normal save, and the last step counts one item as left out.
- **Seen in:** the backup code with a synthetic save, before ticket 01. 3.12.0 has the same code.

The same rule holds for every category and for auto backups.

- A record that fails to serialize counts as left out. The build goes on with the next record.
- Such a record proves that the library is not wiped. The startup probe reports `wiped: false`, so **Restore Your Data?** does not open.
- Four texts say that the app could not read the item, which is false here: `backupRestore.savedWithout`, `backup.nothingRead` and `autoBackup.failedSkipped` in the game catalog, and `autoBackup.failedSkipped` in the settings catalog. Each must be true for an item that the app can't read and for one that is too large. Change every plural form in English, German, Spanish and Russian.
- `backupRestore.unreadable` stays. It counts rows that the list could not read.

**Docs:** the paragraph in `docs/Saves-and-Backup.md` about the count in the last step. The changelog fragment is a Fixed entry.

## Acceptance criteria

- [x] A manual backup with one record that fails to serialize between two good ones writes a file with both good ones, and reports one left out. The test covers a save and one other category. Verified: `backup.packedSaves.test.ts`, one save and one entity. `backupWrite.test.ts` has the Avatar case.
- [x] The file is valid: it indexes and restores. Verified: `backup.packedSaves.test.ts`, through a real gzip file, a wipe and a restore.
- [x] An auto backup with such a record writes its file and reports one skipped item. Verified: `backupWrite.test.ts`.
- [x] A backup in which no selected record can be written saves no file and shows the changed text. Verified: `BackupRestoreDialog.leftOut.test.tsx`.
- [x] The startup probe reports `wiped: false` when the only record fails to serialize, and still reports a wipe for an empty library. Verified: `backupWrite.test.ts`, for an entity, a save and an Avatar. The empty library has its own test.
- [x] A store that fails still makes the backup fail. It never reads as empty. Verified: `backupWrite.test.ts`, the tests for a store that stops answering and one that does not open.
- [x] The four texts are true for both causes in all four languages, and `docs/Saves-and-Backup.md` agrees with them. Verified: read in the diff, every plural form. No speaker read them.

For you: read the four new texts in Spanish, German and Russian with a speaker when one is available.

## Landed

A record that fails to serialize is now left out and counted, in every category and in auto backups. When it is the only record, the startup probe reports `wiped: false`.

The list of Mascots is the one part with no such guard. It comes from stored JSON, so each Mascot serializes. Mascot images have the guard.

The reviews found no fault that blocks. They led to the backup words that each language already uses (`respaldar`, `сохранить в резервную копию`), and to a probe test with a save.

**Not verified**

- No test uses a record over the real string limit. A BigInt makes the record fail instead, as the spec says.
- The new texts were not seen in the app.

**For you**

- read the four new texts in Spanish, German and Russian with a speaker when one is available.

**Mutation check**

- M1 tested-elsewhere: src/lib/backup.mascots.test.ts. The review renamed a variable on this line, so the retry could not match it. I broke the line by hand, and four tests in that file failed.
